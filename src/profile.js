const NAME_KEY = "pickleCourt.characterName";
const LOOK_KEY = "pickleCourt.appearance";
const MAX_NAME = 16;

export const styles = {
  face: ["Oval", "Angular", "Round"],
  skin: ["Light", "Sand", "Tan", "Brown", "Deep"],
  hair: ["Crop", "Waves", "Ponytail", "Bun"],
  hairColor: ["Black", "Chestnut", "Honey", "Silver"],
  top: ["Crew", "Polo", "Tank"],
  bottom: ["Shorts", "Skort", "Leggings"],
  color: ["Lagoon", "Clay", "Midnight", "Orchid", "Lime", "White"],
  trim: ["Navy", "White", "Pine", "Clay", "Black"],
};

export const swatches = {
  skin: ["#ffdbbb", "#eab78b", "#cb8657", "#945435", "#593324"],
  hairColor: ["#241d21", "#72391f", "#dbac61", "#c6c4bc"],
  color: ["#078d86", "#ed5935", "#243e88", "#9052ba", "#cedf32", "#faf9ef"],
  trim: ["#192940", "#faf9ef", "#10594b", "#c54d36", "#242427"],
};

export function normalizeLook(raw) {
  const gender = raw?.gender === "female" ? "female" : "male";
  const look = { gender };
  for (const [key, options] of Object.entries(styles)) {
    const index = raw?.[key];
    const fallback = key === "hair" && gender === "female" ? 2 : key === "skin" ? 1 : 0;
    look[key] = Number.isInteger(index) && index >= 0 && index < options.length ? index : fallback;
  }
  return look;
}

export function athleteOutfit(look) {
  return {
    ...look,
    jersey: parseInt(swatches.color[look.color].slice(1), 16),
    shorts: parseInt(swatches.trim[look.trim].slice(1), 16),
    accent: look.color >= 4 ? 0x10594b : 0xe3fa62,
  };
}

export function loadLook() {
  try {
    const raw = JSON.parse(localStorage.getItem(LOOK_KEY));
    if (raw?.gender === "male" || raw?.gender === "female") return normalizeLook(raw);
  } catch {
    // A missing or damaged profile goes through the player picker.
  }
  return null;
}

export function saveLook(look) {
  const clean = normalizeLook(look);
  try {
    localStorage.setItem(LOOK_KEY, JSON.stringify(clean));
  } catch {
    // The current session still works without persistent storage.
  }
  return clean;
}

export function sanitizeName(value) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_NAME);
}

export function loadCharacterName() {
  try {
    return sanitizeName(localStorage.getItem(NAME_KEY) || "");
  } catch {
    return "";
  }
}

export function saveCharacterName(value) {
  const name = sanitizeName(value);
  if (!name) return "";
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {
    /* Private mode can block storage; the session still keeps the name in memory. */
  }
  return name;
}

export function nameInitials(name) {
  const parts = sanitizeName(name).split(" ").filter(Boolean);
  if (!parts.length) return "PC";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export { MAX_NAME };
