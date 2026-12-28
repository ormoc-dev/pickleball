const ICE_SERVERS = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
  {
    urls: [
      "turn:openrelay.metered.ca:80",
      "turn:openrelay.metered.ca:443",
      "turn:openrelay.metered.ca:443?transport=tcp",
    ],
    username: "openrelayproject",
    credential: "openrelayproject",
  },
];

export function createPeerConnection() {
  return new RTCPeerConnection({ iceServers: ICE_SERVERS });
}

function bindNetClose(net, extraClose) {
  const originalClose = net.close.bind(net);
  net.close = () => {
    originalClose();
    extraClose?.();
  };
  return net;
}

export function wrapChannel(pc, channel, extraClose) {
  let messageHandler = null;
  let closeHandler = null;
  let closed = false;
  const pending = [];

  function emitClose() {
    if (closed) return;
    closed = true;
    if (closeHandler) closeHandler();
  }

  channel.addEventListener("message", (event) => {
    let data = event.data;
    try {
      data = JSON.parse(event.data);
    } catch {
      return;
    }
    if (messageHandler) messageHandler(data);
    else pending.push(data);
  });
  channel.addEventListener("close", emitClose);
  channel.addEventListener("error", emitClose);
  pc.addEventListener("connectionstatechange", () => {
    if (pc.connectionState === "failed" || pc.connectionState === "closed") {
      emitClose();
    }
  });

  return bindNetClose(
    {
      send(payload) {
        if (closed || channel.readyState !== "open") return;
        channel.send(JSON.stringify(payload));
      },
      onMessage(handler) {
        messageHandler = handler;
        while (pending.length) handler(pending.shift());
      },
      onClose(handler) {
        closeHandler = handler;
      },
      close() {
        try {
          if (channel.readyState === "open") channel.send(JSON.stringify({ t: "bye" }));
        } catch {
          /* channel may already be closing */
        }
        try {
          channel.close();
        } catch {
          /* ignore */
        }
        try {
          pc.close();
        } catch {
          /* ignore */
        }
        emitClose();
      },
      get open() {
        return channel.readyState === "open";
      },
    },
    extraClose
  );
}

export function wrapRelay(bus, selfId, peerId) {
  let messageHandler = null;
  let closeHandler = null;
  let closed = false;
  let lastHeard = Date.now();
  const pending = [];

  function emitClose() {
    if (closed) return;
    closed = true;
    window.clearInterval(heartbeat);
    if (closeHandler) closeHandler();
  }

  bus._relay = (message) => {
    if (!message || message.from !== peerId) return;
    lastHeard = Date.now();
    if (message.t === "relay" && message.to === selfId) {
      const data = message.payload;
      if (!data || typeof data !== "object") return;
      if (messageHandler) messageHandler(data);
      else pending.push(data);
      return;
    }
    if (message.t === "relay-bye" && message.to === selfId) emitClose();
  };

  const heartbeat = window.setInterval(() => {
    if (closed) return;
    bus.publish({ t: "relay", to: peerId, payload: { t: "ping" } });
    if (Date.now() - lastHeard > 14000) emitClose();
  }, 2000);

  bus.publish({ t: "relay", to: peerId, payload: { t: "ping" } });

  return {
    send(payload) {
      if (closed) return;
      bus.publish({ t: "relay", to: peerId, payload });
    },
    onMessage(handler) {
      messageHandler = handler;
      while (pending.length) handler(pending.shift());
    },
    onClose(handler) {
      closeHandler = handler;
    },
    close() {
      try {
        bus.publish({ t: "relay-bye", to: peerId });
      } catch {
        /* ignore */
      }
      emitClose();
      try {
        bus.close();
      } catch {
        /* ignore */
      }
    },
    get open() {
      return !closed;
    },
  };
}

export function waitForChannel(pc, channel, timeoutMs, extraClose) {
  if (channel.readyState === "open") return Promise.resolve(wrapChannel(pc, channel, extraClose));
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error("Timed out waiting for the match connection"));
    }, timeoutMs);
    function onOpen() {
      cleanup();
      resolve(wrapChannel(pc, channel, extraClose));
    }
    function onFail() {
      cleanup();
      reject(new Error("Match connection failed"));
    }
    function cleanup() {
      window.clearTimeout(timer);
      channel.removeEventListener("open", onOpen);
      pc.removeEventListener("connectionstatechange", onState);
    }
    function onState() {
      if (pc.connectionState === "failed" || pc.connectionState === "closed") onFail();
    }
    channel.addEventListener("open", onOpen);
    pc.addEventListener("connectionstatechange", onState);
  });
}
