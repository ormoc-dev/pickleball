import test from "node:test";
import assert from "node:assert/strict";
import { moveAthlete, PLAYER_SPEED, resetMovement, trackPlay } from "../src/movement.js";

function athlete(z = 5) {
  const actor = { x: 0, y: 0, z, facing: z > 0 ? Math.PI : 0 };
  resetMovement(actor);
  return actor;
}

const move = (actor, x, z, dt, limit = () => {}) => moveAthlete(actor, x, z, PLAYER_SPEED, dt, limit);

test("acceleration, braking and distance are consistent at different frame rates", () => {
  const distances = [30, 60, 120].map(fps => {
    const a = athlete();
    move(a, 1, 0, 1 / fps);
    assert.ok(a.vx > 0 && a.vx < PLAYER_SPEED);
    for (let i = 1; i < fps; i++) move(a, 1, 0, 1 / fps);
    assert.equal(a.vx, PLAYER_SPEED);
    const release = a.x;
    for (let i = 0; i < fps / 2; i++) move(a, 0, 0, 1 / fps);
    assert.ok(a.x > release && a.x - release < 0.4);
    assert.equal(a.vx, 0);
    return a.x;
  });
  assert.ok(Math.max(...distances) - Math.min(...distances) < 1e-6);
});

test("both athletes shuffle and retreat facing the court, with mirrored footwork", () => {
  const near = athlete(), far = athlete(-5);
  for (let i = 0; i < 60; i++) {
    for (const a of [near, far]) {
      const sign = Math.sign(a.z);
      move(a, sign, i < 30 ? 0 : sign, 1 / 60);
      trackPlay(a, { x: -sign, z: -sign * 4 }, true, 1 / 60);
      assert.ok(Math.cos(a.facing) * sign < -0.55);
      assert.ok(Math.hypot(a.vx, a.vz) <= PLAYER_SPEED + 1e-6);
    }
    assert.equal(near.walkTime, far.walkTime);
    assert.equal(near.x, -far.x);
    assert.equal(near.z, -far.z);
  }
});

test("a blocked foot stops sliding, a jump preserves momentum, and a serve resets it", () => {
  const a = athlete();
  for (let i = 0; i < 20; i++) move(a, 1, 0, 1 / 60);
  a.y = 0.3;
  const stride = a.walkTime;
  move(a, -1, 0, 0.05);
  assert.ok(a.vx > 0);
  assert.equal(a.walkTime, stride);
  a.y = 0;
  const edge = a.x;
  move(a, 1, 0, 0.05, actor => { actor.x = edge; });
  assert.equal(a.vx, 0);
  assert.equal(a.walkTime, stride);
  resetMovement(a);
  assert.equal(a.walkTime, 0);
  assert.equal(a.moveX, 0);
});
