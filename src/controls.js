import { controlBox, gamePointFromEvent, toGameDelta } from "./viewport.js";

const LOOK_SENSITIVITY = 0.0022;
const TOUCH_LOOK_SENSITIVITY = 0.005;

function isPhoneLike() {
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const fine = window.matchMedia("(pointer: fine)").matches;
  const hover = window.matchMedia("(hover: hover)").matches;
  const narrow = window.matchMedia("(max-width: 900px)").matches;
  const narrowTouch = narrow && navigator.maxTouchPoints > 0;
  return (coarse && !hover) || (coarse && !fine) || narrowTouch || (narrow && coarse);
}

export function createControls({ canvas, joystick, knob, lookPad, hitBtn, jumpBtn, smashBtn, dinkBtn, lobBtn }) {
  const keys = new Set();
  const move = { x: 0, z: 0 };
  let lookYaw = 0;
  let lookPitch = 0;
  let pointerLocked = false;
  let mouseLooking = false;
  let swingQueued = false;
  let jumpQueued = false;
  let smashQueued = false;
  let dinkQueued = false;
  let lobQueued = false;
  let viewCycleQueued = false;
  let joystickPointer = null;
  let lookPointer = null;
  let lastLookX = 0;
  let lastLookY = 0;
  const isTouch = isPhoneLike();

  function isTypingTarget(target) {
    if (!target) return false;
    const tag = target.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || target.isContentEditable;
  }

  function onKeyDown(event) {
    if (!document.body.classList.contains("is-playing") || isTypingTarget(event.target)) return;
    if (event.target.closest?.(".overlay, .edit-bar")) return;
    keys.add(event.code);
    if (event.code === "Space") {
      event.preventDefault();
      if (!event.repeat) jumpQueued = true;
    }
    if (event.code === "KeyE") {
      event.preventDefault();
      if (!event.repeat) smashQueued = true;
    }
    if (event.code === "KeyQ") {
      event.preventDefault();
      if (!event.repeat) dinkQueued = true;
    }
    if (event.code === "KeyR") {
      event.preventDefault();
      if (!event.repeat) lobQueued = true;
    }
    if (event.code === "KeyV") {
      event.preventDefault();
      if (!event.repeat) viewCycleQueued = true;
    }
    if (
      event.code === "KeyW" ||
      event.code === "KeyA" ||
      event.code === "KeyS" ||
      event.code === "KeyD" ||
      event.code.startsWith("Arrow")
    ) {
      event.preventDefault();
    }
  }

  function onKeyUp(event) {
    keys.delete(event.code);
  }

  function applyLook(dx, dy, sensitivity) {
    lookYaw -= dx * sensitivity;
    lookPitch -= dy * sensitivity;
  }

  function onMouseMove(event) {
    if (pointerLocked) {
      applyLook(event.movementX, event.movementY, LOOK_SENSITIVITY);
      return;
    }
    if (!mouseLooking) return;
    applyLook(event.movementX, event.movementY, LOOK_SENSITIVITY);
  }

  function onPointerLockChange() {
    pointerLocked = document.pointerLockElement === canvas;
    if (!pointerLocked) mouseLooking = false;
  }

  function onCanvasPointerDown(event) {
    if (!document.body.classList.contains("is-playing")) return;
    if (event.pointerType === "touch" || isTouch) {
      lookPointer = event.pointerId;
      lastLookX = event.clientX;
      lastLookY = event.clientY;
      try {
        canvas.setPointerCapture?.(event.pointerId);
      } catch {
        /* Some browsers reject capture for synthetic or already-released pointers. */
      }
      return;
    }
    if (event.button === 2) {
      event.preventDefault();
      swingQueued = true;
      return;
    }
    if (event.button !== 0) return;
    mouseLooking = true;
    try {
      canvas.setPointerCapture?.(event.pointerId);
    } catch {
      /* Drag-to-look still works without capture. */
    }
    requestLook();
  }

  function onCanvasPointerMove(event) {
    if (!(event.pointerType === "touch" || isTouch)) return;
    if (event.pointerId !== lookPointer) return;
    const delta = toGameDelta(event.clientX - lastLookX, event.clientY - lastLookY);
    applyLook(delta.x, delta.y, TOUCH_LOOK_SENSITIVITY);
    lastLookX = event.clientX;
    lastLookY = event.clientY;
  }

  function onCanvasPointerUp(event) {
    if (event.pointerId === lookPointer) lookPointer = null;
    if (event.button === 0 && !pointerLocked) mouseLooking = false;
  }

  function onContextMenu(event) {
    event.preventDefault();
  }

  function setKnob(dx, dy) {
    const max = 36;
    const len = Math.hypot(dx, dy) || 1;
    const clamped = Math.min(len, max);
    const nx = (dx / len) * clamped;
    const ny = (dy / len) * clamped;
    knob.style.transform = `translate(${nx}px, ${ny}px)`;
    move.x = nx / max;
    move.z = ny / max;
  }

  function resetJoystick() {
    joystickPointer = null;
    knob.style.transform = "translate(0, 0)";
    move.x = 0;
    move.z = 0;
  }

  function onJoystickDown(event) {
    if (document.body.classList.contains("controls-editing")) return;
    joystickPointer = event.pointerId;
    try {
      joystick.setPointerCapture(event.pointerId);
    } catch {
      /* Movement still updates from pointer events on the stick. */
    }
    const point = gamePointFromEvent(event);
    const box = controlBox(joystick);
    setKnob(point.x - (box.left + box.width / 2), point.y - (box.top + box.height / 2));
  }

  function onJoystickMove(event) {
    if (event.pointerId !== joystickPointer) return;
    const point = gamePointFromEvent(event);
    const box = controlBox(joystick);
    setKnob(point.x - (box.left + box.width / 2), point.y - (box.top + box.height / 2));
  }

  function onJoystickUp(event) {
    if (event.pointerId !== joystickPointer) return;
    resetJoystick();
  }

  function onLookDown(event) {
    lookPointer = event.pointerId;
    try {
      lookPad.setPointerCapture(event.pointerId);
    } catch {
      /* Look still updates while the pointer stays down. */
    }
    lastLookX = event.clientX;
    lastLookY = event.clientY;
  }

  function onLookMove(event) {
    if (event.pointerId !== lookPointer) return;
    const delta = toGameDelta(event.clientX - lastLookX, event.clientY - lastLookY);
    applyLook(delta.x, delta.y, TOUCH_LOOK_SENSITIVITY);
    lastLookX = event.clientX;
    lastLookY = event.clientY;
  }

  function onLookUp(event) {
    if (event.pointerId !== lookPointer) return;
    lookPointer = null;
  }

  function isEditingControls() {
    return document.body.classList.contains("controls-editing");
  }

  function onHit(event) {
    event.preventDefault();
    if (isEditingControls()) return;
    swingQueued = true;
  }

  function onJump(event) {
    event.preventDefault();
    if (isEditingControls()) return;
    jumpQueued = true;
  }

  function onSmash(event) {
    event.preventDefault();
    if (isEditingControls()) return;
    smashQueued = true;
  }

  function onDink(event) {
    event.preventDefault();
    if (isEditingControls()) return;
    dinkQueued = true;
  }

  function onLob(event) {
    event.preventDefault();
    if (isEditingControls()) return;
    lobQueued = true;
  }

  function requestLook() {
    if (isTouch || !canvas.requestPointerLock) return;
    const result = canvas.requestPointerLock();
    if (result && typeof result.catch === "function") {
      result.catch(() => {
        /* Embedded browsers often block pointer lock; drag-to-look still works. */
      });
    }
  }

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("mousemove", onMouseMove);
  document.addEventListener("pointerlockchange", onPointerLockChange);
  canvas.addEventListener("pointerdown", onCanvasPointerDown);
  canvas.addEventListener("pointermove", onCanvasPointerMove);
  canvas.addEventListener("contextmenu", onContextMenu);
  window.addEventListener("pointerup", onCanvasPointerUp);
  window.addEventListener("blur", () => {
    keys.clear();
    mouseLooking = false;
  });

  joystick.addEventListener("pointerdown", onJoystickDown);
  joystick.addEventListener("pointermove", onJoystickMove);
  joystick.addEventListener("pointerup", onJoystickUp);
  joystick.addEventListener("pointercancel", onJoystickUp);

  lookPad.addEventListener("pointerdown", onLookDown);
  lookPad.addEventListener("pointermove", onLookMove);
  lookPad.addEventListener("pointerup", onLookUp);
  lookPad.addEventListener("pointercancel", onLookUp);

  hitBtn.addEventListener("pointerdown", onHit);
  jumpBtn.addEventListener("pointerdown", onJump);
  smashBtn.addEventListener("pointerdown", onSmash);
  if (dinkBtn) dinkBtn.addEventListener("pointerdown", onDink);
  if (lobBtn) lobBtn.addEventListener("pointerdown", onLob);

  return {
    isTouch,
    requestLook,
    releaseLook() {
      mouseLooking = false;
      if (document.pointerLockElement) document.exitPointerLock();
    },
    getMove() {
      let x = move.x;
      let z = move.z;
      if (keys.has("KeyA") || keys.has("ArrowLeft")) x -= 1;
      if (keys.has("KeyD") || keys.has("ArrowRight")) x += 1;
      if (keys.has("KeyW") || keys.has("ArrowUp")) z -= 1;
      if (keys.has("KeyS") || keys.has("ArrowDown")) z += 1;
      const len = Math.hypot(x, z);
      if (len > 1) {
        x /= len;
        z /= len;
      }
      return { x, z };
    },
    consumeLook() {
      const delta = { yaw: lookYaw, pitch: lookPitch };
      lookYaw = 0;
      lookPitch = 0;
      return delta;
    },
    consumeSwing() {
      const swung = swingQueued;
      swingQueued = false;
      return swung;
    },
    consumeJump() {
      const jumped = jumpQueued;
      jumpQueued = false;
      return jumped;
    },
    consumeSmash() {
      const smashed = smashQueued;
      smashQueued = false;
      return smashed;
    },
    consumeDink() {
      const dinked = dinkQueued;
      dinkQueued = false;
      return dinked;
    },
    consumeLob() {
      const lobbed = lobQueued;
      lobQueued = false;
      return lobbed;
    },
    consumeViewCycle() {
      const cycle = viewCycleQueued;
      viewCycleQueued = false;
      return cycle;
    },
    queueSwing() {
      swingQueued = true;
    },
    queueJump() {
      jumpQueued = true;
    },
    queueSmash() {
      smashQueued = true;
    },
    queueDink() {
      dinkQueued = true;
    },
    queueLob() {
      lobQueued = true;
    },
    dispose() {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("pointerlockchange", onPointerLockChange);
    },
  };
}
