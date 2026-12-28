const ICE_SERVERS = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
];

export function createPeerConnection() {
  return new RTCPeerConnection({ iceServers: ICE_SERVERS });
}

export function wrapChannel(pc, channel) {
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

  return {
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
  };
}

export function waitForChannel(pc, channel, timeoutMs) {
  if (channel.readyState === "open") return Promise.resolve(wrapChannel(pc, channel));
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error("Timed out waiting for the match connection"));
    }, timeoutMs);
    function onOpen() {
      cleanup();
      resolve(wrapChannel(pc, channel));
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
