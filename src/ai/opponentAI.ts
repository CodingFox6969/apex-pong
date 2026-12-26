import * as THREE from 'three';
import { Athlete, DifficultyId, ShotType } from '../types/game';
import { DIFFICULTY_TIERS } from '../data/presets';
import {
  BallState,
  TABLE_HALF_L,
  TABLE_HALF_W,
  TABLE_Y,
  computeTacticalShot,
  ShotResult,
} from '../physics/ballPhysics';

export interface AiDecision {
  shotType: ShotType;
  targetX: number;
  targetZ: number;
  chargeRatio: number;
  willErr: boolean;
}

export class OpponentAI {
  private difficultyId: DifficultyId;
  private athlete: Athlete;

  constructor(athlete: Athlete, difficultyId: DifficultyId) {
    this.athlete = athlete;
    this.difficultyId = difficultyId;
  }

  public getTier() {
    return (
      DIFFICULTY_TIERS.find((d) => d.id === this.difficultyId) ?? DIFFICULTY_TIERS[2]
    );
  }

  /** Choose a tactical serve based on athlete playstyle and difficulty */
  public chooseServe(): { shotType: ShotType; targetX: number; targetZ: number } {
    const style = this.athlete.playstyle;
    const r = Math.random();

    let shotType: ShotType = 'serve_short_backspin';
    if (style === 'short_game_specialist' || style === 'modern_chopper') {
      shotType = r < 0.5 ? 'serve_short_backspin' : r < 0.85 ? 'serve_heavy_sidespin' : 'serve_fast_topspin';
    } else if (style === 'close_table_speed' || style === 'power_looper') {
      shotType = r < 0.42 ? 'serve_fast_topspin' : r < 0.72 ? 'serve_heavy_sidespin' : 'serve_short_backspin';
    } else {
      shotType = r < 0.36 ? 'serve_short_backspin' : r < 0.68 ? 'serve_heavy_sidespin' : 'serve_fast_topspin';
    }

    const tier = this.getTier();
    const spread = 0.22 + tier.aggression * 0.38;
    const targetX = (Math.random() * 2 - 1) * Math.min(TABLE_HALF_W - 0.14, spread);
    const targetZ =
      shotType === 'serve_short_backspin'
        ? 0.42 + Math.random() * 0.26
        : shotType === 'serve_fast_topspin'
        ? 0.96 + Math.random() * 0.28
        : 0.62 + Math.random() * 0.42;

    return { shotType, targetX, targetZ };
  }

  /** Choose tactical rally return based on incoming ball state, player position, and archetype */
  public decideRallyShot(
    ball: BallState,
    playerX: number,
    rallyCount: number,
    lastPlayerShotHighSpeed: boolean
  ): AiDecision {
    const tier = this.getTier();
    const style = this.athlete.playstyle;
    const incomingSpeed = ball.vel.length();
    const isShortBall = Math.abs(ball.pos.z) < 0.72;
    const isHighBall = ball.pos.y > TABLE_Y + 0.36;
    const incomingBackspin = ball.spin.x > 65; // moving -Z, backspin has omega.x > 0

    // Determine unforced error chance (higher on heavy incoming speed/spin vs lower AI tiers)
    const pressure =
      (lastPlayerShotHighSpeed ? 0.08 : 0) +
      (Math.abs(ball.pos.x) > 0.55 ? 0.06 : 0) +
      Math.min(0.05, rallyCount * 0.003);
    const errorProb = Math.max(
      0.01,
      tier.errorRate + pressure * (1 - tier.spinHandling)
    );
    const willErr = Math.random() < errorProb;

    let shotType: ShotType = 'counter_drive';
    let chargeRatio = 0.2;

    if (isHighBall && Math.random() < 0.45 + tier.aggression * 0.5) {
      shotType = 'flat_smash';
      chargeRatio = 0.65 + tier.aggression * 0.3;
    } else if (isShortBall) {
      if (
        (style === 'short_game_specialist' || tier.aggression > 0.6) &&
        Math.random() < 0.55
      ) {
        shotType = 'banana_flick';
        chargeRatio = 0.4;
      } else {
        shotType = Math.random() < 0.5 ? 'short_drop' : 'backspin_push';
      }
    } else if (style === 'modern_chopper') {
      const r = Math.random();
      if (r < 0.52) shotType = 'deep_chop';
      else if (r < 0.72) shotType = 'defensive_lob';
      else {
        shotType = 'power_loop';
        chargeRatio = 0.45;
      }
    } else if (incomingSpeed > 5.8 && Math.random() < 0.52 - tier.aggression * 0.25) {
      shotType = Math.random() < 0.72 ? 'active_block' : 'defensive_lob';
    } else if (incomingBackspin && Math.random() < 0.45 - tier.aggression * 0.2) {
      shotType = 'backspin_push';
    } else {
      const atkRoll = Math.random();
      if (atkRoll < tier.aggression * 0.72) {
        shotType = style === 'close_table_speed' && Math.random() < 0.55 ? 'counter_drive' : 'power_loop';
        chargeRatio = THREE.MathUtils.clamp(
          0.25 + tier.aggression * 0.6 + (Math.random() - 0.5) * 0.2,
          0.15,
          0.95
        );
      } else if (atkRoll < 0.85) {
        shotType = 'counter_drive';
      } else {
        shotType = 'backspin_push';
      }
    }

    // Target placement on player's half (Z in [0.28, 1.24], X in [-0.64, +0.64])
    // Smarter tiers exploit the opposite corner away from playerX
    const exploitOpenCorner = Math.random() < tier.accuracy;
    let targetX: number;
    if (exploitOpenCorner) {
      const awaySign = playerX >= 0 ? -1 : 1;
      const angleWidth = 0.25 + tier.accuracy * 0.36;
      targetX = awaySign * (0.18 + Math.random() * (angleWidth - 0.12));
    } else {
      targetX = (Math.random() * 2 - 1) * (0.28 + tier.accuracy * 0.28);
    }
    targetX = THREE.MathUtils.clamp(targetX, -(TABLE_HALF_W - 0.11), TABLE_HALF_W - 0.11);

    let targetZ: number;
    if (shotType === 'short_drop') {
      targetZ = 0.36 + Math.random() * 0.24;
    } else if (shotType === 'power_loop' || shotType === 'flat_smash' || shotType === 'deep_chop') {
      targetZ = 0.92 + Math.random() * 0.32;
    } else if (shotType === 'defensive_lob') {
      targetZ = 1.0 + Math.random() * 0.26;
    } else {
      targetZ = 0.68 + Math.random() * 0.48;
    }

    if (willErr) {
      // Realistic miss: slightly long past baseline or wide
      if (Math.random() < 0.55) {
        targetZ = TABLE_HALF_L + 0.22 + Math.random() * 0.24;
      } else {
        targetX = (Math.random() > 0.5 ? 1 : -1) * (TABLE_HALF_W + 0.16);
      }
    }

    return { shotType, targetX, targetZ, chargeRatio, willErr };
  }

  public executeShot(
    origin: THREE.Vector3,
    decision: AiDecision,
    speedMultiplier: number,
    spinMultiplier: number
  ): ShotResult {
    const tier = this.getTier();
    return computeTacticalShot({
      origin,
      targetX: decision.targetX,
      targetZ: decision.targetZ,
      hitter: 'cpu',
      shotType: decision.shotType,
      athlete: this.athlete,
      chargeRatio: decision.chargeRatio,
      speedMultiplier,
      spinMultiplier,
      inaccuracyMeters: decision.willErr ? 0.04 : (1 - tier.accuracy) * 0.14,
    });
  }
}
