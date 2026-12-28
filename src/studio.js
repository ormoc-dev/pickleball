import { normalizeLook, sanitizeName, styles, swatches } from "./profile.js";

const sections = {
  face: { face: "Face shape", skin: "Skin tone" },
  hair: { hair: "Cut", hairColor: "Hair color" },
  kit: { top: "Shirt", color: "Shirt color", bottom: "Bottoms", trim: "Bottom color" },
};

export function createStudio(game, onFinish) {
  const studio = document.getElementById("studio");
  const form = document.getElementById("player-form");
  const heading = document.getElementById("studio-heading");
  const name = document.getElementById("name-input");
  const error = document.getElementById("name-error");
  const back = document.getElementById("studio-back");
  const next = document.getElementById("studio-next");
  const cancel = document.getElementById("studio-cancel");
  const preview = document.getElementById("turntable");
  const options = document.getElementById("style-options");
  const pages = form.querySelectorAll("section");
  const markers = form.querySelectorAll(".steps li");
  const tabs = form.querySelectorAll("[data-tab]");
  const players = form.querySelectorAll("[data-gender]");
  let look, original, step, tab, angle;

  function frame() {
    if (studio.hidden) return;
    const rect = preview.getBoundingClientRect();
    const portrait = step === 1 && tab !== "kit";
    game.preview({ x: rect.x, y: rect.y, width: rect.width, height: rect.height, portrait, angle });
  }
  new ResizeObserver(frame).observe(preview);

  function select(key, value) {
    look[key] = value;
    game.setLook(look);
    for (const button of options.querySelectorAll(`[data-key="${key}"]`)) {
      button.setAttribute("aria-pressed", Number(button.value) === value);
    }
  }

  function showTab(key) {
    tab = key;
    angle = 0;
    for (const button of tabs) button.setAttribute("aria-pressed", button.dataset.tab === key);
    options.replaceChildren();
    for (const [field, label] of Object.entries(sections[key])) {
      const row = document.createElement("fieldset");
      const legend = document.createElement("legend");
      legend.textContent = label;
      row.append(legend);
      styles[field].forEach((text, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.key = field;
        button.value = index;
        button.setAttribute("aria-pressed", index === look[field]);
        if (swatches[field]) {
          button.className = "swatch";
          button.style.setProperty("--sample", swatches[field][index]);
          button.setAttribute("aria-label", text);
          button.title = text;
        } else button.textContent = text;
        button.addEventListener("click", () => select(field, index));
        row.append(button);
      });
      options.append(row);
    }
    frame();
  }

  function updateChoice() {
    for (const button of players) button.setAttribute("aria-pressed", button.dataset.gender === look?.gender);
    next.disabled = !look;
  }

  function showStep(index) {
    step = index;
    angle = 0;
    pages.forEach((page, i) => {
      page.hidden = i !== step;
      if (i === step) markers[i].setAttribute("aria-current", "step");
      else markers[i].removeAttribute("aria-current");
    });
    heading.textContent = ["Choose your player", "Player style", "Name your player"][step];
    form.querySelector(".studio-scroll").scrollTop = 0;
    back.hidden = step === 0;
    name.disabled = step !== 2;
    next.textContent = step < 2 ? "Continue" : original ? "Save changes" : "Enter court";
    if (step === 1) showTab(tab);
    else frame();
    heading.focus({ preventScroll: true });
  }

  for (const button of players) {
    button.addEventListener("click", () => {
      const gender = button.dataset.gender;
      if (gender !== look?.gender) {
        look = normalizeLook({ ...look, gender, hair: original ? look.hair : undefined });
        game.setLook(look);
      }
      angle = 0;
      frame();
      updateChoice();
    });
  }
  for (const button of tabs) button.addEventListener("click", () => showTab(button.dataset.tab));
  back.addEventListener("click", () => showStep(step - 1));
  cancel.addEventListener("click", () => {
    game.setLook(original);
    onFinish();
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!look) return;
    if (step < 2) return showStep(step + 1);
    const value = sanitizeName(name.value);
    if (!value) {
      error.hidden = false;
      name.focus();
      return;
    }
    onFinish({ name: value, look });
  });

  let drag;
  preview.addEventListener("pointerdown", (event) => {
    if (event.target !== preview) return;
    preview.setPointerCapture(event.pointerId);
    drag = { x: event.clientX, angle };
  });
  preview.addEventListener("pointermove", (event) => {
    if (!drag || !preview.hasPointerCapture(event.pointerId)) return;
    angle = drag.angle + (event.clientX - drag.x) * 0.014;
    frame();
  });
  preview.addEventListener("lostpointercapture", () => { drag = null; });
  for (const [direction, delta] of [["left", -1], ["reset", 0], ["right", 1]]) {
    document.getElementById(`turn-${direction}`).addEventListener("click", () => {
      angle = delta ? angle + delta * Math.PI / 4 : 0;
      frame();
    });
  }

  return {
    open(saved, currentName) {
      original = saved;
      look = saved && { ...saved };
      tab = saved ? "kit" : "face";
      studio.hidden = false;
      cancel.hidden = !saved;
      error.hidden = true;
      name.value = currentName;
      updateChoice();
      showStep(saved ? 1 : 0);
    },
    close() {
      studio.hidden = true;
      game.preview(null);
    },
  };
}
