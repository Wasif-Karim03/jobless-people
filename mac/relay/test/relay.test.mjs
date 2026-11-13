// The relay, run locally (wrangler dev --local, its own state folder) and spoken to as the phone and the
// computer do: the frames, the queue, acks, replacing, the limits and the peer frames. Nothing is deployed.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";

const RELAY = join(import.meta.dirname, "..");
let wrangler, base, state;

const freePort = () =>
  new Promise((done) => {
    const server = createServer().listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => done(port));
    });
  });

before(async () => {
  const port = await freePort();
  state = mkdtempSync(join(tmpdir(), "relay-test-"));
  base = `127.0.0.1:${port}`;
  wrangler = spawn(
    join(RELAY, "node_modules", ".bin", "wrangler"),
    ["dev", "--local", "--inspector-port", "0", "--port", String(port), "--ip", "127.0.0.1", "--persist-to", state, "--show-interactive-dev-session=false", "--var", "REQUIRE_ACCESS:false"], // protocol fixture: the base config fails closed by default
    { cwd: RELAY, env: { ...process.env, WRANGLER_SEND_METRICS: "false" }, stdio: ["ignore", "pipe", "pipe"] },
  );
  let said = "";
  wrangler.stdout.on("data", (d) => (said += d));
  wrangler.stderr.on("data", (d) => (said += d));
  for (let i = 0; i < 300; i++) {
    try {
      if ((await (await fetch(`http://${base}/`)).text()) === "morrow relay") return;
    } catch {}
    if (wrangler.exitCode !== null) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`wrangler dev didn't start:\n${said}`);
});

after(() => {
  wrangler?.kill("SIGTERM");
  rmSync(state, { recursive: true, force: true });
});

const room = () => randomBytes(32).toString("hex");

// A socket with its frames in order: next() is the next frame, closed is the close event.
function open(id, role) {
  const ws = new WebSocket(`ws://${base}/v1/rooms/${id}?role=${role}`);
  const frames = [];
  const waiting = [];
  ws.addEventListener("message", (e) => {
    const frame = JSON.parse(e.data);
    const take = waiting.shift();
    if (take) take(frame);
    else frames.push(frame);
  });
  const closed = new Promise((done) => ws.addEventListener("close", (e) => done({ code: e.code, reason: e.reason })));
  const ready = new Promise((done, fail) => {
    ws.addEventListener("open", () => done());
    ws.addEventListener("error", () => fail(new Error("the socket didn't open")));
  });
  const next = (ms = 5000) =>
    frames.length
      ? Promise.resolve(frames.shift())
      : new Promise((done, fail) => {
          const timer = setTimeout(() => fail(new Error("no frame came")), ms);
          waiting.push((f) => {
            clearTimeout(timer);
            done(f);
          });
        });
  const send = (frame) => ws.send(typeof frame === "string" ? frame : JSON.stringify(frame));
  // Everything that comes in the next `ms`.
  const quiet = async (ms = 300) => {
    await new Promise((r) => setTimeout(r, ms));
    return frames.splice(0);
  };
  return { ws, next, send, closed, ready, quiet, close: () => ws.close(1000) };
}

// Connects and reads the opening: the peer frame, any queued messages, then synced.
async function connect(id, role) {
  const s = open(id, role);
  await s.ready;
  const peer = await s.next();
  assert.equal(peer.t, "peer");
  const queued = [];
  for (let f = await s.next(); f.t !== "synced"; f = await s.next()) queued.push(f);
  return { ...s, peer, queued };
}

// A ping with an id goes through the room in order (a bare one is answered without it), so its pong
// says everything sent before it was handled.
async function settled(s) {
  s.send({ t: "ping", id: "settle" });
  for (let f = await s.next(); f.t !== "pong"; f = await s.next());
}

test("the front door: the page, then 404, a bad room or role 400, no upgrade 426", async () => {
  assert.equal(await (await fetch(`http://${base}/`)).text(), "morrow relay");
  assert.equal((await fetch(`http://${base}/elsewhere`)).status, 404);
  assert.equal((await fetch(`http://${base}/v1/rooms/abc?role=phone`)).status, 400);
  assert.equal((await fetch(`http://${base}/v1/rooms/${room()}?role=tablet`)).status, 400);
  assert.equal((await fetch(`http://${base}/v1/rooms/${room()}?role=phone`)).status, 426);
});

test("a message waits for the other side, comes again until acknowledged, then is gone", async () => {
  const id = room();
  const phone = await connect(id, "phone");
  assert.deepEqual([phone.peer.online, phone.peer.seen], [false, null]);
  phone.send({ t: "send", id: "a-1", data: "AQID" });
  assert.deepEqual(await phone.next(), { t: "sent", id: "a-1" });

  let computer = await connect(id, "computer");
  assert.equal(computer.peer.online, true);
  assert.deepEqual(computer.queued, [{ t: "msg", id: "a-1", data: "AQID" }]);
  const came = await phone.next();
  assert.deepEqual([came.t, came.online, typeof came.seen], ["peer", true, "number"]);

  computer.close();
  await computer.closed;
  const left = await phone.next();
  assert.deepEqual([left.t, left.online, typeof left.seen], ["peer", false, "number"]);

  computer = await connect(id, "computer");
  assert.deepEqual(computer.queued, [{ t: "msg", id: "a-1", data: "AQID" }], "not acknowledged, so again");
  computer.send({ t: "ack", id: "a-1" });
  await settled(computer);
  computer.close();
  await computer.closed;
  computer = await connect(id, "computer");
  assert.deepEqual(computer.queued, []);
  assert.equal(computer.peer.online, true);

  // Both online: a message goes at once, and is kept until acknowledged all the same.
  computer.send({ t: "send", id: "b-1", data: "BAU=" });
  assert.deepEqual(await computer.next(), { t: "sent", id: "b-1" });
  assert.deepEqual((await phone.quiet()).filter((f) => f.t === "msg"), [{ t: "msg", id: "b-1", data: "BAU=" }]);
  phone.close();
  computer.close();
});

test("the same id replaces the waiting message, which goes once with the newer data", async () => {
  const id = room();
  const phone = await connect(id, "phone");
  phone.send({ t: "send", id: "x", data: "AA==" });
  await phone.next();
  phone.send({ t: "send", id: "x", data: "AQ==" });
  await phone.next();
  const computer = await connect(id, "computer");
  assert.deepEqual(computer.queued, [{ t: "msg", id: "x", data: "AQ==" }]);
  phone.close();
  computer.close();
});

test("500 messages wait at most; the 501st is refused, a replacement still goes", async () => {
  const phone = await connect(room(), "phone");
  for (let i = 0; i < 500; i++) phone.send({ t: "send", id: `m-${i}`, data: "AA==" });
  for (let i = 0; i < 500; i++) assert.equal((await phone.next()).t, "sent");
  phone.send({ t: "send", id: "m-500", data: "AA==" });
  assert.deepEqual(await phone.next(), { t: "error", id: "m-500", reason: "queue full" });
  phone.send({ t: "send", id: "m-7", data: "AQ==" });
  assert.deepEqual(await phone.next(), { t: "sent", id: "m-7" });
  phone.close();
});

test("bad frames are refused with a reason, and a ping is answered", async () => {
  const phone = await connect(room(), "phone");
  const answer = async (frame) => {
    phone.send(frame);
    return phone.next();
  };
  assert.deepEqual(await answer("not json"), { t: "error", id: null, reason: "not JSON" });
  assert.deepEqual(await answer("3"), { t: "error", id: null, reason: "not a frame" });
  assert.deepEqual(await answer({ t: "send", id: "bad id!", data: "AA==" }), { t: "error", id: null, reason: "bad id" });
  assert.deepEqual(await answer({ t: "send", id: "e-1" }), { t: "error", id: "e-1", reason: "data missing or too big" });
  assert.deepEqual(await answer({ t: "nope", id: "n-1" }), { t: "error", id: "n-1", reason: "unknown frame" });
  assert.deepEqual(await answer({ t: "ping", id: "p-1" }), { t: "pong" });
  assert.deepEqual(await answer('{"t":"ping"}'), { t: "pong" });
  phone.close();
});

test("a second socket of a role closes the first as replaced, and the other side sees no offline", async () => {
  const id = room();
  const phone = await connect(id, "phone");
  const first = await connect(id, "computer");
  await phone.next(); // the computer online
  const second = await connect(id, "computer");
  assert.deepEqual(await first.closed, { code: 4000, reason: "replaced" });
  const told = await phone.quiet(500);
  assert.ok(told.every((f) => f.t === "peer" && f.online), JSON.stringify(told));
  phone.close();
  second.close();
});

test("the size limits: a frame or data past them is refused, and the largest data allowed goes through", async () => {
  const id = room();
  const phone = await connect(id, "phone");
  phone.send({ t: "send", id: "big", data: "A".repeat(1048577) });
  assert.deepEqual(await phone.next(), { t: "error", id: "big", reason: "data missing or too big" });
  const most = "A".repeat(1048576);
  phone.send({ t: "send", id: "most", data: most });
  assert.deepEqual(await phone.next(), { t: "sent", id: "most" });
  phone.send("x".repeat(1048576 + 1025));
  assert.deepEqual(await phone.next(), { t: "error", id: null, reason: "frame too big or not text" });
  const computer = await connect(id, "computer");
  assert.equal(computer.queued[0]?.data?.length, most.length);
  phone.close();
  computer.close();
});
