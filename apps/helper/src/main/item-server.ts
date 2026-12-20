/**
 * Sends captured items to the companion app open in a normal browser. A send-only WebSocket server,
 * reachable from this computer only, that accepts only the companion app's pages.
 *
 * The Origin check stops other websites, since browsers always send their real Origin. It does not
 * stop other programs on this computer, which can send any Origin; they can read captured item text
 * and nothing else.
 */
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { Duplex } from "node:stream";
import { isAllowedOrigin } from "./settings";

const HOST = "127.0.0.1";
const MAX_CLIENTS = 16;
/** A client this far behind is not reading; drop it. */
const MAX_BUFFERED = 1024 * 1024;
const CLOSE_FRAME = Buffer.from([0x88, 0x00]);

export interface ItemServer {
  port: number;
  address: string;
  /** Returns how many clients the message was sent to. */
  broadcast(message: unknown): number;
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
  const server = createServer((_request, response) => response.writeHead(403).end());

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
      resolve({
        port: address.port,
        address: address.address,
        broadcast(message) {
          const frame = textFrame(JSON.stringify(message));
          let sent = 0;
          for (const client of clients) {
            if (client.writableLength > MAX_BUFFERED) client.destroy();
            else if (client.writable) {
              client.write(frame);
              sent++;
            }
          }
          return sent;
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
