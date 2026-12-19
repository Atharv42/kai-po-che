import { SoundEngine } from '../audio/SoundEngine';
import {
  CAREER_STAGES,
  FIRKI_CATALOG,
  KITE_CATALOG,
  MANJHA_CATALOG,
  RIVAL_COLOR_SETS,
  RIVAL_NAMES,
} from '../data/catalog';
import {
  isStageUnlocked,
  loadCustomDesign,
  loadProgress,
  saveCustomDesign,
  saveProgress,
} from '../data/storage';
import { THEMES } from '../data/themes';
import type {
  AIPersonality,
  BannerEvent,
  CareerStage,
  CustomKiteDesign,
  FirkiId,
  Firework,
  FloatingCallout,
  GameMode,
  HUDSnapshot,
  InputState,
  KiteEntity,
  KiteId,
  ManjhaId,
  MatchResult,
  MatchStats,
  ObjectiveProgress,
  Particle,
  PechState,
  PlayerProgress,
  ScreenState,
  ThemeId,
  WindState,
} from '../types/game';
import {
  DUAL_ANCHOR_POS,
  type KiteNetSnapshot,
  type NetWindPayload,
  type PechContactReport,
  type PechResolvedPayload,
  type PlayerSlot,
  type RoomStatePayload,
  type RoundStartPayload,
  type ServerPechPayload,
} from '../types/multiplayer';
import { updateAIControl } from './ai';
import { updateKiteAerodynamics, updateKiteTail } from './aerodynamics';
import { checkPatangLootna, detectSweptStringClashes } from './collision';
import { clamp, dist, lerp, lerpAngle, randRange, wrapAngle, WORLD_H, WORLD_W } from './math';
import { createPechState, updatePechClash } from './pech';
import { GameRenderer, type CameraState } from './renderer';
import { createKiteString, severKiteString, updateKiteString } from './string';
import { createWindState, updateWind } from './wind';

type HudListener = (snapshot: HUDSnapshot) => void;
type ProgressListener = (progress: PlayerProgress) => void;

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private renderer = new GameRenderer();
  private sound: SoundEngine;
  private onHud: HudListener;
  private onProgress: ProgressListener;

  private progress: PlayerProgress;
  private customDesign: CustomKiteDesign;
  private screen: ScreenState = 'title';
  private mode: GameMode = 'quick_duel';
  private themeId: ThemeId = 'ahmedabad';
  private activeStage: CareerStage | null = null;

  private wind: WindState = createWindState(72, false);
  private kites: KiteEntity[] = [];
  private pechMap = new Map<string, PechState>();
  private particles: Particle[] = [];
  private fireworks: Firework[] = [];
  private fireworkTimer = 1.2;

  private camera: CameraState = {
    x: WORLD_W * 0.5,
    y: WORLD_H * 0.5,
    zoom: 1,
    shake: 0,
  };

  private input: InputState = {
    left: false,
    right: false,
    kheech: false,
    dheel: false,
    pointerActive: false,
    pointerWorldX: WORLD_W * 0.5,
    pointerWorldY: 260,
    touchSteer: 0,
  };
  private touchKheech = false;
  private touchDheel = false;
  private mouseKheech = false;
  private mouseDheel = false;

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private cssWidth = WORLD_W;
  private cssHeight = WORLD_H;
  private resizeObserver: ResizeObserver | null = null;

  // Match state & juice
  private cutCamTimer = 0;
  private matchGraceTimer = 0;
  private cutCamFocusX = WORLD_W * 0.5;
  private cutCamFocusY = WORLD_H * 0.42;
  private banner: BannerEvent | null = null;
  private bannerSeq = 1;
  private pendingResultTimer = 0;
  private pendingVictory = false;
  private pendingReason = '';
  private matchResult: MatchResult | null = null;
  private stats: MatchStats = this.emptyStats(2);
  private waveSpawnsLeft = 0;
  private showHints = true;
  private lastDheelCounterSound = 0;
  private hudEmitAccum = 0;
  private kiteSeq = 1;
  private ghostCleanup: Array<() => void> = [];

  // Multiplayer (Chhat Duel) state — completely isolated from single-player paths
  private mpRoom: RoomStatePayload | null = null;
  private mpMySlot: PlayerSlot | null = null;
  private mpPingMs = 0;
  private mpSendAccum = 0;
  private mpSeq = 1;
  private mpTargetWind: NetWindPayload | null = null;
  private mpRemoteBuffer: Array<KiteNetSnapshot & { receivedAt: number }> = [];
  private mpPechCooldown = 0;
  private mpPendingResult: MatchResult | null = null;
  private mpCalloutCooldown = 0;
  private mpCallbacks: {
    onSendState?: (snap: KiteNetSnapshot) => void;
    onPechContact?: (report: PechContactReport) => void;
  } = {};
  private floatingCallouts: FloatingCallout[] = [];
  private calloutSeq = 1;

  constructor(
    canvas: HTMLCanvasElement,
    onHud: HudListener,
    onProgress: ProgressListener
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not acquire 2D canvas context');
    }
    this.ctx = context;
    this.onHud = onHud;
    this.onProgress = onProgress;
    this.progress = loadProgress();
    this.customDesign = loadCustomDesign();
    this.sound = new SoundEngine(this.progress.muted);

    this.setupResize();
    this.bindInputs();
    this.spawnShowcaseSky();
    this.onProgress({ ...this.progress });
    this.emitHud();
  }

  private emptyStats(totalKites: number): MatchStats {
    return {
      cuts: 0,
      dheelWins: 0,
      pechWins: 0,
      loots: 0,
      selfSnaps: 0,
      score: 0,
      coinsEarned: 0,
      durationSec: 0,
      placement: totalKites,
      totalKites,
    };
  }

  public start(): void {
    if (this.rafId !== null) return;
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
      this.update(dt);
      this.render();
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.resizeObserver?.disconnect();
    this.ghostCleanup.forEach((fn) => fn());
    this.ghostCleanup = [];
    this.sound.dispose();
  }

  private setupResize(): void {
    const updateSize = () => {
      const rect = this.canvas.parentElement?.getBoundingClientRect();
      const w = Math.max(320, Math.floor(rect?.width ?? window.innerWidth));
      const h = Math.max(320, Math.floor(rect?.height ?? window.innerHeight));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.cssWidth = w;
      this.cssHeight = h;
      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
      this.canvas.style.width = `${w}px`;
      this.canvas.style.height = `${h}px`;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    updateSize();
    this.resizeObserver = new ResizeObserver(updateSize);
    if (this.canvas.parentElement) {
      this.resizeObserver.observe(this.canvas.parentElement);
    }
    window.addEventListener('resize', updateSize);
    this.ghostCleanup.push(() => window.removeEventListener('resize', updateSize));
  }

  private bindInputs(): void {
    const onKeyDown = (e: KeyboardEvent) => {
      this.sound.unlock();
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', ' '].includes(e.key)) {
        if (this.screen === 'playing') e.preventDefault();
      }
      const k = e.key.toLowerCase();
      if (k === 'a' || e.key === 'ArrowLeft') this.input.left = true;
      if (k === 'd' || e.key === 'ArrowRight') this.input.right = true;
      if (k === 'w' || e.key === 'ArrowUp' || e.key === ' ') this.input.kheech = true;
      if (k === 's' || e.key === 'ArrowDown' || k === 'shift') this.input.dheel = true;
      if (k === 'escape' || k === 'p') {
        if (this.screen === 'playing') this.pauseGame();
        else if (this.screen === 'paused') this.resumeGame();
      }
      if (k === 'm') {
        this.toggleMute();
      }
      if (k === 'h') {
        this.showHints = !this.showHints;
        this.emitHud();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'a' || e.key === 'ArrowLeft') this.input.left = false;
      if (k === 'd' || e.key === 'ArrowRight') this.input.right = false;
      if (k === 'w' || e.key === 'ArrowUp' || e.key === ' ') this.input.kheech = false;
      if (k === 's' || e.key === 'ArrowDown' || k === 'shift') this.input.dheel = false;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (this.screen !== 'playing') return;
      const rect = this.canvas.getBoundingClientRect();
      const pt = this.renderer.screenToWorld(e.clientX, e.clientY, rect);
      this.input.pointerActive = true;
      this.input.pointerWorldX = pt.x;
      this.input.pointerWorldY = pt.y;
    };

    const onPointerDown = (e: PointerEvent) => {
      this.sound.unlock();
      if (this.screen !== 'playing') return;
      const rect = this.canvas.getBoundingClientRect();
      const pt = this.renderer.screenToWorld(e.clientX, e.clientY, rect);
      this.input.pointerActive = true;
      this.input.pointerWorldX = pt.x;
      this.input.pointerWorldY = pt.y;

      if (e.pointerType === 'mouse') {
        if (e.button === 0) this.mouseKheech = true;
        if (e.button === 2) this.mouseDheel = true;
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') {
        if (e.button === 0) this.mouseKheech = false;
        if (e.button === 2) this.mouseDheel = false;
      }
    };

    const onContextMenu = (e: MouseEvent) => {
      if (this.screen === 'playing') e.preventDefault();
    };

    const onBlur = () => {
      this.input.left = false;
      this.input.right = false;
      this.input.kheech = false;
      this.input.dheel = false;
      this.mouseKheech = false;
      this.mouseDheel = false;
      this.touchKheech = false;
      this.touchDheel = false;
      this.input.touchSteer = 0;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('blur', onBlur);
    this.canvas.addEventListener('pointermove', onPointerMove);
    this.canvas.addEventListener('pointerdown', onPointerDown);
    this.canvas.addEventListener('contextmenu', onContextMenu);

    this.ghostCleanup.push(() => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('blur', onBlur);
      this.canvas.removeEventListener('pointermove', onPointerMove);
      this.canvas.removeEventListener('pointerdown', onPointerDown);
      this.canvas.removeEventListener('contextmenu', onContextMenu);
    });
  }

  // --- Public UI Controls ---

  public setTouchSteer(val: number): void {
    this.sound.unlock();
    this.input.touchSteer = clamp(val, -1, 1);
    if (Math.abs(val) > 0.05) this.input.pointerActive = false;
  }

  public setTouchKheech(active: boolean): void {
    this.sound.unlock();
    this.touchKheech = active;
  }

  public setTouchDheel(active: boolean): void {
    this.sound.unlock();
    this.touchDheel = active;
  }

  public openScreen(screen: ScreenState): void {
    this.sound.unlock();
    this.sound.playClick();
    this.screen = screen;
    if (screen === 'title') {
      this.activeStage = null;
      this.spawnShowcaseSky();
    }
    this.emitHud();
  }

  public setPreviewTheme(themeId: ThemeId): void {
    this.sound.unlock();
    this.sound.playClick();
    this.themeId = themeId;
    if (themeId === 'jaipur') {
      this.spawnFirework();
    }
    this.emitHud();
  }

  public toggleMute(): void {
    this.sound.unlock();
    const muted = this.sound.toggleMute();
    this.progress = { ...this.progress, muted };
    saveProgress(this.progress);
    this.onProgress({ ...this.progress });
    this.emitHud();
  }

  public toggleHints(): void {
    this.showHints = !this.showHints;
    this.emitHud();
  }

  public pauseGame(): void {
    if (this.screen !== 'playing') return;
    if (this.mode === 'chhat_duel') return; // Multiplayer matches cannot be locally paused
    this.screen = 'paused';
    this.emitHud();
  }

  // --- Multiplayer (Chhat Duel) Integration API ---

  public setMultiplayerCallbacks(callbacks: {
    onSendState?: (snap: KiteNetSnapshot) => void;
    onPechContact?: (report: PechContactReport) => void;
  }): void {
    this.mpCallbacks = callbacks;
  }

  public setMultiplayerPing(pingMs: number): void {
    this.mpPingMs = pingMs;
  }

  public syncRoomMetadata(room: RoomStatePayload | null, mySlot: PlayerSlot | null): void {
    this.mpRoom = room;
    this.mpMySlot = mySlot;
    if (room && this.screen === 'friends_lobby') {
      this.themeId = room.themeId;
    }
    if (room && this.matchResult && this.matchResult.mode === 'chhat_duel' && mySlot !== null) {
      const oppSlot: PlayerSlot = mySlot === 0 ? 1 : 0;
      const me = room.players[mySlot];
      const opp = room.players[oppSlot];
      this.matchResult = {
        ...this.matchResult,
        multiplayer: {
          roomCode: room.code,
          format: room.format,
          myName: me?.nickname ?? 'You',
          opponentName: opp?.nickname ?? 'Friend',
          myRounds: me?.roundWins ?? 0,
          opponentRounds: opp?.roundWins ?? 0,
          longestPechSec: this.matchResult.multiplayer?.longestPechSec ?? 0,
          myRematchReady: Boolean(me?.rematchReady),
          opponentRematchReady: Boolean(opp?.rematchReady),
          opponentConnected: Boolean(opp?.connected),
        },
      };
    }
    this.emitHud();
  }

  public getCustomDesign(): CustomKiteDesign {
    return { ...this.customDesign };
  }

  public setCustomDesign(design: CustomKiteDesign): CustomKiteDesign {
    this.customDesign = saveCustomDesign(design);
    this.sound.playCoinPickup();
    this.emitHud();
    return { ...this.customDesign };
  }

  public startChhatDuelRound(
    room: RoomStatePayload,
    mySlot: PlayerSlot,
    payload: RoundStartPayload
  ): void {
    this.sound.unlock();
    this.mode = 'chhat_duel';
    this.mpRoom = room;
    this.mpMySlot = mySlot;
    this.themeId = payload.themeId;
    this.activeStage = null;
    this.matchResult = null;
    this.mpPendingResult = null;
    this.pendingResultTimer = 0;
    this.cutCamTimer = 0;
    this.matchGraceTimer = 1.4;
    this.mpPechCooldown = 0;
    this.mpRemoteBuffer = [];
    this.mpSendAccum = 0;
    this.mpSeq = 1;
    this.mpTargetWind = payload.wind;
    this.pechMap.clear();
    this.particles = [];
    this.fireworks = [];
    this.floatingCallouts = [];
    this.input.pointerActive = false;
    this.camera = { x: WORLD_W * 0.5, y: WORLD_H * 0.5, zoom: 1, shake: 0 };

    this.wind = {
      angle: payload.wind.angle,
      speed: payload.wind.speed,
      baseAngle: payload.wind.angle,
      baseSpeed: payload.wind.baseSpeed,
      gustIntensity: payload.wind.gustIntensity,
      gustPhase: payload.wind.gustPhase,
      time: payload.wind.time,
    };

    const oppSlot: PlayerSlot = mySlot === 0 ? 1 : 0;
    const me = room.players[mySlot];
    const opp = room.players[oppSlot];

    const myAnchor = DUAL_ANCHOR_POS[mySlot];
    const oppAnchor = DUAL_ANCHOR_POS[oppSlot];

    const myKite = this.buildKite(
      true,
      me?.nickname ?? 'You',
      me?.loadout.kiteId ?? this.progress.equippedKite,
      me?.loadout.manjhaId ?? this.progress.equippedManjha,
      me?.loadout.firkiId ?? this.progress.equippedFirki,
      myAnchor.x,
      myAnchor.y,
      myAnchor.spawnX,
      myAnchor.spawnY,
      'tactician',
      1.0,
      undefined,
      me?.loadout.customDesign ?? this.customDesign
    );

    const oppKiteId = opp?.loadout.kiteId ?? 'patang';
    const oppPalette =
      oppKiteId === myKite.kiteId
        ? RIVAL_COLOR_SETS[oppSlot === 0 ? 0 : 2]
        : { ...KITE_CATALOG[oppKiteId].palette };

    const oppKite = this.buildKite(
      false,
      opp?.nickname ?? 'Friend',
      oppKiteId,
      opp?.loadout.manjhaId ?? 'saddi',
      opp?.loadout.firkiId ?? 'bamboo',
      oppAnchor.x,
      oppAnchor.y,
      oppAnchor.spawnX,
      oppAnchor.spawnY,
      'tactician',
      1.0,
      oppPalette,
      opp?.loadout.customDesign
    );

    this.kites = mySlot === 0 ? [myKite, oppKite] : [oppKite, myKite];
    this.stats = this.emptyStats(2);
    this.stats.cuts = me?.cuts ?? 0;
    this.stats.dheelWins = me?.dheelWins ?? 0;

    const roundTitle =
      payload.format === 'bo3' && payload.scores[0] === 1 && payload.scores[1] === 1
        ? 'FINAL ROUND!'
        : `ROUND ${payload.roundNumber}!`;
    this.showBanner(roundTitle, `${me?.nickname ?? 'You'} vs ${opp?.nickname ?? 'Friend'}`, 'gold', 1.6);
    this.screen = 'playing';
    this.emitHud();
  }

  public applyRemoteWind(wind: NetWindPayload): void {
    if (this.mode !== 'chhat_duel') return;
    this.mpTargetWind = wind;
  }

  public pushRemoteSnapshot(snap: KiteNetSnapshot): void {
    if (this.mode !== 'chhat_duel' || this.mpMySlot === null || snap.slot === this.mpMySlot) return;
    const entry = { ...snap, receivedAt: performance.now() };
    this.mpRemoteBuffer.push(entry);
    if (this.mpRemoteBuffer.length > 14) {
      this.mpRemoteBuffer.shift();
    }
  }

  public applyServerPechState(payload: ServerPechPayload | { active: false }): void {
    if (this.mode !== 'chhat_duel' || this.mpMySlot === null) return;
    const p0 = this.mpMySlot === 0 ? this.kites.find((k) => k.isPlayer) : this.kites.find((k) => !k.isPlayer);
    const p1 = this.mpMySlot === 1 ? this.kites.find((k) => k.isPlayer) : this.kites.find((k) => !k.isPlayer);
    if (!p0 || !p1) return;

    if (!payload.active) {
      this.pechMap.clear();
      p0.activePechId = null;
      p1.activePechId = null;
      this.mpPechCooldown = 1.0;
      return;
    }

    const pechId = 'mp-pech';
    const existing = this.pechMap.get(pechId);
    const dheelSide =
      payload.dheelCounterSlot === null
        ? null
        : payload.dheelCounterSlot === 0
          ? 'A'
          : 'B';

    if (!existing) {
      p0.flashTimer = 0.22;
      p1.flashTimer = 0.22;
      this.emitSparks(payload.x, payload.y, 12, '#fde047');
    } else if (
      dheelSide !== existing.dheelCounterSide &&
      ((this.mpMySlot === 0 && dheelSide === 'A') || (this.mpMySlot === 1 && dheelSide === 'B'))
    ) {
      this.sound.playDheelCounterPing();
    }

    const synced: PechState = {
      id: pechId,
      kiteAId: p0.id,
      kiteBId: p1.id,
      segA: payload.seg0,
      segB: payload.seg1,
      x: payload.x,
      y: payload.y,
      angleDiff: payload.angleDiff,
      relativeSpeed: payload.relativeSpeed,
      balance: clamp((payload.integrity0 - payload.integrity1) / 100, -1, 1),
      aDamagePerSec: 0,
      bDamagePerSec: 0,
      dheelCounterSide: dheelSide,
      sparkTimer: existing?.sparkTimer ?? 0.04,
      duration: payload.duration,
      aDheelTime: 0,
      bDheelTime: 0,
      aKheechTime: 0,
      bKheechTime: 0,
      disengageTimer: 0,
      tensionWarningA: payload.heat0,
      tensionWarningB: payload.heat1,
    };
    this.pechMap.set(pechId, synced);
    p0.activePechId = pechId;
    p1.activePechId = pechId;
    p0.lineIntegrity = payload.integrity0;
    p1.lineIntegrity = payload.integrity1;
    p0.tensionHeat = payload.heat0;
    p1.tensionHeat = payload.heat1;
  }

  public applyServerPechResolved(
    payload: PechResolvedPayload,
    room: RoomStatePayload,
    mySlot: PlayerSlot
  ): void {
    if (this.mode !== 'chhat_duel') return;
    this.mpRoom = room;
    this.mpMySlot = mySlot;

    const p0 = mySlot === 0 ? this.kites.find((k) => k.isPlayer) : this.kites.find((k) => !k.isPlayer);
    const p1 = mySlot === 1 ? this.kites.find((k) => k.isPlayer) : this.kites.find((k) => !k.isPlayer);
    const loser = payload.loserSlot === 0 ? p0 : p1;
    const winner = payload.winnerSlot === 0 ? p0 : p1;

    this.pechMap.clear();
    if (p0) p0.activePechId = null;
    if (p1) p1.activePechId = null;

    if (loser && !loser.isCut) {
      loser.isCut = true;
      loser.cutTimer = 0;
      loser.tumbleSpin = (Math.random() < 0.5 ? -1 : 1) * randRange(2.6, 4.6);
      severKiteString(loser, payload.segIndex);
    }

    // Identical synced slow-motion Cut-Cam on both screens!
    this.sound.playSnap();
    this.camera.shake = Math.min(1, this.camera.shake + 0.9);
    this.cutCamTimer = 1.95;
    this.cutCamFocusX = clamp(payload.cutX, 260, WORLD_W - 260);
    this.cutCamFocusY = clamp(payload.cutY, 150, 440);
    this.particles.push({
      x: payload.cutX,
      y: payload.cutY,
      vx: 0,
      vy: 0,
      size: 66,
      life: 0.58,
      maxLife: 0.58,
      color: payload.selfSnap ? '#fb7185' : '#fde047',
      kind: 'ring',
      rot: 0,
      rotSpeed: 0,
      gravity: 0,
    });
    this.emitSparks(payload.cutX, payload.cutY, 24, '#fef08a');

    const iWonRound = payload.winnerSlot === mySlot;
    if (iWonRound) {
      this.sound.playDholCelebration(true);
      this.emitConfetti(loser?.x ?? payload.cutX, loser?.y ?? payload.cutY, 38);
      this.showBanner(
        THEMES[this.themeId].calloutPrimary,
        payload.wonWithDheel ? 'Dheel Counter Cut!' : payload.reason,
        'gold',
        2.0
      );
    } else {
      this.showBanner(
        payload.selfSnap ? 'LINE SNAPPED!' : 'BO KATA!',
        payload.reason,
        'rose',
        2.0
      );
    }

    if (payload.matchOver) {
      const iWonMatch = payload.matchWinnerSlot === mySlot;
      const myCoins = payload.coinsAwarded[mySlot];
      const oppSlot: PlayerSlot = mySlot === 0 ? 1 : 0;
      const me = room.players[mySlot];
      const opp = room.players[oppSlot];
      const myCuts = me?.cuts ?? (iWonRound ? 1 : 0);
      const score = myCuts * 220 + (iWonMatch ? 300 : 80);

      const newHighScore = score > this.progress.highScore;
      this.progress = {
        ...this.progress,
        coins: this.progress.coins + myCoins,
        highScore: Math.max(this.progress.highScore, score),
        totalCuts: this.progress.totalCuts + myCuts,
      };
      saveProgress(this.progress);
      this.onProgress({ ...this.progress });

      this.mpPendingResult = {
        victory: iWonMatch,
        mode: 'chhat_duel',
        themeId: this.themeId,
        reason: payload.reason,
        stats: {
          cuts: myCuts,
          dheelWins: me?.dheelWins ?? 0,
          pechWins: myCuts,
          loots: 0,
          selfSnaps: payload.selfSnap && !iWonRound ? 1 : 0,
          score,
          coinsEarned: myCoins,
          durationSec: Math.round(this.stats.durationSec),
          placement: iWonMatch ? 1 : 2,
          totalKites: 2,
          longestPechSec: Number(payload.longestPechSec.toFixed(1)),
        },
        objectives: [],
        starsEarned: iWonMatch ? 3 : 0,
        newHighScore,
        multiplayer: {
          roomCode: room.code,
          format: room.format,
          myName: me?.nickname ?? 'You',
          opponentName: opp?.nickname ?? 'Friend',
          myRounds: payload.scores[mySlot],
          opponentRounds: payload.scores[oppSlot],
          longestPechSec: Number(payload.longestPechSec.toFixed(1)),
          myRematchReady: Boolean(me?.rematchReady),
          opponentRematchReady: Boolean(opp?.rematchReady),
          opponentConnected: Boolean(opp?.connected),
          winningKiteId: (iWonMatch ? me?.loadout.kiteId : opp?.loadout.kiteId) ?? this.progress.equippedKite,
          winningDesign: iWonMatch ? (me?.loadout.customDesign ?? this.customDesign) : opp?.loadout.customDesign,
        },
        cardKiteId: this.progress.equippedKite,
        cardDesign: { ...this.customDesign },
      };
      this.pendingResultTimer = 2.05;
    } else if (winner) {
      // Short visual cue before server starts next round 3-2-1 countdown
      this.emitHud();
    }
  }

  public spawnFloatingCallout(
    slot: PlayerSlot,
    senderName: string,
    text: string,
    isPlayer: boolean
  ): void {
    const anchor = DUAL_ANCHOR_POS[slot];
    this.floatingCallouts.push({
      id: this.calloutSeq++,
      x: anchor.x,
      y: anchor.y,
      text,
      senderName,
      isPlayer,
      life: 2.35,
      maxLife: 2.35,
    });
    if (isPlayer) this.mpCalloutCooldown = 1.05;
    this.sound.playClick();
  }

  public exitChhatDuelToTitle(): void {
    this.mode = 'quick_duel';
    this.mpRoom = null;
    this.mpMySlot = null;
    this.mpTargetWind = null;
    this.mpRemoteBuffer = [];
    this.mpPendingResult = null;
    this.floatingCallouts = [];
    this.matchResult = null;
    this.openScreen('title');
  }

  public resumeGame(): void {
    if (this.screen !== 'paused') return;
    this.screen = 'playing';
    this.lastTimestamp = performance.now();
    this.emitHud();
  }

  public startQuickDuel(themeId?: ThemeId): void {
    this.sound.unlock();
    this.sound.playClick();
    this.mode = 'quick_duel';
    this.activeStage = null;
    this.themeId = themeId ?? this.themeId;
    this.resetMatch(1, 0, ['tactician'], 0.62, 82, 1.15, false);
    this.showBanner('KAI PO CHE!', '1v1 Quick Duel — Cut your rival!', 'gold', 1.6);
    this.screen = 'playing';
    this.emitHud();
  }

  public startBattleRoyale(themeId?: ThemeId): void {
    this.sound.unlock();
    this.sound.playClick();
    this.mode = 'battle_royale';
    this.activeStage = null;
    this.themeId = themeId ?? this.themeId;
    const personalities: AIPersonality[] = [
      'aggressive',
      'tactician',
      'drifter',
      'aggressive',
      'tactician',
      'drifter',
      'aggressive',
      'tactician',
      'ace',
    ];
    this.resetMatch(9, 0, personalities, 0.68, 92, 1.32, true);
    this.showBanner('SKY BATTLE ROYALE!', '10 Kites · Stay in the wind zone!', 'teal', 1.8);
    this.screen = 'playing';
    this.emitHud();
  }

  public startCareerStage(stageId: string): void {
    const stage = CAREER_STAGES.find((s) => s.id === stageId);
    if (!stage || !isStageUnlocked(this.progress, stage.index)) return;
    this.sound.unlock();
    this.sound.playClick();
    this.mode = 'career';
    this.activeStage = stage;
    this.themeId = stage.themeId;
    this.resetMatch(
      stage.aiCount,
      stage.respawnWaves,
      stage.aiPersonalities,
      stage.aiSkill,
      stage.windBaseStrength,
      stage.gustMultiplier,
      false
    );
    this.showBanner(stage.city.toUpperCase(), stage.title, 'gold', 1.85);
    this.screen = 'playing';
    this.emitHud();
  }

  public restartCurrentMatch(): void {
    if (this.mode === 'career' && this.activeStage) {
      this.startCareerStage(this.activeStage.id);
    } else if (this.mode === 'battle_royale') {
      this.startBattleRoyale(this.themeId);
    } else {
      this.startQuickDuel(this.themeId);
    }
  }

  public buyOrEquipKite(kiteId: KiteId): boolean {
    this.sound.unlock();
    if (this.progress.unlockedKites.includes(kiteId)) {
      this.progress = { ...this.progress, equippedKite: kiteId };
      saveProgress(this.progress);
      this.onProgress({ ...this.progress });
      this.sound.playClick();
      return true;
    }
    const spec = KITE_CATALOG[kiteId];
    if (this.progress.coins < spec.cost) return false;
    this.progress = {
      ...this.progress,
      coins: this.progress.coins - spec.cost,
      unlockedKites: [...this.progress.unlockedKites, kiteId],
      equippedKite: kiteId,
    };
    saveProgress(this.progress);
    this.onProgress({ ...this.progress });
    this.sound.playCoinPickup();
    this.emitHud();
    return true;
  }

  public buyOrEquipManjha(manjhaId: ManjhaId): boolean {
    this.sound.unlock();
    if (this.progress.unlockedManjha.includes(manjhaId)) {
      this.progress = { ...this.progress, equippedManjha: manjhaId };
      saveProgress(this.progress);
      this.onProgress({ ...this.progress });
      this.sound.playClick();
      return true;
    }
    const spec = MANJHA_CATALOG[manjhaId];
    if (this.progress.coins < spec.cost) return false;
    this.progress = {
      ...this.progress,
      coins: this.progress.coins - spec.cost,
      unlockedManjha: [...this.progress.unlockedManjha, manjhaId],
      equippedManjha: manjhaId,
    };
    saveProgress(this.progress);
    this.onProgress({ ...this.progress });
    this.sound.playCoinPickup();
    this.emitHud();
    return true;
  }

  public buyOrEquipFirki(firkiId: FirkiId): boolean {
    this.sound.unlock();
    if (this.progress.unlockedFirki.includes(firkiId)) {
      this.progress = { ...this.progress, equippedFirki: firkiId };
      saveProgress(this.progress);
      this.onProgress({ ...this.progress });
      this.sound.playClick();
      return true;
    }
    const spec = FIRKI_CATALOG[firkiId];
    if (this.progress.coins < spec.cost) return false;
    this.progress = {
      ...this.progress,
      coins: this.progress.coins - spec.cost,
      unlockedFirki: [...this.progress.unlockedFirki, firkiId],
      equippedFirki: firkiId,
    };
    saveProgress(this.progress);
    this.onProgress({ ...this.progress });
    this.sound.playCoinPickup();
    this.emitHud();
    return true;
  }

  public getProgress(): PlayerProgress {
    return { ...this.progress };
  }

  // --- Match Setup ---

  private spawnShowcaseSky(): void {
    this.kites = [];
    this.pechMap.clear();
    this.particles = [];
    this.fireworks = [];
    this.wind = createWindState(72, false);
    this.cutCamTimer = 0;
    this.banner = null;
    this.pendingResultTimer = 0;
    this.camera = { x: WORLD_W * 0.5, y: WORLD_H * 0.5, zoom: 1, shake: 0 };

    const showcaseKiteIds: KiteId[] = ['patang', 'tukkal', 'guddi', 'aadhi', 'patang', 'tukkal'];
    for (let i = 0; i < 6; i++) {
      const anchorX = 160 + i * 190;
      const startX = anchorX + randRange(-55, 55);
      const startY = randRange(150, 340);
      const kite = this.buildKite(
        false,
        RIVAL_NAMES[i],
        showcaseKiteIds[i],
        i % 2 === 0 ? 'surti' : 'saddi',
        'steel',
        anchorX,
        646,
        startX,
        startY,
        i % 2 === 0 ? 'tactician' : 'aggressive',
        0.5,
        RIVAL_COLOR_SETS[i % RIVAL_COLOR_SETS.length]
      );
      this.kites.push(kite);
    }
  }

  private resetMatch(
    aiCount: number,
    respawnWaves: number,
    personalities: AIPersonality[],
    aiSkill: number,
    windSpeed: number,
    _gustMult: number,
    enableSafeZone: boolean
  ): void {
    this.kites = [];
    this.pechMap.clear();
    this.particles = [];
    this.fireworks = [];
    this.wind = createWindState(windSpeed, enableSafeZone);
    this.cutCamTimer = 0;
    this.matchGraceTimer = 1.4;
    this.pendingResultTimer = 0;
    this.pendingVictory = false;
    this.pendingReason = '';
    this.matchResult = null;
    this.waveSpawnsLeft = respawnWaves;
    this.stats = this.emptyStats(aiCount + 1);
    this.camera = { x: WORLD_W * 0.5, y: WORLD_H * 0.5, zoom: 1, shake: 0 };
    this.input.pointerActive = false;

    // Player rooftop anchor near bottom center-left
    const playerAnchorX = aiCount === 1 ? WORLD_W * 0.34 : WORLD_W * 0.5;
    const player = this.buildKite(
      true,
      'You',
      this.progress.equippedKite,
      this.progress.equippedManjha,
      this.progress.equippedFirki,
      playerAnchorX,
      646,
      playerAnchorX + 18,
      290,
      'tactician',
      1.0
    );
    this.kites.push(player);

    // Spawn rivals neatly distributed across Indian rooftop skyline
    for (let i = 0; i < aiCount; i++) {
      this.spawnRival(i, aiCount, personalities[i % personalities.length], aiSkill);
    }
  }

  private spawnRival(
    slotIdx: number,
    totalRivals: number,
    personality: AIPersonality,
    skill: number
  ): void {
    const anchorX =
      totalRivals === 1
        ? WORLD_W * 0.68
        : lerp(120, WORLD_W - 120, (slotIdx + 0.5) / totalRivals);
    const startX = clamp(anchorX + randRange(-70, 70), 110, WORLD_W - 110);
    const startY = randRange(135, 315);

    const kitePool: KiteId[] =
      this.themeId === 'jaipur'
        ? ['tukkal', 'patang', 'guddi', 'aadhi']
        : ['patang', 'aadhi', 'guddi', 'tukkal'];
    const kiteId = kitePool[(slotIdx + Math.floor(Math.random() * 2)) % kitePool.length];
    const manjhaId: ManjhaId = skill > 0.78 ? 'bareilly' : skill > 0.5 ? 'surti' : 'saddi';
    const firkiId: FirkiId = skill > 0.75 ? 'lac' : skill > 0.45 ? 'steel' : 'bamboo';

    const rival = this.buildKite(
      false,
      RIVAL_NAMES[(slotIdx + this.kiteSeq) % RIVAL_NAMES.length],
      kiteId,
      manjhaId,
      firkiId,
      anchorX,
      648 + (slotIdx % 2 === 0 ? -8 : 8),
      startX,
      startY,
      personality,
      skill,
      RIVAL_COLOR_SETS[(slotIdx + this.kiteSeq) % RIVAL_COLOR_SETS.length]
    );
    this.kites.push(rival);
  }

  private buildKite(
    isPlayer: boolean,
    name: string,
    kiteId: KiteId,
    manjhaId: ManjhaId,
    firkiId: FirkiId,
    anchorX: number,
    anchorY: number,
    x: number,
    y: number,
    personality: AIPersonality,
    aiSkill: number,
    customColors?: { primary: string; secondary: string; accent: string; tail: string },
    customDesign?: CustomKiteDesign
  ): KiteEntity {
    const spec = KITE_CATALOG[kiteId];
    const manjha = MANJHA_CATALOG[manjhaId];
    const firki = FIRKI_CATALOG[firkiId];
    const id = isPlayer ? 'player' : `ai-${this.kiteSeq++}`;
    const kite: KiteEntity = {
      id,
      name,
      isPlayer,
      kiteId,
      manjhaId,
      firkiId,
      spec,
      manjha,
      firki,
      colors: customColors ?? { ...spec.palette },
      customDesign: customDesign ?? (isPlayer ? { ...this.customDesign } : undefined),
      x,
      y,
      vx: 0,
      vy: 0,
      angle: -Math.PI / 2,
      angVel: 0,
      tailPoints: [],
      lanternAngle: 0,
      lanternAngVel: 0,
      string: createKiteString(anchorX, anchorY, x, y, firki.maxLineLength),
      tactic: 'neutral',
      tacticTime: 0,
      steerInput: 0,
      lineIntegrity: 100,
      tensionHeat: 0,
      isCut: false,
      cutTimer: 0,
      isLooted: false,
      lootClaimTimer: 0,
      tumbleSpin: 0,
      alive: true,
      aiPersonality: personality,
      aiSkill,
      aiThinkTimer: randRange(0.1, 0.5),
      aiTargetX: WORLD_W * 0.5,
      aiTargetY: 250,
      aiDesiredTactic: 'neutral',
      aiPechReactionTimer: 0.35,
      aiLastPechChoice: 'kheech',
      activePechId: null,
      pechCooldowns: {},
      respawnTimer: 0,
      outOfZoneTimer: 0,
      flashTimer: 0,
    };
    updateKiteTail(kite, this.wind, 0.016);
    return kite;
  }

  // --- Main Fixed/Clamped Update Loop ---

  private update(rawDt: number): void {
    const isPlaying = this.screen === 'playing';
    const isMp = this.mode === 'chhat_duel' && isPlaying;
    const isShowcase =
      this.screen === 'title' ||
      this.screen === 'career' ||
      this.screen === 'shop' ||
      this.screen === 'studio' ||
      this.screen === 'friends_lobby';

    if (this.screen === 'paused') {
      this.sound.updateContinuous(rawDt, 0, 0, 0, false, 0, 0, true);
      return;
    }

    // Pause simulation cleanly during multiplayer opponent disconnect countdown
    if (isMp && this.mpRoom?.status === 'paused_disconnect') {
      this.sound.updateContinuous(rawDt, this.wind.speed, this.wind.gustIntensity, 0, false, 0, 0, true);
      this.hudEmitAccum += rawDt;
      if (this.hudEmitAccum >= 0.1) {
        this.hudEmitAccum = 0;
        this.emitHud();
      }
      return;
    }

    if (this.mpCalloutCooldown > 0) {
      this.mpCalloutCooldown = Math.max(0, this.mpCalloutCooldown - rawDt);
    }
    if (this.mpPechCooldown > 0) {
      this.mpPechCooldown = Math.max(0, this.mpPechCooldown - rawDt);
    }
    if (this.floatingCallouts.length > 0) {
      for (const c of this.floatingCallouts) c.life -= rawDt;
      this.floatingCallouts = this.floatingCallouts.filter((c) => c.life > 0);
    }

    // Slow-motion Cut-Cam time scaling
    let timeScale = 1.0;
    if (this.cutCamTimer > 0) {
      this.cutCamTimer = Math.max(0, this.cutCamTimer - rawDt);
      timeScale = 0.28 + (1 - clamp(this.cutCamTimer / 1.85, 0, 1)) * 0.52;
    }

    const dt = rawDt * timeScale;

    // Banner timer runs in real time so callouts pop crisply
    if (this.banner) {
      this.banner.life -= rawDt;
      if (this.banner.life <= 0) this.banner = null;
    }

    // Wind & backdrop (server-authoritative smooth blend in Chhat Duel)
    if (isMp && this.mpTargetWind) {
      const k = Math.min(1, rawDt * 6.5);
      this.wind.angle = lerpAngle(this.wind.angle, this.mpTargetWind.angle, k);
      this.wind.speed = lerp(this.wind.speed, this.mpTargetWind.speed, k);
      this.wind.gustIntensity = lerp(this.wind.gustIntensity, this.mpTargetWind.gustIntensity, k);
      this.wind.gustPhase = this.mpTargetWind.gustPhase;
      this.wind.time += dt;
    } else {
      const gustMult = this.activeStage?.gustMultiplier ?? 1.15;
      updateWind(this.wind, dt, gustMult);
    }
    this.renderer.updateBackdrop(this.wind, dt);

    // Jaipur Night Fireworks
    if (THEMES[this.themeId].hasFireworks) {
      this.updateFireworks(rawDt);
    }

    // Update particles in real-time-ish feel during slow-mo
    this.updateParticles(Math.min(rawDt, dt * 1.65));

    if (isPlaying) {
      this.stats.durationSec += rawDt;
    }

    // Apply player controls
    const player = this.kites.find((k) => k.isPlayer);
    if (isPlaying && player && player.alive && !player.isCut) {
      if (isMp && this.mpRoom?.status === 'countdown') {
        player.steerInput = 0;
        player.tactic = 'neutral';
      } else {
        this.applyPlayerInput(player);
      }
    }

    // Isolated Chhat Duel live sync path (60 FPS local prediction + 28 Hz emit + 70 ms remote interpolation)
    if (isMp) {
      this.updateChhatDuelTick(rawDt, dt, player);
      return;
    }

    // Update AI controls
    for (const kite of this.kites) {
      if (!kite.isPlayer && kite.alive && !kite.isCut) {
        updateAIControl(kite, this.kites, this.pechMap, this.wind, dt);
      }
    }

    // Update kite aerodynamics & Battle Royale safe zone damage
    for (const kite of this.kites) {
      if (!kite.alive && !kite.isCut) continue;
      updateKiteAerodynamics(kite, this.wind, dt, Boolean(kite.activePechId));

      // Safe zone wind erosion in Battle Royale
      if (isPlaying && this.wind.safeZone && kite.alive && !kite.isCut) {
        const dZone = dist(kite.x, kite.y, this.wind.safeZone.x, this.wind.safeZone.y);
        if (dZone > this.wind.safeZone.radius) {
          kite.outOfZoneTimer += dt;
          kite.lineIntegrity = Math.max(0, kite.lineIntegrity - dt * 14);
          kite.tensionHeat = clamp(kite.tensionHeat + dt * 0.25, 0, 1);
          if (kite.lineIntegrity <= 0) {
            this.severKite(kite, Math.floor(kite.string.points.length * 0.5), undefined, false, false);
          }
        } else {
          kite.outOfZoneTimer = Math.max(0, kite.outOfZoneTimer - dt * 2);
          if (!kite.activePechId) {
            kite.lineIntegrity = Math.min(100, kite.lineIntegrity + dt * 3.5);
          }
        }
      }

      // Gently restore small integrity out of Pech in Career/Duel so matches feel rewarding
      if (isPlaying && !this.wind.safeZone && !kite.activePechId && kite.alive && !kite.isCut) {
        kite.lineIntegrity = Math.min(100, kite.lineIntegrity + dt * 1.4);
      }
    }

    // Update multi-segment Verlet/catenary strings (snapshots prevPoints for swept collision!)
    for (const kite of this.kites) {
      if (!kite.alive && !kite.isCut) continue;
      updateKiteString(kite, this.wind, dt, Boolean(kite.activePechId));
    }

    // Showcase sky respawn so title screen always stays bustling
    if (isShowcase) {
      for (const kite of this.kites) {
        if (kite.isCut && kite.y > WORLD_H + 80) {
          kite.isCut = false;
          kite.alive = true;
          kite.isLooted = false;
          kite.cutTimer = 0;
          kite.lineIntegrity = 100;
          kite.tensionHeat = 0;
          kite.x = clamp(kite.string.anchor.x + randRange(-80, 80), 120, WORLD_W - 120);
          kite.y = randRange(150, 310);
          kite.string = createKiteString(
            kite.string.anchor.x,
            kite.string.anchor.y,
            kite.x,
            kite.y,
            kite.firki.maxLineLength
          );
        }
      }
    }

    // Continuous Swept String Collision Detection (Zero Ghost Clipping!)
    if (this.matchGraceTimer > 0) {
      this.matchGraceTimer = Math.max(0, this.matchGraceTimer - rawDt);
    } else {
      const activePairs = new Set<string>();
      for (const p of this.pechMap.values()) {
        const k = p.kiteAId < p.kiteBId ? `${p.kiteAId}|${p.kiteBId}` : `${p.kiteBId}|${p.kiteAId}`;
        activePairs.add(k);
      }
      const newClashes = detectSweptStringClashes(this.kites, activePairs);
      for (const hit of newClashes) {
        const pech = createPechState(
          hit.kiteA,
          hit.kiteB,
          hit.segA,
          hit.segB,
          hit.x,
          hit.y,
          hit.angleDiff
        );
        this.pechMap.set(pech.id, pech);
        hit.kiteA.flashTimer = 0.22;
        hit.kiteB.flashTimer = 0.22;
        this.emitSparks(hit.x, hit.y, 10, '#fde047');
      }
    }

    // Resolve active Pech clashes
    const toDelete: string[] = [];
    let playerPechFriction = 0;
    let playerPechHeat = 0;
    let playerInPech = false;

    for (const [id, pech] of this.pechMap.entries()) {
      const ka = this.kites.find((k) => k.id === pech.kiteAId);
      const kb = this.kites.find((k) => k.id === pech.kiteBId);
      if (!ka || !kb || ka.isCut || kb.isCut || !ka.alive || !kb.alive) {
        if (ka) ka.activePechId = null;
        if (kb) kb.activePechId = null;
        toDelete.push(id);
        continue;
      }

      const prevCounter = pech.dheelCounterSide;
      const res = updatePechClash(pech, ka, kb, dt);

      // Sparks at exact crossing point
      pech.sparkTimer -= rawDt;
      if (pech.sparkTimer <= 0) {
        pech.sparkTimer = pech.relativeSpeed > 2.2 ? 0.032 : 0.055;
        const color = pech.dheelCounterSide
          ? '#5eead4'
          : ka.tensionHeat > 0.72 || kb.tensionHeat > 0.72
            ? '#fb7185'
            : '#fde047';
        this.emitSparks(pech.x, pech.y, isPlaying ? 3 : 2, color);
      }

      if (ka.isPlayer || kb.isPlayer) {
        playerInPech = true;
        playerPechFriction = pech.relativeSpeed;
        playerPechHeat = ka.isPlayer ? ka.tensionHeat : kb.tensionHeat;
        const playerIsCountering =
          (ka.isPlayer && pech.dheelCounterSide === 'A') ||
          (kb.isPlayer && pech.dheelCounterSide === 'B');
        if (
          isPlaying &&
          playerIsCountering &&
          prevCounter !== pech.dheelCounterSide &&
          this.wind.time - this.lastDheelCounterSound > 0.65
        ) {
          this.lastDheelCounterSound = this.wind.time;
          this.sound.playDheelCounterPing();
        }
      }

      if (res.ended) {
        ka.activePechId = null;
        kb.activePechId = null;
        toDelete.push(id);

        if (res.disengaged) {
          ka.pechCooldowns[kb.id] = 1.1;
          kb.pechCooldowns[ka.id] = 1.1;
        } else if (res.loser) {
          this.severKite(
            res.loser,
            res.loserSegIndex ?? 8,
            res.winner,
            Boolean(res.selfSnap),
            Boolean(res.wonWithDheel),
            pech.x,
            pech.y
          );
        }
      }
    }
    for (const id of toDelete) this.pechMap.delete(id);

    // Patang Lootna — snatch falling cut kites before they leave the sky!
    if (isPlaying && player && player.alive && !player.isCut) {
      const cutKites = this.kites.filter((k) => k.isCut && !k.isLooted);
      const snagged = checkPatangLootna(player, cutKites);
      if (snagged) {
        snagged.isLooted = true;
        snagged.lootClaimTimer = 0;
        this.stats.loots += 1;
        this.stats.score += 150;
        this.stats.coinsEarned += 35;
        this.sound.playCoinPickup();
        this.emitConfetti(snagged.x, snagged.y, 18);
        this.showBanner('PATANG LOOTNA!', '+35 Coins · +150 Score', 'teal', 1.5);
        this.checkCareerWinCondition();
      }
    }

    // Career wave respawns so stages always have fresh kites to fight
    if (isPlaying && this.mode === 'career' && this.pendingResultTimer <= 0) {
      const liveRivals = this.kites.filter((k) => !k.isPlayer && k.alive && !k.isCut).length;
      const targetRivals = this.activeStage?.aiCount ?? 2;
      if (liveRivals < targetRivals && this.waveSpawnsLeft > 0) {
        this.waveSpawnsLeft -= 1;
        const idx = this.kiteSeq % targetRivals;
        const personalities = this.activeStage?.aiPersonalities ?? ['tactician', 'aggressive'];
        this.spawnRival(
          idx,
          targetRivals,
          personalities[idx % personalities.length],
          this.activeStage?.aiSkill ?? 0.6
        );
      }
    }

    // Update falling cut kite cleanup
    for (const k of this.kites) {
      if (k.isCut && (k.y > WORLD_H + 140 || (k.isLooted && k.lootClaimTimer > 0.75))) {
        k.alive = false;
      }
    }

    // Pending match end transition (lets Cut-Cam breathe beautifully!)
    if (isPlaying && this.pendingResultTimer > 0) {
      this.pendingResultTimer -= rawDt;
      if (this.pendingResultTimer <= 0) {
        this.finalizeMatch(this.pendingVictory, this.pendingReason);
      }
    }

    // Camera tracking (Zoom-on-Pech + Cut-Cam focus + screen shake decay)
    this.updateCamera(rawDt, player, playerInPech);

    // Update procedural Web Audio continuously
    const spoolSpeed = player && isPlaying ? player.string.slackVelocity : 0;
    this.sound.updateContinuous(
      rawDt,
      this.wind.speed,
      this.wind.gustIntensity,
      spoolSpeed,
      isPlaying && playerInPech,
      playerPechFriction,
      playerPechHeat,
      !isPlaying && this.screen !== 'title'
    );

    // Throttled HUD snapshot push (~20Hz feels razor-sharp with minimal React re-renders)
    this.hudEmitAccum += rawDt;
    if (this.hudEmitAccum >= 0.05) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private applyPlayerInput(player: KiteEntity): void {
    // Keyboard steering takes priority; otherwise smooth pointer follow
    if (this.input.left || this.input.right) {
      player.steerInput = (this.input.right ? 1 : 0) - (this.input.left ? 1 : 0);
    } else if (Math.abs(this.input.touchSteer) > 0.05) {
      player.steerInput = this.input.touchSteer;
    } else if (this.input.pointerActive) {
      const dx = this.input.pointerWorldX - player.x;
      const dy = this.input.pointerWorldY - player.y;
      if (Math.hypot(dx, dy) > 18) {
        const targetAngle = Math.atan2(dy, dx);
        const diff = wrapAngle(targetAngle - player.angle);
        player.steerInput = clamp(diff * 2.4, -1, 1);
      } else {
        player.steerInput = 0;
      }
    } else {
      player.steerInput = 0;
    }

    const wantKheech = this.input.kheech || this.mouseKheech || this.touchKheech;
    const wantDheel = this.input.dheel || this.mouseDheel || this.touchDheel;
    const nextTactic = wantDheel ? 'dheel' : wantKheech ? 'kheech' : 'neutral';
    if (nextTactic !== player.tactic) {
      player.tactic = nextTactic;
      player.tacticTime = 0;
    }
  }

  private severKite(
    loser: KiteEntity,
    segIndex: number,
    winner: KiteEntity | undefined,
    selfSnap: boolean,
    wonWithDheel: boolean,
    fxX?: number,
    fxY?: number
  ): void {
    if (loser.isCut) return;
    loser.isCut = true;
    loser.cutTimer = 0;
    loser.activePechId = null;
    loser.tumbleSpin = (Math.random() < 0.5 ? -1 : 1) * randRange(2.6, 4.6);
    severKiteString(loser, segIndex);

    const isShowcase = this.screen !== 'playing';
    const px = fxX ?? loser.x;
    const py = fxY ?? loser.y;

    // Dramatic ring & particle burst
    this.particles.push({
      x: px,
      y: py,
      vx: 0,
      vy: 0,
      size: 64,
      life: 0.55,
      maxLife: 0.55,
      color: selfSnap ? '#fb7185' : '#fde047',
      kind: 'ring',
      rot: 0,
      rotSpeed: 0,
      gravity: 0,
    });
    this.emitSparks(px, py, 22, '#fef08a');

    if (isShowcase) {
      this.emitConfetti(loser.x, loser.y, 14);
      return;
    }

    this.sound.playSnap();
    this.camera.shake = Math.min(1, this.camera.shake + 0.85);
    this.cutCamTimer = 1.85;
    this.cutCamFocusX = clamp(px, 260, WORLD_W - 260);
    this.cutCamFocusY = clamp(py, 150, 440);

    const themeCallout = THEMES[this.themeId].calloutPrimary;
    const altCallout = Math.random() < 0.45 ? 'BO KATA!' : themeCallout;

    if (winner?.isPlayer) {
      this.stats.cuts += 1;
      this.stats.pechWins += 1;
      if (wonWithDheel) this.stats.dheelWins += 1;
      const bonus = wonWithDheel ? 260 : 200;
      this.stats.score += bonus;
      this.stats.coinsEarned += wonWithDheel ? 45 : 30;
      this.sound.playDholCelebration(true);
      this.emitConfetti(loser.x, loser.y, 38);
      this.showBanner(
        altCallout,
        wonWithDheel ? 'Dheel Counter Cut! +45 Coins' : 'Clean Cut! +30 Coins',
        'gold',
        1.95
      );
      this.checkWinOrLossAfterSnap();
    } else if (loser.isPlayer) {
      if (selfSnap) {
        this.stats.selfSnaps += 1;
      }
      this.sound.playSnap();
      this.showBanner(
        selfSnap ? 'LINE SNAPPED!' : 'PATANG KATA!',
        selfSnap ? 'Over-pulled past tensile limit!' : `Cut by ${winner?.name ?? 'wind'}`,
        'rose',
        2.0
      );
      this.pendingVictory = false;
      this.pendingReason = selfSnap
        ? 'Your manjha snapped from reckless over-pulling!'
        : `Your kite was cut by ${winner?.name ?? 'the fierce wind'}.`;
      this.pendingResultTimer = 2.0;
    } else {
      // AI-vs-AI cut (keeps Battle Royale exciting!)
      this.emitConfetti(loser.x, loser.y, 14);
      this.showBanner('BO KATA!', `${loser.name}'s kite is falling — Snag it!`, 'indigo', 1.4);
      this.checkWinOrLossAfterSnap();
    }
  }

  private checkCareerWinCondition(): void {
    if (this.mode !== 'career' || !this.activeStage || this.pendingResultTimer > 0) return;
    const progress = this.computeObjectives();
    const allMandatoryDone = progress.every((o) =>
      o.id === 'no_self_snap' ? !o.failed : o.completed
    );
    if (allMandatoryDone) {
      this.pendingVictory = true;
      this.pendingReason = `Cleared ${this.activeStage.city} — ${this.activeStage.title}!`;
      this.pendingResultTimer = 1.95;
    }
  }

  private checkWinOrLossAfterSnap(): void {
    if (this.pendingResultTimer > 0) return;

    const aliveRivals = this.kites.filter((k) => !k.isPlayer && k.alive && !k.isCut).length;

    if (this.mode === 'quick_duel' && aliveRivals === 0) {
      this.pendingVictory = true;
      this.pendingReason = 'You severed your rival cleanly in 1v1 combat!';
      this.pendingResultTimer = 1.95;
    } else if (this.mode === 'battle_royale' && aliveRivals === 0) {
      this.stats.placement = 1;
      this.stats.score += 500;
      this.stats.coinsEarned += 150;
      this.pendingVictory = true;
      this.pendingReason = 'Last Patang Standing across the sky!';
      this.pendingResultTimer = 2.0;
    } else if (this.mode === 'career') {
      this.checkCareerWinCondition();
      if (this.pendingResultTimer <= 0 && aliveRivals === 0 && this.waveSpawnsLeft <= 0) {
        // Fallback win/loss if no more kites remain in stage
        const objs = this.computeObjectives();
        const passed = objs.every((o) =>
          o.id === 'no_self_snap' ? !o.failed : o.completed
        );
        this.pendingVictory = passed;
        this.pendingReason = passed
          ? `Cleared ${this.activeStage?.title}!`
          : 'Not all stage objectives were met before the sky emptied.';
        this.pendingResultTimer = 1.9;
      }
    }
  }

  private computeObjectives(): ObjectiveProgress[] {
    if (!this.activeStage) return [];
    return this.activeStage.objectives.map((obj) => {
      if (obj.type === 'cuts') {
        return {
          id: obj.id,
          label: obj.label,
          current: this.stats.cuts,
          target: obj.target,
          completed: this.stats.cuts >= obj.target,
        };
      }
      if (obj.type === 'dheel_wins') {
        return {
          id: obj.id,
          label: obj.label,
          current: this.stats.dheelWins,
          target: obj.target,
          completed: this.stats.dheelWins >= obj.target,
        };
      }
      if (obj.type === 'loot') {
        return {
          id: obj.id,
          label: obj.label,
          current: this.stats.loots,
          target: obj.target,
          completed: this.stats.loots >= obj.target,
        };
      }
      if (obj.type === 'pech_wins') {
        return {
          id: obj.id,
          label: obj.label,
          current: this.stats.pechWins,
          target: obj.target,
          completed: this.stats.pechWins >= obj.target,
        };
      }
      // no_self_snap
      const failed = this.stats.selfSnaps > 0;
      return {
        id: obj.id,
        label: obj.label,
        current: failed ? 0 : 1,
        target: 1,
        completed: !failed,
        failed,
      };
    });
  }

  private finalizeMatch(victory: boolean, reason: string): void {
    const aliveRivals = this.kites.filter((k) => !k.isPlayer && k.alive && !k.isCut).length;
    this.stats.placement = victory ? 1 : aliveRivals + 1;

    const stageBonus = victory && this.activeStage ? this.activeStage.rewardCoins : victory ? 60 : 15;
    this.stats.coinsEarned += stageBonus;

    const objectives = this.computeObjectives();
    const starsEarned = !victory
      ? 0
      : this.stats.selfSnaps === 0 && this.stats.durationSec < 95
        ? 3
        : this.stats.selfSnaps === 0
          ? 2
          : 1;

    const newHighScore = this.stats.score > this.progress.highScore;
    const completedStages = { ...this.progress.completedStages };
    if (victory && this.mode === 'career' && this.activeStage) {
      const existing = completedStages[this.activeStage.id];
      completedStages[this.activeStage.id] = {
        stars: Math.max(existing?.stars ?? 0, starsEarned),
        bestScore: Math.max(existing?.bestScore ?? 0, this.stats.score),
      };
    }

    this.progress = {
      ...this.progress,
      coins: this.progress.coins + this.stats.coinsEarned,
      highScore: Math.max(this.progress.highScore, this.stats.score),
      totalCuts: this.progress.totalCuts + this.stats.cuts,
      totalLoots: this.progress.totalLoots + this.stats.loots,
      battleRoyaleWins:
        this.progress.battleRoyaleWins + (victory && this.mode === 'battle_royale' ? 1 : 0),
      completedStages,
    };
    saveProgress(this.progress);
    this.onProgress({ ...this.progress });

    this.matchResult = {
      victory,
      mode: this.mode,
      stageId: this.activeStage?.id,
      stageTitle: this.activeStage ? `${this.activeStage.city} · ${this.activeStage.title}` : undefined,
      themeId: this.themeId,
      reason,
      stats: { ...this.stats },
      objectives,
      starsEarned,
      newHighScore,
      cardKiteId: this.progress.equippedKite,
      cardDesign: { ...this.customDesign },
    };
    this.screen = 'result';
    this.emitHud();
  }

  // --- Camera, Particles & Fireworks ---

  private updateCamera(rawDt: number, player: KiteEntity | undefined, playerInPech: boolean): void {
    let targetX = WORLD_W * 0.5;
    let targetY = WORLD_H * 0.5;
    let targetZoom = 1.0;

    if (this.cutCamTimer > 0) {
      targetX = lerp(WORLD_W * 0.5, this.cutCamFocusX, 0.55);
      targetY = lerp(WORLD_H * 0.5, this.cutCamFocusY, 0.45);
      targetZoom = 1.28;
    } else if (this.screen === 'playing' && playerInPech && player?.activePechId) {
      const pech = this.pechMap.get(player.activePechId);
      if (pech) {
        // Subtle Zoom-on-Pech framing the sparking clash cleanly
        targetX = lerp(WORLD_W * 0.5, pech.x, 0.42);
        targetY = lerp(WORLD_H * 0.5, pech.y, 0.36);
        targetZoom = 1.22;
      }
    } else if (this.screen === 'playing' && player && !player.isCut) {
      targetX = lerp(WORLD_W * 0.5, player.x, 0.14);
      targetY = lerp(WORLD_H * 0.5, player.y, 0.08);
      targetZoom = 1.02;
    }

    const rate = Math.min(1, rawDt * (this.cutCamTimer > 0 ? 5.5 : 3.8));
    this.camera.x = lerp(this.camera.x, targetX, rate);
    this.camera.y = lerp(this.camera.y, targetY, rate);
    this.camera.zoom = lerp(this.camera.zoom, targetZoom, rate);
    this.camera.shake = Math.max(0, this.camera.shake - rawDt * 2.8);
  }

  private emitSparks(x: number, y: number, count: number, color: string): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = randRange(75, 250);
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 35,
        size: randRange(1.8, 3.8),
        life: randRange(0.22, 0.48),
        maxLife: 0.48,
        color: i % 3 === 0 ? '#ffffff' : color,
        kind: 'spark',
        rot: 0,
        rotSpeed: 0,
        gravity: 220,
      });
    }
  }

  private emitConfetti(x: number, y: number, count: number): void {
    const palette = ['#f97316', '#fde047', '#e11d48', '#2dd4bf', '#a855f7', '#ffffff'];
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = randRange(65, 230);
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 85,
        size: randRange(5, 9),
        life: randRange(1.0, 2.0),
        maxLife: 2.0,
        color: palette[i % palette.length],
        kind: 'confetti',
        rot: Math.random() * Math.PI,
        rotSpeed: randRange(-9, 9),
        gravity: 145,
      });
    }
  }

  private spawnFirework(): void {
    const colors = ['#fbbf24', '#fb7185', '#38bdf8', '#c084fc', '#4ade80', '#f97316'];
    const color = colors[Math.floor(Math.random() * colors.length)];
    this.fireworks.push({
      x: randRange(160, WORLD_W - 160),
      y: 590,
      vx: randRange(-38, 38),
      vy: randRange(-360, -290),
      targetY: randRange(110, 250),
      color,
      exploded: false,
    });
  }

  private updateFireworks(dt: number): void {
    this.fireworkTimer -= dt;
    if (this.fireworkTimer <= 0) {
      this.fireworkTimer = randRange(1.8, 3.6);
      this.spawnFirework();
    }

    for (const fw of this.fireworks) {
      if (fw.exploded) continue;
      fw.x += fw.vx * dt;
      fw.y += fw.vy * dt;
      fw.vy += 120 * dt;
      if (fw.y <= fw.targetY || fw.vy >= -25) {
        fw.exploded = true;
        if (this.screen === 'playing' || this.screen === 'title') {
          this.sound.playFireworkPop();
        }
        const bursts = 26;
        for (let i = 0; i < bursts; i++) {
          const ang = (i / bursts) * Math.PI * 2 + randRange(-0.1, 0.1);
          const spd = randRange(55, 165);
          this.particles.push({
            x: fw.x,
            y: fw.y,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            size: randRange(1.8, 3.6),
            life: randRange(0.75, 1.35),
            maxLife: 1.35,
            color: i % 4 === 0 ? '#fef9c3' : fw.color,
            kind: 'firework',
            rot: 0,
            rotSpeed: 0,
            gravity: 68,
          });
        }
      }
    }
    this.fireworks = this.fireworks.filter((f) => !f.exploded);
  }

  private updateParticles(dt: number): void {
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      p.vx *= Math.pow(0.42, dt);
      p.rot += p.rotSpeed * dt;
    }
    if (this.particles.length > 360) {
      this.particles.splice(0, this.particles.length - 360);
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  private showBanner(
    text: string,
    subtext: string | undefined,
    tone: BannerEvent['tone'],
    duration = 1.65
  ): void {
    this.banner = {
      id: this.bannerSeq++,
      text,
      subtext,
      tone,
      life: duration,
      maxLife: duration,
    };
    this.emitHud();
  }

  private render(): void {
    this.renderer.render(
      this.ctx,
      this.cssWidth,
      this.cssHeight,
      this.themeId,
      this.wind,
      this.kites,
      Array.from(this.pechMap.values()),
      this.particles,
      this.fireworks,
      this.camera,
      this.cutCamTimer > 0,
      this.floatingCallouts
    );
  }

  private updateChhatDuelTick(
    rawDt: number,
    dt: number,
    player: KiteEntity | undefined
  ): void {
    const remote = this.kites.find((k) => !k.isPlayer);

    // 1. Local 60 FPS prediction
    if (player && (player.alive || player.isCut)) {
      updateKiteAerodynamics(player, this.wind, dt, Boolean(player.activePechId));
      updateKiteString(player, this.wind, dt, Boolean(player.activePechId));
    }

    // 2. Remote interpolation buffer (~70 ms delay eliminates jitter on 4G/5G)
    if (remote) {
      if (remote.isCut) {
        updateKiteAerodynamics(remote, this.wind, dt, false);
        updateKiteString(remote, this.wind, dt, false);
      } else if (this.mpRemoteBuffer.length > 0) {
        // Snapshot prevPoints BEFORE mutating interpolated points so swept collision stays accurate!
        const pts = remote.string.points;
        const prev = remote.string.prevPoints;
        for (let i = 0; i < pts.length; i++) {
          prev[i].x = pts[i].x;
          prev[i].y = pts[i].y;
        }

        const renderTs = performance.now() - 70;
        let older = this.mpRemoteBuffer[0];
        let newer = this.mpRemoteBuffer[this.mpRemoteBuffer.length - 1];
        for (let i = 0; i < this.mpRemoteBuffer.length - 1; i++) {
          const a = this.mpRemoteBuffer[i];
          const b = this.mpRemoteBuffer[i + 1];
          if (a.receivedAt <= renderTs && b.receivedAt >= renderTs) {
            older = a;
            newer = b;
            break;
          }
          if (b.receivedAt < renderTs) {
            older = b;
            newer = b;
          }
        }
        const span = Math.max(1, newer.receivedAt - older.receivedAt);
        const alpha = clamp((renderTs - older.receivedAt) / span, 0, 1);
        remote.x = lerp(older.x, newer.x, alpha);
        remote.y = lerp(older.y, newer.y, alpha);
        remote.vx = lerp(older.vx, newer.vx, alpha);
        remote.vy = lerp(older.vy, newer.vy, alpha);
        remote.angle = lerpAngle(older.angle, newer.angle, alpha);
        remote.tactic = newer.tactic;
        remote.string.tension = lerp(older.tension, newer.tension, alpha);
        remote.string.activeLength = lerp(older.activeLength, newer.activeLength, alpha);

        const maxPts = Math.min(pts.length, Math.floor(newer.pts.length / 2), Math.floor(older.pts.length / 2));
        for (let i = 0; i < maxPts; i++) {
          pts[i].x = lerp(older.pts[i * 2], newer.pts[i * 2], alpha);
          pts[i].y = lerp(older.pts[i * 2 + 1], newer.pts[i * 2 + 1], alpha);
        }
        if (remote.flashTimer > 0) remote.flashTimer = Math.max(0, remote.flashTimer - dt);
        updateKiteTail(remote, this.wind, dt);
      } else {
        updateKiteTail(remote, this.wind, dt);
        updateKiteString(remote, this.wind, dt, false);
      }
    }

    // 3. Emit compact local snapshot at ~28 Hz
    this.mpSendAccum += rawDt;
    if (
      player &&
      !player.isCut &&
      this.mpMySlot !== null &&
      this.mpSendAccum >= 0.035
    ) {
      this.mpSendAccum = 0;
      const flatPts: number[] = [];
      for (const p of player.string.points) {
        flatPts.push(Math.round(p.x), Math.round(p.y));
      }
      this.mpCallbacks.onSendState?.({
        slot: this.mpMySlot,
        seq: this.mpSeq++,
        clientTime: Date.now(),
        x: Math.round(player.x * 10) / 10,
        y: Math.round(player.y * 10) / 10,
        vx: Math.round(player.vx),
        vy: Math.round(player.vy),
        angle: Math.round(player.angle * 1000) / 1000,
        tactic: player.tactic,
        tension: Math.round(player.string.tension * 100) / 100,
        activeLength: Math.round(player.string.activeLength),
        pts: flatPts,
      });
    }

    // 4. Client swept intersection detection -> report to server for authoritative Pech lock
    if (this.matchGraceTimer > 0) {
      this.matchGraceTimer = Math.max(0, this.matchGraceTimer - rawDt);
    } else if (
      this.mpRoom?.status === 'playing' &&
      this.pechMap.size === 0 &&
      this.mpPechCooldown <= 0 &&
      player &&
      remote &&
      !player.isCut &&
      !remote.isCut
    ) {
      const hits = detectSweptStringClashes([player, remote], new Set());
      if (hits.length > 0) {
        const hit = hits[0];
        const seg0 = this.mpMySlot === 0 ? (hit.kiteA.isPlayer ? hit.segA : hit.segB) : hit.kiteA.isPlayer ? hit.segB : hit.segA;
        const seg1 = this.mpMySlot === 0 ? (hit.kiteA.isPlayer ? hit.segB : hit.segA) : hit.kiteA.isPlayer ? hit.segA : hit.segB;
        this.mpCallbacks.onPechContact?.({
          seg0,
          seg1,
          x: hit.x,
          y: hit.y,
          angleDiff: hit.angleDiff,
        });
        this.mpPechCooldown = 0.25;
      }
    }

    // 5. Continuous spark & audio cues driven by server-synced PechState
    let inPech = false;
    let fric = 0;
    let heat = 0;
    for (const pech of this.pechMap.values()) {
      inPech = true;
      fric = pech.relativeSpeed;
      heat = player?.tensionHeat ?? 0;
      pech.sparkTimer -= rawDt;
      if (pech.sparkTimer <= 0) {
        pech.sparkTimer = pech.relativeSpeed > 2.2 ? 0.032 : 0.055;
        const color = pech.dheelCounterSide
          ? '#5eead4'
          : (player?.tensionHeat ?? 0) > 0.72 || (remote?.tensionHeat ?? 0) > 0.72
            ? '#fb7185'
            : '#fde047';
        this.emitSparks(pech.x, pech.y, 3, color);
      }
    }

    // 6. Pending match result transition after slow-mo Cut-Cam finishes
    if (this.pendingResultTimer > 0 && this.mpPendingResult) {
      this.pendingResultTimer -= rawDt;
      if (this.pendingResultTimer <= 0) {
        this.matchResult = this.mpPendingResult;
        this.mpPendingResult = null;
        this.screen = 'result';
        this.emitHud();
        return;
      }
    }

    // 7. Camera, audio & throttled HUD emit
    this.updateCamera(rawDt, player, inPech);
    this.sound.updateContinuous(
      rawDt,
      this.wind.speed,
      this.wind.gustIntensity,
      player?.string.slackVelocity ?? 0,
      inPech,
      fric,
      heat,
      false
    );

    this.hudEmitAccum += rawDt;
    if (this.hudEmitAccum >= 0.05) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private emitHud(): void {
    const player = this.kites.find((k) => k.isPlayer);
    const aliveCount = this.kites.filter((k) => k.alive && !k.isCut).length;
    let activePechHud: HUDSnapshot['activePech'] = null;

    if (player?.activePechId) {
      const pech = this.pechMap.get(player.activePechId);
      if (pech) {
        const isA = pech.kiteAId === player.id;
        const opp = this.kites.find((k) => k.id === (isA ? pech.kiteBId : pech.kiteAId));
        if (opp) {
          activePechHud = {
            opponentName: opp.name,
            playerIntegrity: player.lineIntegrity,
            opponentIntegrity: opp.lineIntegrity,
            playerHeat: player.tensionHeat,
            opponentHeat: opp.tensionHeat,
            playerTactic: player.tactic,
            opponentTactic: opp.tactic,
            dheelCounter: pech.dheelCounterSide
              ? (isA && pech.dheelCounterSide === 'A') || (!isA && pech.dheelCounterSide === 'B')
                ? 'player'
                : 'opponent'
              : null,
            angleDeg: Math.round((pech.angleDiff * 180) / Math.PI),
            frictionPct: clamp(Math.round((pech.relativeSpeed / 3.8) * 100), 10, 100),
          };
        }
      }
    }

    const outOfZone =
      Boolean(this.wind.safeZone && player && !player.isCut) &&
      dist(
        player?.x ?? 0,
        player?.y ?? 0,
        this.wind.safeZone?.x ?? 0,
        this.wind.safeZone?.y ?? 0
      ) > (this.wind.safeZone?.radius ?? Infinity);

    const snapshot: HUDSnapshot = {
      screen: this.screen,
      mode: this.mode,
      themeId: this.themeId,
      stageTitle: this.activeStage
        ? `${this.activeStage.city} · ${this.activeStage.title}`
        : undefined,
      windAngleDeg: Math.round((this.wind.angle * 180) / Math.PI),
      windSpeedKnots: Math.round(this.wind.speed * 0.19),
      gustIntensity: this.wind.gustIntensity,
      aliveCount,
      totalKites: this.stats.totalKites,
      score: this.stats.score,
      coins: this.progress.coins,
      matchCoins: this.stats.coinsEarned,
      cuts: this.stats.cuts,
      loots: this.stats.loots,
      lineLengthRatio: player
        ? clamp(player.string.activeLength / player.string.maxLength, 0, 1)
        : 0.5,
      lineIntegrity: player ? Math.round(player.lineIntegrity) : 100,
      tension: player ? player.string.tension : 0,
      tensionHeat: player ? player.tensionHeat : 0,
      playerTactic: player ? player.tactic : 'neutral',
      outOfZone,
      zoneRadiusRatio: this.wind.safeZone
        ? clamp((this.wind.safeZone.radius - this.wind.safeZone.minRadius) / (640 - this.wind.safeZone.minRadius), 0, 1)
        : 1,
      activePech: activePechHud,
      objectives: this.computeObjectives(),
      banner: this.banner ? { ...this.banner } : null,
      cutCamActive: this.cutCamTimer > 0,
      muted: this.progress.muted,
      result: this.matchResult,
      showHints: this.showHints,
      multiplayer:
        this.mode === 'chhat_duel' && this.mpRoom && this.mpMySlot !== null
          ? {
              roomCode: this.mpRoom.code,
              pingMs: this.mpPingMs,
              myName: this.mpRoom.players[this.mpMySlot]?.nickname ?? 'You',
              opponentName:
                this.mpRoom.players[this.mpMySlot === 0 ? 1 : 0]?.nickname ?? 'Friend',
              myRounds: this.mpRoom.players[this.mpMySlot]?.roundWins ?? 0,
              opponentRounds:
                this.mpRoom.players[this.mpMySlot === 0 ? 1 : 0]?.roundWins ?? 0,
              maxWins: this.mpRoom.maxWins,
              roundNumber: this.mpRoom.roundNumber,
              countdownSec: this.mpRoom.status === 'countdown' ? this.mpRoom.countdownSec : 0,
              disconnectCountdownSec: this.mpRoom.disconnectCountdownSec,
              opponentDisconnected:
                this.mpRoom.status === 'paused_disconnect' &&
                this.mpRoom.disconnectSlot !== this.mpMySlot,
              calloutCooldown: this.mpCalloutCooldown,
            }
          : null,
    };
    this.onHud(snapshot);
  }
}
