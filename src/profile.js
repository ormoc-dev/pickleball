const NAME_KEY = "pickleCourt.characterName";
const MAX_NAME = 16;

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
