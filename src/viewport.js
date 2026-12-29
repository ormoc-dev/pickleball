export function physicalSize() {
  const vv = window.visualViewport;
  return {
    width: Math.max(
      1,
      Math.round((vv && vv.width) || window.innerWidth || document.documentElement.clientWidth)
    ),
    height: Math.max(
      1,
      Math.round((vv && vv.height) || window.innerHeight || document.documentElement.clientHeight)
    ),
  };
}

export function isForcedLandscape() {
  return document.body.classList.contains("force-landscape");
}

export function toGamePoint(clientX, clientY) {
  if (!isForcedLandscape()) return { x: clientX, y: clientY };
  const { width } = physicalSize();
  return { x: clientY, y: width - clientX };
}

export function toGameDelta(dx, dy) {
  if (!isForcedLandscape()) return { x: dx, y: dy };
  return { x: dy, y: -dx };
}

export function gamePointFromEvent(event) {
  return toGamePoint(event.clientX, event.clientY);
}

export function controlBox(node) {
  if (isForcedLandscape()) {
    return {
      left: node.offsetLeft,
      top: node.offsetTop,
      width: node.offsetWidth,
      height: node.offsetHeight,
    };
  }
  const rect = node.getBoundingClientRect();
  return {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
  };
}
