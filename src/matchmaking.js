import { createPeerConnection, waitForChannel, wrapRelay } from "./netplay.js";

const QUEUE_TOPIC = "picklecourt/gamedev/v2";
const PRESENCE_TOPIC = `${QUEUE_TOPIC}/presence`;
const HEARTBEAT_MS = 12000;
const PRESENCE_TTL_MS = 3 * HEARTBEAT_MS;
const SEARCH_MS = 8000;
const CONNECT_MS = 8000;
const RELAY_MS = 22000;
const LIVE_MS = 8000;
const MQTT_URLS = [
  "wss://broker.hivemq.com:8884/mqtt",
  "wss://test.mosquitto.org:8081/mqtt",
];

let activeSearch = null;

function uid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return `p-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function encodeMqttString(text) {
  const body = new TextEncoder().encode(text);
  const out = new Uint8Array(2 + body.length);
  out[0] = body.length >> 8;
  out[1] = body.length & 255;
  out.set(body, 2);
  return out;
}

function encodeRemainingLength(length) {
  const bytes = [];
  do {
    let encoded = length % 128;
    length = Math.floor(length / 128);
    if (length > 0) encoded |= 128;
    bytes.push(encoded);
  } while (length > 0);
  return bytes;
}

function mqttPacket(type, payload) {
  const len = encodeRemainingLength(payload.length);
  const out = new Uint8Array(1 + len.length + payload.length);
  out[0] = type;
  out.set(len, 1);
  out.set(payload, 1 + len.length);
  return out;
}

function concatBytes(parts) {
  const size = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

// Presence uses its own clean MQTT session, independent of searches and relay traffic.
function watchPresenceBroker(url, id, onStatus, onPresence) {
  const topic = encodeMqttString(PRESENCE_TOPIC);
  const connect = mqttPacket(0x10, concatBytes([
    encodeMqttString("MQTT"), new Uint8Array([4, 2, 0, 90]), encodeMqttString(`pcp${id}`),
  ]));
  const subscribe = mqttPacket(0x82, concatBytes([new Uint8Array([0, 1]), topic, new Uint8Array([0])]));
  // Non-retained QoS 0: a sign and a random session id, never a player profile.
  const publish = (sign) => mqttPacket(0x30, concatBytes([topic, new TextEncoder().encode(sign + id)]));
  const heartbeat = publish("+");
  const decoder = new TextDecoder();
  let socket = null;
  let retryTimer, deadline, pulse;
  let backoff = 2000;

  function disconnect(leave) {
    window.clearTimeout(retryTimer);
    window.clearTimeout(deadline);
    window.clearInterval(pulse);
    const old = socket;
    socket = null;
    if (!old) return;
    try {
      if (leave && old.readyState === WebSocket.OPEN && pulse) old.send(publish("-"));
    } catch {
      // Missed departures expire on the receiving end.
    }
    pulse = null;
    old.close();
  }

  function retry() {
    disconnect(false);
    retryTimer = window.setTimeout(open, backoff + Math.random() * 1000);
    backoff = Math.min(backoff * 2, 60000);
    onStatus(false);
  }

  function open() {
    try {
      socket = new WebSocket(url, "mqtt");
    } catch {
      retry();
      return;
    }
    const ws = socket;
    ws.binaryType = "arraybuffer";
    deadline = window.setTimeout(retry, 10000);
    const send = (packet) => {
      if (ws !== socket) return;
      if (ws.readyState !== WebSocket.OPEN) return retry();
      try {
        ws.send(packet);
      } catch {
        retry();
      }
    };
    ws.addEventListener("open", () => send(connect));
    const lost = () => { if (ws === socket) retry(); };
    ws.addEventListener("error", lost);
    ws.addEventListener("close", lost);

    let expected = 0x20; // CONNACK, then SUBACK for packet id 1.
    function receive(type, body) {
      if (expected === 0x20) {
        if (type !== expected || body.length !== 2 || body[0] || body[1]) return retry();
        expected = 0x90;
        send(subscribe);
      } else if (type === 0x90 && expected === 0x90) {
        if (body.length !== 3 || body[0] || body[1] !== 1 || body[2]) return retry();
        expected = null;
        pulse = window.setInterval(() => send(heartbeat), HEARTBEAT_MS);
        send(heartbeat);
      } else if (!expected && type === 0x30 && body.length === topic.length + 21) {
        if (!topic.every((byte, i) => body[i] === byte)) return;
        const message = decoder.decode(body.subarray(topic.length));
        if (!/^[+-][0-9a-f]{20}$/.test(message)) return;
        const peer = message.slice(1);
        if (peer !== id) return onPresence(peer, message[0] === "+");
        if (message[0] !== "+") return;
        // Our echoed heartbeat proves both directions work, even on a half-open socket.
        window.clearTimeout(deadline);
        deadline = window.setTimeout(retry, PRESENCE_TTL_MS);
        backoff = 2000;
        onStatus(true);
      }
    }

    // MQTT packets can be split or combined across WebSocket messages.
    let pending = new Uint8Array();
    ws.addEventListener("message", ({ data }) => {
      if (ws !== socket) return;
      const bytes = new Uint8Array(data);
      pending = pending.length ? concatBytes([pending, bytes]) : bytes;
      while (pending.length && ws === socket) {
        let offset = 1;
        let length = 0;
        let byte;
        do {
          if (offset > 4) return retry();
          if (offset === pending.length) return;
          byte = pending[offset];
          length += (byte & 127) * 128 ** (offset - 1);
          offset++;
        } while (byte & 128);
        const end = offset + length;
        if (pending.length < end) {
          if (pending.length > 4096) retry();
          return;
        }
        const packet = pending.subarray(0, end);
        pending = pending.subarray(end);
        receive(packet[0], packet.subarray(offset));
      }
    });
  }

  open();
  return () => disconnect(true);
}

export function watchOnlineCount(callback) {
  const id = Array.from(crypto.getRandomValues(new Uint8Array(10)), (n) => n.toString(16).padStart(2, "0")).join("");
  const connected = new Set();
  const peers = new Map();
  let stops = [];
  let previous;

  function report() {
    const count = connected.size ? peers.size + 1 : null;
    if (count !== previous) {
      previous = count;
      callback(count);
    }
  }

  function onPresence(peer, live) {
    if (live) peers.set(peer, Date.now());
    else peers.delete(peer);
    report();
  }

  function start() {
    if (stops.length) return;
    report();
    stops = MQTT_URLS.map((url) => watchPresenceBroker(url, id, (online) => {
      if (online) connected.add(url);
      else connected.delete(url);
      if (!connected.size) peers.clear();
      const cutoff = Date.now() - PRESENCE_TTL_MS;
      for (const [peer, seen] of peers) {
        if (seen <= cutoff) peers.delete(peer);
      }
      report();
    }, onPresence));
  }

  function stop() {
    for (const close of stops) close();
    stops = [];
    connected.clear();
    peers.clear();
    report();
  }

  window.addEventListener("pagehide", stop);
  window.addEventListener("pageshow", start);
  start();
  return () => {
    window.removeEventListener("pagehide", stop);
    window.removeEventListener("pageshow", start);
    stop();
  };
}

function createMqttClient(url, clientId, onMessage) {
  let socket = null;
  let pingTimer = 0;
  let opened = false;

  function send(packet) {
    if (socket && socket.readyState === WebSocket.OPEN) socket.send(packet);
  }

  function connectPacket() {
    const protocol = encodeMqttString("MQTT");
    const id = encodeMqttString(clientId);
    const variable = concatBytes([
      protocol,
      new Uint8Array([4, 2, 0, 30]),
      id,
    ]);
    return mqttPacket(0x10, variable);
  }

  function subscribePacket() {
    const topic = encodeMqttString(QUEUE_TOPIC);
    const payload = concatBytes([new Uint8Array([0, 1]), topic, new Uint8Array([0])]);
    return mqttPacket(0x82, payload);
  }

  function publishPacket(message) {
    const topic = encodeMqttString(QUEUE_TOPIC);
    const body = new TextEncoder().encode(JSON.stringify(message));
    return mqttPacket(0x30, concatBytes([topic, body]));
  }

  function decodePackets(buffer) {
    const view = buffer instanceof ArrayBuffer ? new Uint8Array(buffer) : new Uint8Array(buffer);
    let offset = 0;
    while (offset < view.length) {
      const type = view[offset] >> 4;
      offset += 1;
      let multiplier = 1;
      let remaining = 0;
      let encoded = 0;
      do {
        encoded = view[offset];
        remaining += (encoded & 127) * multiplier;
        multiplier *= 128;
        offset += 1;
      } while ((encoded & 128) !== 0 && offset < view.length);
      const end = offset + remaining;
      if (type === 3) {
        const topicLen = (view[offset] << 8) | view[offset + 1];
        const msgStart = offset + 2 + topicLen;
        const text = new TextDecoder().decode(view.subarray(msgStart, end));
        try {
          onMessage(JSON.parse(text));
        } catch {
          /* ignore malformed queue messages */
        }
      }
      offset = end;
    }
  }

  return {
    connect() {
      return new Promise((resolve, reject) => {
        try {
          socket = new WebSocket(url, "mqtt");
        } catch (error) {
          reject(error);
          return;
        }
        socket.binaryType = "arraybuffer";
        const timer = window.setTimeout(() => {
          reject(new Error("MQTT timeout"));
          try {
            socket.close();
          } catch {
            /* ignore */
          }
        }, 2500);
        socket.addEventListener("open", () => {
          send(connectPacket());
        });
        socket.addEventListener("message", (event) => {
          const bytes = new Uint8Array(event.data);
          if (!opened && bytes[0] >> 4 === 2) {
            opened = true;
            window.clearTimeout(timer);
            send(subscribePacket());
            pingTimer = window.setInterval(() => send(new Uint8Array([0xc0, 0])), 20000);
            resolve();
            if (bytes.length > 4) decodePackets(bytes.subarray(4));
            return;
          }
          decodePackets(event.data);
        });
        socket.addEventListener("error", () => {
          window.clearTimeout(timer);
          reject(new Error("MQTT connection failed"));
        });
        socket.addEventListener("close", () => {
          window.clearInterval(pingTimer);
        });
      });
    },
    publish(message) {
      send(publishPacket(message));
    },
    close() {
      window.clearInterval(pingTimer);
      try {
        socket?.close();
      } catch {
        /* ignore */
      }
    },
  };
}

function createSignalBus(selfId, onMessage) {
  const local = typeof BroadcastChannel === "function" ? new BroadcastChannel(QUEUE_TOPIC) : null;
  const mqttClients = [];
  let closed = false;

  function handle(message) {
    if (!message || message.from === selfId) return;
    onMessage(message);
  }

  if (local) {
    local.addEventListener("message", (event) => handle(event.data));
  }

  return {
    async connect() {
      await Promise.all(
        MQTT_URLS.map(async (url) => {
          const client = createMqttClient(url, `pc-${selfId.slice(0, 18)}`, handle);
          try {
            await client.connect();
            mqttClients.push(client);
          } catch {
            client.close();
          }
        })
      );
    },
    publish(message) {
      if (closed) return;
      const payload = JSON.parse(JSON.stringify({ ...message, from: selfId, t: message.t }));
      if (local) {
        try {
          local.postMessage(payload);
        } catch {
          /* MQTT can still carry the same signaling payload */
        }
      }
      for (const client of mqttClients) client.publish(payload);
    },
    close() {
      closed = true;
      try {
        local?.close();
      } catch {
        /* ignore */
      }
      for (const client of mqttClients) client.close();
    },
  };
}

function closePeer(pc) {
  try {
    pc?.close();
  } catch {
    /* ignore */
  }
}

function attachBusClose(net, bus) {
  const originalClose = net.close.bind(net);
  net.close = () => {
    originalClose();
    try {
      bus.close();
    } catch {
      /* ignore */
    }
  };
  return net;
}

async function waitForPeerLive(bus, selfId, peerId, timeoutMs) {
  return new Promise((resolve) => {
    let pulse = 0;
    const timer = window.setTimeout(() => {
      window.clearInterval(pulse);
      bus._liveSignal = null;
      resolve(false);
    }, timeoutMs);
    bus._liveSignal = (message) => {
      if (message?.t === "rtc-live" && message.from === peerId && message.to === selfId) {
        window.clearTimeout(timer);
        window.clearInterval(pulse);
        bus._liveSignal = null;
        resolve(true);
      }
    };
    const announce = () => bus.publish({ t: "rtc-live", to: peerId });
    announce();
    pulse = window.setInterval(announce, 300);
    bus._flushInbox?.();
  });
}

async function connectAsHost(bus, selfId, selfName, peer) {
  const pc = createPeerConnection();
  const channel = pc.createDataChannel("match", { ordered: true });
  pc.addEventListener("icecandidate", (event) => {
    if (event.candidate) {
      bus.publish({ t: "ice", to: peer.id, candidate: event.candidate.toJSON() });
    }
  });
  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  const pendingIce = [];
  const answered = new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error("No answer")), CONNECT_MS);
    function onSignal(message) {
      if (message.to !== selfId) return;
      if (message.t === "answer" && message.from === peer.id) {
        window.clearTimeout(timer);
        resolve(message);
      } else if (message.t === "ice" && message.from === peer.id) {
        pendingIce.push(message.candidate);
      }
    }
    bus._hostSignal = onSignal;
  });
  bus.publish({
    t: "offer",
    to: peer.id,
    name: selfName,
    sdp: { type: pc.localDescription.type, sdp: pc.localDescription.sdp },
  });
  bus._flushInbox?.();

  try {
    const answer = await answered;
    await pc.setRemoteDescription(answer.sdp);
    for (const candidate of pendingIce) {
      try {
        await pc.addIceCandidate(candidate);
      } catch {
        /* late candidates can fail after close */
      }
    }
    bus._hostReady = async (message) => {
      if (message.t === "ice" && message.from === peer.id && message.to === selfId) {
        try {
          await pc.addIceCandidate(message.candidate);
        } catch {
          /* ignore */
        }
      }
    };
    const net = await waitForChannel(pc, channel, CONNECT_MS);
    bus.publish({ t: "rtc-live", to: peer.id });
    return { role: "host", opponentName: peer.name, net, pc };
  } catch (error) {
    closePeer(pc);
    bus._hostSignal = null;
    bus._hostReady = null;
    throw error;
  }
}

async function connectAsGuest(bus, selfId, selfName, offerMsg) {
  const pc = createPeerConnection();
  let channel = null;
  const channelReady = new Promise((resolve) => {
    pc.addEventListener("datachannel", (event) => {
      channel = event.channel;
      resolve(event.channel);
    });
  });
  const pendingIce = [];
  pc.addEventListener("icecandidate", (event) => {
    if (event.candidate) {
      bus.publish({ t: "ice", to: offerMsg.from, candidate: event.candidate.toJSON() });
    }
  });
  bus._guestReady = async (message) => {
    if (message.t === "ice" && message.from === offerMsg.from && message.to === selfId) {
      if (!pc.remoteDescription) {
        pendingIce.push(message.candidate);
        return;
      }
      try {
        await pc.addIceCandidate(message.candidate);
      } catch {
        /* ignore */
      }
    }
  };
  bus._flushInbox?.();
  try {
    await pc.setRemoteDescription(offerMsg.sdp);
    for (const candidate of pendingIce) {
      try {
        await pc.addIceCandidate(candidate);
      } catch {
        /* ignore */
      }
    }
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    bus.publish({
      t: "answer",
      to: offerMsg.from,
      name: selfName,
      sdp: { type: pc.localDescription.type, sdp: pc.localDescription.sdp },
    });
    const dataChannel = await Promise.race([
      channelReady,
      new Promise((_, reject) => window.setTimeout(() => reject(new Error("No data channel")), CONNECT_MS)),
    ]);
    const net = await waitForChannel(pc, dataChannel, CONNECT_MS);
    bus.publish({ t: "rtc-live", to: offerMsg.from });
    return { role: "guest", opponentName: offerMsg.name || "Rival", net, pc };
  } catch (error) {
    closePeer(pc);
    bus._guestReady = null;
    throw error;
  }
}

async function connectViaRelay(bus, selfId, selfName, peer, asHost) {
  const linked = await new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error("Relay timeout")), RELAY_MS);
    let pulse = 0;
    function finish(message) {
      window.clearTimeout(timer);
      window.clearInterval(pulse);
      bus._linkSignal = null;
      resolve(message);
    }
    bus._linkSignal = (message) => {
      if (!message || message.from !== peer.id || message.to !== selfId) return;
      if (asHost && message.t === "relay-ok") finish(message);
      if (!asHost && message.t === "relay-open") {
        bus.publish({ t: "relay-ok", to: peer.id, name: selfName });
        finish(message);
      }
    };
    bus._flushInbox?.();
    if (asHost) {
      const announce = () => bus.publish({ t: "relay-open", to: peer.id, name: selfName });
      announce();
      pulse = window.setInterval(announce, 400);
    }
  });
  const net = wrapRelay(bus, selfId, peer.id);
  return {
    role: asHost ? "host" : "guest",
    opponentName: linked.name || peer.name || "Rival",
    net,
  };
}

async function connectFoundPeer(bus, selfId, selfName, peer, offerMsg, onStatus) {
  const asHost = !offerMsg;
  onStatus?.(`Found ${peer.name || "Rival"}. Connecting…`);
  let rtc = null;
  try {
    rtc = asHost
      ? await connectAsHost(bus, selfId, selfName, peer)
      : await connectAsGuest(bus, selfId, selfName, offerMsg);
    const live = await waitForPeerLive(bus, selfId, peer.id, LIVE_MS);
    if (live) {
      attachBusClose(rtc.net, bus);
      return { role: rtc.role, opponentName: rtc.opponentName, net: rtc.net };
    }
  } catch (error) {
    console.warn("Direct match connection failed, using online relay", error);
  }
  closePeer(rtc?.pc);
  bus._hostSignal = null;
  bus._hostReady = null;
  bus._guestReady = null;
  onStatus?.(`Found ${peer.name || "Rival"}. Linking match…`);
  return connectViaRelay(bus, selfId, selfName, peer, asHost);
}

export function cancelFindMatch() {
  if (activeSearch) activeSearch.cancelled = true;
}

export async function findMatch({ name, onStatus } = {}) {
  cancelFindMatch();
  const search = { cancelled: false };
  activeSearch = search;
  const selfId = uid();
  const selfName = name || "Player";
  const peers = new Map();
  const signalInbox = [];
  let pairing = false;
  let pairDeadline = 0;
  let bus = null;

  function deliverSignal(message) {
    if (!message || message.t === "hello") return;
    let delivered = false;
    if (bus?._hostSignal) {
      bus._hostSignal(message);
      delivered = true;
    }
    if (bus?._hostReady) {
      bus._hostReady(message);
      delivered = true;
    }
    if (bus?._guestReady) {
      bus._guestReady(message);
      delivered = true;
    }
    if (bus?._linkSignal) {
      bus._linkSignal(message);
      delivered = true;
    }
    if (bus?._liveSignal) {
      bus._liveSignal(message);
      delivered = true;
    }
    if (bus?._relay) {
      bus._relay(message);
      delivered = true;
    }
    if (!delivered) signalInbox.push(message);
  }

  function flushInbox() {
    const queued = signalInbox.splice(0, signalInbox.length);
    for (const message of queued) deliverSignal(message);
  }

  const finish = (result) => {
    if (bus && !result) bus.close();
    if (activeSearch === search) activeSearch = null;
    return result;
  };

  try {
    onStatus?.("Looking for another player online.");
    bus = createSignalBus(selfId, async (message) => {
      if (search.cancelled) return;
      if (pairing) {
        deliverSignal(message);
        flushInbox();
        return;
      }
      if (message.t === "hello") {
        peers.set(message.from, { id: message.from, name: message.name || "Rival", at: Date.now() });
        return;
      }
      if (message.t === "bye") {
        peers.delete(message.from);
        return;
      }
      if (
        message.t === "ice" ||
        message.t === "answer" ||
        message.t === "relay-ok" ||
        message.t === "relay" ||
        message.t === "rtc-live"
      ) {
        if (!message.to || message.to === selfId) signalInbox.push(message);
        return;
      }
      if (message.t === "offer" && message.to === selfId) {
        pairing = true;
        pairDeadline = Date.now() + CONNECT_MS * 2 + RELAY_MS + 8000;
        try {
          const guestPromise = connectFoundPeer(
            bus,
            selfId,
            selfName,
            { id: message.from, name: message.name || "Rival" },
            message,
            onStatus
          );
          flushInbox();
          search.result = await guestPromise;
        } catch (error) {
          console.warn("Guest match connection failed", error);
          pairing = false;
          pairDeadline = 0;
        }
        return;
      }
      if (message.t === "relay-open" && message.to === selfId) {
        pairing = true;
        pairDeadline = Date.now() + RELAY_MS + 4000;
        onStatus?.(`Found ${message.name || "Rival"}. Linking match…`);
        try {
          signalInbox.push(message);
          search.result = await connectViaRelay(
            bus,
            selfId,
            selfName,
            { id: message.from, name: message.name || "Rival" },
            false
          );
        } catch (error) {
          console.warn("Guest relay connection failed", error);
          pairing = false;
          pairDeadline = 0;
        }
      }
    });
    bus._hostSignal = null;
    bus._flushInbox = flushInbox;
    await bus.connect();

    const started = Date.now();
    let sawPeerAt = 0;
    while (!search.cancelled) {
      const now = Date.now();
      const waiting = [...peers.values()].filter((peer) => now - peer.at < 2500);
      if (waiting.length) sawPeerAt = now;
      if (!pairing && now - started >= SEARCH_MS && (!sawPeerAt || now - sawPeerAt > 4000)) break;
      if (!pairing && now - started >= SEARCH_MS + 10000) break;
      if (pairing && pairDeadline && now > pairDeadline && !search.result) break;
      bus.publish({ t: "hello", name: selfName });
      if (search.result) {
        return finish(search.result);
      }
      if (!pairing) {
        waiting.sort((a, b) => a.id.localeCompare(b.id));
        const partner = waiting[0];
        if (partner && selfId < partner.id) {
          pairing = true;
          pairDeadline = Date.now() + CONNECT_MS * 2 + RELAY_MS + 8000;
          try {
            const result = await connectFoundPeer(bus, selfId, selfName, partner, null, onStatus);
            return finish(result);
          } catch (error) {
            console.warn("Host match connection failed", error);
            pairing = false;
            pairDeadline = 0;
          }
        } else if (partner) {
          onStatus?.(`Found ${partner.name}. Connecting…`);
        }
      }
      await new Promise((resolve) => window.setTimeout(resolve, 400));
    }

    if (search.result) {
      return finish(search.result);
    }
    bus.publish({ t: "bye" });
    bus.close();
    return finish(null);
  } catch {
    bus?.close();
    return finish(null);
  }
}
