export const PLAYER_SPEED = 5.4;
export const SWING_TIME = 0.46;
export const SMASH_TIME = 0.56;
const TAU = Math.PI * 2;
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const approach = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));

export function resetMovement(actor) {
  actor.vx = actor.vz = actor.moveX = actor.walkTime = 0;
  actor.moving = false;
  actor.hitSide = 1;
  actor.hitHeight = 1;
}

// Integrate only the accelerated part of the frame with a trapezoid. The
// remainder is at the target speed, including a complete stop on release.
export function moveAthlete(actor, x, z, maxSpeed, dt, clampPosition) {
  const length = Math.hypot(x, z);
  const retreat = z * Math.sign(actor.z) > 0;
  const scale = maxSpeed * (retreat ? 0.85 : 1) / Math.max(1, length);
  const dx = x * scale - actor.vx;
  const dz = z * scale - actor.vz;
  const change = Math.hypot(dx, dz);
  const braking = dx * actor.vx + dz * actor.vz < 0;
  const acceleration = actor.y > 0 ? 5 : braking ? 44 : 32;
  const ramp = Math.min(dt, change / acceleration);
  const fraction = change > 0 ? Math.min(1, acceleration * dt / change) : 0;
  const oldX = actor.x, oldZ = actor.z;
  actor.vx += dx * fraction;
  actor.vz += dz * fraction;
  actor.x += actor.vx * dt - dx * fraction * ramp * 0.5;
  actor.z += actor.vz * dt - dz * fraction * ramp * 0.5;
  const wantedX = actor.x, wantedZ = actor.z;
  clampPosition(actor);
  if (actor.x !== wantedX) actor.vx = 0;
  if (actor.z !== wantedZ) actor.vz = 0;
  actor.moveX = actor.vx / maxSpeed;
  const speed = Math.hypot(actor.vx, actor.vz);
  actor.moving = speed > 0.04;
  if (actor.y <= 0) {
    const distance = Math.hypot(actor.x - oldX, actor.z - oldZ);
    actor.walkTime += distance / strideLength(speed);
  }
}

function strideLength(speed) {
  return 0.92 + 0.28 * speed;
}

export function trackPlay(actor, ball, live, dt) {
  const sign = actor.z > 0 ? -1 : 1;
  const base = sign < 0 ? Math.PI : 0;
  const angle = live ? Math.atan2(sign * (ball.x - actor.x), Math.max(1.2, sign * (ball.z - actor.z))) : 0;
  // Open the hips on long lateral runs, but stay square enough to return a shot.
  const target = base + clamp(angle * 0.36 + sign * actor.vx * 0.115, -0.9, 0.9);
  const delta = target - actor.facing;
  actor.facing += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-12 * dt));
}

// A planted foot travels back at the ground speed. During recovery the shoe
// lifts and swings forward. Solve the thigh and shin to reach that ankle.
function step(leg, side, phase, speed, lateral, forward, drop, airborne, relaxed) {
  const pace = Math.min(1, speed / PLAYER_SPEED);
  const stance = 0.49 - pace * 0.19;
  const recovery = clamp((phase - stance) / (1 - stance), 0, 1);
  const lift = Math.sin(Math.PI * recovery);
  const travel = phase < stance ? 0.5 - phase / stance : -0.5 * Math.cos(recovery * Math.PI);
  const gait = Math.min(1, speed * 1.5);
  const reach = strideLength(speed) * stance * travel * gait;
  // Side steps stay short. A full running stride thrown sideways crosses the feet.
  const sideReach = Math.min(0.2, strideLength(speed) * 0.16) * stance * travel * 2 * gait;
  const spread = relaxed ? 0.07 : 0.15 + Math.abs(lateral) * 0.035;
  let dx = side * spread + lateral * sideReach;
  if (!airborne && !relaxed) dx = side * Math.max(0.055, side * dx);
  const dz = airborne ? side * 0.14 : forward * reach + side * 0.03;
  const height = airborne ? 0.19 - side * 0.045 : lift * (0.08 + pace * 0.15) * Math.min(1, speed);
  const down = 0.88 - drop - height;
  const vertical = Math.hypot(down, dx);
  const d = clamp(Math.hypot(vertical, dz), 0.12, 0.8799);
  const thigh = -leg.knee.position.y, shin = -leg.ankle.position.y;
  const bend = Math.acos(clamp((d * d - thigh * thigh - shin * shin) / (2 * thigh * shin), -1, 1));
  const flex = Math.atan2(shin * Math.sin(bend), thigh + shin * Math.cos(bend));
  const tilt = Math.atan2(dx, down);
  const pitch = -Math.atan2(dz, vertical) - flex;
  leg.hip.rotation.set(pitch, 0, tilt, "ZXY");
  leg.knee.rotation.x = bend;
  leg.ankle.rotation.set(-pitch - bend + height * 1.25, 0, -tilt, "XYZ");
}

function turn(joint, x, y, z, blend) {
  const r = joint.rotation;
  r.set(r.x + (x - r.x) * blend, r.y + (y - r.y) * blend, r.z + (z - r.z) * blend, "YXZ");
}

export function poseAthlete(human, actor, dt, ball, time, relaxed, serving, incoming) {
  const { group, left, right, head, spine, pose } = human;
  const speed = relaxed ? 0 : Math.hypot(actor.vx, actor.vz);
  pose.speed = approach(pose.speed, speed, 24, dt);
  const pace = Math.min(1, pose.speed / PLAYER_SPEED);
  const sin = Math.sin(actor.facing), cos = Math.cos(actor.facing);
  const lateral = (cos * actor.vx - sin * actor.vz) / Math.max(speed, 0.5);
  const forward = (sin * actor.vx + cos * actor.vz) / Math.max(speed, 0.5);
  const phase = actor.walkTime % 1;
  const wave = Math.sin(TAU * phase) * pace;
  const breathing = Math.sin(time * 2.9 + (actor.z < 0 ? 1.7 : 0));
  const airborne = !relaxed && actor.y > 0.025;
  if (pose.airborne && !airborne) pose.landing = 1;
  pose.airborne = airborne;
  pose.landing *= Math.exp(-12 * dt);

  const bx = ball.x - actor.x, bz = ball.z - actor.z;
  const across = cos * bx - sin * bz;
  const ahead = sin * bx + cos * bz;
  const distance = Math.hypot(bx, bz);
  const turnToBall = relaxed ? 0 : clamp(Math.atan2(across, Math.max(0.55, ahead)), -0.85, 0.85);
  const load = incoming ? clamp((3.4 - distance) / 2, 0, 1) : 0;
  const side = actor.swing > 0 ? actor.hitSide : across < -0.1 ? -1 : 1;
  const smash = actor.smash > 0;
  const follow = actor.swing > 0 ? 1 - actor.swing / (smash ? SMASH_TIME : SWING_TIME) : 0;
  const strike = actor.swing > 0 ? (1 - follow) ** 2 : 0;
  const finish = actor.swing > 0 ? Math.sin(Math.PI * Math.sqrt(follow)) : 0;
  const low = clamp((1.08 - (actor.swing > 0 ? actor.hitHeight : ball.y)) * 1.2, 0, 1);
  const crouch = low * Math.max(load, strike);
  const drop = relaxed ? 0.007 : 0.088 + 0.042 * pace + 0.026 * pace * Math.cos(phase * TAU * 2)
    + crouch * 0.1 + pose.landing * 0.075 - breathing * 0.004;
  group.position.set(actor.x, actor.y + 0.018 - drop, actor.z);
  group.rotation.y = actor.facing;
  step(left, -1, phase, pose.speed, lateral, forward, drop, airborne, relaxed);
  step(right, 1, (phase + 0.5) % 1, pose.speed, lateral, forward, drop, airborne, relaxed);

  const lean = relaxed ? 0.008 * breathing : 0.16 + 0.14 * forward * pace + crouch * 0.23
    + 0.13 * finish - (smash ? 0.22 * strike : 0);
  const twist = relaxed ? 0 : turnToBall * 0.24 + wave * 0.09 - side * (load * 0.34 - finish * 0.45);
  const blend = 1 - Math.exp(-dt * (strike > 0.5 ? 42 : 16));
  turn(spine, lean, twist, -lateral * pace * 0.16 - side * load * 0.08, blend);
  const eyePitch = Math.atan2(1.78 + actor.y - ball.y, Math.max(distance, 1));
  turn(head, relaxed ? 0 : clamp(eyePitch, -0.32, 0.44) - lean,
    relaxed ? breathing * 0.035 : turnToBall - twist, 0, blend);

  if (relaxed) {
    turn(left.shoulder, 0.04, 0, -0.12, blend);
    turn(right.shoulder, -0.1, -0.24, 0.19, blend);
    turn(left.elbow, -0.17, 0, 0, blend);
    turn(right.elbow, -0.32, 0, 0, blend);
    return;
  }
  const lift = clamp(actor.hitHeight - 1, -0.75, 1);
  const drive = smash ? 1.65 : 0.55 + lift;
  const swing = wave * forward;
  turn(left.shoulder, serving ? -0.42 : -0.45 + swing * 0.55 - load * 0.3,
    0.13, -0.24 - load * 0.18 - finish * 0.23, blend);
  turn(left.elbow, serving ? -0.82 : -0.93 + finish * 0.32, 0, 0, blend);
  // The blade is already out at contact, then travels across the chest.
  turn(right.shoulder, (serving ? -0.58 : -0.62) - swing * 0.36 + load * low * 0.4
    - strike * drive - finish * (smash ? 0.22 : 0.8),
    -0.3 + side * (load * 0.85 + strike * 0.72 - finish * 0.95),
    0.23 + (side > 0 ? 0.46 : -0.26) * (load + strike), blend);
  turn(right.elbow, (serving ? -1.02 : -1.1) + (low * load + strike) * 0.69, 0, 0, blend);
}
