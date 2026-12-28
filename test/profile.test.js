import { test } from "node:test";
import assert from "node:assert/strict";
import { athleteOutfit, loadCharacterName, loadLook, normalizeLook, saveLook } from "../src/profile.js";

test("a legacy nickname survives the required first trip through the studio", () => {
  const data = new Map([["pickleCourt.characterName", "Sam"]]);
  globalThis.localStorage = {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  };
  try {
    assert.equal(loadLook(), null);
    assert.equal(loadCharacterName(), "Sam");
    const look = normalizeLook({ gender: "female", face: 2, hair: 0, top: 1, bottom: 1, color: 4, trim: 3 });
    saveLook(look);
    assert.deepEqual(loadLook(), look);
    assert.equal(loadCharacterName(), "Sam");
    data.set("pickleCourt.appearance", "{");
    assert.equal(loadLook(), null);
  } finally {
    delete globalThis.localStorage;
  }
});

test("online appearance values can select only supported model options", () => {
  const clean = normalizeLook({ gender: "female", face: -1, hair: 24, top: "2", color: 6, trim: 1.5, extra: true });
  assert.deepEqual(clean, normalizeLook({ gender: "female" }));
  assert.equal(clean.hair, 2);
  for (const gender of ["male", "female"]) {
    const outfit = athleteOutfit(normalizeLook({ gender, top: 2, bottom: 2, hair: 3 }));
    assert.equal(outfit.top, 2);
    assert.equal(outfit.bottom, 2);
    assert.ok(Number.isInteger(outfit.jersey) && Number.isInteger(outfit.shorts));
  }
});
