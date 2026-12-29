import { controlBox, gamePointFromEvent } from "./viewport.js";

const LAYOUT_KEY = "pickleCourt.touchLayout";

const CONTROLS = [
  { id: "joystick", size: 118 },
  { id: "hit-btn", size: 88 },
  { id: "jump-btn", size: 72 },
  { id: "smash-btn", size: 72 },
  { id: "dink-btn", size: 64 },
  { id: "lob-btn", size: 64 },
];

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function viewSize() {
  const vv = window.visualViewport;
  const cssWidth = Number.parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue("--app-width")
  );
  const cssHeight = Number.parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue("--app-height")
  );
  return {
    width: Math.max(1, Math.round(cssWidth || (vv && vv.width) || window.innerWidth)),
    height: Math.max(1, Math.round(cssHeight || (vv && vv.height) || window.innerHeight)),
  };
}

function orientationKey(width = viewSize().width, height = viewSize().height) {
  return width >= height ? "landscape" : "portrait";
}

function controlBase(id) {
  return CONTROLS.find((item) => item.id === id)?.size || 72;
}

function defaultPixels(sizeScale = 1) {
  const { width, height } = viewSize();
  const padX = width >= height ? 18 : 22;
  const padY = width >= height ? 16 : 22;
  const joy = Math.round(controlBase("joystick") * sizeScale);
  const hit = Math.round(controlBase("hit-btn") * sizeScale);
  const skill = Math.round(controlBase("jump-btn") * sizeScale);
  const extra = Math.round(controlBase("dink-btn") * sizeScale);
  return {
    joystick: { left: padX, top: height - padY - joy },
    "hit-btn": { left: width - padX - hit, top: height - padY - hit },
    "jump-btn": { left: width - padX - hit - 14 - skill, top: height - padY - skill },
    "smash-btn": { left: width - padX - skill, top: height - padY - hit - 14 - skill },
    "dink-btn": { left: width - padX - hit - 14 - skill - 14 - extra, top: height - padY - extra },
    "lob-btn": { left: width - padX - skill - 14 - extra, top: height - padY - hit - 14 - extra },
  };
}

function toNorm(id, left, top, sizeScale) {
  const { width, height } = viewSize();
  const size = Math.round(controlBase(id) * sizeScale);
  const spanX = Math.max(1, width - size);
  const spanY = Math.max(1, height - size);
  return {
    x: clamp(left / spanX, 0, 1),
    y: clamp(top / spanY, 0, 1),
  };
}

function fromNorm(id, point, sizeScale) {
  const { width, height } = viewSize();
  const size = Math.round(controlBase(id) * sizeScale);
  const spanX = Math.max(1, width - size);
  const spanY = Math.max(1, height - size);
  return {
    left: clamp(Math.round((point?.x ?? 0) * spanX), 8, width - size - 8),
    top: clamp(Math.round((point?.y ?? 0) * spanY), 8, height - size - 8),
  };
}

function defaultNorms(sizeScale = 1) {
  const pixels = defaultPixels(sizeScale);
  const norms = {};
  for (const item of CONTROLS) {
    norms[item.id] = toNorm(item.id, pixels[item.id].left, pixels[item.id].top, sizeScale);
  }
  return norms;
}

function emptyStore() {
  return {
    size: 1,
    opacity: 0.94,
    customized: { portrait: false, landscape: false },
    portrait: defaultNorms(1),
    landscape: defaultNorms(1),
  };
}

function migrateLegacy(parsed) {
  const store = emptyStore();
  store.size = clamp(Number(parsed.size) || 1, 0.75, 1.4);
  store.opacity = clamp(Number(parsed.opacity) || 0.94, 0.4, 1);
  const key = orientationKey();
  const norms = {};
  let hasPixels = false;
  for (const item of CONTROLS) {
    const saved = parsed[item.id];
    if (saved && Number.isFinite(saved.left) && Number.isFinite(saved.top)) {
      hasPixels = true;
      norms[item.id] = toNorm(item.id, saved.left, saved.top, store.size);
    } else if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
      norms[item.id] = { x: clamp(saved.x, 0, 1), y: clamp(saved.y, 0, 1) };
    } else {
      norms[item.id] = defaultNorms(store.size)[item.id];
    }
  }
  store[key] = norms;
  store.customized[key] = hasPixels;
  return store;
}

function readStore() {
  try {
    const raw = localStorage.getItem(LAYOUT_KEY);
    if (!raw) return emptyStore();
    const parsed = JSON.parse(raw);
    if (parsed && parsed.portrait && parsed.landscape) {
      const store = emptyStore();
      store.size = clamp(Number(parsed.size) || 1, 0.75, 1.4);
      store.opacity = clamp(Number(parsed.opacity) || 0.94, 0.4, 1);
      store.customized = {
        portrait: Boolean(parsed.customized?.portrait),
        landscape: Boolean(parsed.customized?.landscape),
      };
      for (const key of ["portrait", "landscape"]) {
        const source = parsed[key] || {};
        for (const item of CONTROLS) {
          const point = source[item.id];
          if (point && Number.isFinite(point.x) && Number.isFinite(point.y)) {
            store[key][item.id] = { x: clamp(point.x, 0, 1), y: clamp(point.y, 0, 1) };
          }
        }
      }
      return store;
    }
    return migrateLegacy(parsed || {});
  } catch {
    return emptyStore();
  }
}

function writeStore(store) {
  try {
    localStorage.setItem(LAYOUT_KEY, JSON.stringify(store));
  } catch {
    /* Private mode can block storage. */
  }
}

export function createTouchLayout({
  joystick,
  hitBtn,
  jumpBtn,
  smashBtn,
  dinkBtn,
  lobBtn,
  sizeInput,
  opacityInput,
  onEditChange,
}) {
  const nodes = {
    joystick,
    "hit-btn": hitBtn,
    "jump-btn": jumpBtn,
    "smash-btn": smashBtn,
    "dink-btn": dinkBtn,
    "lob-btn": lobBtn,
  };
  let store = readStore();
  let editing = false;
  let drag = null;
  let activeKey = orientationKey();

  function controlSize(id) {
    return Math.round(controlBase(id) * store.size);
  }

  function currentNorms() {
    if (!store.customized[activeKey]) store[activeKey] = defaultNorms(store.size);
    return store[activeKey];
  }

  function apply() {
    activeKey = orientationKey();
    const norms = currentNorms();
    for (const item of CONTROLS) {
      const node = nodes[item.id];
      if (!node) continue;
      const size = controlSize(item.id);
      const point = fromNorm(item.id, norms[item.id], store.size);
      node.style.left = `${point.left}px`;
      node.style.top = `${point.top}px`;
      node.style.right = "auto";
      node.style.bottom = "auto";
      node.style.width = `${size}px`;
      node.style.height = `${size}px`;
      node.style.opacity = String(store.opacity);
    }
    if (sizeInput) sizeInput.value = String(Math.round(store.size * 100));
    if (opacityInput) opacityInput.value = String(Math.round(store.opacity * 100));
  }

  function save() {
    writeStore(store);
  }

  function setEditing(next) {
    editing = Boolean(next);
    document.body.classList.toggle("controls-editing", editing);
    if (onEditChange) onEditChange(editing);
  }

  function onPointerDown(event) {
    if (!editing) return;
    const node = event.currentTarget;
    const id = node.id;
    event.preventDefault();
    event.stopPropagation();
    const point = gamePointFromEvent(event);
    const box = controlBox(node);
    drag = {
      id,
      pointerId: event.pointerId,
      dx: point.x - box.left,
      dy: point.y - box.top,
    };
    try {
      node.setPointerCapture(event.pointerId);
    } catch {
      /* Drag still works while the pointer stays over the control. */
    }
  }

  function onPointerMove(event) {
    if (!editing || !drag || event.pointerId !== drag.pointerId) return;
    event.preventDefault();
    const size = controlSize(drag.id);
    const { width, height } = viewSize();
    const point = gamePointFromEvent(event);
    const left = clamp(point.x - drag.dx, 8, width - size - 8);
    const top = clamp(point.y - drag.dy, 8, height - size - 8);
    store.customized[activeKey] = true;
    store[activeKey][drag.id] = toNorm(drag.id, left, top, store.size);
    apply();
  }

  function onPointerUp(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    drag = null;
    save();
  }

  for (const item of CONTROLS) {
    const node = nodes[item.id];
    if (!node) continue;
    node.addEventListener("pointerdown", onPointerDown);
    node.addEventListener("pointermove", onPointerMove);
    node.addEventListener("pointerup", onPointerUp);
    node.addEventListener("pointercancel", onPointerUp);
  }

  if (sizeInput) {
    sizeInput.addEventListener("input", () => {
      store.size = clamp(Number(sizeInput.value) / 100, 0.75, 1.4);
      if (!store.customized.portrait) store.portrait = defaultNorms(store.size);
      if (!store.customized.landscape) store.landscape = defaultNorms(store.size);
      apply();
      save();
    });
  }

  if (opacityInput) {
    opacityInput.addEventListener("input", () => {
      store.opacity = clamp(Number(opacityInput.value) / 100, 0.4, 1);
      apply();
      save();
    });
  }

  window.addEventListener("resize", () => {
    apply();
  });

  apply();

  return {
    apply,
    save,
    isEditing() {
      return editing;
    },
    startEditing() {
      setEditing(true);
    },
    stopEditing() {
      setEditing(false);
      save();
    },
    reset() {
      store = emptyStore();
      apply();
      save();
    },
  };
}
