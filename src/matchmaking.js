import { createPeerConnection, waitForChannel } from "./netplay.js";

const QUEUE_TOPIC = "picklecourt/gamedev/v1";
const SEARCH_MS = 8000;
const CONNECT_MS = 6000;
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
  return { role: "host", opponentName: peer.name, net };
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
  return { role: "guest", opponentName: offerMsg.name || "Rival", net };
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
    if (bus?._hostSignal) bus._hostSignal(message);
    if (bus?._hostReady) bus._hostReady(message);
    if (bus?._guestReady) bus._guestReady(message);
    if (!bus?._hostSignal && !bus?._guestReady) signalInbox.push(message);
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
      if (search.cancelled || pairing) {
        deliverSignal(message);
        flushInbox();
        return;
      }
      if (message.t === "hello") {
        peers.set(message.from, { id: message.from, name: message.name || "Rival", at: Date.now() });
      }
      if (message.t === "bye") peers.delete(message.from);
      if (message.t === "offer" && message.to === selfId) {
        pairing = true;
        pairDeadline = Date.now() + CONNECT_MS * 2;
        onStatus?.(`Found ${message.name || "Rival"}. Connecting…`);
        try {
          const guestPromise = connectAsGuest(bus, selfId, selfName, message);
          flushInbox();
          const result = await guestPromise;
          search.result = result;
        } catch (error) {
          console.warn("Guest match connection failed", error);
          pairing = false;
        }
      }
    });
    bus._hostSignal = null;
    bus._flushInbox = flushInbox;
    await bus.connect();

    const started = Date.now();
    while (!search.cancelled) {
      const now = Date.now();
      if (!pairing && now - started >= SEARCH_MS) break;
      if (pairing && pairDeadline && now > pairDeadline && !search.result) break;
      bus.publish({ t: "hello", name: selfName });
      if (search.result) {
        bus.publish({ t: "bye" });
        return finish(search.result);
      }
      if (!pairing) {
        const waiting = [...peers.values()].filter((peer) => now - peer.at < 2500);
        waiting.sort((a, b) => a.id.localeCompare(b.id));
        const partner = waiting[0];
        if (partner && selfId < partner.id) {
          pairing = true;
          pairDeadline = Date.now() + CONNECT_MS * 2;
          onStatus?.(`Found ${partner.name}. Connecting…`);
          try {
            const result = await connectAsHost(bus, selfId, selfName, partner);
            bus.publish({ t: "bye" });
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
      bus.publish({ t: "bye" });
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
