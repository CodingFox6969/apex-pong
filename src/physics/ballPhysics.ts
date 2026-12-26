import * as THREE from 'three';
import { Athlete, ShotType, SpinCategory } from '../types/game';
import { BLADE_PRESETS, RUBBER_PRESETS } from '../data/presets';

// Regulation ITTF table dimensions (meters)
export const TABLE_LENGTH = 2.74;
export const TABLE_WIDTH = 1.525;
export const TABLE_HALF_L = TABLE_LENGTH / 2; // 1.37
export const TABLE_HALF_W = TABLE_WIDTH / 2; // 0.7625
export const TABLE_Y = 0.76;
export const NET_HEIGHT = 0.1525;
export const NET_TOP_Y = TABLE_Y + NET_HEIGHT; // 0.9125
export const NET_OVERHANG = 0.1525;
export const BALL_RADIUS = 0.021; // 40mm ITTF standard (20mm radius, tiny visual boost)

// Aerodynamics & Bounce constants
export const GRAVITY = 9.81;
export const AIR_DRAG = 0.115; // realistic air drag for lightweight 2.7g ABS ball
export const MAGNUS_COEFF = 0.00056; // scales (omega x v) -> m/s^2
export const SPIN_DECAY_AIR = 0.35; // rad/s decay factor per second
export const RPM_TO_RAD = (Math.PI * 2) / 60;
export const RAD_TO_RPM = 60 / (Math.PI * 2);

export interface BallState {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  spin: THREE.Vector3; // rad/s in world coordinates
  active: boolean;
  lastHitter: 'player' | 'cpu';
  bouncesOnPlayerSide: number;
  bouncesOnCpuSide: number;
  isServeBall: boolean;
  serveBouncedOwnSide: boolean;
  clippedNet: boolean;
}

export interface StepEvent {
  bouncedTable?: 'player' | 'cpu';
  bouncePos?: THREE.Vector3;
  bounceIntensity?: number;
  clippedNet?: boolean;
  hitFloor?: boolean;
  outOfBounds?: boolean;
}

export function createInitialBallState(): BallState {
  return {
    pos: new THREE.Vector3(0.18, TABLE_Y + 0.18, TABLE_HALF_L + 0.28),
    vel: new THREE.Vector3(0, 0, 0),
    spin: new THREE.Vector3(0, 0, 0),
    active: false,
    lastHitter: 'player',
    bouncesOnPlayerSide: 0,
    bouncesOnCpuSide: 0,
    isServeBall: false,
    serveBouncedOwnSide: false,
    clippedNet: false,
  };
}

/**
 * Integrates one physics substep of the ping-pong ball with gravity, aerodynamic drag,
 * Magnus force (topspin dip, backspin float, sidespin curve), net-cord collision, and table bounce.
 */
export function stepBallPhysics(
  ball: BallState,
  dt: number,
  spinScale = 1.0
): StepEvent {
  const evt: StepEvent = {};
  if (!ball.active) return evt;

  const prevZ = ball.pos.z;
  const prevY = ball.pos.y;

  // Compute aerodynamic forces
  const speed = ball.vel.length();
  const dragFactor = -AIR_DRAG * speed;
  const axDrag = ball.vel.x * dragFactor;
  const ayDrag = ball.vel.y * dragFactor;
  const azDrag = ball.vel.z * dragFactor;

  // Magnus acceleration: MAGNUS_COEFF * (spin x vel)
  const sx = ball.spin.x * spinScale;
  const sy = ball.spin.y * spinScale;
  const sz = ball.spin.z * spinScale;
  const vx = ball.vel.x;
  const vy = ball.vel.y;
  const vz = ball.vel.z;

  const axMag = MAGNUS_COEFF * (sy * vz - sz * vy);
  const ayMag = MAGNUS_COEFF * (sz * vx - sx * vz);
  const azMag = MAGNUS_COEFF * (sx * vy - sy * vx);

  ball.vel.x += (axDrag + axMag) * dt;
  ball.vel.y += (-GRAVITY + ayDrag + ayMag) * dt;
  ball.vel.z += (azDrag + azMag) * dt;

  // Slight spin decay in air
  const spinDamp = Math.max(0, 1 - SPIN_DECAY_AIR * dt);
  ball.spin.multiplyScalar(spinDamp);

  ball.pos.addScaledVector(ball.vel, dt);

  // Net-cord collision check when crossing z = 0
  if (
    (prevZ > 0 && ball.pos.z <= 0) ||
    (prevZ < 0 && ball.pos.z >= 0)
  ) {
    const tCross = Math.abs(prevZ) / (Math.abs(prevZ - ball.pos.z) + 1e-6);
    const crossY = prevY + (ball.pos.y - prevY) * tCross;
    const crossX = ball.pos.x;

    if (Math.abs(crossX) <= TABLE_HALF_W + NET_OVERHANG) {
      if (crossY < NET_TOP_Y - 0.018 && crossY >= TABLE_Y - 0.02) {
        // Solid hit into net mesh -> rebounds softly and drops
        ball.vel.z *= -0.18;
        ball.vel.x *= 0.45;
        ball.vel.y = Math.min(ball.vel.y, 0.25);
        ball.spin.multiplyScalar(0.3);
        ball.pos.z = prevZ > 0 ? 0.022 : -0.022;
        ball.clippedNet = true;
        evt.clippedNet = true;
      } else if (crossY >= NET_TOP_Y - 0.018 && crossY <= NET_TOP_Y + BALL_RADIUS * 0.85) {
        // Grazing top tape (net cord clip!) -> slows & pops slightly over
        ball.vel.z *= 0.62;
        ball.vel.y = Math.max(0.85, Math.abs(ball.vel.y) * 0.65 + 0.55);
        ball.spin.multiplyScalar(0.55);
        ball.clippedNet = true;
        evt.clippedNet = true;
      }
    }
  }

  // Table surface bounce check
  const onTableX = Math.abs(ball.pos.x) <= TABLE_HALF_W + BALL_RADIUS * 0.6;
  const onTableZ = Math.abs(ball.pos.z) <= TABLE_HALF_L + BALL_RADIUS * 0.6;

  if (
    prevY >= TABLE_Y + BALL_RADIUS - 0.015 &&
    ball.pos.y <= TABLE_Y + BALL_RADIUS &&
    ball.vel.y < 0 &&
    onTableX &&
    onTableZ
  ) {
    ball.pos.y = TABLE_Y + BALL_RADIUS;

    const travelDir = Math.sign(ball.vel.z) || 1;
    // Topspin has same sign as travelDir for omega.x:
    // traveling -Z: topspin is omega.x < 0 -> topspinSigned > 0
    // traveling +Z: topspin is omega.x > 0 -> topspinSigned > 0
    const topspinSigned = ball.spin.x * travelDir;

    // Restitution: topspin keeps lower skidding kick; backspin pops slightly higher & checks
    const restitution = THREE.MathUtils.clamp(
      0.83 - topspinSigned * 0.00018,
      0.74,
      0.89
    );

    const impactVy = Math.abs(ball.vel.y);
    ball.vel.y = Math.max(1.15, impactVy * restitution);

    // Spin-surface friction coupling:
    // Topspin kicks forward in travel direction; backspin slows/checks the ball.
    const kickZ = ball.spin.x * 0.0052 * spinScale;
    ball.vel.z = ball.vel.z * 0.94 + kickZ;

    // Sidespin lateral kick on bounce
    const kickX = -ball.spin.y * 0.0024 * travelDir * spinScale;
    ball.vel.x = ball.vel.x * 0.94 + kickX;

    // Spin partially transfers to linear momentum on bounce
    ball.spin.x *= 0.72;
    ball.spin.y *= 0.78;

    const side: 'player' | 'cpu' = ball.pos.z >= 0 ? 'player' : 'cpu';
    if (side === 'player') {
      ball.bouncesOnPlayerSide += 1;
      if (ball.isServeBall && ball.lastHitter === 'player') {
        ball.serveBouncedOwnSide = true;
      }
    } else {
      ball.bouncesOnCpuSide += 1;
      if (ball.isServeBall && ball.lastHitter === 'cpu') {
        ball.serveBouncedOwnSide = true;
      }
    }

    evt.bouncedTable = side;
    evt.bouncePos = ball.pos.clone();
    evt.bounceIntensity = THREE.MathUtils.clamp(impactVy / 4.2, 0.25, 1.15);
  }

  // Floor collision check
  if (ball.pos.y <= BALL_RADIUS) {
    ball.pos.y = BALL_RADIUS;
    ball.vel.y = Math.abs(ball.vel.y) * 0.55;
    ball.vel.x *= 0.8;
    ball.vel.z *= 0.8;
    evt.hitFloor = true;
  }

  // Arena bounds check
  if (
    Math.abs(ball.pos.x) > 4.6 ||
    Math.abs(ball.pos.z) > 5.8 ||
    ball.pos.y > 5.5
  ) {
    evt.outOfBounds = true;
  }

  return evt;
}

export interface PredictedBounce {
  x: number;
  z: number;
  timeToBounce: number;
  willLandOnTable: boolean;
  side: 'player' | 'cpu';
  hitPoint: THREE.Vector3;
  timeToHitZone: number;
}

/**
 * Simulates the ball forward using the exact physics stepper to predict
 * the landing ring position on the target half of the table and optimal strike point.
 */
export function predictBallLanding(
  ball: BallState,
  targetSide: 'player' | 'cpu',
  spinScale = 1.0
): PredictedBounce | null {
  if (!ball.active) return null;

  const sim: BallState = {
    pos: ball.pos.clone(),
    vel: ball.vel.clone(),
    spin: ball.spin.clone(),
    active: true,
    lastHitter: ball.lastHitter,
    bouncesOnPlayerSide: ball.bouncesOnPlayerSide,
    bouncesOnCpuSide: ball.bouncesOnCpuSide,
    isServeBall: ball.isServeBall,
    serveBouncedOwnSide: ball.serveBouncedOwnSide,
    clippedNet: false,
  };

  const dt = 0.01;
  let elapsed = 0;
  let bounceFound: { x: number; z: number; t: number; onTable: boolean } | null = null;
  let hitPoint: THREE.Vector3 | null = null;
  let timeToHitZone = 0;

  const targetZLine = targetSide === 'player' ? TABLE_HALF_L + 0.12 : -(TABLE_HALF_L + 0.12);

  for (let i = 0; i < 240; i++) {
    const prevZ = sim.pos.z;
    const evt = stepBallPhysics(sim, dt, spinScale);
    elapsed += dt;

    if (!bounceFound && evt.bouncedTable === targetSide && evt.bouncePos) {
      bounceFound = {
        x: evt.bouncePos.x,
        z: evt.bouncePos.z,
        t: elapsed,
        onTable: true,
      };
    }

    // Track ideal strike point shortly after bounce or crossing baseline
    if (bounceFound && !hitPoint) {
      const crossedBaseline =
        targetSide === 'player'
          ? sim.pos.z >= targetZLine || (sim.vel.y < 0 && sim.pos.z > 0.35)
          : sim.pos.z <= targetZLine || (sim.vel.y < 0 && sim.pos.z < -0.35);

      if (crossedBaseline || elapsed - bounceFound.t > 0.18) {
        hitPoint = sim.pos.clone();
        timeToHitZone = elapsed;
        break;
      }
    }

    if (evt.hitFloor || evt.outOfBounds) {
      if (!bounceFound) {
        const crossedSide =
          targetSide === 'player' ? prevZ > 0 || sim.pos.z > 0 : prevZ < 0 || sim.pos.z < 0;
        if (crossedSide) {
          bounceFound = {
            x: sim.pos.x,
            z: sim.pos.z,
            t: elapsed,
            onTable: false,
          };
        }
      }
      if (!hitPoint) {
        hitPoint = sim.pos.clone();
        timeToHitZone = elapsed;
      }
      break;
    }
  }

  if (!bounceFound) return null;

  return {
    x: bounceFound.x,
    z: bounceFound.z,
    timeToBounce: bounceFound.t,
    willLandOnTable: bounceFound.onTable,
    side: targetSide,
    hitPoint: hitPoint ?? new THREE.Vector3(bounceFound.x, TABLE_Y + 0.25, bounceFound.z),
    timeToHitZone: timeToHitZone || bounceFound.t + 0.14,
  };
}

export interface ShotResult {
  vel: THREE.Vector3;
  spin: THREE.Vector3;
  speedKmh: number;
  spinRpm: number;
  spinType: SpinCategory;
  labelEn: string;
  labelZh: string;
  isRadarHighlight: boolean;
}

export function getEquipmentModifiers(athlete: Athlete): {
  speedMul: number;
  spinMul: number;
  controlBonus: number;
} {
  const blade = BLADE_PRESETS.find((b) => b.id === athlete.equipment.bladeId) ?? BLADE_PRESETS[0];
  const rubber = RUBBER_PRESETS.find((r) => r.id === athlete.equipment.rubberId) ?? RUBBER_PRESETS[0];

  const powerFactor = (athlete.stats.power - 75) / 160;
  const controlFactor = (athlete.stats.control - 75) / 140;

  return {
    speedMul: 1 + powerFactor + (blade.speedBonus + rubber.speedBonus) * 0.008,
    spinMul: 1 + controlFactor * 0.7 + (blade.spinBonus + rubber.spinBonus) * 0.014,
    controlBonus: (blade.controlBonus + rubber.controlBonus) * 0.01,
  };
}

/**
 * Computes physically realistic launch velocity & spin vector that hits (targetX, TABLE_Y, targetZ)
 * with the appropriate net clearance, speed, and Magnus spin curve.
 */
export function computeTacticalShot(params: {
  origin: THREE.Vector3;
  targetX: number;
  targetZ: number;
  hitter: 'player' | 'cpu';
  shotType: ShotType;
  athlete: Athlete;
  chargeRatio?: number; // 0..1
  stepAroundBonus?: boolean;
  speedMultiplier?: number;
  spinMultiplier?: number;
  inaccuracyMeters?: number;
}): ShotResult {
  const {
    origin,
    hitter,
    shotType,
    athlete,
    chargeRatio = 0,
    stepAroundBonus = false,
    speedMultiplier = 1,
    spinMultiplier = 1,
    inaccuracyMeters = 0,
  } = params;

  const mods = getEquipmentModifiers(athlete);
  const travelDir = hitter === 'player' ? -1 : 1; // -Z for player, +Z for CPU

  // Apply slight inaccuracy offset if specified
  const finalTargetX =
    params.targetX + (Math.random() - 0.5) * 2 * inaccuracyMeters;
  const finalTargetZ =
    params.targetZ + (Math.random() - 0.5) * 2 * inaccuracyMeters;

  // Base flight duration (controls pace), apex clearance above net, and spin RPM
  let flightTime = 0.42;
  let topspinRpm = 0; // positive = topspin along travelDir, negative = backspin
  let sidespinRpm = 0;
  let labelEn = 'Counter-Drive';
  let labelZh = '近台快攻';
  let spinType: SpinCategory = 'topspin';
  let speedDisplayScale = 1.0;

  const powerBoost = mods.speedMul * speedMultiplier * (stepAroundBonus ? 1.09 : 1.0);
  const spinBoost = mods.spinMul * spinMultiplier * (stepAroundBonus ? 1.12 : 1.0);

  switch (shotType) {
    case 'serve_short_backspin':
      flightTime = 0.34; // first bounce on own side! handled via serve target
      topspinRpm = -2350 * spinBoost;
      sidespinRpm = (hitter === 'player' ? 480 : -480) * spinBoost;
      spinType = 'backspin';
      labelEn = 'Short Backspin Serve';
      labelZh = '短下旋发球';
      speedDisplayScale = 0.85;
      break;
    case 'serve_fast_topspin':
      flightTime = 0.25;
      topspinRpm = 2250 * spinBoost;
      sidespinRpm = (Math.random() > 0.5 ? 420 : -420) * spinBoost;
      spinType = 'topspin';
      labelEn = 'Fast Long Serve';
      labelZh = '急长奔球';
      speedDisplayScale = 1.12;
      break;
    case 'serve_heavy_sidespin':
      flightTime = 0.30;
      topspinRpm = -850 * spinBoost;
      sidespinRpm = (hitter === 'player' ? 2850 : -2850) * (athlete.dominantHand === 'left' ? -1 : 1) * spinBoost;
      spinType = 'sidespin';
      labelEn = 'Reverse Pendulum Serve';
      labelZh = '逆旋转侧旋发球';
      speedDisplayScale = 0.96;
      break;
    case 'counter_drive':
      flightTime = 0.34 / Math.min(1.22, powerBoost);
      topspinRpm = 1750 * spinBoost;
      sidespinRpm = (finalTargetX - origin.x) * 320;
      spinType = 'topspin';
      labelEn = 'Counter-Drive';
      labelZh = '快速对攻';
      speedDisplayScale = 1.16;
      break;
    case 'power_loop':
      flightTime = (0.315 - chargeRatio * 0.055) / Math.min(1.25, powerBoost);
      topspinRpm = (2750 + chargeRatio * 1050) * spinBoost;
      sidespinRpm = (finalTargetX - origin.x) * 580 * spinBoost;
      spinType = 'topspin';
      labelEn = stepAroundBonus ? 'Step-Around Power Loop' : 'Power Loop';
      labelZh = stepAroundBonus ? '侧身暴冲弧圈' : '强力暴冲';
      speedDisplayScale = 1.24 + chargeRatio * 0.12;
      break;
    case 'flat_smash':
      flightTime = (0.255 - chargeRatio * 0.03) / Math.min(1.28, powerBoost);
      topspinRpm = 950 * spinBoost;
      sidespinRpm = 180;
      spinType = 'flat';
      labelEn = 'Flat Smash';
      labelZh = '高压扣杀';
      speedDisplayScale = 1.32;
      break;
    case 'backspin_push':
      flightTime = 0.50;
      topspinRpm = -2300 * spinBoost;
      sidespinRpm = (finalTargetX - origin.x) * 260;
      spinType = 'backspin';
      labelEn = 'Backspin Push';
      labelZh = '加转搓球';
      speedDisplayScale = 0.92;
      break;
    case 'active_block':
      flightTime = 0.37 / Math.min(1.15, powerBoost);
      topspinRpm = 1150 * spinBoost;
      sidespinRpm = 180;
      spinType = 'topspin';
      labelEn = 'Active Block';
      labelZh = '近台快挡';
      speedDisplayScale = 1.08;
      break;
    case 'defensive_lob':
      flightTime = 0.86;
      topspinRpm = 2400 * spinBoost;
      sidespinRpm = (finalTargetX - origin.x) * 420;
      spinType = 'topspin';
      labelEn = 'High Topspin Lob';
      labelZh = '高抛弧圈防球';
      speedDisplayScale = 0.86;
      break;
    case 'deep_chop':
      flightTime = 0.68;
      topspinRpm = -3350 * spinBoost;
      sidespinRpm = 340 * spinBoost;
      spinType = 'backspin';
      labelEn = 'Heavy Backspin Chop';
      labelZh = '远台强转削球';
      speedDisplayScale = 0.9;
      break;
    case 'short_drop':
      flightTime = 0.45;
      topspinRpm = -1850 * spinBoost;
      sidespinRpm = 220;
      spinType = 'backspin';
      labelEn = 'Tight Short Drop';
      labelZh = '台内摆短';
      speedDisplayScale = 0.82;
      break;
    case 'banana_flick':
      flightTime = 0.33 / Math.min(1.18, powerBoost);
      topspinRpm = 2300 * spinBoost;
      sidespinRpm = (hitter === 'player' ? -2450 : 2450) * (athlete.dominantHand === 'left' ? -1 : 1) * spinBoost;
      spinType = 'sidespin';
      labelEn = 'Banana Flick';
      labelZh = '台内反手拧拉';
      speedDisplayScale = 1.15;
      break;
  }

  // Convert intuitive topspin/sidespin into world-space angular velocity (rad/s)
  // Remember: travelDir = -1 (player -> CPU) => topspin has omega.x < 0!
  const spin = new THREE.Vector3(
    topspinRpm * RPM_TO_RAD * travelDir,
    sidespinRpm * RPM_TO_RAD,
    0
  );

  // Numerical shooting solver: starts from analytical ballistic guess and refines 3x
  // against the actual aerodynamic + Magnus stepper so shots land precisely on crosshair!
  const dx = finalTargetX - origin.x;
  const dy = TABLE_Y + BALL_RADIUS - origin.y;
  const dz = finalTargetZ - origin.z;

  const isServe =
    shotType === 'serve_short_backspin' ||
    shotType === 'serve_fast_topspin' ||
    shotType === 'serve_heavy_sidespin';

  let vx = dx / flightTime;
  let vz = dz / flightTime;
  let vy = (dy + 0.5 * GRAVITY * flightTime * flightTime) / flightTime;

  if (!isServe) {
    // Iterative correction for drag & Magnus drift (3 quick passes)
    for (let iter = 0; iter < 3; iter++) {
      const simPos = origin.clone();
      const simVel = new THREE.Vector3(vx, vy, vz);
      const simSpin = spin.clone();
      const steps = Math.max(12, Math.round(flightTime / 0.012));
      const subDt = flightTime / steps;

      for (let s = 0; s < steps; s++) {
        const spd = simVel.length();
        const df = -AIR_DRAG * spd;
        const ax = simVel.x * df + MAGNUS_COEFF * (simSpin.y * simVel.z - simSpin.z * simVel.y);
        const ay = -GRAVITY + simVel.y * df + MAGNUS_COEFF * (simSpin.z * simVel.x - simSpin.x * simVel.z);
        const az = simVel.z * df + MAGNUS_COEFF * (simSpin.x * simVel.y - simSpin.y * simVel.x);
        simVel.x += ax * subDt;
        simVel.y += ay * subDt;
        simVel.z += az * subDt;
        simSpin.multiplyScalar(Math.max(0, 1 - SPIN_DECAY_AIR * subDt));
        simPos.addScaledVector(simVel, subDt);
      }

      const errX = finalTargetX - simPos.x;
      const errY = TABLE_Y + BALL_RADIUS - simPos.y;
      const errZ = finalTargetZ - simPos.z;

      vx += (errX / flightTime) * 0.92;
      vy += (errY / flightTime) * 0.95;
      vz += (errZ / flightTime) * 0.92;
    }

    // Guarantee safe net clearance for non-error shots
    if (Math.sign(origin.z) !== Math.sign(finalTargetZ)) {
      const fracToNet = Math.abs(origin.z) / (Math.abs(origin.z) + Math.abs(finalTargetZ));
      const tNet = flightTime * fracToNet;
      const approxNetY = origin.y + vy * tNet - 0.5 * GRAVITY * tNet * tNet;
      const minClearance =
        shotType === 'defensive_lob'
          ? NET_TOP_Y + 1.05
          : shotType === 'short_drop'
          ? NET_TOP_Y + 0.065
          : shotType === 'flat_smash'
          ? NET_TOP_Y + 0.085
          : NET_TOP_Y + 0.11;

      if (approxNetY < minClearance) {
        const boostVy = (minClearance - approxNetY) / Math.max(0.08, tNet);
        vy += boostVy;
        // slightly trim z speed so it doesn't sail long after net boost
        vz *= 0.96;
      }
    }
  } else {
    // Regulation Serve: bounces FIRST on server's own side, then crosses net to target!
    const ownBounceZ =
      hitter === 'player'
        ? shotType === 'serve_short_backspin'
          ? 0.58
          : 0.88
        : shotType === 'serve_short_backspin'
        ? -0.58
        : -0.88;
    const ownBounceX = THREE.MathUtils.lerp(origin.x, finalTargetX, 0.35);
    const tOwn = shotType === 'serve_fast_topspin' ? 0.14 : 0.19;
    const totalDistZ = Math.abs(finalTargetZ - origin.z);
    const totalFlight =
      shotType === 'serve_fast_topspin'
        ? 0.34
        : shotType === 'serve_short_backspin'
        ? 0.58
        : 0.48;

    vx = (finalTargetX - origin.x) / (totalFlight * 1.02);
    vz = (travelDir * totalDistZ) / (totalFlight * 0.94);

    // Compute downward vy so it bounces on own side at tOwn and rebounds over the net!
    const downDrop = TABLE_Y + BALL_RADIUS - origin.y;
    const desiredReboundVy =
      shotType === 'serve_fast_topspin'
        ? 2.25
        : shotType === 'serve_short_backspin'
        ? 2.65
        : 2.55;
    const neededImpactVy = desiredReboundVy / 0.83;
    vy = Math.min(
      (downDrop + 0.5 * GRAVITY * tOwn * tOwn) / tOwn,
      -(neededImpactVy - GRAVITY * tOwn)
    );
    // Keep ownBounceX reasonable
    vx = (ownBounceX - origin.x) / tOwn * 0.45 + vx * 0.55;
    // Slight adjustment for ownBounceZ
    const expectedZ = origin.z + vz * tOwn;
    if (Math.abs(expectedZ - ownBounceZ) > 0.35) {
      vz = THREE.MathUtils.lerp(vz, (ownBounceZ - origin.z) / tOwn, 0.28);
    }
  }

  const vel = new THREE.Vector3(vx, vy, vz);

  // Calculate realistic table tennis readout (40–130 km/h)
  // Real ping pong peak paddle-exit speeds are ~1.8x-2.4x average flight speed due to sharp air drag deceleration
  const launchMps = vel.length();
  const realisticKmh = Math.round(
    THREE.MathUtils.clamp(launchMps * 3.6 * 2.25 * speedDisplayScale, 42, 132)
  );
  const totalSpinRpm = Math.round(
    Math.min(4400, Math.hypot(topspinRpm, sidespinRpm))
  );

  const isRadarHighlight =
    shotType === 'flat_smash' ||
    shotType === 'power_loop' ||
    shotType === 'banana_flick' ||
    realisticKmh >= 96 ||
    totalSpinRpm >= 2900;

  return {
    vel,
    spin,
    speedKmh: realisticKmh,
    spinRpm: totalSpinRpm,
    spinType,
    labelEn,
    labelZh,
    isRadarHighlight,
  };
}
