import assert from "node:assert/strict";
import test from "node:test";
import { watchOnlineCount } from "../src/matchmaking.js";

const topic = "picklecourt/gamedev/v2/presence";
const peer = "0123456789abcdef0123";

function publication(message, destination = topic, header = 0x30) {
  const body = Buffer.from(destination + message);
  return Buffer.from([header, body.length + 2, 0, destination.length, ...body]);
}

function setup(t) {
  const sockets = [];
  class Broker extends EventTarget {
    static OPEN = 1;
    readyState = 0;
    sent = [];

    constructor(url, protocol) {
      super();
      assert.equal(protocol, "mqtt");
      this.url = url;
      sockets.push(this);
    }

    send(packet) {
      this.sent.push(Buffer.from(packet));
    }

    receive(bytes) {
      this.dispatchEvent(new MessageEvent("message", { data: Uint8Array.from(bytes).buffer }));
    }

    handshake(connack = 0, suback = 0) {
      this.readyState = Broker.OPEN;
      this.dispatchEvent(new Event("open"));
      assert.equal(this.sent[0][0], 0x10);
      this.receive([0x20, 2, 0, connack]);
      if (connack) return;
      assert.equal(this.sent[1][0], 0x82);
      assert.equal(this.sent[1].subarray(6, -1).toString(), topic);
      this.receive([0x90, 3, 0, 1, suback]);
      if (!suback) return this.sent[2];
    }

    close() {
      this.readyState = 3;
      this.dispatchEvent(new Event("close"));
    }
  }

  t.mock.timers.enable({ apis: ["Date", "setTimeout", "setInterval"] });
  const original = globalThis.WebSocket;
  globalThis.WebSocket = Broker;
  globalThis.window = Object.assign(new EventTarget(), { setTimeout, clearTimeout, setInterval, clearInterval });
  const counts = [];
  const stop = watchOnlineCount((n) => counts.push(n));
  t.after(() => {
    stop();
    delete globalThis.window;
    globalThis.WebSocket = original;
  });
  return { sockets, counts, stop, tick: (ms) => t.mock.timers.tick(ms) };
}

test("requires a working round trip and counts each anonymous session once", (t) => {
  const { sockets: [a, b], counts } = setup(t);
  assert.notEqual(a.url, b.url);
  const hello = a.handshake();
  assert.deepEqual(hello, b.handshake());
  assert.match(hello.subarray(4 + topic.length).toString(), /^\+[0-9a-f]{20}$/);
  assert.deepEqual(counts, [null]);
  a.receive(hello.subarray(0, 1));
  a.receive(Buffer.concat([hello.subarray(1), publication("+" + peer)]));
  b.receive(hello);
  b.receive(publication("+" + peer));
  b.receive(publication("+" + "a".repeat(20), topic, 0x31)); // Retained replay.
  a.receive(publication("+" + "b".repeat(20), topic.replace("v2", "v1")));
  a.receive(publication("bad message"));
  assert.deepEqual(counts, [null, 1, 2]);
  a.close();
  assert.equal(counts.at(-1), 2);
  b.receive(publication("-" + peer));
  b.close();
  assert.deepEqual(counts, [null, 1, 2, 1, null]);
});

test("expires silent peers and reconnects when a broker stops echoing", (t) => {
  const { sockets: [a, b], counts, tick } = setup(t);
  a.receive(a.handshake());
  b.receive(b.handshake());
  a.receive(publication("+" + peer));
  for (let i = 0; i < 3; i++) {
    tick(12000);
    a.receive(a.sent.at(-1));
  }
  assert.equal(a.sent.length, 6);
  assert.equal(b.readyState, 3);
  assert.deepEqual(counts, [null, 1, 2, 1]);
  tick(36000);
  assert.equal(counts.at(-1), null);
});

test("rejects denied connections and subscriptions, backs off, and recovers", (t) => {
  const { sockets, counts, tick } = setup(t);
  sockets[0].handshake(5);
  sockets[1].handshake(0, 0x80);
  assert.deepEqual(counts, [null]);
  tick(1999);
  assert.equal(sockets.length, 2);
  tick(1001);
  assert.equal(sockets.length, 4);
  sockets[2].dispatchEvent(new Event("error"));
  tick(3999);
  assert.equal(sockets.length, 4);
  tick(1001);
  sockets[4].receive(sockets[4].handshake());
  assert.deepEqual(counts, [null, 1]);
  tick(5000);
  assert.equal(sockets[3].readyState, 3); // Never completed its handshake.
});

test("leaves on pagehide, rejoins once, and cancels all work on cleanup", (t) => {
  const { sockets, counts, tick, stop } = setup(t);
  const first = sockets[0];
  const hello = first.handshake();
  first.receive(hello);
  sockets[1].close();
  window.dispatchEvent(new Event("pagehide"));
  assert.deepEqual(first.sent.at(-1), publication("-" + hello.subarray(-20).toString()));
  first.receive(hello);
  tick(120000);
  assert.equal(sockets.length, 2);
  assert.deepEqual(counts, [null, 1, null]);
  window.dispatchEvent(new Event("pageshow"));
  window.dispatchEvent(new Event("pageshow"));
  sockets[2].receive(sockets[2].handshake());
  assert.equal(counts.at(-1), 1);
  stop();
  window.dispatchEvent(new Event("pageshow"));
  tick(120000);
  assert.equal(sockets.length, 4);
  assert.ok(sockets.every((ws) => ws.readyState === 3));
});
