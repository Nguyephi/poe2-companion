import { request } from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { startItemServer, type ItemServer } from "./item-server";

const APP = "http://localhost:3000";
let server: ItemServer | undefined;

afterEach(async () => {
  await server?.close();
  server = undefined;
});

const start = async () => (server = await startItemServer({ port: 0, appUrl: APP }));

/** Attempts a WebSocket handshake and resolves with the HTTP status. */
function handshake(port: number, origin?: string, version = "13"): Promise<number> {
  return new Promise((resolve, reject) => {
    const req = request({
      host: "127.0.0.1",
      port,
      headers: {
        Connection: "Upgrade",
        Upgrade: "websocket",
        "Sec-WebSocket-Version": version,
        "Sec-WebSocket-Key": "dGhlIHNhbXBsZSBub25jZQ==",
        ...(origin === undefined ? {} : { Origin: origin }),
      },
    });
    req.on("upgrade", (res, socket) => {
      socket.destroy();
      resolve(res.statusCode ?? 0);
    });
    req.on("response", (res) => resolve(res.statusCode ?? 0));
    req.on("error", reject);
    req.end();
  });
}

function connect(port: number): Promise<{ socket: WebSocket; messages: string[] }> {
  // Node's WebSocket accepts headers, which the DOM type does not describe.
  const Client = WebSocket as unknown as new (url: string, init: object) => WebSocket;
  const socket = new Client(`ws://127.0.0.1:${port}`, { headers: { origin: APP } });
  const messages: string[] = [];
  socket.addEventListener("message", (event) => messages.push(String(event.data)));
  return new Promise((resolve, reject) => {
    socket.addEventListener("open", () => resolve({ socket, messages }));
    socket.addEventListener("error", () => reject(new Error("connection failed")));
  });
}

describe("item server", () => {
  it("accepts the companion app origin", async () => {
    const { port } = await start();

    await expect(handshake(port, APP)).resolves.toBe(101);
  });

  it.each([
    undefined,
    "null",
    "http://localhost:3001",
    "https://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:3000.evil.test",
    "https://evil.test",
  ])("rejects the origin %j", async (origin) => {
    const { port } = await start();

    await expect(handshake(port, origin)).resolves.toBe(403);
  });

  it("rejects WebSocket versions other than 13", async () => {
    const { port } = await start();

    await expect(handshake(port, APP, "8")).resolves.toBe(403);
  });

  it("refuses ordinary HTTP requests", async () => {
    const { port } = await start();

    const response = await fetch(`http://127.0.0.1:${port}/`, { headers: { origin: APP } });

    expect(response.status).toBe(403);
  });

  it("listens on the loopback address only", async () => {
    expect((await start()).address).toBe("127.0.0.1");
  });

  it("broadcasts short and long messages to every client", async () => {
    const running = await start();
    const clients = [await connect(running.port), await connect(running.port)];
    const sent = [{ n: 1 }, { text: "é".repeat(300) }, { text: "x".repeat(70_000) }];

    expect(sent.map((message) => running.broadcast(message))).toEqual([2, 2, 2]);

    for (const { messages, socket } of clients) {
      await expect.poll(() => messages.length).toBe(3);
      expect(messages.map((m) => JSON.parse(m) as unknown)).toEqual(sent);
      socket.close();
    }
  });

  describe("PoB2 builds", () => {
    const build = (name: string) => ({
      type: "build" as const,
      name,
      savedAt: "2026-12-01T10:00:00.000Z",
      xml: `<PathOfBuilding2>${name}</PathOfBuilding2>`,
    });

    it("sends the latest build to connected clients", async () => {
      const running = await start();
      const { messages, socket } = await connect(running.port);

      expect(running.setBuild(build("A"))).toBe(1);

      await expect.poll(() => messages.map((m) => JSON.parse(m) as unknown)).toEqual([build("A")]);
      socket.close();
    });

    it("sends the remembered build to a client as soon as it connects", async () => {
      const running = await start();
      running.setBuild(build("A"));

      const { messages, socket } = await connect(running.port);

      await expect.poll(() => messages.map((m) => JSON.parse(m) as unknown)).toEqual([build("A")]);
      socket.close();
    });

    it("remembers only the newest build", async () => {
      const running = await start();
      running.setBuild(build("A"));
      running.setBuild(build("B"));

      const { messages, socket } = await connect(running.port);

      await expect.poll(() => messages.length).toBe(1);
      expect(JSON.parse(messages[0] ?? "")).toEqual(build("B"));
      socket.close();
    });

    it("sends nothing on connect when there is no build", async () => {
      const running = await start();
      const { messages, socket } = await connect(running.port);

      running.broadcast({ n: 1 });

      await expect.poll(() => messages.length).toBe(1);
      expect(JSON.parse(messages[0] ?? "")).toEqual({ n: 1 });
      socket.close();
    });

    it("still refuses other origins, and sends them nothing", async () => {
      const running = await start();
      running.setBuild(build("A"));

      await expect(handshake(running.port, "https://evil.test")).resolves.toBe(403);
      expect(running.setBuild(build("B"))).toBe(0);
    });
  });

  it("disconnects clients when closed", async () => {
    const running = await start();
    const { socket } = await connect(running.port);
    const closed = new Promise((resolve) => socket.addEventListener("close", resolve));

    await running.close();

    await closed;
  });

  it("fails to start on a port that is already taken", async () => {
    const { port } = await start();

    await expect(startItemServer({ port, appUrl: APP })).rejects.toThrow("EADDRINUSE");
  });
});
