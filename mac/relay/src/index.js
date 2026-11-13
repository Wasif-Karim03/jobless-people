import {webRoute} from './web.js';
// Morrow's relay: a mailbox between the phone and the computer, one room per pairing.
// It can't read anything: messages are sealed end to end, and it sees only room ids and
// ciphertext. It keeps them until the other side acknowledges them. See the protocol notes.

const ROOM = /^[0-9a-f]{64}$/;
const ID = /^[A-Za-z0-9-]{1,64}$/;
const ROLES = ["phone", "computer"];
const MAX_DATA = 1048576; // characters of base64 per message (1 MiB, so a copy of Morrow fits)
const MAX_FRAME = MAX_DATA + 1024; // a whole frame
const MAX_QUEUE = 500; // messages waiting per role
const MAX_AGE = 7 * 24 * 60 * 60 * 1000; // a week, in ms

// Optional deployment-level gateway credential. This is enforced here, not
// Cloudflare Access policy. It complements end-to-end pairing encryption.
const ACCESS_WORD = /^[A-Za-z0-9._-]{8,200}$/;
export async function accessRefusal(request, env) {
  if (env.REQUIRE_ACCESS === undefined || env.REQUIRE_ACCESS === "false") return null;
  const deny = (status, text) => new Response(text, { status, headers: { "Cache-Control": "no-store" } });
  // Unknown configured values must not accidentally reopen a protected relay.
  if (env.REQUIRE_ACCESS !== "true" || typeof env.RELAY_ACCESS_ID !== "string" ||
      typeof env.RELAY_ACCESS_SECRET !== "string" || !ACCESS_WORD.test(env.RELAY_ACCESS_ID) ||
      !ACCESS_WORD.test(env.RELAY_ACCESS_SECRET)) return deny(503, "Relay access is not configured");
  const id = request.headers.get("CF-Access-Client-Id") || "";
  const secret = request.headers.get("CF-Access-Client-Secret") || "";
  if (!ACCESS_WORD.test(id) || !ACCESS_WORD.test(secret)) return deny(401, "Unauthorized");
  const encoder = new TextEncoder();
  // Compare fixed-length digests with no secret-dependent early return. Both
  // credentials are bound together; header values cannot contain the separator.
  const [expected, actual] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(env.RELAY_ACCESS_ID + "\0" + env.RELAY_ACCESS_SECRET)),
    crypto.subtle.digest("SHA-256", encoder.encode(id + "\0" + secret)),
  ]);
  const a = new Uint8Array(expected), b = new Uint8Array(actual);
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a[i] ^ b[i];
  return difference === 0 ? null : deny(401, "Unauthorized");
}

export default {
  async fetch(request, env) {
    const web = await webRoute(request, env, accessRefusal);
    if (web) return web;
    const refusal = await accessRefusal(request, env);
    if (refusal) return refusal;
    const url = new URL(request.url);
    if (url.pathname === "/") return new Response("morrow relay");
    const match = url.pathname.match(/^\/v1\/rooms\/([^/]*)$/);
    if (!match) return new Response("not found", { status: 404 });
    const room = match[1];
    const role = url.searchParams.get("role");
    if (!ROOM.test(room)) return new Response("bad room", { status: 400 });
    if (!ROLES.includes(role)) return new Response("bad role", { status: 400 });
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return new Response("expected a websocket", { status: 426 });
    }
    return env.ROOMS.get(env.ROOMS.idFromName(room)).fetch(request);
  },
};

const other = (role) => (role === "phone" ? "computer" : "phone");

export class Room {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.sql = ctx.storage.sql;
    this.sql.exec(
      "CREATE TABLE IF NOT EXISTS queue (role TEXT, id TEXT, data TEXT, at INTEGER, PRIMARY KEY (role, id))",
    );
    this.sql.exec("CREATE TABLE IF NOT EXISTS seen (role TEXT PRIMARY KEY, at INTEGER)");
    // Answers pings while the room sleeps.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"t":"ping"}', '{"t":"pong"}'));
  }

  // Open sockets for a role, leaving out `except`.
  live(role, except = null) {
    return this.ctx.getWebSockets(role).filter((ws) => ws !== except && ws.readyState === WebSocket.OPEN);
  }

  send(ws, frame) {
    try {
      ws.send(JSON.stringify(frame));
    } catch {
      // A socket that just went away; its close event cleans up.
    }
  }

  setSeen(role, at) {
    this.sql.exec("INSERT OR REPLACE INTO seen (role, at) VALUES (?, ?)", role, at);
  }

  // What `role` should be told about the other side.
  peerFrame(role) {
    const peer = other(role);
    if (this.live(peer).length) return { t: "peer", online: true, seen: Date.now() };
    const row = this.sql.exec("SELECT at FROM seen WHERE role = ?", peer).toArray()[0];
    return { t: "peer", online: false, seen: row ? row.at : null };
  }

  async fetch(request) {
    const role = new URL(request.url).searchParams.get("role");
    if (!ROLES.includes(role)) return new Response("bad role", { status: 400 });
    const now = Date.now();
    this.sql.exec("DELETE FROM queue WHERE at < ?", now - MAX_AGE);

    // One socket per role: the older one goes.
    for (const old of this.live(role)) old.close(4000, "replaced");

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server, [role]);
    this.setSeen(role, now);

    this.send(server, this.peerFrame(role));
    const rows = this.sql
      .exec("SELECT id, data FROM queue WHERE role = ? ORDER BY at, rowid", role)
      .toArray();
    for (const row of rows) this.send(server, { t: "msg", id: row.id, data: row.data });
    this.send(server, { t: "synced" });

    for (const ws of this.live(other(role))) this.send(ws, { t: "peer", online: true, seen: now });
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws, message) {
    const role = this.ctx.getTags(ws)[0];
    if (typeof message !== "string" || message.length > MAX_FRAME) {
      return this.send(ws, { t: "error", id: null, reason: "frame too big or not text" });
    }
    let frame;
    try {
      frame = JSON.parse(message);
    } catch {
      return this.send(ws, { t: "error", id: null, reason: "not JSON" });
    }
    if (frame === null || typeof frame !== "object") {
      return this.send(ws, { t: "error", id: null, reason: "not a frame" });
    }
    const id = typeof frame.id === "string" && ID.test(frame.id) ? frame.id : null;

    if (frame.t === "ping") return this.send(ws, { t: "pong" });

    if (frame.t === "ack") {
      if (id) this.sql.exec("DELETE FROM queue WHERE role = ? AND id = ?", role, id);
      return;
    }

    if (frame.t === "send") {
      if (!id) return this.send(ws, { t: "error", id: null, reason: "bad id" });
      if (typeof frame.data !== "string" || frame.data.length === 0 || frame.data.length > MAX_DATA) {
        return this.send(ws, { t: "error", id, reason: "data missing or too big" });
      }
      const to = other(role);
      const now = Date.now();
      this.sql.exec("DELETE FROM queue WHERE at < ?", now - MAX_AGE);
      const replacing = this.sql.exec("SELECT 1 FROM queue WHERE role = ? AND id = ?", to, id).toArray().length > 0;
      const count = this.sql.exec("SELECT COUNT(*) AS n FROM queue WHERE role = ?", to).one().n;
      if (!replacing && count >= MAX_QUEUE) return this.send(ws, { t: "error", id, reason: "queue full" });
      this.sql.exec("INSERT OR REPLACE INTO queue (role, id, data, at) VALUES (?, ?, ?, ?)", to, id, frame.data, now);
      for (const peer of this.live(to)) this.send(peer, { t: "msg", id, data: frame.data });
      return this.send(ws, { t: "sent", id });
    }

    this.send(ws, { t: "error", id, reason: "unknown frame" });
  }

  webSocketClose(ws, code, reason) {
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code, reason);
    } catch {
      // Already closed.
    }
    this.gone(ws);
  }

  webSocketError(ws) {
    this.gone(ws);
  }

  // A socket ended: if its role has no other socket, note when and tell the other side.
  gone(ws) {
    const role = this.ctx.getTags(ws)[0];
    if (!role || this.live(role, ws).length) return;
    const now = Date.now();
    this.setSeen(role, now);
    for (const peer of this.live(other(role))) this.send(peer, { t: "peer", online: false, seen: now });
  }
}
