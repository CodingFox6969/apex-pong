import * as THREE from 'three';
import {
  GameScoreRecord,
  GameSettings,
  LiveHudState,
  MatchConfig,
  MatchPhase,
  MatchSummary,
  ShotTelemetry,
  ShotType,
} from '../types/game';
import { DIFFICULTY_TIERS } from '../data/presets';
import { soundEngine } from '../audio/soundEngine';
import {
  BALL_RADIUS,
  BallState,
  TABLE_HALF_L,
  TABLE_HALF_W,
  TABLE_Y,
  computeTacticalShot,
  createInitialBallState,
  predictBallLanding,
  stepBallPhysics,
} from '../physics/ballPhysics';
import { OpponentAI } from '../ai/opponentAI';
import { buildArena } from './arenaBuilder';
import { AthleteRig, PaddleRig, createAthleteModel, createPaddleMesh } from './athleteModel';
import {
  PeerMessage,
  PointAwardPacket,
  ShotPacket,
  peerSession,
} from '../network/peerSession';

interface QueuedInput {
  action: 'attack' | 'push' | 'lob' | 'flick';
  chargeRatio: number;
  expiresAt: number;
}

export class MatchEngine {
  private container: HTMLElement;
  private config: MatchConfig;
  private settings: GameSettings;
  private onHudUpdate: (hud: LiveHudState) => void;
  private onMatchEnd: (summary: MatchSummary) => void;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private cpuRig: AthleteRig;
  private playerPaddle: PaddleRig;
  private ballMesh: THREE.Mesh;
  private ballShadowMesh: THREE.Mesh;
  private trailPoints: THREE.Vector3[] = [];
  private trailLine: THREE.Line;
  private trailMat: THREE.LineBasicMaterial;

  // Table visual indicators
  private landingRingGroup: THREE.Group;
  private landingOuterRing: THREE.Mesh;
  private landingInnerRing: THREE.Mesh;
  private aimReticleGroup: THREE.Group;

  private ai: OpponentAI;
  private ball: BallState = createInitialBallState();

  // Match score & flow
  private phase: MatchPhase = 'serve_ready';
  private playerScore = 0;
  private cpuScore = 0;
  private playerGamesWon = 0;
  private cpuGamesWon = 0;
  private currentGameNumber = 1;
  private gameScores: GameScoreRecord[] = [];
  private initialServer: 'player' | 'cpu' = 'player';
  private server: 'player' | 'cpu' = 'player';
  private rallyCount = 0;
  private phaseTimer = 0;
  private serveTossTimer = 0;
  private pendingServeType: ShotType = 'serve_short_backspin';
  private cpuServeDelay = 0.9;
  private cpuHasSwungThisRally = false;
  private cpuDecisionCooldown = 0;
  private lastPlayerShotWasFast = false;

  // Player state
  private playerPos = new THREE.Vector3(0, 0, TABLE_HALF_L + 0.72);
  private cpuPos = new THREE.Vector3(0, 0, -(TABLE_HALF_L + 0.72));
  private stamina = 100;
  private stepAroundTimer = 0;
  private stepAroundDir = 0;
  private manualMoveTimer = 0;

  // Paddle foreground animation
  private paddleSwingTimer = 0;
  private paddleSwingDuration = 0.28;
  private paddleSwingForehand = true;
  private paddleSwingPower = 1.0;

  // Input state
  private keysHeld = new Set<string>();
  private aimNormX = 0; // -1..1
  private aimNormY = 0.2; // -1 (short) .. +1 (deep)
  private isChargingAttack = false;
  private attackChargeStart = 0;
  private queuedInput: QueuedInput | null = null;

  // Telemetry & stats
  private telemetrySeq = 0;
  private lastTelemetry: ShotTelemetry | null = null;
  private radarPopup: ShotTelemetry | null = null;
  private radarTimer = 0;
  private pointBannerEn: string | null = null;
  private pointBannerZh: string | null = null;

  private longestRally = 0;
  private totalShots = 0;
  private winners = 0;
  private smashes = 0;
  private topSpeedKmh = 0;
  private peakSpinRpm = 0;

  // Online 1v1 P2P state
  private isOnline = false;
  private onlineRole: 'host' | 'guest' = 'host';
  private remoteTargetPos = new THREE.Vector3(0, 0, -(TABLE_HALF_L + 0.72));
  private poseSendAcc = 0;
  private pendingOnlineNextServer: 'player' | 'cpu' | null = null;
  private unsubPeerMsg: (() => void) | null = null;
  private peerDisconnected = false;

  // Loop & Pause / Tutorial
  private rafId = 0;
  private lastFrameTime = 0;
  private elapsed = 0;
  private fps = 60;
  private fpsFrames = 0;
  private fpsAcc = 0;
  private hudEmitAcc = 0;
  private isPaused = false;
  private tutorialSlowMo: boolean;
  private tutorialPauseActive = false;
  private tutorialPromptedThisShot = false;
  private tutorialTipEn: string | null = null;
  private tutorialTipZh: string | null = null;
  private disposed = false;

  constructor(
    container: HTMLElement,
    config: MatchConfig,
    settings: GameSettings,
    onHudUpdate: (hud: LiveHudState) => void,
    onMatchEnd: (summary: MatchSummary) => void
  ) {
    this.container = container;
    this.config = config;
    this.settings = settings;
    this.onHudUpdate = onHudUpdate;
    this.onMatchEnd = onMatchEnd;
    this.tutorialSlowMo = config.tutorialSlowMo;
    this.isOnline = Boolean(config.online);
    this.onlineRole = config.online?.role ?? 'host';
    this.ai = new OpponentAI(config.cpuAthlete, config.difficulty);

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: settings.graphicsQuality !== 'low',
      powerPreference: 'high-performance',
    });
    const dpr =
      settings.graphicsQuality === 'high'
        ? Math.min(window.devicePixelRatio || 1, 2)
        : settings.graphicsQuality === 'medium'
        ? Math.min(window.devicePixelRatio || 1, 1.5)
        : 1;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(container.clientWidth || 1280, container.clientHeight || 720);
    this.renderer.shadowMap.enabled = settings.graphicsQuality === 'high';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    container.appendChild(this.renderer.domElement);

    // Scene & Camera
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      54,
      (container.clientWidth || 1280) / (container.clientHeight || 720),
      0.05,
      50
    );

    // Build Arena
    buildArena(this.scene, config.venueId, settings.graphicsQuality === 'high');

    // Build Opponent 3D Athlete across the table (facing +Z toward player)
    this.cpuRig = createAthleteModel(config.cpuAthlete);
    this.cpuRig.root.position.set(0, 0, -(TABLE_HALF_L + 0.72));
    this.scene.add(this.cpuRig.root);

    // Foreground 3D Player Paddle attached to scene (positioned smoothly in camera space)
    this.playerPaddle = createPaddleMesh(
      config.playerAthlete.equipment.bladeId,
      config.playerAthlete.equipment.rubberId
    );
    this.playerPaddle.group.scale.setScalar(1.08);
    this.scene.add(this.playerPaddle.group);

    // 40mm ITTF White Ball + Subtle Table Shadow
    const ballGeo = new THREE.SphereGeometry(BALL_RADIUS, 20, 16);
    const ballMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      emissive: '#FFF7ED',
      emissiveIntensity: 0.28,
      roughness: 0.35,
    });
    this.ballMesh = new THREE.Mesh(ballGeo, ballMat);
    this.ballMesh.castShadow = true;
    this.scene.add(this.ballMesh);

    this.ballShadowMesh = new THREE.Mesh(
      new THREE.CircleGeometry(BALL_RADIUS * 1.25, 16),
      new THREE.MeshBasicMaterial({
        color: '#000000',
        transparent: true,
        opacity: 0.42,
      })
    );
    this.ballShadowMesh.rotation.x = -Math.PI / 2;
    this.ballShadowMesh.position.y = TABLE_Y + 0.002;
    this.scene.add(this.ballShadowMesh);

    // Dynamic Ball Trail
    const trailGeo = new THREE.BufferGeometry();
    this.trailMat = new THREE.LineBasicMaterial({
      color: '#FF7A3D',
      transparent: true,
      opacity: 0.75,
    });
    this.trailLine = new THREE.Line(trailGeo, this.trailMat);
    this.scene.add(this.trailLine);

    // Landing Spot Indicator (Glowing White Ring on player's side)
    this.landingRingGroup = new THREE.Group();
    this.landingOuterRing = new THREE.Mesh(
      new THREE.RingGeometry(0.068, 0.088, 32),
      new THREE.MeshBasicMaterial({
        color: '#FFFFFF',
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
      })
    );
    this.landingOuterRing.rotation.x = -Math.PI / 2;
    this.landingInnerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.025, 0.045, 24),
      new THREE.MeshBasicMaterial({
        color: '#FF7A3D',
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
      })
    );
    this.landingInnerRing.rotation.x = -Math.PI / 2;
    this.landingRingGroup.add(this.landingOuterRing, this.landingInnerRing);
    this.landingRingGroup.position.y = TABLE_Y + 0.004;
    this.landingRingGroup.visible = false;
    this.scene.add(this.landingRingGroup);

    // Opponent-Side Target Placement Reticle (follows mouse crosshair on opponent's half)
    this.aimReticleGroup = new THREE.Group();
    const aimRing = new THREE.Mesh(
      new THREE.RingGeometry(0.045, 0.056, 28),
      new THREE.MeshBasicMaterial({
        color: '#FF7A3D',
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
      })
    );
    aimRing.rotation.x = -Math.PI / 2;
    const aimDot = new THREE.Mesh(
      new THREE.CircleGeometry(0.012, 16),
      new THREE.MeshBasicMaterial({
        color: '#FFFFFF',
        transparent: true,
        opacity: 0.9,
      })
    );
    aimDot.rotation.x = -Math.PI / 2;
    this.aimReticleGroup.add(aimRing, aimDot);
    this.aimReticleGroup.position.set(0, TABLE_Y + 0.004, -0.82);
    this.scene.add(this.aimReticleGroup);

    // Initialize first serve (Host serves first in Online 1v1; Guest sees opponent serve first)
    this.initialServer = this.isOnline && this.onlineRole === 'guest' ? 'cpu' : 'player';
    this.prepareServe(this.initialServer);

    // Subscribe to PeerJS 1v1 messages when online
    if (this.isOnline) {
      this.unsubPeerMsg = peerSession.subscribeMessage(this.handlePeerMessage);
    }

    // Bind events
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    this.container.addEventListener('mousemove', this.handleMouseMove);

    this.lastFrameTime = performance.now();
    this.emitHud();
    this.rafId = requestAnimationFrame(this.loop);
  }

  public updateSettings(next: GameSettings): void {
    this.settings = next;
  }

  public setPaused(paused: boolean): void {
    this.isPaused = paused;
    this.emitHud();
  }

  public setTutorialSlowMo(enabled: boolean): void {
    this.tutorialSlowMo = enabled;
    if (!enabled) {
      this.tutorialPauseActive = false;
      this.tutorialTipEn = null;
      this.tutorialTipZh = null;
    }
    this.emitHud();
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    if (this.unsubPeerMsg) {
      this.unsubPeerMsg();
      this.unsubPeerMsg = null;
    }
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.container.removeEventListener('mousemove', this.handleMouseMove);
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleMouseMove = (e: MouseEvent): void => {
    if (this.isPaused) return;
    const rect = this.container.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const sens = this.settings.mouseSensitivity || 1.0;
    const rawX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const rawY = 1 - ((e.clientY - rect.top) / rect.height) * 2; // Up = +1 (Deep), Down = -1 (Short)

    this.aimNormX = THREE.MathUtils.clamp(rawX * 1.15 * sens, -1, 1);
    this.aimNormY = THREE.MathUtils.clamp(rawY * 1.2 * sens, -1, 1);
  };

  private getAimTargetOnOpponentTable(): { targetX: number; targetZ: number } {
    // Left/Right changes line across opponent table width
    const targetX = this.aimNormX * (TABLE_HALF_W - 0.085);
    // Up (+1) = Deep baseline (-1.26), Down (-1) = Short near net (-0.28)
    const tDepth = (this.aimNormY + 1) * 0.5; // 0 = short, 1 = deep
    const targetZ = THREE.MathUtils.lerp(-0.28, -(TABLE_HALF_L - 0.1), tDepth);
    return { targetX, targetZ };
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (this.disposed || this.phase === 'match_over') return;
    if (this.isPaused) return;
    if (e.repeat) return;

    const kb = this.settings.keybinds;
    this.keysHeld.add(e.code);

    // Prevent space scrolling
    if (e.code === 'Space') {
      e.preventDefault();
    }

    // Serve phase controls
    if (this.phase === 'serve_ready' && this.server === 'player') {
      if (e.code === kb.push) {
        this.startPlayerServe('serve_short_backspin');
        return;
      }
      if (e.code === kb.lob) {
        this.startPlayerServe('serve_fast_topspin');
        return;
      }
      if (e.code === kb.attack) {
        this.startPlayerServe('serve_heavy_sidespin');
        return;
      }
    }

    // Step-around / Lunge
    if (e.code === kb.stepAround && this.phase === 'rally') {
      this.triggerStepAroundOrLunge();
      return;
    }

    // Rally shot controls
    if (this.phase === 'rally') {
      if (e.code === kb.attack) {
        this.isChargingAttack = true;
        this.attackChargeStart = performance.now();
        // If ball is already right in sweet spot OR tutorial pause is active, strike immediately if tapped,
        // otherwise let brief charge build up until keyup or auto-strike when ball enters ideal window!
        if (this.tutorialPauseActive) {
          this.tutorialPauseActive = false;
          this.attemptPlayerShot('attack', 0.45);
          this.isChargingAttack = false;
        }
        return;
      }
      if (e.code === kb.push) {
        this.releaseTutorialPauseAndTry('push', 0);
        return;
      }
      if (e.code === kb.lob) {
        this.releaseTutorialPauseAndTry('lob', 0);
        return;
      }
      if (e.code === kb.flick) {
        this.releaseTutorialPauseAndTry('flick', 0);
        return;
      }
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keysHeld.delete(e.code);
    const kb = this.settings.keybinds;

    if (e.code === kb.attack && this.isChargingAttack) {
      this.isChargingAttack = false;
      if (this.phase === 'rally') {
        const heldSec = (performance.now() - this.attackChargeStart) / 1000;
        const chargeRatio = THREE.MathUtils.clamp((heldSec - 0.14) / 0.48, 0, 1);
        this.releaseTutorialPauseAndTry('attack', chargeRatio);
      }
    }
  };

  private releaseTutorialPauseAndTry(
    action: 'attack' | 'push' | 'lob' | 'flick',
    chargeRatio: number
  ): void {
    if (this.tutorialPauseActive) {
      this.tutorialPauseActive = false;
      this.tutorialTipEn = null;
      this.tutorialTipZh = null;
    }
    const struck = this.attemptPlayerShot(action, chargeRatio);
    if (!struck) {
      // Buffer input for 240ms so slightly early strikes feel ultra crisp!
      this.queuedInput = {
        action,
        chargeRatio,
        expiresAt: this.elapsed + 0.24,
      };
    }
  }

  private triggerStepAroundOrLunge(): void {
    const cost = this.config.unlimitedStamina ? 0 : 20;
    if (this.stamina < cost) return;
    this.stamina = Math.max(0, this.stamina - cost);

    const predicted =
      this.ball.active && this.ball.lastHitter === 'cpu'
        ? predictBallLanding(this.ball, 'player', this.config.spinMultiplier)
        : null;

    const handSign = this.config.playerAthlete.dominantHand === 'right' ? 1 : -1;

    if (predicted && Math.abs(predicted.hitPoint.x - this.playerPos.x) > 0.35) {
      // Lunge toward wide-angled ball
      this.stepAroundDir = Math.sign(predicted.hitPoint.x - this.playerPos.x);
    } else {
      // Step-around backhand corner to open lethal forehand pivot
      this.stepAroundDir = -handSign;
    }

    this.stepAroundTimer = 0.55;
    this.manualMoveTimer = 0.45;
    soundEngine.playUiClick();
  }

  private prepareServe(server: 'player' | 'cpu'): void {
    this.server = server;
    this.phase = 'serve_ready';
    this.rallyCount = 0;
    this.phaseTimer = 0;
    this.cpuHasSwungThisRally = false;
    this.queuedInput = null;
    this.isChargingAttack = false;
    this.tutorialPauseActive = false;
    this.tutorialPromptedThisShot = false;
    this.tutorialTipEn = null;
    this.tutorialTipZh = null;
    this.trailPoints = [];
    this.updateTrailGeometry();

    this.ball = createInitialBallState();
    this.ball.active = false;
    this.ball.lastHitter = server;

    const handSign = this.config.playerAthlete.dominantHand === 'right' ? 1 : -1;
    this.playerPos.set(server === 'player' ? -0.18 * handSign : 0, 0, TABLE_HALF_L + 0.68);
    this.cpuPos.set(0, 0, -(TABLE_HALF_L + 0.72));

    if (server === 'player') {
      // Ball rests in player's free hand in close-up ready stance
      this.ball.pos.set(
        this.playerPos.x - handSign * 0.2,
        TABLE_Y + 0.22,
        TABLE_HALF_L + 0.22
      );
    } else {
      this.cpuServeDelay = 0.85;
      this.ball.pos.set(0.15, TABLE_Y + 0.26, -(TABLE_HALF_L + 0.2));
    }

    this.emitHud();
  }

  private startPlayerServe(serveType: ShotType): void {
    this.pendingServeType = serveType;
    this.phase = 'serve_toss';
    this.serveTossTimer = 0;
    const handSign = this.config.playerAthlete.dominantHand === 'right' ? 1 : -1;
    this.ball.pos.set(
      this.playerPos.x - handSign * 0.16,
      TABLE_Y + 0.2,
      TABLE_HALF_L + 0.18
    );
    this.ball.vel.set(0, 2.35, 0); // crisp ITTF legal toss > 16cm
    this.ball.active = false;
    soundEngine.playUiClick();
  }

  private executePlayerServeHit(): void {
    const { targetX, targetZ } = this.getAimTargetOnOpponentTable();
    const clampedZ =
      this.pendingServeType === 'serve_short_backspin'
        ? THREE.MathUtils.clamp(targetZ, -0.78, -0.26)
        : this.pendingServeType === 'serve_fast_topspin'
        ? THREE.MathUtils.clamp(targetZ, -1.28, -0.75)
        : targetZ;

    const shot = computeTacticalShot({
      origin: this.ball.pos.clone(),
      targetX,
      targetZ: clampedZ,
      hitter: 'player',
      shotType: this.pendingServeType,
      athlete: this.config.playerAthlete,
      speedMultiplier: this.config.speedMultiplier,
      spinMultiplier: this.config.spinMultiplier,
    });

    this.ball.vel.copy(shot.vel);
    this.ball.spin.copy(shot.spin);
    this.ball.active = true;
    this.ball.lastHitter = 'player';
    this.ball.isServeBall = true;
    this.ball.serveBouncedOwnSide = false;
    this.ball.bouncesOnPlayerSide = 0;
    this.ball.bouncesOnCpuSide = 0;
    this.ball.clippedNet = false;

    this.phase = 'rally';
    this.rallyCount = 1;
    this.totalShots += 1;
    this.cpuHasSwungThisRally = false;
    this.cpuDecisionCooldown = this.ai.getTier().reactionDelay;

    this.triggerForegroundPaddleSwing(true, 0.85);
    soundEngine.playPaddleHit({ power: 0.72, spin: 0.8 });
    this.recordTelemetry('player', this.pendingServeType, shot, targetX, clampedZ);

    if (this.isOnline) {
      peerSession.send({
        type: 'shot',
        hitPosition: [this.ball.pos.x, this.ball.pos.y, this.ball.pos.z],
        launchVelocity: [shot.vel.x, shot.vel.y, shot.vel.z],
        spinVector: [shot.spin.x, shot.spin.y, shot.spin.z],
        shotType: this.pendingServeType,
        isServe: true,
        targetX,
        targetZ: clampedZ,
        speedKmh: shot.speedKmh,
        spinRpm: shot.spinRpm,
        spinType: shot.spinType,
        labelEn: shot.labelEn,
        labelZh: shot.labelZh,
        isRadarHighlight: shot.isRadarHighlight,
        isForehand: true,
        swingPower: 0.85,
        rallyCount: this.rallyCount,
        timestamp: performance.now(),
      });
    }
  }

  private executeCpuServe(): void {
    const { shotType, targetX, targetZ } = this.ai.chooseServe();
    const origin = new THREE.Vector3(this.cpuPos.x + 0.12, TABLE_Y + 0.28, -(TABLE_HALF_L + 0.14));
    this.ball.pos.copy(origin);

    const shot = computeTacticalShot({
      origin,
      targetX,
      targetZ,
      hitter: 'cpu',
      shotType,
      athlete: this.config.cpuAthlete,
      speedMultiplier: this.config.speedMultiplier,
      spinMultiplier: this.config.spinMultiplier,
    });

    this.ball.vel.copy(shot.vel);
    this.ball.spin.copy(shot.spin);
    this.ball.active = true;
    this.ball.lastHitter = 'cpu';
    this.ball.isServeBall = true;
    this.ball.serveBouncedOwnSide = false;
    this.ball.bouncesOnPlayerSide = 0;
    this.ball.bouncesOnCpuSide = 0;
    this.ball.clippedNet = false;

    this.phase = 'rally';
    this.rallyCount = 1;
    this.totalShots += 1;
    this.tutorialPromptedThisShot = false;

    this.cpuRig.triggerSwing(true, 0.85);
    soundEngine.playPaddleHit({ power: 0.7, spin: 0.75 });
    this.recordTelemetry('cpu', shotType, shot, targetX, targetZ);
  }

  private canPlayerStrikeBall(): { canHit: boolean; quality: number; dist: number } {
    if (!this.ball.active || this.ball.lastHitter !== 'cpu') {
      return { canHit: false, quality: 0, dist: 99 };
    }
    // Must have bounced on player's side (or be approaching closely over table after crossing net)
    if (this.ball.bouncesOnPlayerSide < 1) {
      return { canHit: false, quality: 0, dist: 99 };
    }
    // Ball must be on player half / behind player baseline within playable reach
    const zOk = this.ball.pos.z > 0.08 && this.ball.pos.z < this.playerPos.z + 0.55;
    const yOk = this.ball.pos.y > 0.35 && this.ball.pos.y < 2.25;
    const reachRadius = this.stepAroundTimer > 0 ? 1.55 : 1.18;
    const lateralDist = Math.abs(this.ball.pos.x - this.playerPos.x);
    const depthDist = Math.abs(this.ball.pos.z - (this.playerPos.z - 0.52));
    const dist = Math.hypot(lateralDist * 0.9, depthDist * 0.75);

    if (!zOk || !yOk || lateralDist > reachRadius) {
      return { canHit: false, quality: 0, dist };
    }

    const quality = THREE.MathUtils.clamp(1 - dist / reachRadius, 0.35, 1.0);
    return { canHit: true, quality, dist };
  }

  private attemptPlayerShot(
    action: 'attack' | 'push' | 'lob' | 'flick',
    chargeRatio: number
  ): boolean {
    const check = this.canPlayerStrikeBall();
    if (!check.canHit) return false;

    const { targetX, targetZ: rawTargetZ } = this.getAimTargetOnOpponentTable();
    let targetZ = rawTargetZ;
    const incomingSpeed = this.ball.vel.length();
    const isShortBall = this.ball.pos.z < 0.95;
    const isHighBall = this.ball.pos.y > TABLE_Y + 0.34;
    const isDeepBehindTable = this.playerPos.z > TABLE_HALF_L + 0.95;
    const stepBonus = this.stepAroundTimer > 0;

    let shotType: ShotType = 'counter_drive';
    let staminaCost = 4;

    if (action === 'attack') {
      if (isHighBall && (chargeRatio >= 0.25 || this.ball.pos.y > TABLE_Y + 0.44)) {
        shotType = 'flat_smash';
        staminaCost = 14;
      } else if (chargeRatio >= 0.2 || stepBonus) {
        shotType = 'power_loop';
        staminaCost = 14;
      } else {
        shotType = 'counter_drive';
        staminaCost = 5;
      }
    } else if (action === 'push') {
      if (incomingSpeed > 5.0 || this.ball.spin.x > 120) {
        shotType = 'active_block';
        staminaCost = 3;
      } else {
        shotType = 'backspin_push';
        staminaCost = 4;
      }
    } else if (action === 'lob') {
      if (
        this.config.playerAthlete.playstyle === 'modern_chopper' ||
        (isDeepBehindTable && Math.random() < 0.55)
      ) {
        shotType = 'deep_chop';
      } else {
        shotType = 'defensive_lob';
      }
      staminaCost = 5;
    } else if (action === 'flick') {
      if (isShortBall && this.aimNormY > -0.25) {
        shotType = 'banana_flick';
        staminaCost = 12;
      } else {
        shotType = 'short_drop';
        targetZ = THREE.MathUtils.clamp(targetZ, -0.62, -0.24);
        staminaCost = 6;
      }
    }

    if (!this.config.unlimitedStamina) {
      this.stamina = Math.max(0, this.stamina - staminaCost);
    }

    // Low stamina adds slight inaccuracy & reduces max charge
    const lowStaminaPenalty = this.stamina < 12 ? 0.14 : 0;
    const effectiveCharge = this.stamina < 12 ? chargeRatio * 0.45 : chargeRatio;

    const shot = computeTacticalShot({
      origin: this.ball.pos.clone(),
      targetX,
      targetZ,
      hitter: 'player',
      shotType,
      athlete: this.config.playerAthlete,
      chargeRatio: effectiveCharge,
      stepAroundBonus: stepBonus,
      speedMultiplier: this.config.speedMultiplier,
      spinMultiplier: this.config.spinMultiplier,
      inaccuracyMeters: (1 - check.quality) * 0.08 + lowStaminaPenalty,
    });

    this.ball.vel.copy(shot.vel);
    this.ball.spin.copy(shot.spin);
    this.ball.lastHitter = 'player';
    this.ball.isServeBall = false;
    this.ball.bouncesOnPlayerSide = 0;
    this.ball.bouncesOnCpuSide = 0;
    this.ball.clippedNet = false;

    this.rallyCount += 1;
    this.totalShots += 1;
    this.longestRally = Math.max(this.longestRally, this.rallyCount);
    if (shotType === 'flat_smash') this.smashes += 1;
    this.lastPlayerShotWasFast = shot.speedKmh >= 96;

    this.cpuHasSwungThisRally = false;
    this.cpuDecisionCooldown = this.ai.getTier().reactionDelay;
    this.queuedInput = null;

    const handSign = this.config.playerAthlete.dominantHand === 'right' ? 1 : -1;
    const isForehand = stepBonus || (this.ball.pos.x - this.playerPos.x) * handSign >= -0.05;
    const swingPow = shotType === 'flat_smash' || shotType === 'power_loop' ? 1.25 : 0.85;
    this.triggerForegroundPaddleSwing(isForehand, swingPow);

    soundEngine.playPaddleHit({
      power: shotType === 'flat_smash' ? 1.2 : shotType === 'power_loop' ? 1.05 : shotType === 'short_drop' ? 0.42 : 0.78,
      spin: Math.min(1, shot.spinRpm / 3400),
      isSmash: shotType === 'flat_smash' || shotType === 'power_loop',
      isPush: shotType === 'backspin_push' || shotType === 'short_drop',
    });

    this.recordTelemetry('player', shotType, shot, targetX, targetZ);

    if (this.isOnline) {
      peerSession.send({
        type: 'shot',
        hitPosition: [this.ball.pos.x, this.ball.pos.y, this.ball.pos.z],
        launchVelocity: [shot.vel.x, shot.vel.y, shot.vel.z],
        spinVector: [shot.spin.x, shot.spin.y, shot.spin.z],
        shotType,
        isServe: false,
        targetX,
        targetZ,
        speedKmh: shot.speedKmh,
        spinRpm: shot.spinRpm,
        spinType: shot.spinType,
        labelEn: shot.labelEn,
        labelZh: shot.labelZh,
        isRadarHighlight: shot.isRadarHighlight,
        isForehand,
        swingPower: swingPow,
        rallyCount: this.rallyCount,
        timestamp: performance.now(),
      });
    }
    return true;
  }

  private triggerForegroundPaddleSwing(isForehand: boolean, power: number): void {
    this.paddleSwingForehand = isForehand;
    this.paddleSwingPower = power;
    this.paddleSwingTimer = this.paddleSwingDuration;
  }

  private recordTelemetry(
    hitBy: 'player' | 'cpu',
    shotType: ShotType,
    shot: ReturnType<typeof computeTacticalShot>,
    targetX: number,
    targetZ: number
  ): void {
    const absZ = Math.abs(targetZ);
    const zoneDepth: 'short' | 'mid' | 'deep' =
      absZ < 0.62 ? 'short' : absZ < 1.02 ? 'mid' : 'deep';
    const zoneSide: 'forehand' | 'backhand' | 'middle' =
      Math.abs(targetX) < 0.16
        ? 'middle'
        : targetX > 0
        ? 'forehand'
        : 'backhand';

    const entry: ShotTelemetry = {
      id: ++this.telemetrySeq,
      hitBy,
      shotType,
      labelEn: shot.labelEn,
      labelZh: shot.labelZh,
      speedKmh: shot.speedKmh,
      spinRpm: shot.spinRpm,
      spinType: shot.spinType,
      zoneSide,
      zoneDepth,
      isRadarHighlight: shot.isRadarHighlight,
    };

    this.lastTelemetry = entry;
    if (hitBy === 'player') {
      this.topSpeedKmh = Math.max(this.topSpeedKmh, shot.speedKmh);
      this.peakSpinRpm = Math.max(this.peakSpinRpm, shot.spinRpm);
    }

    if (shot.isRadarHighlight) {
      this.radarPopup = entry;
      this.radarTimer = 2.1;
    }

    // Update trail color based on spin/power
    if (shotType === 'flat_smash' || shotType === 'power_loop') {
      this.trailMat.color.set('#FF7A3D');
    } else if (shot.spinType === 'backspin') {
      this.trailMat.color.set('#38BDF8');
    } else if (shot.spinType === 'sidespin') {
      this.trailMat.color.set('#A78BFA');
    } else {
      this.trailMat.color.set('#F5F5F4');
    }

    this.emitHud();
  }

  private handlePeerMessage = (msg: PeerMessage): void => {
    if (this.disposed) return;

    if (msg.type === 'pose') {
      // Mirror opponent (x, z) by 180 deg around Y-axis -> (-x, -z)
      this.remoteTargetPos.set(-msg.x, 0, -msg.z);
      return;
    }

    if (msg.type === 'shot') {
      this.applyRemoteShot(msg);
      return;
    }

    if (msg.type === 'point_award' && this.onlineRole === 'guest') {
      this.applyAuthoritativePointAward(msg);
      return;
    }

    if (msg.type === 'leave') {
      this.peerDisconnected = true;
      this.ball.active = false;
      this.pointBannerEn = 'OPPONENT DISCONNECTED';
      this.pointBannerZh = '对手已断开连接';
      this.emitHud();
    }
  };

  private applyRemoteShot(msg: ShotPacket): void {
    // 180-degree Y-axis rotation mirrors position, velocity, and Magnus spin identically!
    this.ball.pos.set(-msg.hitPosition[0], msg.hitPosition[1], -msg.hitPosition[2]);
    this.ball.vel.set(-msg.launchVelocity[0], msg.launchVelocity[1], -msg.launchVelocity[2]);
    this.ball.spin.set(-msg.spinVector[0], msg.spinVector[1], -msg.spinVector[2]);

    this.ball.active = true;
    this.ball.lastHitter = 'cpu'; // far-side remote opponent
    this.ball.isServeBall = msg.isServe;
    this.ball.serveBouncedOwnSide = false;
    this.ball.bouncesOnPlayerSide = 0;
    this.ball.bouncesOnCpuSide = 0;
    this.ball.clippedNet = false;

    if (msg.isServe) {
      this.trailPoints = [];
      this.updateTrailGeometry();
    }

    this.phase = 'rally';
    this.rallyCount = msg.rallyCount;
    this.totalShots += 1;
    this.longestRally = Math.max(this.longestRally, this.rallyCount);

    this.cpuRig.triggerSwing(msg.isForehand, msg.swingPower);
    soundEngine.playPaddleHit({
      power: msg.shotType === 'flat_smash' ? 1.15 : 0.82,
      spin: Math.min(1, msg.spinRpm / 3400),
      isSmash: msg.shotType === 'flat_smash' || msg.shotType === 'power_loop',
      isPush: msg.shotType === 'backspin_push' || msg.shotType === 'short_drop',
    });

    this.recordTelemetry(
      'cpu',
      msg.shotType,
      {
        vel: this.ball.vel.clone(),
        spin: this.ball.spin.clone(),
        speedKmh: msg.speedKmh,
        spinRpm: msg.spinRpm,
        spinType: msg.spinType,
        labelEn: msg.labelEn,
        labelZh: msg.labelZh,
        isRadarHighlight: msg.isRadarHighlight,
      },
      -msg.targetX,
      -msg.targetZ
    );
  }

  private applyAuthoritativePointAward(msg: PointAwardPacket): void {
    const localWonPoint = msg.winnerRole === 'guest';
    this.playerScore = msg.guestScore;
    this.cpuScore = msg.hostScore;
    this.playerGamesWon = msg.guestGames;
    this.cpuGamesWon = msg.hostGames;
    this.currentGameNumber = msg.currentGameNumber;
    this.gameScores = msg.gameScores.map((g) => ({ player: g.cpu, cpu: g.player }));

    this.ball.active = false;
    this.landingRingGroup.visible = false;
    this.isChargingAttack = false;
    this.queuedInput = null;

    soundEngine.playPointChime(localWonPoint);
    if (localWonPoint) {
      if (this.lastTelemetry?.hitBy === 'player' && this.lastTelemetry.isRadarHighlight) {
        this.winners += 1;
        soundEngine.playCrowdApplause(true);
      } else {
        soundEngine.playCrowdApplause(false);
      }
    }

    const nextServerLocal: 'player' | 'cpu' =
      msg.nextServerRole === 'guest' ? 'player' : 'cpu';
    this.pendingOnlineNextServer = nextServerLocal;

    if (msg.phase === 'point_over') {
      this.pointBannerEn = `${localWonPoint ? 'POINT YOU' : 'POINT OPPONENT'} · ${msg.reasonEn}`;
      this.pointBannerZh = `${localWonPoint ? '我方得分' : '对手得分'} · ${msg.reasonZh}`;
      this.phase = 'point_over';
      this.phaseTimer = 1.35;
      this.emitHud();
    } else if (msg.phase === 'game_over') {
      const lastG = this.gameScores[this.gameScores.length - 1];
      const gScoreStr = lastG ? `${lastG.player}–${lastG.cpu}` : `${this.playerScore}–${this.cpuScore}`;
      this.pointBannerEn = `Game ${this.currentGameNumber} Complete: ${gScoreStr} — Next Game Starting`;
      this.pointBannerZh = `第 ${this.currentGameNumber} 局结束：${gScoreStr} — 即将开始下一局`;
      this.phase = 'game_over';
      this.phaseTimer = 2.0;
      this.emitHud();
    } else {
      // Match over!
      const pWonMatch = this.playerGamesWon > this.cpuGamesWon;
      if (pWonMatch) soundEngine.playCrowdApplause(true);
      this.phase = 'match_over';
      this.emitHud();

      const formatBonus = this.config.bestOf === 5 ? 1.5 : this.config.bestOf === 3 ? 1.25 : 1.0;
      const baseCoins = Math.round((pWonMatch ? 240 : 100) * formatBonus);
      const bonus = this.winners * 8 + (this.topSpeedKmh >= 110 ? 25 : 0);

      const finalScores = this.gameScores.map((g) => ({ ...g }));
      const finalP = this.playerScore;
      const finalC = this.cpuScore;
      const finalPG = this.playerGamesWon;
      const finalCG = this.cpuGamesWon;

      setTimeout(() => {
        if (this.disposed) return;
        this.onMatchEnd({
          won: pWonMatch,
          playerScore: finalP,
          cpuScore: finalC,
          playerGamesWon: finalPG,
          cpuGamesWon: finalCG,
          bestOf: this.config.bestOf,
          pointsToWin: this.config.pointsToWin,
          gameScores: finalScores,
          longestRally: this.longestRally,
          totalShots: this.totalShots,
          winners: this.winners,
          smashes: this.smashes,
          topSpeedKmh: this.topSpeedKmh,
          peakSpinRpm: this.peakSpinRpm,
          coinsEarned: baseCoins + bonus,
          mode: this.config.mode,
          difficulty: this.config.difficulty,
          cpuName: this.config.cpuAthlete.name,
          isOnline1v1: true,
        });
      }, 950);
    }
  }

  private awardPoint(winner: 'player' | 'cpu', reasonEn: string, reasonZh: string): void {
    if (
      this.phase === 'point_over' ||
      this.phase === 'game_over' ||
      this.phase === 'match_over'
    ) {
      return;
    }

    // In Online 1v1, Host is authoritative for point & set awards so scores never desync.
    if (this.isOnline && this.onlineRole === 'guest') {
      this.ball.active = false;
      this.landingRingGroup.visible = false;
      return;
    }

    if (winner === 'player') {
      this.playerScore += 1;
      if (this.lastTelemetry?.hitBy === 'player' && this.lastTelemetry.isRadarHighlight) {
        this.winners += 1;
        soundEngine.playCrowdApplause(true);
      } else {
        soundEngine.playCrowdApplause(false);
      }
    } else {
      this.cpuScore += 1;
    }

    soundEngine.playPointChime(winner === 'player');
    const oppTagEn = this.isOnline ? 'OPPONENT' : 'CPU';
    this.pointBannerEn = `${winner === 'player' ? 'POINT YOU' : `POINT ${oppTagEn}`} · ${reasonEn}`;
    this.pointBannerZh = `${winner === 'player' ? '我方得分' : '对手得分'} · ${reasonZh}`;

    this.ball.active = false;
    this.landingRingGroup.visible = false;
    this.tutorialPauseActive = false;
    this.isChargingAttack = false;
    this.queuedInput = null;

    // Check game win condition (6 or 11 points, win by 2)
    const target = this.config.pointsToWin;
    const pWonGame = this.playerScore >= target && this.playerScore - this.cpuScore >= 2;
    const cWonGame = this.cpuScore >= target && this.cpuScore - this.playerScore >= 2;

    if (pWonGame || cWonGame) {
      this.gameScores.push({ player: this.playerScore, cpu: this.cpuScore });
      if (pWonGame) {
        this.playerGamesWon += 1;
      } else {
        this.cpuGamesWon += 1;
      }

      const gamesToWin = Math.ceil(this.config.bestOf / 2);
      const pWonMatch = this.playerGamesWon >= gamesToWin;
      const cWonMatch = this.cpuGamesWon >= gamesToWin;

      if (pWonMatch || cWonMatch) {
        if (this.isOnline) {
          peerSession.send({
            type: 'point_award',
            winnerRole: winner === 'player' ? 'host' : 'guest',
            reasonEn,
            reasonZh,
            hostScore: this.playerScore,
            guestScore: this.cpuScore,
            hostGames: this.playerGamesWon,
            guestGames: this.cpuGamesWon,
            gameScores: this.gameScores.map((g) => ({ ...g })),
            currentGameNumber: this.currentGameNumber,
            nextServerRole: 'host',
            phase: 'match_over',
            bannerEn: this.pointBannerEn,
            bannerZh: this.pointBannerZh,
          });
        }

        this.phase = 'match_over';
        if (pWonMatch) soundEngine.playCrowdApplause(true);
        this.emitHud();

        const tier =
          DIFFICULTY_TIERS.find((d) => d.id === this.config.difficulty) ?? DIFFICULTY_TIERS[1];
        const formatBonus = this.config.bestOf === 5 ? 1.5 : this.config.bestOf === 3 ? 1.25 : 1.0;
        const baseCoins = Math.round(
          (this.isOnline
            ? pWonMatch
              ? 240
              : 100
            : pWonMatch
            ? tier.rewardCoins
            : tier.rewardCoins * 0.35) * formatBonus
        );
        const bonus = this.winners * 8 + (this.topSpeedKmh >= 110 ? 25 : 0);

        const finalGameScores = this.gameScores.map((g) => ({ ...g }));
        const finalPlayerScore = this.playerScore;
        const finalCpuScore = this.cpuScore;
        const finalPlayerGames = this.playerGamesWon;
        const finalCpuGames = this.cpuGamesWon;

        setTimeout(() => {
          if (this.disposed) return;
          this.onMatchEnd({
            won: pWonMatch,
            playerScore: finalPlayerScore,
            cpuScore: finalCpuScore,
            playerGamesWon: finalPlayerGames,
            cpuGamesWon: finalCpuGames,
            bestOf: this.config.bestOf,
            pointsToWin: this.config.pointsToWin,
            gameScores: finalGameScores,
            longestRally: this.longestRally,
            totalShots: this.totalShots,
            winners: this.winners,
            smashes: this.smashes,
            topSpeedKmh: this.topSpeedKmh,
            peakSpinRpm: this.peakSpinRpm,
            coinsEarned: baseCoins + bonus,
            mode: this.config.mode,
            difficulty: this.config.difficulty,
            cpuName: this.config.cpuAthlete.name,
            tournamentRound: this.config.tournamentRound,
            isOnline1v1: this.isOnline,
          });
        }, 950);
        return;
      }

      // Multi-game intermission (2 seconds) before starting the next game
      if (pWonGame) soundEngine.playCrowdApplause(true);
      this.pointBannerEn = `Game ${this.currentGameNumber} Complete: ${this.playerScore}–${this.cpuScore} — Next Game Starting`;
      this.pointBannerZh = `第 ${this.currentGameNumber} 局结束：${this.playerScore}–${this.cpuScore} — 即将开始下一局`;
      const nextGameInitialServer: 'player' | 'cpu' =
        this.initialServer === 'player' ? 'cpu' : 'player';

      if (this.isOnline) {
        peerSession.send({
          type: 'point_award',
          winnerRole: winner === 'player' ? 'host' : 'guest',
          reasonEn,
          reasonZh,
          hostScore: this.playerScore,
          guestScore: this.cpuScore,
          hostGames: this.playerGamesWon,
          guestGames: this.cpuGamesWon,
          gameScores: this.gameScores.map((g) => ({ ...g })),
          currentGameNumber: this.currentGameNumber,
          nextServerRole: nextGameInitialServer === 'player' ? 'host' : 'guest',
          phase: 'game_over',
          bannerEn: this.pointBannerEn,
          bannerZh: this.pointBannerZh,
        });
      }

      this.phase = 'game_over';
      this.phaseTimer = 2.0;
      this.emitHud();
      return;
    }

    if (this.isOnline) {
      const nextSrv = this.computeNextServer();
      peerSession.send({
        type: 'point_award',
        winnerRole: winner === 'player' ? 'host' : 'guest',
        reasonEn,
        reasonZh,
        hostScore: this.playerScore,
        guestScore: this.cpuScore,
        hostGames: this.playerGamesWon,
        guestGames: this.cpuGamesWon,
        gameScores: this.gameScores.map((g) => ({ ...g })),
        currentGameNumber: this.currentGameNumber,
        nextServerRole: nextSrv === 'player' ? 'host' : 'guest',
        phase: 'point_over',
        bannerEn: this.pointBannerEn,
        bannerZh: this.pointBannerZh,
      });
    }

    this.phase = 'point_over';
    this.phaseTimer = 1.35;
    this.emitHud();
  }

  private computeNextServer(): 'player' | 'cpu' {
    const total = this.playerScore + this.cpuScore;
    const target = this.config.pointsToWin;
    const deuceStart = (target - 1) * 2;
    const other: 'player' | 'cpu' = this.initialServer === 'player' ? 'cpu' : 'player';

    if (total >= deuceStart) {
      // Deuce (5–5 in 6-pt, 10–10 in 11-pt): alternate every 1 point seamlessly
      const baseParity = Math.floor(deuceStart / 2) % 2;
      const parity = (baseParity + (total - deuceStart)) % 2;
      return parity === 0 ? this.initialServer : other;
    }
    // Regulation: serve switches every 2 points
    const block = Math.floor(total / 2);
    return block % 2 === 0 ? this.initialServer : other;
  }

  private updateFootwork(dt: number): void {
    const kb = this.settings.keybinds;
    const moveSpeed = 2.6 + (this.config.playerAthlete.stats.speed - 70) * 0.035;

    let manualX = 0;
    let manualZ = 0;
    if (this.keysHeld.has(kb.moveLeft)) manualX -= 1;
    if (this.keysHeld.has(kb.moveRight)) manualX += 1;
    if (this.keysHeld.has(kb.moveUp)) manualZ -= 1;
    if (this.keysHeld.has(kb.moveDown)) manualZ += 1;

    const isManual = manualX !== 0 || manualZ !== 0;

    if (this.stepAroundTimer > 0) {
      this.stepAroundTimer = Math.max(0, this.stepAroundTimer - dt);
      this.playerPos.x += this.stepAroundDir * 3.1 * dt;
    } else if (isManual) {
      this.manualMoveTimer = 0.45;
      const len = Math.hypot(manualX, manualZ) || 1;
      this.playerPos.x += (manualX / len) * moveSpeed * dt;
      this.playerPos.z += (manualZ / len) * moveSpeed * dt;
    } else {
      this.manualMoveTimer = Math.max(0, this.manualMoveTimer - dt);
      if (this.settings.autoPositioning && this.manualMoveTimer <= 0 && this.phase === 'rally') {
        // Smooth Auto-Positioning tracks predicted incoming hit zone or recovers to home stance
        let desiredX = 0;
        let desiredZ = TABLE_HALF_L + 0.72;

        if (this.ball.active && this.ball.lastHitter === 'cpu') {
          const pred = predictBallLanding(this.ball, 'player', this.config.spinMultiplier);
          if (pred) {
            const handSign = this.config.playerAthlete.dominantHand === 'right' ? 1 : -1;
            // Offset slightly so player can hit comfortably on forehand or backhand
            desiredX = THREE.MathUtils.clamp(pred.hitPoint.x - handSign * 0.14, -1.15, 1.15);
            desiredZ =
              pred.z < 0.72
                ? TABLE_HALF_L + 0.45 // step in for short ball!
                : THREE.MathUtils.clamp(pred.hitPoint.z + 0.56, TABLE_HALF_L + 0.52, TABLE_HALF_L + 1.35);
          }
        }
        const trackRate = 4.6 + (this.config.playerAthlete.stats.speed - 75) * 0.06;
        this.playerPos.x = THREE.MathUtils.lerp(this.playerPos.x, desiredX, Math.min(1, dt * trackRate));
        this.playerPos.z = THREE.MathUtils.lerp(this.playerPos.z, desiredZ, Math.min(1, dt * trackRate * 0.85));
      }
    }

    // Clamp player inside court arena
    this.playerPos.x = THREE.MathUtils.clamp(this.playerPos.x, -1.65, 1.65);
    this.playerPos.z = THREE.MathUtils.clamp(this.playerPos.z, TABLE_HALF_L + 0.34, TABLE_HALF_L + 1.85);
  }

  private updateCpuMovementAndHit(dt: number): void {
    // In Online 1v1 mode, smoothly interpolate opponent position from streamed WebRTC pose packets
    if (this.isOnline) {
      this.cpuPos.x = THREE.MathUtils.lerp(this.cpuPos.x, this.remoteTargetPos.x, Math.min(1, dt * 14));
      this.cpuPos.z = THREE.MathUtils.lerp(this.cpuPos.z, this.remoteTargetPos.z, Math.min(1, dt * 14));
      this.cpuRig.root.position.set(this.cpuPos.x, 0, this.cpuPos.z);
      return;
    }

    const tier = this.ai.getTier();
    let desiredX = 0;
    let desiredZ = -(TABLE_HALF_L + 0.74);

    if (this.ball.active && this.ball.lastHitter === 'player') {
      const pred = predictBallLanding(this.ball, 'cpu', this.config.spinMultiplier);
      if (pred) {
        desiredX = THREE.MathUtils.clamp(pred.hitPoint.x, -1.45, 1.45);
        desiredZ =
          pred.z > -0.7
            ? -(TABLE_HALF_L + 0.42)
            : THREE.MathUtils.clamp(pred.hitPoint.z - 0.52, -(TABLE_HALF_L + 1.45), -(TABLE_HALF_L + 0.5));
      }
    }

    const dx = desiredX - this.cpuPos.x;
    const dz = desiredZ - this.cpuPos.z;
    const maxStep = tier.moveSpeed * dt;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.001) {
      const step = Math.min(dist, maxStep);
      this.cpuPos.x += (dx / dist) * step;
      this.cpuPos.z += (dz / dist) * step;
    }

    this.cpuRig.root.position.set(this.cpuPos.x, 0, this.cpuPos.z);

    // Check if CPU should strike the ball
    if (
      this.phase === 'rally' &&
      this.ball.active &&
      this.ball.lastHitter === 'player' &&
      this.ball.bouncesOnCpuSide >= 1 &&
      !this.cpuHasSwungThisRally
    ) {
      this.cpuDecisionCooldown -= dt;
      const inStrikeZ = this.ball.pos.z <= -0.18 && (this.ball.pos.z <= this.cpuPos.z + 0.65 || this.ball.vel.y < 0);
      const reach = 0.92 + tier.accuracy * 0.28;
      const canReach = Math.abs(this.ball.pos.x - this.cpuPos.x) <= reach && this.ball.pos.y > 0.42;

      if (this.cpuDecisionCooldown <= 0 && inStrikeZ && canReach) {
        this.cpuHasSwungThisRally = true;
        const decision = this.ai.decideRallyShot(
          this.ball,
          this.playerPos.x,
          this.rallyCount,
          this.lastPlayerShotWasFast
        );
        const shot = this.ai.executeShot(
          this.ball.pos.clone(),
          decision,
          this.config.speedMultiplier,
          this.config.spinMultiplier
        );

        this.ball.vel.copy(shot.vel);
        this.ball.spin.copy(shot.spin);
        this.ball.lastHitter = 'cpu';
        this.ball.isServeBall = false;
        this.ball.bouncesOnPlayerSide = 0;
        this.ball.bouncesOnCpuSide = 0;
        this.ball.clippedNet = false;

        this.rallyCount += 1;
        this.totalShots += 1;
        this.longestRally = Math.max(this.longestRally, this.rallyCount);
        this.tutorialPromptedThisShot = false;

        const isForehand = this.ball.pos.x <= this.cpuPos.x;
        this.cpuRig.triggerSwing(
          isForehand,
          decision.shotType === 'flat_smash' || decision.shotType === 'power_loop' ? 1.25 : 0.85
        );

        soundEngine.playPaddleHit({
          power: decision.shotType === 'flat_smash' ? 1.15 : 0.8,
          spin: Math.min(1, shot.spinRpm / 3400),
          isSmash: decision.shotType === 'flat_smash',
        });

        this.recordTelemetry('cpu', decision.shotType, shot, decision.targetX, decision.targetZ);
      }
    }
  }

  private updateCameraAndForegroundPaddle(dt: number): void {
    const heightOffset = ((this.config.playerAthlete.heightCm - 178) / 100) * 0.45;
    const isPlayerServing =
      (this.phase === 'serve_ready' || this.phase === 'serve_toss') &&
      this.server === 'player';

    // True First-Person Camera positioning
    const targetCamX = this.playerPos.x * 0.88 + this.aimNormX * 0.08;
    const targetCamY = (isPlayerServing ? 1.38 : 1.54) + heightOffset + Math.sin(this.elapsed * 2.6) * 0.008;
    const targetCamZ = isPlayerServing ? TABLE_HALF_L + 0.48 : this.playerPos.z + 0.14;

    this.camera.position.x = THREE.MathUtils.lerp(this.camera.position.x, targetCamX, Math.min(1, dt * 10));
    this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, targetCamY, Math.min(1, dt * 10));
    this.camera.position.z = THREE.MathUtils.lerp(this.camera.position.z, targetCamZ, Math.min(1, dt * 10));

    // Smooth look target toward opponent half + subtle ball tracking
    const lookX = this.aimNormX * 0.24 + (this.ball.active ? this.ball.pos.x * 0.16 : 0);
    const lookY = isPlayerServing ? TABLE_Y + 0.08 : TABLE_Y + 0.18 + this.aimNormY * 0.06;
    const lookZ = isPlayerServing ? -0.35 : -0.68;
    this.camera.lookAt(lookX, lookY, lookZ);

    // Position 3D Foreground Paddle relative to camera
    const handSign = this.config.playerAthlete.dominantHand === 'right' ? 1 : -1;
    const isPenhold = this.config.playerAthlete.grip === 'penhold';

    let localX = handSign * (isPlayerServing ? 0.26 : 0.34);
    let localY = isPlayerServing ? -0.25 : -0.27;
    let localZ = isPlayerServing ? -0.56 : -0.64;

    let rotX = -0.38;
    let rotY = handSign * -0.45;
    let rotZ = isPenhold ? handSign * 2.35 : handSign * 0.55;

    // Anticipate forehand / backhand side during rally
    if (this.phase === 'rally' && this.ball.active && this.ball.lastHitter === 'cpu') {
      const ballOnBackhand = (this.ball.pos.x - this.playerPos.x) * handSign < -0.1 && this.stepAroundTimer <= 0;
      if (ballOnBackhand) {
        localX = -handSign * 0.12;
        localY = -0.23;
        rotY = handSign * 0.72;
        rotZ = isPenhold ? handSign * 1.9 : -handSign * 0.65;
      }
    }

    // Charge pull-back visual cue when holding [J]
    if (this.isChargingAttack) {
      const charge = THREE.MathUtils.clamp((performance.now() - this.attackChargeStart) / 550, 0, 1);
      localX += handSign * charge * 0.14;
      localY -= charge * 0.06;
      localZ += charge * 0.1;
      rotY -= handSign * charge * 0.55;
      rotX -= charge * 0.25;
    }

    // Smooth active swing arc
    if (this.paddleSwingTimer > 0) {
      this.paddleSwingTimer = Math.max(0, this.paddleSwingTimer - dt);
      const p = 1 - this.paddleSwingTimer / this.paddleSwingDuration; // 0 -> 1
      const arc = Math.sin(p * Math.PI);
      const dir = this.paddleSwingForehand ? 1 : -1;

      localX += -handSign * dir * arc * 0.38 * this.paddleSwingPower;
      localY += arc * 0.18 * this.paddleSwingPower;
      localZ -= arc * 0.26 * this.paddleSwingPower;
      rotX += arc * 0.62 * this.paddleSwingPower;
      rotY += handSign * dir * arc * 0.95;
    }

    const offset = new THREE.Vector3(localX, localY, localZ).applyQuaternion(this.camera.quaternion);
    const targetPaddlePos = this.camera.position.clone().add(offset);
    this.playerPaddle.group.position.lerp(targetPaddlePos, Math.min(1, dt * 18));

    const targetQuat = this.camera.quaternion.clone().multiply(
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rotX, rotY, rotZ))
    );
    this.playerPaddle.group.quaternion.slerp(targetQuat, Math.min(1, dt * 18));
  }

  private updateTrailGeometry(): void {
    const posArr = new Float32Array(this.trailPoints.length * 3);
    for (let i = 0; i < this.trailPoints.length; i++) {
      posArr[i * 3] = this.trailPoints[i].x;
      posArr[i * 3 + 1] = this.trailPoints[i].y;
      posArr[i * 3 + 2] = this.trailPoints[i].z;
    }
    this.trailLine.geometry.dispose();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    this.trailLine.geometry = g;
  }

  private updateIndicators(): void {
    // Opponent-side target reticle (crosshair projection)
    const { targetX, targetZ } = this.getAimTargetOnOpponentTable();
    this.aimReticleGroup.position.set(targetX, TABLE_Y + 0.004, targetZ);
    this.aimReticleGroup.visible =
      this.phase === 'serve_ready' || this.phase === 'rally';

    // Incoming landing spot indicator on player's side
    if (
      this.settings.landingIndicator &&
      this.phase === 'rally' &&
      this.ball.active &&
      this.ball.lastHitter === 'cpu' &&
      this.ball.bouncesOnPlayerSide === 0
    ) {
      const pred = predictBallLanding(this.ball, 'player', this.config.spinMultiplier);
      if (pred && pred.willLandOnTable) {
        this.landingRingGroup.visible = true;
        this.landingRingGroup.position.set(pred.x, TABLE_Y + 0.004, pred.z);
        const pulse = 1 + Math.sin(this.elapsed * 14) * 0.12;
        this.landingOuterRing.scale.setScalar(pulse);

        // Color inner ring by incoming spin
        const innerMat = this.landingInnerRing.material as THREE.MeshBasicMaterial;
        if (this.lastTelemetry?.spinType === 'backspin') {
          innerMat.color.set('#38BDF8');
        } else if (this.lastTelemetry?.spinType === 'sidespin') {
          innerMat.color.set('#A78BFA');
        } else {
          innerMat.color.set('#FF7A3D');
        }
      } else {
        this.landingRingGroup.visible = false;
      }
    } else {
      this.landingRingGroup.visible = false;
    }
  }

  private checkTutorialDrillPause(): void {
    if (
      this.config.mode !== 'tutorial' ||
      !this.tutorialSlowMo ||
      this.tutorialPromptedThisShot ||
      this.phase !== 'rally' ||
      !this.ball.active ||
      this.ball.lastHitter !== 'cpu' ||
      this.ball.bouncesOnPlayerSide < 1
    ) {
      return;
    }

    const check = this.canPlayerStrikeBall();
    if (check.canHit && this.ball.pos.z > 0.45) {
      this.tutorialPromptedThisShot = true;
      this.tutorialPauseActive = true;

      if (this.ball.pos.z < 0.92) {
        this.tutorialTipEn =
          'Short ball over the table! Aim with mouse & press [X] for a Banana Flick, or [K] to Push.';
        this.tutorialTipZh =
          '台内短球来袭！移动鼠标选好落点，按 [X] 反手拧拉抢攻，或按 [K] 稳健搓球。';
      } else if (this.ball.pos.y > TABLE_Y + 0.34) {
        this.tutorialTipEn =
          'High pop-up! Aim at the open corner and press [J] to smash it away!';
        this.tutorialTipZh =
          '机会高球！准星指向空档，果断按 [J] 发动扣杀暴冲！';
      } else if (this.lastTelemetry && this.lastTelemetry.speedKmh >= 92) {
        this.tutorialTipEn =
          'Fast incoming loop! Tap [K] for an Active Block, or [J] to counter-drive.';
        this.tutorialTipZh =
          '对手高速强攻！按 [K] 近台快挡变线，或按 [J] 迎前反拉。';
      } else {
        this.tutorialTipEn =
          'Sweet-spot timing! Hold [J] for Power Loop, [K] to Push/Block, or [L] to Lob/Chop.';
        this.tutorialTipZh =
          '绝佳击球点！按 [J] 拉弧圈进攻，[K] 搓球/挡球，或 [L] 放高球/削球防守。';
      }
      this.emitHud();
    }
  }

  private loop = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const rawDt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;

    // FPS measurement
    this.fpsFrames += 1;
    this.fpsAcc += rawDt;
    if (this.fpsAcc >= 0.4) {
      this.fps = Math.round(this.fpsFrames / this.fpsAcc);
      this.fpsFrames = 0;
      this.fpsAcc = 0;
    }

    if (this.isPaused) {
      this.renderer.render(this.scene, this.camera);
      return;
    }

    // Determine effective time scale (Tutorial Slow-Mo when ball is incoming)
    let timeScale = 1.0;
    if (this.tutorialPauseActive) {
      timeScale = 0.0;
    } else if (
      this.config.mode === 'tutorial' &&
      this.tutorialSlowMo &&
      this.phase === 'rally' &&
      this.ball.active &&
      this.ball.lastHitter === 'cpu' &&
      this.ball.pos.z > -0.2
    ) {
      timeScale = 0.42;
    }

    const dt = rawDt * timeScale;
    this.elapsed += dt;

    // Radar banner timer
    if (this.radarTimer > 0) {
      this.radarTimer -= rawDt;
      if (this.radarTimer <= 0) {
        this.radarPopup = null;
      }
    }

    // Regenerate stamina smoothly
    const regenRate =
      9 + (this.config.playerAthlete.stats.stamina - 70) * 0.18;
    if (!this.isChargingAttack && this.stepAroundTimer <= 0) {
      this.stamina = Math.min(100, this.stamina + regenRate * dt);
    }

    // Stream local player pose (~18 Hz) over PeerJS data channel in Online 1v1
    if (this.isOnline && !this.peerDisconnected) {
      this.poseSendAcc += rawDt;
      if (this.poseSendAcc >= 0.055) {
        this.poseSendAcc = 0;
        peerSession.send({
          type: 'pose',
          x: this.playerPos.x,
          z: this.playerPos.z,
          timestamp: performance.now(),
        });
      }
    }

    // Handle phases
    if (this.phase === 'point_over') {
      this.phaseTimer -= rawDt;
      if (this.phaseTimer <= 0) {
        this.pointBannerEn = null;
        this.pointBannerZh = null;
        const nextServer =
          this.isOnline && this.onlineRole === 'guest' && this.pendingOnlineNextServer
            ? this.pendingOnlineNextServer
            : this.computeNextServer();
        this.pendingOnlineNextServer = null;
        this.prepareServe(nextServer);
      }
    } else if (this.phase === 'game_over') {
      this.phaseTimer -= rawDt;
      if (this.phaseTimer <= 0) {
        this.pointBannerEn = null;
        this.pointBannerZh = null;
        this.initialServer =
          this.isOnline && this.onlineRole === 'guest' && this.pendingOnlineNextServer
            ? this.pendingOnlineNextServer
            : this.initialServer === 'player'
            ? 'cpu'
            : 'player';
        this.pendingOnlineNextServer = null;
        this.playerScore = 0;
        this.cpuScore = 0;
        this.currentGameNumber += 1;
        this.stamina = 100;
        this.prepareServe(this.initialServer);
      }
    } else if (this.phase === 'serve_ready') {
      if (this.server === 'cpu') {
        if (!this.isOnline) {
          this.cpuServeDelay -= dt;
          if (this.cpuServeDelay <= 0) {
            this.executeCpuServe();
          }
        } else {
          // Online opponent is serving — keep ball near opponent's hand until shot packet arrives
          this.updateCpuMovementAndHit(dt);
          this.ball.pos.set(this.cpuPos.x + 0.14, TABLE_Y + 0.24, -(TABLE_HALF_L + 0.18));
        }
      } else {
        // Gentle idle bob of ball in hand
        const handSign = this.config.playerAthlete.dominantHand === 'right' ? 1 : -1;
        this.ball.pos.set(
          this.playerPos.x - handSign * 0.19,
          TABLE_Y + 0.21 + Math.sin(this.elapsed * 4) * 0.012,
          TABLE_HALF_L + 0.18
        );
      }
    } else if (this.phase === 'serve_toss') {
      this.serveTossTimer += dt;
      this.ball.vel.y -= 9.81 * dt;
      this.ball.pos.addScaledVector(this.ball.vel, dt);
      if (this.serveTossTimer >= 0.32) {
        this.executePlayerServeHit();
      }
    } else if (this.phase === 'rally') {
      this.updateFootwork(dt);
      this.updateCpuMovementAndHit(dt);

      // Step ball physics in crisp substeps (4 substeps per frame for razor accuracy)
      const substeps = 4;
      const subDt = dt / substeps;
      for (let s = 0; s < substeps; s++) {
        if (!this.ball.active) break;
        const evt = stepBallPhysics(this.ball, subDt, this.config.spinMultiplier);

        if (evt.clippedNet) {
          soundEngine.playNetClip();
        }
        if (evt.bouncedTable) {
          soundEngine.playTableBounce(evt.bounceIntensity ?? 0.8);

          // Check double bounce rules
          if (evt.bouncedTable === 'player' && this.ball.bouncesOnPlayerSide >= 2) {
            if (this.ball.lastHitter === 'player') {
              this.awardPoint('cpu', 'Double Bounce on Serve', '发球本方连跳');
            } else {
              this.awardPoint('cpu', 'Missed Return', '未接住来球');
            }
            break;
          }
          if (evt.bouncedTable === 'cpu' && this.ball.bouncesOnCpuSide >= 2) {
            if (this.ball.lastHitter === 'cpu') {
              this.awardPoint('player', 'CPU Serve Fault', '对手发球失误');
            } else {
              this.awardPoint('player', 'Clean Winner!', '制胜分！');
            }
            break;
          }
          // Non-serve shot hitting own side first
          if (!this.ball.isServeBall && evt.bouncedTable === this.ball.lastHitter) {
            if (this.ball.lastHitter === 'player') {
              this.awardPoint('cpu', 'Shot Into Net / Own Side', '回球下网');
            } else {
              this.awardPoint('player', 'CPU Hit Net', '对手回球下网');
            }
            break;
          }
        }

        if (evt.hitFloor || evt.outOfBounds) {
          if (this.ball.lastHitter === 'player') {
            if (this.ball.bouncesOnCpuSide >= 1) {
              this.awardPoint('player', 'Clean Winner!', '制胜分！');
            } else if (this.ball.clippedNet) {
              this.awardPoint('cpu', 'Net Fault', '回球下网');
            } else {
              this.awardPoint('cpu', 'Shot Out of Bounds', '回球出界');
            }
          } else {
            if (this.ball.bouncesOnPlayerSide >= 1) {
              this.awardPoint('cpu', 'CPU Winner', '对手制胜分');
            } else if (this.ball.clippedNet) {
              this.awardPoint('player', 'CPU Net Fault', '对手下网');
            } else {
              this.awardPoint('player', 'CPU Shot Out', '对手出界');
            }
          }
          break;
        }
      }

      // Check buffered player shot input
      if (this.queuedInput && this.ball.active) {
        if (this.elapsed > this.queuedInput.expiresAt) {
          this.queuedInput = null;
        } else {
          this.attemptPlayerShot(this.queuedInput.action, this.queuedInput.chargeRatio);
        }
      }

      // Auto-release charged [J] if held past sweet-spot and ball is about to pass player
      if (
        this.isChargingAttack &&
        this.ball.active &&
        this.ball.lastHitter === 'cpu' &&
        this.ball.bouncesOnPlayerSide >= 1 &&
        this.ball.pos.z >= this.playerPos.z - 0.16
      ) {
        const heldSec = (performance.now() - this.attackChargeStart) / 1000;
        const chargeRatio = THREE.MathUtils.clamp((heldSec - 0.12) / 0.45, 0, 1);
        this.isChargingAttack = false;
        this.attemptPlayerShot('attack', chargeRatio);
      }

      this.checkTutorialDrillPause();

      // Update ball motion trail
      if (this.ball.active) {
        this.trailPoints.push(this.ball.pos.clone());
        if (this.trailPoints.length > 18) {
          this.trailPoints.shift();
        }
        this.updateTrailGeometry();
      }
    }

    // Update 3D visuals
    this.ballMesh.position.copy(this.ball.pos);
    this.ballMesh.visible =
      this.phase !== 'point_over' &&
      this.phase !== 'game_over' &&
      this.phase !== 'match_over';
    const onTableShadow =
      Math.abs(this.ball.pos.x) <= TABLE_HALF_W &&
      Math.abs(this.ball.pos.z) <= TABLE_HALF_L;
    this.ballShadowMesh.visible = this.ballMesh.visible && onTableShadow;
    this.ballShadowMesh.position.set(this.ball.pos.x, TABLE_Y + 0.0025, this.ball.pos.z);
    const shadowScale = THREE.MathUtils.clamp(1.2 - (this.ball.pos.y - TABLE_Y) * 0.55, 0.4, 1.15);
    this.ballShadowMesh.scale.setScalar(shadowScale);

    this.cpuRig.update(dt, this.elapsed);
    this.updateCameraAndForegroundPaddle(rawDt);
    this.updateIndicators();

    this.renderer.render(this.scene, this.camera);

    // Emit HUD at ~24Hz for smooth gauges without overwhelming React
    this.hudEmitAcc += rawDt;
    if (this.hudEmitAcc >= 0.042) {
      this.hudEmitAcc = 0;
      this.emitHud();
    }
  };

  private getSituationalPrompt(): {
    en: string;
    zh: string;
    recommended: LiveHudState['recommendedShot'];
  } {
    if (this.phase === 'serve_ready') {
      if (this.server === 'player') {
        return {
          en: 'Serving — Aim with mouse & press [K] Short Backspin · [L] Fast Long · [J] Sidespin',
          zh: '发球准备 — 鼠标瞄准落点，按 [K] 短下旋 · [L] 急长球 · [J] 侧旋发球',
          recommended: 'serve',
        };
      }
      return {
        en: 'Opponent serving — Read the spin & prepare to receive',
        zh: '对手发球中 — 观察旋转落点准备接发球',
        recommended: null,
      };
    }

    if (this.phase === 'serve_toss') {
      return { en: 'Tossing serve...', zh: '抛球发球中...', recommended: null };
    }

    if (this.phase === 'point_over') {
      return { en: 'Resetting for next point...', zh: '准备下一分...', recommended: null };
    }

    if (this.phase === 'game_over') {
      return {
        en: `Game ${this.currentGameNumber} complete — Switching sides for Game ${this.currentGameNumber + 1}...`,
        zh: `第 ${this.currentGameNumber} 局结束 — 即将开始第 ${this.currentGameNumber + 1} 局...`,
        recommended: null,
      };
    }

    if (this.ball.active && this.ball.lastHitter === 'cpu') {
      const check = this.canPlayerStrikeBall();
      if (check.canHit) {
        if (this.ball.pos.z < 0.92) {
          return {
            en: 'Short ball! Press [X] Banana Flick / Drop or [K] Push',
            zh: '台内短球！按 [X] 拧拉/摆短 或 [K] 搓球',
            recommended: 'flick',
          };
        }
        if (this.ball.pos.y > TABLE_Y + 0.34) {
          return {
            en: 'Opportunity ball! Hold [J] for Power Loop / Smash!',
            zh: '高球机会！按 [J] 强力暴冲扣杀！',
            recommended: 'attack',
          };
        }
        return {
          en: 'Ball in strike zone — Ready to strike!',
          zh: '进入击球区 — 立即挥拍回击！',
          recommended: 'attack',
        };
      }
      return {
        en: 'Ball incoming — Aim placement & time your stroke',
        zh: '来球逼近 — 鼠标预瞄落点，把握击球时机',
        recommended: null,
      };
    }

    return {
      en: this.settings.autoPositioning
        ? 'Auto-recovering — Adjust aim or press WASD anytime'
        : 'Recovering position — Move with WASD',
      zh: this.settings.autoPositioning
        ? '辅助回位中 — 随时可按 WASD 手动微调站位'
        : '回位中 — 使用 WASD 调整站位',
      recommended: null,
    };
  }

  private emitHud(): void {
    const prompt = this.getSituationalPrompt();
    const target = this.config.pointsToWin;
    const isDeuce = this.playerScore >= target - 1 && this.cpuScore >= target - 1;
    const chargeRatio = this.isChargingAttack
      ? THREE.MathUtils.clamp((performance.now() - this.attackChargeStart - 100) / 480, 0, 1)
      : 0;

    this.onHudUpdate({
      phase: this.phase,
      playerScore: this.playerScore,
      cpuScore: this.cpuScore,
      playerGamesWon: this.playerGamesWon,
      cpuGamesWon: this.cpuGamesWon,
      currentGameNumber: this.currentGameNumber,
      bestOf: this.config.bestOf,
      gameScores: this.gameScores.map((g) => ({ ...g })),
      pointsToWin: target,
      server: this.server,
      isDeuce,
      rallyCount: this.rallyCount,
      stamina: Math.round(this.stamina),
      chargeRatio,
      isCharging: this.isChargingAttack,
      isSteppingAround: this.stepAroundTimer > 0,
      promptEn: prompt.en,
      promptZh: prompt.zh,
      pointBannerEn: this.pointBannerEn,
      pointBannerZh: this.pointBannerZh,
      lastTelemetry: this.lastTelemetry,
      radarPopup: this.radarPopup,
      aimNormX: this.aimNormX,
      aimNormY: this.aimNormY,
      fps: this.fps,
      isPaused: this.isPaused,
      tutorialPauseActive: this.tutorialPauseActive,
      tutorialTipEn: this.tutorialTipEn,
      tutorialTipZh: this.tutorialTipZh,
      tutorialSlowMo: this.tutorialSlowMo,
      canHitNow: this.canPlayerStrikeBall().canHit,
      recommendedShot: prompt.recommended,
    });
  }
}
