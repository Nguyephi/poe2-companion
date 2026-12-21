/**
 * Sends captured items and the latest PoB2 build to the companion app open in a normal browser. A
 * send-only WebSocket server, reachable from this computer only, that accepts only the companion
 * app's pages.
 *
 * The Origin check stops other websites, since browsers always send their real Origin. It does not
 * stop other programs on this computer, which can send any Origin; they can read captured item text
 * and the latest PoB2 build (a file they could read anyway), and nothing else.
 */
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { Duplex } from "node:stream";
import { isAllowedOrigin } from "./settings";

const HOST = "127.0.0.1";
const MAX_CLIENTS = 16;
/**
 * The largest build frame the server sends; setBuild refuses bigger ones. Builds are read up to
 * 2 MB (pob-builds.ts), and JSON escaping grows that: \" and \\ double a byte, and a control
 * character becomes \u00XX (six bytes). Real builds stay near their file size; 6 MB covers any
 * build of up to 2 MB that is no more than half escape-heavy, and the rest are refused rather than
 * letting one file decide how much memory each client may hold.
 */
export const MAX_BUILD_FRAME = 6 * 1024 * 1024;
/**
 * A client with more than this waiting to be sent is not reading; it is dropped before the next
 * write. It must exceed MAX_BUILD_FRAME, or a client still taking in a build would be dropped by
 * the next item: one full build frame plus 2 MB of headroom for items and a newer build's header.
 * Worst case memory is about MAX_CLIENTS × (MAX_BUFFERED + one frame in flight).
 */
export const MAX_BUFFERED = MAX_BUILD_FRAME + 2 * 1024 * 1024;
const CLOSE_FRAME = Buffer.from([0x88, 0x00]);

/** The latest build saved in PoB2: its file name without .xml, save time (ISO 8601) and XML. */
export interface BuildMessage {
  type: "build";
  name: string;
  savedAt: string;
  xml: string;
}

export interface ItemServer {
  port: number;
  address: string;
  /** Returns how many clients the message was sent to. */
  broadcast(message: unknown): number;
  /**
   * Sends the latest PoB2 build to every client and remembers it, so that a page that connects
   * later gets it at once. Returns how many clients it was sent to. A build whose frame would be
   * over MAX_BUILD_FRAME is neither sent nor remembered, and returns 0.
   */
  setBuild(message: BuildMessage): number;
  close(): Promise<void>;
}

/** An unmasked, single-frame text message, as a server sends it (RFC 6455). */
function textFrame(text: string): Buffer {
  const payload = Buffer.from(text);
  const length = payload.length;
  let header: Buffer;
  if (length < 126) {
    header = Buffer.from([0x81, length]);
  } else if (length < 0x10000) {
    header = Buffer.from([0x81, 126, length >> 8, length & 0xff]);
  } else {
    header = Buffer.alloc(10);
    header.set([0x81, 127]);
    header.writeBigUInt64BE(BigInt(length), 2);
  }
  return Buffer.concat([header, payload]);
}

export function startItemServer({
  port,
  appUrl,
}: {
  port: number;
  appUrl: string;
}): Promise<ItemServer> {
  const clients = new Set<Duplex>();
  /** The latest build, ready to send, for clients that connect later. */
  let buildFrame: Buffer | null = null;
  const server = createServer((_request, response) => response.writeHead(403).end());

  /** The one way frames reach a client: drops a client that is too far behind instead. */
  const send = (client: Duplex, frame: Buffer): boolean => {
    if (client.writableLength > MAX_BUFFERED) {
      client.destroy();
      return false;
    }
    if (!client.writable) return false;
    client.write(frame);
    return true;
  };

  server.on("upgrade", (request, socket) => {
    socket.on("error", () => socket.destroy());
    const key = request.headers["sec-websocket-key"];
    if (
      !isAllowedOrigin(request.headers.origin, appUrl) ||
      request.headers.upgrade?.toLowerCase() !== "websocket" ||
      request.headers["sec-websocket-version"] !== "13" ||
      !key ||
      clients.size >= MAX_CLIENTS
    ) {
      socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n");
      return;
    }

    const accept = createHash("sha1")
      .update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
      .digest("base64");
    socket.write(
      "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n" +
        `Sec-WebSocket-Accept: ${accept}\r\n\r\n`,
    );
    clients.add(socket);
    if (buildFrame) send(socket, buildFrame);
    socket.on("close", () => clients.delete(socket));
    socket.on("end", () => socket.end());
    // Nothing is expected from the client except a close frame.
    socket.on("data", (data: Buffer) => {
      if (((data[0] ?? 0) & 0x0f) === 0x8) socket.end(CLOSE_FRAME);
    });
  });

  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, HOST, () => {
      server.off("error", reject);
      // Without a listener, a later server error would crash the helper.
      server.on("error", (error) => console.error("Item server error:", error));
      const address = server.address() as AddressInfo;
      const sendFrame = (frame: Buffer) => {
        let sent = 0;
        for (const client of clients) if (send(client, frame)) sent++;
        return sent;
      };
      resolve({
        port: address.port,
        address: address.address,
        broadcast: (message) => sendFrame(textFrame(JSON.stringify(message))),
        setBuild({ name, savedAt, xml }) {
          const frame = textFrame(JSON.stringify({ type: "build", name, savedAt, xml }));
          // Explicit, so MAX_BUFFERED > MAX_BUILD_FRAME always holds for what is sent.
          if (frame.length > MAX_BUILD_FRAME) return 0;
          buildFrame = frame;
          return sendFrame(buildFrame);
        },
        close() {
          for (const client of clients) client.destroy();
          clients.clear();
          server.closeAllConnections();
          return new Promise<void>((done) => server.close(() => done()));
        },
      });
    });
  });
}
