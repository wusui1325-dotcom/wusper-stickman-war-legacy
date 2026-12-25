import './styles/main.css';
import {
  ArmoryUpgrades,
  BattleConfig,
  BattleResult,
  Difficulty,
  OrderUnitType,
  SkinId,
  SpellId,
  StageConfig,
  StatueModelId,
  StatueTextureId,
  TournamentAvatarId,
} from './types/game';
import { ASSETS, preloadCoreAssets } from './assets/AssetLoader';
import { saveManager } from './state/SaveManager';
import { soundEngine } from './audio/SoundEngine';
import { t, UI_TEXT } from './data/i18n';
import { getStageById } from './data/stages';
import { ORDER_UNIT_LIST, UNIT_STATS } from './data/units';
import { STATUE_TEXTURES } from './data/skins';
import { SPELLS } from './data/spells';
import { getContestantById } from './data/tournament';
import { WEEKLY_MISSIONS } from './data/missions';
import { GameEngine, WORLD_WIDTH, getBattleViewScale, getGroundMetrics } from './engine/GameEngine';
import { EndlessSkipEvaluation, evaluateEndlessSkipFromSave } from './engine/endlessSkip';
import { BattleRenderer } from './engine/Renderer';
import { drawSkinPreviewStickman, drawStatuePreviewCanvas } from './engine/StickmanRenderer';
import { renderTitleBackground } from './ui/TitleBackground';
import { renderInamortaMapHTML, renderStageScrollModalHTML } from './ui/InamortaMap';
import {
  ArmorySelectionKey,
  renderAchievementsHTML,
  renderArmoryHTML,
  renderChestRewardModalHTML,
  renderEndlessHubHTML,
  renderSaveSlotsModalHTML,
  renderSettingsModalHTML,
  renderShopHTML,
  renderSkinsHTML,
  renderTournamentHTML,
  renderWeeklyMissionsHTML,
} from './ui/MetaScreens';
import {
  BattleHUDController,
  renderBattleResultModalHTML,
  renderPauseModalHTML,
} from './ui/BattleHUD';
import {
  MultiplayerManager,
  buildInviteUrl,
  getInviteRoomFromUrl,
} from './net/MultiplayerManager';
import { BiomeId, MultiplayerRuleset } from './types/game';
import { createUpgradesAtTier } from './data/units';
import { svgIcon } from './ui/Icons';

type ScreenId =
  | 'title'
  | 'story'
  | 'modes'
  | 'campaign_map'
  | 'armory'
  | 'skins'
  | 'shop'
  | 'endless_hub'
  | 'tournament_hub'
  | 'weekly_hub'
  | 'multiplayer_hub'
  | 'achievements'
  | 'battle';

class StickWarApp {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private uiRoot: HTMLElement;
  private renderer = new BattleRenderer();
  private hud: BattleHUDController;

  private screen: ScreenId = 'title';
  private prevMetaScreen: ScreenId = 'title';
  private engine: GameEngine | null = null;
  private lastBattleConfig: BattleConfig | null = null;

  private storyStep = 0;
  private showBonusOnMap = true;
  private selectedStageModal: StageConfig | null = null;
  private showSaveSlots = false;
  private showSettings = false;
  private showWarCamp = false;
  private showPause = false;
  private skinsTab: 'units' | 'statues' = 'units';
  private selectedSkinUnit: OrderUnitType = 'spearton';
  private previewSkinId: SkinId | undefined = undefined;
  private shopTab: 'spells' | 'chests' = 'spells';
  private shopPage: 'order' | 'chaos' = 'order';
  private selectedSpellId: SpellId | undefined = undefined;
  private armoryTarget: 'campaign' | 'endless' | 'tournament' = 'campaign';
  private selectedArmoryKey: ArmorySelectionKey = 'minerPickaxe';
  private lastUpgradedKey: ArmorySelectionKey | null = null;
  private lastRenderedScreen: ScreenId | null = null;
  private selectedContestantId: string | undefined = undefined;
  private selectedTournamentAvatar: TournamentAvatarId = 'miner';
  private selectedWeeklyId: string | undefined = undefined;
  private mp = new MultiplayerManager();
  private mpTab: 'match' | 'online' | 'local' = 'match';
  private mpBiome: BiomeId = 'grass_hills';
  private mpRuleset: MultiplayerRuleset = 'classic';
  private mpPlayerName = (() => {
    try {
      return (localStorage.getItem('swl_mp_name') || '').trim() || '秩序指揮官';
    } catch {
      return '秩序指揮官';
    }
  })();
  private mpJoinCode = '';
  private mpSyncAcc = 0;
  private mpUcSyncAcc = 0;
  private lastMpUcSig = '';
  private toastMessage: string | null = null;
  private chestRewardModal: {
    gems: number;
    spell: SpellId;
    spellCount: number;
    unlockedSkin?: { unit: OrderUnitType; skin: SkinId };
  } | null = null;

  // Input & camera drag state
  private isDraggingCanvas = false;
  private dragPointerId: number | null = null;
  private dragStartX = 0;
  private dragCamStart = 0;
  private pointerDownTime = 0;
  private camVelX = 0;
  private lastDragX = 0;
  private lastDragTime = 0;
  private keyPanLeft = false;
  private keyPanRight = false;
  private lastFrameTime = performance.now();
  private animTime = 0;

  constructor() {
    this.canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
    this.ctx = this.canvas.getContext('2d')!;
    this.uiRoot = document.getElementById('ui-root') as HTMLElement;
    this.hud = new BattleHUDController(this.uiRoot);

    preloadCoreAssets();
    soundEngine.setVolumes(saveManager.data.musicVolume, saveManager.data.sfxVolume);
    this.setupMultiplayerCallbacks();
    const inviteCode = getInviteRoomFromUrl();
    if (inviteCode) {
      this.mpJoinCode = inviteCode;
      this.mpTab = 'online';
      this.screen = 'multiplayer_hub';
    }
    this.bindGlobalEvents();
    this.resizeCanvas();
    this.renderUI();
    requestAnimationFrame((now) => this.loop(now));
  }

  private getViewportSize(): { w: number; h: number } {
    const vv = window.visualViewport;
    const w = Math.max(320, Math.round(vv ? vv.width : window.innerWidth));
    const h = Math.max(240, Math.round(vv ? vv.height : window.innerHeight));
    return { w, h };
  }

  private resizeCanvas(): void {
    const { w, h } = this.getViewportSize();
    const maxDpr = Math.min(w, h) <= 480 ? 1.75 : 2;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (this.engine) {
      const s = getBattleViewScale(w, h);
      this.engine.viewScale = s;
      this.engine.viewportWidth = w / s;
      this.engine.viewportHeight = h / s;
    }
  }

  private bindGlobalEvents(): void {
    window.addEventListener('resize', () => this.resizeCanvas());
    window.visualViewport?.addEventListener('resize', () => this.resizeCanvas());
    window.addEventListener('beforeunload', () => this.mp.destroy());
    window.addEventListener('orientationchange', () => {
      window.setTimeout(() => this.resizeCanvas(), 140);
      window.setTimeout(() => this.resizeCanvas(), 360);
    });
    // Prevent accidental iOS pinch-zoom & long-press menu on battle canvas
    document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    const unlockOnce = () => {
      soundEngine.unlock();
      if (this.screen !== 'battle') soundEngine.playTrack('menu');
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce);
    window.addEventListener('keydown', unlockOnce);

    // Keyboard controls (Desktop)
    window.addEventListener(
      'keydown',
      (e) => {
        if (this.screen !== 'battle' || !this.engine) return;
        const eng = this.engine;

        if (eng.finalBossQTE.active && (e.code === 'Space' || e.code === 'Enter')) {
          e.preventDefault();
          eng.tapFinalBossQTE();
          return;
        }

        if (e.code === 'Escape') {
          if (eng.controlledUnitId !== null) {
            eng.selectUnitForControl(null);
          } else {
            this.togglePause();
          }
          return;
        }

        if (eng.paused) return;

        const isMpGuest = eng.config.mode === 'multiplayer' && eng.config.multiplayerRole === 'guest';
        const isMpLocal = eng.config.mode === 'multiplayer' && eng.config.multiplayerRole === 'local';

        if (e.key >= '1' && e.key <= '6') {
          const idx = Number(e.key) - 1;
          const unitType = ORDER_UNIT_LIST[idx];
          if (
            unitType &&
            (eng.config.playerUnlockedUnits.includes(unitType) ||
              (unitType === 'swordwrath' && eng.config.useClubmen))
          ) {
            if (isMpGuest) {
              soundEngine.playClick();
              this.mp.sendGuestAction({ type: 'train', unit: unitType });
            } else eng.queueUnit('player', unitType);
          }
          return;
        }

        // Endless Deads Tactical Support hotkeys: Z / X / C
        if (eng.config.mode === 'endless_deads' && !e.repeat) {
          if (e.code === 'KeyZ') {
            eng.triggerEndlessSupport('solar_beam');
            return;
          }
          if (e.code === 'KeyX') {
            eng.triggerEndlessSupport('dawn_rally');
            return;
          }
          if (e.code === 'KeyC') {
            eng.triggerEndlessSupport('royal_airdrop');
            return;
          }
        }

        // Local 1v1 P2 hotkeys: 7/8/9/0/-/= (or Numpad 1-6) train enemy units; U/I/O set enemy command!
        if (isMpLocal) {
          const p2KeyMap: Record<string, number> = {
            Digit7: 0, Digit8: 1, Digit9: 2, Digit0: 3, Minus: 4, Equal: 5,
            Numpad1: 0, Numpad2: 1, Numpad3: 2, Numpad4: 3, Numpad5: 4, Numpad6: 5,
          };
          if (e.code in p2KeyMap) {
            const uType = ORDER_UNIT_LIST[p2KeyMap[e.code]];
            if (uType) eng.queueUnit('enemy', uType);
            return;
          }
          if (e.code === 'KeyU') { eng.setCommand('enemy', 'garrison'); return; }
          if (e.code === 'KeyI') { eng.setCommand('enemy', 'defend'); return; }
          if (e.code === 'KeyO') { eng.setCommand('enemy', 'attack'); return; }
        }

        if (e.code === 'KeyQ') {
          if (isMpGuest) {
            soundEngine.playWarHorn('garrison');
            this.mp.sendGuestAction({ type: 'command', cmd: 'garrison' });
          } else eng.setCommand('player', 'garrison');
        }
        if (e.code === 'KeyW' && !eng.getControlledUnit()) {
          if (isMpGuest) {
            soundEngine.playWarHorn('defend');
            this.mp.sendGuestAction({ type: 'command', cmd: 'defend' });
          } else eng.setCommand('player', 'defend');
        }
        if (e.code === 'KeyE') {
          if (isMpGuest) {
            soundEngine.playWarHorn('attack');
            this.mp.sendGuestAction({ type: 'command', cmd: 'attack' });
          } else eng.setCommand('player', 'attack');
        }
        if (e.code === 'Tab') {
          e.preventDefault();
          e.stopPropagation();
          (document.activeElement as HTMLElement | null)?.blur?.();
          eng.cycleControlledUnit();
          return;
        }

        if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
          eng.manualInput.left = true;
          this.keyPanLeft = true;
        }
        if (e.code === 'KeyD' || e.code === 'ArrowRight') {
          eng.manualInput.right = true;
          this.keyPanRight = true;
        }
        if (e.code === 'KeyW' || e.code === 'ArrowUp') eng.manualInput.up = true;
        if (e.code === 'KeyS' || e.code === 'ArrowDown') eng.manualInput.down = true;
        if (e.code === 'Space') {
          e.preventDefault();
          eng.manualInput.attack = true;
        }
        if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') eng.manualInput.block = true;
        if (e.code === 'KeyF' || e.code === 'KeyR') eng.manualInput.special = true;
        if (e.code === 'KeyG') eng.manualInput.headbutt = true;
      },
      true
    );

    window.addEventListener('keyup', (e) => {
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') this.keyPanLeft = false;
      if (e.code === 'KeyD' || e.code === 'ArrowRight') this.keyPanRight = false;
      if (!this.engine) return;
      const inp = this.engine.manualInput;
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') inp.left = false;
      if (e.code === 'KeyD' || e.code === 'ArrowRight') inp.right = false;
      if (e.code === 'KeyW' || e.code === 'ArrowUp') inp.up = false;
      if (e.code === 'KeyS' || e.code === 'ArrowDown') inp.down = false;
      if (e.code === 'Space') inp.attack = false;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') inp.block = false;
    });

    const clearAllStuckInputs = () => {
      this.keyPanLeft = false;
      this.keyPanRight = false;
      this.isDraggingCanvas = false;
      this.dragPointerId = null;
      this.engine?.clearManualInput();
    };
    window.addEventListener('blur', clearAllStuckInputs);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) clearAllStuckInputs();
    });

    // Canvas Multi-Touch / Mouse: Swipe to pan camera, Tap unit for User Control, Live Aim Archidon bow!
    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.screen !== 'battle' || !this.engine || this.engine.paused) return;
      const eng = this.engine;
      this.hud?.closeSpellDrawer();
      this.camVelX = 0;
      eng.introPanTimer = 0;
      if (eng.finalBossQTE.active) {
        eng.tapFinalBossQTE();
        return;
      }
      const controlled = eng.getControlledUnit();
      const s = eng.viewScale || 1;
      const worldX = e.clientX / s + eng.cameraX;
      eng.manualInput.aimWorldX = worldX;
      eng.manualInput.aimWorldY = e.clientY / s;
      eng.manualInput.hasPointerAim = true;

      if (
        controlled &&
        (controlled.type === 'archidon' ||
          controlled.type === 'golden_archidon' ||
          controlled.type === 'elite_archidon') &&
        e.button === 0
      ) {
        const clickedUnit = this.hitTestFriendlyUnit(e.clientX, e.clientY);
        if (clickedUnit && clickedUnit.id !== controlled.id) {
          eng.selectUnitForControl(clickedUnit.id);
          return;
        }
        eng.manualInput.aimMode = 'pointer';
        eng.manualInput.isAimingBow = true;
        return;
      }

      this.isDraggingCanvas = true;
      this.dragPointerId = e.pointerId;
      this.dragStartX = e.clientX;
      this.lastDragX = e.clientX;
      this.lastDragTime = performance.now();
      this.dragCamStart = eng.cameraX;
      eng.targetCameraX = eng.cameraX;
      this.pointerDownTime = this.lastDragTime;
    });

    window.addEventListener('pointermove', (e) => {
      if (this.screen !== 'battle' || !this.engine) return;
      const eng = this.engine;
      const controlled = eng.getControlledUnit();
      const isArch =
        controlled &&
        (controlled.type === 'archidon' ||
          controlled.type === 'golden_archidon' ||
          controlled.type === 'elite_archidon');

      // Live mouse hover aiming on Desktop + active drag aiming on Touch!
      if (
        isArch &&
        (eng.manualInput.isAimingBow || (e.pointerType === 'mouse' && eng.manualInput.aimMode !== 'stick'))
      ) {
        eng.manualInput.aimMode = 'pointer';
        eng.manualInput.hasPointerAim = true;
        const s = eng.viewScale || 1;
        eng.manualInput.aimWorldX = e.clientX / s + eng.cameraX;
        eng.manualInput.aimWorldY = e.clientY / s;
      }

      if (this.isDraggingCanvas && e.pointerId === this.dragPointerId) {
        const s = eng.viewScale || 1;
        const nowMs = performance.now();
        const stepDt = Math.max(8, nowMs - this.lastDragTime) / 1000;
        const stepDx = (e.clientX - this.lastDragX) / s;
        this.camVelX = this.camVelX * 0.45 + (-stepDx / stepDt) * 0.55;
        this.lastDragX = e.clientX;
        this.lastDragTime = nowMs;
        const dx = (e.clientX - this.dragStartX) / s;
        if (Math.abs(e.clientX - this.dragStartX) > 6) {
          eng.manualCameraControl = true;
          eng.introPanTimer = 0;
          eng.targetCameraX = Math.max(
            0,
            Math.min(Math.max(0, WORLD_WIDTH - eng.viewportWidth), this.dragCamStart - dx)
          );
        }
      }
    });

    const endDrag = (e: PointerEvent) => {
      if (this.screen !== 'battle' || !this.engine) return;
      const eng = this.engine;
      // Release bow cleanly even if pointer drifted onto HUD or outside canvas!
      if (eng.manualInput.isAimingBow && eng.manualInput.aimMode === 'pointer') {
        eng.manualInput.isAimingBow = false;
        return;
      }
      if (this.isDraggingCanvas && e.pointerId === this.dragPointerId) {
        const moved = Math.abs(e.clientX - this.dragStartX);
        const dt = performance.now() - this.pointerDownTime;
        this.isDraggingCanvas = false;
        this.dragPointerId = null;
        if (moved < 14 && dt < 360) {
          this.camVelX = 0;
          const s = eng.viewScale || 1;
          const wx = e.clientX / s + eng.cameraX;
          const wy = e.clientY / s;
          if (eng.tryClickEndlessInteractive(wx, wy)) {
            return;
          }
          const hit = this.hitTestFriendlyUnit(e.clientX, e.clientY);
          if (hit) {
            eng.selectUnitForControl(hit.id);
          } else if (eng.getControlledUnit()) {
            eng.manualInput.attack = true;
            window.setTimeout(() => {
              if (this.engine) this.engine.manualInput.attack = false;
            }, 140);
          }
        }
      }
    };
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
  }

  private hitTestFriendlyUnit(clientX: number, clientY: number) {
    if (!this.engine) return null;
    const s = this.engine.viewScale || 1;
    const lx = clientX / s;
    const ly = clientY / s;
    const { groundStartY, groundBandH } = getGroundMetrics(this.engine.viewportHeight);
    const worldX = lx + this.engine.cameraX;

    let best = null;
    let bestDist = s < 0.9 ? 82 : 66; // Extra-generous touch radius on mobile!
    for (const u of this.engine.units) {
      if (u.team !== this.engine.getLocalTeam() || u.state === 'dead' || u.state === 'garrisoned') continue;
      if (!UNIT_STATS[u.type].canUserControl) continue;
      const uy = groundStartY + u.y * groundBandH - 32 * u.sizeScale;
      const d = Math.hypot(u.x - worldX, uy - ly);
      if (d < bestDist * Math.max(1, u.sizeScale * 0.78)) {
        bestDist = d;
        best = u;
      }
    }
    return best;
  }

  private loop(now: number): void {
    const dt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;
    this.animTime += dt;

    const { w, h } = this.getViewportSize();

    if (this.screen === 'battle' && this.engine) {
      if (!this.engine.paused && !this.engine.getControlledUnit()) {
        const panSpeed = 720;
        const maxCamX = Math.max(0, WORLD_WIDTH - this.engine.viewportWidth);
        if (this.keyPanLeft) {
          this.engine.manualCameraControl = true;
          this.engine.introPanTimer = 0;
          this.engine.targetCameraX = Math.max(0, this.engine.targetCameraX - panSpeed * dt);
        }
        if (this.keyPanRight) {
          this.engine.manualCameraControl = true;
          this.engine.introPanTimer = 0;
          this.engine.targetCameraX = Math.min(maxCamX, this.engine.targetCameraX + panSpeed * dt);
        }
        if (!this.isDraggingCanvas && Math.abs(this.camVelX) > 18) {
          this.engine.manualCameraControl = true;
          const nextCam = this.engine.targetCameraX + this.camVelX * dt;
          if (nextCam <= 0 || nextCam >= maxCamX) {
            this.engine.targetCameraX = Math.max(0, Math.min(maxCamX, nextCam));
            this.camVelX = 0;
          } else {
            this.engine.targetCameraX = nextCam;
            this.camVelX *= Math.pow(0.035, dt);
          }
        } else if (!this.isDraggingCanvas) {
          this.camVelX = 0;
        }
      }
      if (this.engine.config.mode === 'multiplayer' && this.engine.config.multiplayerRole === 'guest') {
        this.engine.guestInterpWindowSec = this.mp.getAdaptiveInterpWindowSec();
        if (this.engine.controlledUnitId !== null) {
          const inp = this.engine.manualInput;
          const bits =
            (inp.left ? 1 : 0) |
            (inp.right ? 2 : 0) |
            (inp.up ? 4 : 0) |
            (inp.down ? 8 : 0) |
            (inp.attack ? 16 : 0) |
            (inp.block ? 32 : 0) |
            (inp.special ? 64 : 0) |
            (inp.headbutt ? 128 : 0) |
            (inp.isAimingBow ? 256 : 0);
          const modeIdx = inp.aimMode === 'stick' ? 2 : inp.aimMode === 'pointer' ? 1 : 0;
          const pkt = [
            bits,
            Math.round(inp.aimWorldX),
            Math.round(inp.aimWorldY),
            modeIdx,
            Math.round(inp.aimStickX * 100),
            Math.round(inp.aimStickY * 100),
          ];
          const sig = pkt.join(',');
          this.mpUcSyncAcc += dt;
          if (sig !== this.lastMpUcSig || (bits !== 0 && this.mpUcSyncAcc >= 0.05)) {
            this.lastMpUcSig = sig;
            this.mpUcSyncAcc = 0;
            this.mp.sendGuestUcInput(pkt);
            if (inp.special) inp.special = false;
            if (inp.headbutt) inp.headbutt = false;
          }
        }
      }
      this.engine.update(dt);
      if (this.engine.config.mode === 'multiplayer' && this.engine.config.multiplayerRole === 'host') {
        this.mpSyncAcc += dt;
        if (this.mpSyncAcc >= this.mp.getSnapshotIntervalSec()) {
          this.mpSyncAcc = 0;
          this.mp.sendSnapshot(this.engine.exportNetworkSnapshot(false));
        }
      }
      this.renderer.render(this.ctx, this.engine, w, h);
      const netInfo =
        this.engine.config.mode === 'multiplayer' && this.engine.config.multiplayerRole !== 'local'
          ? { rttMs: this.mp.rttMs, quality: this.mp.quality, status: this.mp.status }
          : undefined;
      this.hud.sync(this.engine, saveManager.data, netInfo);
    } else {
      const bgMode =
        this.screen === 'title'
          ? 'title'
          : this.screen === 'skins'
          ? 'skins'
          : this.screen === 'armory'
          ? 'armory'
          : this.screen === 'endless_hub'
          ? 'endless'
          : 'menu';
      renderTitleBackground(this.ctx, w, h, this.animTime, bgMode);
    }

    requestAnimationFrame((t2) => this.loop(t2));
  }

  private showToast(msg: string): void {
    this.toastMessage = msg;
    this.renderUI();
    window.setTimeout(() => {
      if (this.toastMessage === msg) {
        this.toastMessage = null;
        if (this.screen !== 'battle') this.renderUI();
      }
    }, 2600);
  }

  private togglePause(): void {
    if (!this.engine || this.engine.finished) return;
    const isOnlineMp =
      this.engine.config.mode === 'multiplayer' &&
      (this.engine.config.multiplayerRole === 'host' || this.engine.config.multiplayerRole === 'guest');
    if (isOnlineMp) {
      // Online PvP never freezes the live simulation; toggle local menu overlay only.
      this.showPause = !this.showPause;
      this.engine.paused = false;
    } else {
      this.engine.paused = !this.engine.paused;
      this.showPause = this.engine.paused;
    }
    if (this.showPause) {
      this.keyPanLeft = false;
      this.keyPanRight = false;
      this.isDraggingCanvas = false;
      this.dragPointerId = null;
      this.engine.clearManualInput();
    }
    this.renderBattleOverlay();
  }

  private startBattle(config: BattleConfig): void {
    this.lastBattleConfig = config;
    this.selectedStageModal = null;
    this.showPause = false;
    this.keyPanLeft = false;
    this.keyPanRight = false;
    this.isDraggingCanvas = false;
    this.dragPointerId = null;
    this.screen = 'battle';
    this.lastRenderedScreen = 'battle';
    this.engine = new GameEngine(config, saveManager.data.bloodEnabled);
    const vp = this.getViewportSize();
    const vs = getBattleViewScale(vp.w, vp.h);
    this.engine.viewScale = vs;
    this.engine.viewportWidth = vp.w / vs;
    this.engine.viewportHeight = vp.h / vs;
    this.engine.onBattleEnd = (result) => this.handleBattleEnd(result);
    this.engine.onMultiplayerBattleEndImmediate = (hostWon) => {
      if (this.engine?.config.multiplayerRole === 'host') {
        this.mp.sendBattleEnd(hostWon);
      }
    };
    this.engine.onLocalControlChange = (unitId) => {
      if (this.engine?.config.mode === 'multiplayer' && this.engine.config.multiplayerRole === 'guest') {
        this.lastMpUcSig = '';
        this.mp.sendGuestAction({ type: 'control', unitId });
      }
    };

    this.hud.mount(this.engine, saveManager.data, {
      onPause: () => this.togglePause(),
      onCastSpell: (spellId) => {
        if (!this.engine) return;
        const isGuest =
          this.engine.config.mode === 'multiplayer' && this.engine.config.multiplayerRole === 'guest';
        if (isGuest) {
          if ((this.engine.spellCooldowns[spellId] || 0) > 0) return;
          if (saveManager.consumeSpell(spellId)) {
            this.engine.spellCooldowns[spellId] = SPELLS[spellId].cooldown;
            soundEngine.playSpellVoice(spellId);
            this.mp.sendGuestAction({ type: 'spell', spell: spellId });
          }
          return;
        }
        if (saveManager.consumeSpell(spellId)) {
          this.engine.triggerSpell(spellId, 'player');
        }
      },
      onMultiplayerAction: (action) => {
        this.mp.sendGuestAction(action);
      },
    });

    // Brief cinematic battle fade-in curtain
    const curtain = document.createElement('div');
    curtain.className = 'swl-battle-curtain';
    this.uiRoot.appendChild(curtain);
    window.setTimeout(() => curtain.remove(), 620);
  }

  private launchEndlessNight(): void {
    const save = saveManager.data;
    const es = save.endlessSave;
    if (!es.active) return;
    this.showWarCamp = false;
    this.prevMetaScreen = 'endless_hub';
    this.startBattle({
      mode: 'endless_deads',
      difficulty: es.difficulty,
      language: save.language,
      endlessNight: es.night,
      endlessBlessings: es.blessings ? [...es.blessings] : [],
      endlessHeroicStandUsed: Boolean(es.heroicStandUsed),
      endlessVeteranRank: es.veteranRank || 0,
      endlessSilverCoating: Boolean(es.silverCoatingTonight),
      endlessGriffonTonight: Boolean(es.griffonTonight),
      playerUpgrades: { ...es.upgrades },
      playerUnlockedUnits: [...ORDER_UNIT_LIST],
      playerEquippedSkins: { ...save.equippedSkins },
      playerStatueModel: save.equippedStatueModel,
      playerStatueTexture: save.equippedStatueTexture,
      initialPlayerArmy: [...es.survivingArmy],
      initialPlayerGold: es.gold,
      initialPlayerStatueHp: es.statueHp,
      barricadeActiveTonight: es.barricadeActiveTonight,
      barricadeLevel: es.barricadeLevel,
      barricadeHp: es.barricadeHp,
    });
  }

  private launchTournamentMatch(): void {
    const save = saveManager.data;
    const ts = save.tournamentState;
    const oppId = saveManager.getCurrentTournamentOpponent();
    if (!oppId) return;
    this.prevMetaScreen = 'tournament_hub';
    this.startBattle({
      mode: 'tournament',
      difficulty: ts.difficulty,
      tournamentOpponent: getContestantById(oppId),
      tournamentMatchType: ts.matchTypes[ts.round] || 'classic',
      tournamentAvatar: ts.avatar || 'miner',
      playerUpgrades: { ...ts.upgrades },
      playerUnlockedUnits: [...ORDER_UNIT_LIST],
      playerEquippedSkins: { ...save.equippedSkins },
      playerStatueModel: save.equippedStatueModel,
      playerStatueTexture: save.equippedStatueTexture,
    });
  }

  private handleBattleEnd(result: BattleResult): void {
    // Note: host already sent 'en' immediately in onMultiplayerBattleEndImmediate.
    const endlessDiff = saveManager.data.endlessSave.difficulty;
    const newAch = saveManager.recordBattleResult(result);
    if (result.mode === 'endless_deads') {
      result.endlessTotalKills = saveManager.data.endlessSave.endlessKills;
    }
    const lang = saveManager.data.language;

    const modalWrap = document.createElement('div');
    modalWrap.innerHTML = renderBattleResultModalHTML(result, lang, newAch);
    this.uiRoot.appendChild(modalWrap);

    // Draw authentic live stickman unit beside controls guide on Victory Scroll (Victory_Scroll_Attack_the_Spearton.png!)
    if (result.victory && result.unlockedUnit) {
      const unlockCv = modalWrap.querySelector<HTMLCanvasElement>('#victory-unlock-canvas');
      if (unlockCv) {
        const skin = saveManager.data.equippedSkins[result.unlockedUnit] || 'classic';
        drawSkinPreviewStickman(unlockCv, result.unlockedUnit, skin, 0, false);
      }
    }

    modalWrap.querySelector('#btn-result-retry')?.addEventListener('click', () => {
      soundEngine.playClick();
      if (result.mode === 'endless_deads' && !result.victory) {
        saveManager.startNewEndlessRun(endlessDiff);
        this.launchEndlessNight();
      } else if (this.lastBattleConfig) {
        this.startBattle(this.lastBattleConfig);
      }
    });

    modalWrap.querySelector('#btn-result-continue')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.engine = null;
      soundEngine.playTrack('menu');
      if (result.mode === 'campaign') this.screen = 'campaign_map';
      else if (result.mode === 'endless_deads') this.screen = 'endless_hub';
      else if (result.mode === 'tournament') this.screen = 'tournament_hub';
      else if (result.mode === 'weekly') this.screen = 'weekly_hub';
      else if (result.mode === 'multiplayer') {
        this.mp.destroy();
        this.screen = 'multiplayer_hub';
      } else this.screen = 'modes';
      this.renderUI();
    });
  }

  private getEndlessSkipEvaluation(): EndlessSkipEvaluation | null {
    if (this.screen === 'battle' && this.engine?.config.mode === 'endless_deads') {
      return this.engine.evaluateEndlessSkip();
    }
    if (this.screen === 'endless_hub' && saveManager.data.endlessSave.active) {
      return evaluateEndlessSkipFromSave(saveManager.data);
    }
    return null;
  }

  private handleSkipEndlessNight(): void {
    if (this.screen === 'battle' && this.engine?.config.mode === 'endless_deads') {
      const ok = this.engine.skipEndlessNight();
      if (ok) {
        this.showSettings = false;
        this.showPause = false;
        this.renderBattleOverlay();
      }
      return;
    }
    if (this.screen === 'endless_hub' && saveManager.data.endlessSave.active) {
      const evalRes = evaluateEndlessSkipFromSave(saveManager.data);
      if (!evalRes.canSkip) return;
      const es = saveManager.data.endlessSave;
      const minerCount = (es.survivingArmy || []).filter((u) => u.type === 'miner').length;
      const bonusGold = minerCount * 100;
      this.showSettings = false;
      this.renderUI();
      soundEngine.playVictory();
      const result: BattleResult = {
        victory: true,
        mode: 'endless_deads',
        durationSec: 0,
        kills: evalRes.remainingEnemies,
        headshots: 0,
        unitsLost: 0,
        goldMined: bonusGold,
        starsEarned: 1,
        gemsEarned: 10,
        upgradePointsEarned: 2,
        survivingArmy: [...es.survivingArmy],
        remainingGold: Math.round(es.gold + bonusGold),
        remainingStatueHp: es.statueHp,
        remainingBarricadeHp: 0,
        endlessNight: es.night,
      };
      this.handleBattleEnd(result);
    }
  }

  private handleReleaseAllEndlessEnemies(): void {
    if (this.screen === 'battle' && this.engine?.config.mode === 'endless_deads') {
      this.engine.releaseAllEndlessEnemies();
      this.showSettings = false;
      this.showPause = false;
      this.renderBattleOverlay();
      return;
    }
    if (this.screen === 'endless_hub' && saveManager.data.endlessSave.active) {
      this.showSettings = false;
      this.launchEndlessNight();
      if (this.engine) {
        this.engine.introPanTimer = 0;
        this.engine.cameraX = 0;
        this.engine.targetCameraX = 0;
        this.engine.releaseAllEndlessEnemies();
      }
    }
  }

  private renderBattleOverlay(): void {
    document.getElementById('pause-backdrop')?.remove();
    document.getElementById('settings-backdrop')?.remove();

    if (this.showSettings) {
      const wrap = document.createElement('div');
      wrap.innerHTML = renderSettingsModalHTML(saveManager.data, this.getEndlessSkipEvaluation());
      this.uiRoot.appendChild(wrap);
      this.bindSettingsEvents(() => {
        this.showSettings = false;
        this.renderBattleOverlay();
      });
      return;
    }

    if (this.showPause) {
      const wrap = document.createElement('div');
      wrap.innerHTML = renderPauseModalHTML(saveManager.data, this.getEndlessSkipEvaluation());
      this.uiRoot.appendChild(wrap);

      // Quick SFX / Music / Blood toggle pills right inside Pause Plank
      document.getElementById('btn-pause-sfx')?.addEventListener('click', () => {
        saveManager.data.sfxVolume = saveManager.data.sfxVolume > 0.01 ? 0 : 0.8;
        soundEngine.setVolumes(saveManager.data.musicVolume, saveManager.data.sfxVolume);
        saveManager.save();
        soundEngine.playClick();
        this.renderBattleOverlay();
      });
      document.getElementById('btn-pause-music')?.addEventListener('click', () => {
        saveManager.data.musicVolume = saveManager.data.musicVolume > 0.01 ? 0 : 0.45;
        soundEngine.setVolumes(saveManager.data.musicVolume, saveManager.data.sfxVolume);
        saveManager.save();
        soundEngine.playClick();
        this.renderBattleOverlay();
      });
      document.getElementById('btn-pause-blood')?.addEventListener('click', () => {
        saveManager.setBloodEnabled(!saveManager.data.bloodEnabled);
        if (this.engine) this.engine.bloodEnabled = saveManager.data.bloodEnabled;
        soundEngine.playClick();
        this.renderBattleOverlay();
      });
      document.getElementById('btn-pause-fullscreen')?.addEventListener('click', async () => {
        soundEngine.playClick();
        try {
          if (document.fullscreenElement) {
            await document.exitFullscreen();
          } else if (document.documentElement.requestFullscreen) {
            await document.documentElement.requestFullscreen();
          }
        } catch {}
        window.setTimeout(() => {
          this.resizeCanvas();
          this.renderBattleOverlay();
        }, 120);
      });

      document.getElementById('btn-pause-resume')?.addEventListener('click', () => {
        soundEngine.playClick();
        this.togglePause();
      });
      document.getElementById('btn-skip-endless-night')?.addEventListener('click', () => {
        soundEngine.playClick();
        this.handleSkipEndlessNight();
      });
      document.getElementById('btn-release-all-endless-enemies')?.addEventListener('click', () => {
        soundEngine.playClick();
        this.handleReleaseAllEndlessEnemies();
      });
      document.getElementById('btn-pause-settings')?.addEventListener('click', () => {
        soundEngine.playClick();
        this.showSettings = true;
        this.renderBattleOverlay();
      });
      document.getElementById('btn-pause-restart')?.addEventListener('click', () => {
        soundEngine.playClick();
        if (this.lastBattleConfig) this.startBattle(this.lastBattleConfig);
      });
      document.getElementById('btn-pause-exit')?.addEventListener('click', () => {
        soundEngine.playClick();
        this.engine = null;
        this.showPause = false;
        soundEngine.playTrack('menu');
        this.screen = this.prevMetaScreen || 'modes';
        this.renderUI();
      });
    }
  }

  // 1:1 Official Hanging Wooden Top Nav Bar (matching skin_menu.png, ss_2.png, shop_swl.jpg!)
  private renderWoodenTopBar(
    backTo: ScreenId,
    centerHtml: string,
    extraRight = ''
  ): string {
    const save = saveManager.data;
    return `
      <div class="swl-meta-topbar">
        <button class="swl-hanging-back" data-nav="${backTo}" title="Back">
          <span class="swl-back-inner">◀</span>
        </button>

        <div class="swl-topbar-center">${centerHtml}</div>

        <div class="swl-topbar-right">
          ${extraRight}
          <div class="swl-currency-stack">
            <div class="swl-cur-pill gem-pill" title="${save.language === 'zh-TW' ? '無限鑽石' : 'Infinite Gems'}">
              <img src="${ASSETS.ui.gemIcon}" alt="Gems" class="swl-cur-ico" />
              <span class="swl-inf-gem-val">∞</span>
            </div>
            <div class="swl-cur-pill chest-pill" data-open-chests="1" style="cursor:pointer;">
              <img src="${ASSETS.ui.chestIcon}" alt="Chests" class="swl-cur-ico" />
              <span>${save.chestsAvailable}</span>
            </div>
          </div>
          <button class="swl-icon-sq-btn" id="btn-open-settings" title="Settings">${svgIcon("gear", 20)}</button>
        </div>
      </div>
    `;
  }

  private renderShopSkinsTabs(): string {
    const lang = saveManager.data.language;
    const isSpells = this.screen === 'shop' && this.shopTab === 'spells';
    const isSkins = this.screen === 'skins';
    const isChests = this.screen === 'shop' && this.shopTab === 'chests';
    return `
      <div class="swl-wood-tabs-rack">
        <button class="swl-tab-pill tab-orange ${isSpells ? 'active' : ''}" data-open-shop-tab="spells">
          ${lang === 'zh-TW' ? '咒語' : 'SPELLS'}
        </button>
        <button class="swl-tab-pill tab-gold ${isSkins ? 'active' : ''}" data-nav="skins">
          ${lang === 'zh-TW' ? '造型' : 'SKINS'}
        </button>
        <button class="swl-tab-pill tab-green ${isChests ? 'active' : ''}" data-open-shop-tab="chests">
          ${lang === 'zh-TW' ? '箱子' : 'CHESTS'}
        </button>
        <button class="swl-tab-pill tab-purple" id="btn-tab-gem-store">
          ${lang === 'zh-TW' ? '商店' : 'SHOP'}
        </button>
      </div>
    `;
  }

  private renderUI(): void {
    const save = saveManager.data;
    const lang = save.language;
    let html = '';

    // ---- 1:1 OFFICIAL TITLE SCREEN (exact match to Screenshot_20201014-170655.png) ----
    if (this.screen === 'title') {
      const canDaily = saveManager.canClaimDailyReward();
      html = `
        <div class="swl-title-screen">
          <button class="swl-title-settings-corner" id="btn-open-settings" title="${t(UI_TEXT.settings, lang)}" aria-label="Settings">
            <svg viewBox="0 0 24 24" width="24" height="24" fill="#ffd21f"><path d="M19.14 12.94c.04-.3.06-.61.06-.94s-.02-.64-.07-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.6-.22l-2.39.96a7.05 7.05 0 0 0-1.62-.94l-.36-2.54a.48.48 0 0 0-.48-.41h-3.84a.48.48 0 0 0-.48.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96a.5.5 0 0 0-.6.22L2.74 8.84a.5.5 0 0 0 .12.64l2.03 1.58c-.05.3-.08.63-.08.94s.03.64.08.94l-2.03 1.58a.5.5 0 0 0-.12.64l1.92 3.32c.13.22.39.3.6.22l2.39-.96c.49.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.48-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .6-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.01-1.58zM12 15.6A3.6 3.6 0 1 1 12 8.4a3.6 3.6 0 0 1 0 7.2z"/></svg>
          </button>

          <div class="swl-title-right-col">
            <img src="${ASSETS.ui.swlLogo}" alt="Stick War: Legacy" class="swl-official-logo" />

            <div class="swl-title-cta-stack">
              <button class="swl-big-candy-btn btn-candy-red" id="btn-title-play">
                <span>${lang === 'zh-TW' ? '開始遊戲' : 'PLAY'}</span>
              </button>
              <button class="swl-big-candy-btn btn-candy-blue" data-nav="skins">
                <span>${lang === 'zh-TW' ? '皮膚裝備' : 'SKINS'}</span>
              </button>
            </div>
          </div>

          <!-- Exact Official 6 Bottom-Right Circular Translucent Gold-Vector Icon Bar -->
          <div class="swl-title-icon-dock">
            <button class="swl-circle-gold-ico ico-gamepad ${canDaily ? 'has-dot' : ''}" data-nav="achievements" title="${lang === 'zh-TW' ? '每日登入與成就' : 'Daily & Play Games'}">
              <svg viewBox="0 0 28 28" width="28" height="28" fill="#cde034"><path d="M7.5 7C4.5 7 2.5 9.6 2 14.2c-.4 3.5.7 6.8 2.8 6.8 1.5 0 2.5-1.4 3.7-3h11c1.2 1.6 2.2 3 3.7 3 2.1 0 3.2-3.3 2.8-6.8C25.5 9.6 23.5 7 20.5 7h-13zm1 3.2h2v2h2v2h-2v2h-2v-2h-2v-2h2v-2zm10.2 1a1.3 1.3 0 1 1 0 2.6 1.3 1.3 0 0 1 0-2.6zm2.8 2.3a1.3 1.3 0 1 1 0 2.6 1.3 1.3 0 0 1 0-2.6zm-2.8 2.2a1.3 1.3 0 1 1 0 2.6 1.3 1.3 0 0 1 0-2.6z"/></svg>
            </button>
            <button class="swl-circle-gold-ico" data-nav="achievements" title="${t(UI_TEXT.achievements, lang)}">
              <svg viewBox="0 0 28 28" width="26" height="26" fill="#ffd21f"><path d="M8 4h12v3h3v3c0 2.8-1.9 5-4.6 5.5A6.2 6.2 0 0 1 15.5 18v3h3.5v3H9v-3h3.5v-3a6.2 6.2 0 0 1-2.9-2.5C6.9 15 5 12.8 5 10V7h3V4zm-1 5v1c0 1.4.8 2.6 2 3.1V9H7zm14 0h-2v4.1c1.2-.5 2-1.7 2-3.1V9z"/></svg>
            </button>
            <button class="swl-circle-gold-ico" id="btn-replay-story" title="${lang === 'zh-TW' ? '世界觀與指南' : 'Story & Guide'}">
              <svg viewBox="0 0 28 28" width="26" height="26" fill="#ffd21f"><path d="M3 6.5c3.5-.8 7.4-.2 10 1.7V22c-2.6-1.7-6.5-2.2-10-1.5v-14zm22 0c-3.5-.8-7.4-.2-10 1.7V22c2.6-1.7 6.5-2.2 10-1.5v-14zm-19.5 3.3v1.6c2.2-.2 4.3.2 6 .9v-1.6c-1.7-.7-3.8-1.1-6-.9zm0 3.6V15c2.2-.2 4.3.2 6 .9v-1.6c-1.7-.7-3.8-1.1-6-.9zm17-3.6c-2.2-.2-4.3.2-6 .9v1.6c1.7-.7 3.8-1.1 6-.9V9.8zm0 3.6c-2.2-.2-4.3.2-6 .9v1.6c1.7-.7 3.8-1.1 6-.9v-1.6z"/></svg>
            </button>
            <button class="swl-circle-gold-ico" data-set-lang="${lang === 'zh-TW' ? 'en' : 'zh-TW'}" title="${t(UI_TEXT.language, lang)}">
              <svg viewBox="0 0 28 28" width="27" height="27" fill="#ffd21f"><path d="M4 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-4 3.5V17H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zm18 5h2a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2v3l-3.5-3H14v-3h6a2 2 0 0 0 2-2v-7z"/><text x="6" y="14.5" fill="#183310" font-size="9" font-weight="900" font-family="sans-serif">${lang === 'zh-TW' ? 'Aa' : '繁'}</text></svg>
            </button>
            <button class="swl-circle-gold-ico" data-open-shop-tab="spells" title="${t(UI_TEXT.shop, lang)}">
              <svg viewBox="0 0 28 28" width="26" height="26" fill="#ffd21f"><path d="M3 5h3.2l2.4 11h12.2l2.6-8.5H8.5l-.5-2H25l-3.4 11.5a1.5 1.5 0 0 1-1.4 1H8.4l-.6 2H21v2H6.5a1.2 1.2 0 0 1-1.1-1.6l1-3L4.4 7H3V5zm6.5 17a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm9.5 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4z"/></svg>
            </button>
            <button class="swl-circle-gold-ico ${save.chestsAvailable > 0 ? 'has-dot' : ''}" data-open-shop-tab="chests" title="${t(UI_TEXT.chests, lang)}">
              <svg viewBox="0 0 28 28" width="26" height="26" fill="#ffd21f"><path d="M5 8c0-2.2 1.8-4 4-4h10c2.2 0 4 1.8 4 4v3H5V8zm0 5h7v2.5c0 .8.7 1.5 1.5 1.5h1c.8 0 1.5-.7 1.5-1.5V13h7v9a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-9zm8.2 1.5a.8.8 0 1 0 1.6 0 .8.8 0 0 0-1.6 0z"/></svg>
            </button>
          </div>
        </div>
      `;
    } else if (this.screen === 'story') {
      const lines = UI_TEXT.storyIntroLines;
      const line = lines[Math.min(this.storyStep, lines.length - 1)];
      html = `
        <div class="modal-backdrop" style="background:rgba(10,8,4,0.72);">
          <div class="swl-scroll-modal">
            <h2>${t(UI_TEXT.gameTitle, lang)}</h2>
            <p style="font-size:19px; min-height:110px;">${t(line, lang)}</p>
            <div style="display:flex; justify-content:space-between; align-items:center; gap:10px;">
              <button class="swl-btn-wood" id="btn-story-skip">${t(UI_TEXT.storySkip, lang)}</button>
              <span style="font-weight:900; color:#5e3914;">${this.storyStep + 1} / ${lines.length}</span>
              <button class="swl-btn-red" id="btn-story-next">${t(UI_TEXT.storyNext, lang)}</button>
            </div>
          </div>
        </div>
      `;
    } else if (this.screen === 'modes') {
      // ---- 1:1 OFFICIAL MODE SELECT POSTERS (exact match to ss_2.png!) ----
      const totalCrowns = save.crownsWon.normal + save.crownsWon.hard + save.crownsWon.insane;
      const bestNight = Math.max(save.endlessBestNight.normal, save.endlessBestNight.hard, save.endlessBestNight.insane);
      const bestStages = Math.max(...save.campaignSlots.map((s) => s.completedStages.filter((id) => id.startsWith('stage_')).length));

      html = `
        <div class="screen-full">
          ${this.renderWoodenTopBar('title', this.renderShopSkinsTabs())}
          <div class="swl-modes-stage">
            <div class="swl-posters-row">
              <button class="swl-mode-poster" id="card-mode-campaign" type="button">
                <img src="${ASSETS.modes.campaign}" alt="Classic Campaign" class="swl-poster-img" />
                <div class="swl-poster-badge">${lang === 'zh-TW' ? `經典戰役 · ${bestStages}/12` : `${bestStages}/12 Conquered`}</div>
              </button>
              <button class="swl-mode-poster" id="card-mode-tournament" type="button">
                <img src="${ASSETS.modes.tournament}" alt="Tournament Mode" class="swl-poster-img" />
                <div class="swl-poster-badge">${lang === 'zh-TW' ? `錦標賽 · ${svgIcon('crown', 13)} ${totalCrowns}` : `${svgIcon('crown', 13)} ${totalCrowns} Crowns`}</div>
              </button>
              <button class="swl-mode-poster" id="card-mode-endless" type="button">
                <img src="${ASSETS.modes.endless}" alt="Endless Deads" class="swl-poster-img" />
                <div class="swl-poster-badge">${lang === 'zh-TW' ? `無盡殭屍 · 最高第${bestNight}夜` : `Best: Night ${bestNight}`}</div>
              </button>
              <button class="swl-mode-poster" id="card-mode-weekly" type="button">
                <img src="${ASSETS.modes.weekly}" alt="Weekly Missions" class="swl-poster-img" />
                <div class="swl-poster-badge">${lang === 'zh-TW' ? `每週挑戰 · ${save.completedWeeklyMissions.length}/${WEEKLY_MISSIONS.length}` : `${save.completedWeeklyMissions.length}/${WEEKLY_MISSIONS.length} Clear`}</div>
              </button>
              <button class="swl-mode-poster swl-mode-poster-pvp" id="card-mode-multiplayer" type="button">
                <div class="swl-pvp-poster-art">
                  <div class="swl-pvp-emblem">${svgIcon("swords", 48)}</div>
                  <div class="swl-pvp-poster-title">${lang === 'zh-TW' ? '多人對戰' : 'MULTIPLAYER'}</div>
                  <div class="swl-pvp-poster-sub">${lang === 'zh-TW' ? '1v1 快速匹配 / 好友房間 / 同機' : 'Quick Match · Room · Local 1v1'}</div>
                </div>
                <div class="swl-poster-badge">${lang === 'zh-TW' ? `${svgIcon('bolt', 13)} 快速匹配 · ${svgIcon('globe', 13)} 房間 · ${svgIcon('gamepad', 13)} 同機` : `${svgIcon('bolt', 13)} Match · ${svgIcon('globe', 13)} Room · ${svgIcon('gamepad', 13)} Local`}</div>
              </button>
            </div>
          </div>
        </div>
      `;
    } else if (this.screen === 'campaign_map') {
      const slot = saveManager.activeSlot;
      html = `
        <div class="screen-full">
          ${this.renderWoodenTopBar(
            'modes',
            `<div class="swl-wood-tabs-rack">
               <button class="swl-tab-pill tab-gold active" id="btn-open-armory">
                 <img src="${ASSETS.ui.upgradePoint}" class="mini-gem-ico" style="vertical-align:-3px;" /> ${t(UI_TEXT.armory, lang)} ${slot.upgradePoints > 0 ? `(+${slot.upgradePoints})` : ''}
               </button>
               <button class="swl-tab-pill tab-orange" data-nav="skins">${t(UI_TEXT.skins, lang)}</button>
               <button class="swl-tab-pill tab-green" data-open-shop-tab="spells">${t(UI_TEXT.spells, lang)}</button>
               <button class="swl-tab-pill tab-purple" id="btn-toggle-bonus">${this.showBonusOnMap ? '★ ' : ''}${t(UI_TEXT.bonusStages, lang)}</button>
             </div>`
          )}
          ${renderInamortaMapHTML(slot, lang, this.showBonusOnMap)}
        </div>
      `;
      if (this.selectedStageModal) {
        html += renderStageScrollModalHTML(this.selectedStageModal, slot, lang);
      }
    } else if (this.screen === 'armory') {
      const armBack: ScreenId =
        this.armoryTarget === 'endless'
          ? 'endless_hub'
          : this.armoryTarget === 'tournament'
          ? 'tournament_hub'
          : 'campaign_map';
      const armReadyNav =
        this.armoryTarget === 'endless'
          ? 'endless_launch'
          : this.armoryTarget === 'tournament'
          ? 'tournament_launch'
          : 'campaign_map';
      html = `
        <div class="screen-full swl-armory-screen">
          ${this.renderWoodenTopBar(armBack, `<div class="swl-wood-title-sign">${t(UI_TEXT.armory, lang)}</div>`)}
          ${renderArmoryHTML(save, this.armoryTarget, this.selectedArmoryKey, this.lastUpgradedKey, armReadyNav)}
        </div>
      `;
    } else if (this.screen === 'skins') {
      html = `
        <div class="screen-full">
          ${this.renderWoodenTopBar(this.prevMetaScreen, this.renderShopSkinsTabs())}
          ${
            this.skinsTab === 'units'
              ? renderSkinsHTML(save, this.skinsTab, this.selectedSkinUnit, this.previewSkinId)
              : `<div class="meta-body">${renderSkinsHTML(save, this.skinsTab, this.selectedSkinUnit, this.previewSkinId)}</div>`
          }
        </div>
      `;
    } else if (this.screen === 'shop') {
      html = `
        <div class="screen-full">
          ${this.renderWoodenTopBar(this.prevMetaScreen, this.renderShopSkinsTabs())}
          ${renderShopHTML(save, this.shopTab, this.shopPage, this.selectedSpellId)}
        </div>
      `;
    } else if (this.screen === 'endless_hub') {
      const endlessActive = save.endlessSave.active;
      html = `
        <div class="screen-full ${endlessActive ? 'swl-armory-screen is-endless-armory' : ''}">
          ${this.renderWoodenTopBar('modes', endlessActive ? `<div class="swl-wood-title-sign">${svgIcon('moon', 17)} ${t(UI_TEXT.endlessDeads, lang)} · Night ${save.endlessSave.night}</div>` : '')}
          ${renderEndlessHubHTML(save, this.selectedArmoryKey, this.lastUpgradedKey, this.showWarCamp)}
        </div>
      `;
    } else if (this.screen === 'tournament_hub') {
      html = `
        <div class="screen-full">
          ${this.renderWoodenTopBar('modes', `<div class="swl-wood-title-sign">${svgIcon('crown', 17)} ${t(UI_TEXT.tournament, lang)}</div>`)}
          <div class="meta-body">${renderTournamentHTML(save, this.selectedContestantId, this.selectedArmoryKey, this.selectedTournamentAvatar)}</div>
        </div>
      `;
    } else if (this.screen === 'weekly_hub') {
      html = `
        <div class="screen-full">
          ${this.renderWoodenTopBar('modes', `<div class="swl-wood-title-sign">${svgIcon('scroll', 17)} ${t(UI_TEXT.weeklyMissions, lang)}</div>`)}
          ${renderWeeklyMissionsHTML(save, this.selectedWeeklyId)}
        </div>
      `;
    } else if (this.screen === 'multiplayer_hub') {
      html = `
        <div class="screen-full">
          ${this.renderWoodenTopBar('modes', `<div class="swl-wood-title-sign">${svgIcon('swords', 17)} ${lang === 'zh-TW' ? '多人對戰大廳 (1v1 PvP)' : 'Multiplayer PvP Lobby'}</div>`)}
          ${this.renderMultiplayerHubHTML(lang)}
        </div>
      `;
    } else if (this.screen === 'achievements') {
      html = `
        <div class="screen-full">
          ${this.renderWoodenTopBar(this.prevMetaScreen, `<div class="swl-wood-title-sign">${svgIcon('trophy', 17)} ${t(UI_TEXT.achievements, lang)}</div>`)}
          <div class="meta-body">${renderAchievementsHTML(save)}</div>
        </div>
      `;
    }

    if (this.showSaveSlots) html += renderSaveSlotsModalHTML(save);
    if (this.showSettings) html += renderSettingsModalHTML(save, this.getEndlessSkipEvaluation());
    if (this.chestRewardModal) html += renderChestRewardModalHTML(this.chestRewardModal, lang);
    if (this.toastMessage) {
      html += `<div class="hud-banner-stack"><div class="hud-banner" style="color:#ffe552;">${this.toastMessage}</div></div>`;
    }

    const screenChanged = this.screen !== this.lastRenderedScreen;
    const prevMetaBody = this.uiRoot.querySelector<HTMLElement>('.meta-body');
    const prevScrollTop = !screenChanged && prevMetaBody ? prevMetaBody.scrollTop : 0;

    this.uiRoot.innerHTML = html;
    this.lastRenderedScreen = this.screen;
    this.lastUpgradedKey = null;

    if (screenChanged) {
      const rootScreen = this.uiRoot.querySelector<HTMLElement>('.screen-full');
      if (rootScreen) rootScreen.classList.add('swl-screen-enter');
    } else if (prevScrollTop > 0) {
      const newMetaBody = this.uiRoot.querySelector<HTMLElement>('.meta-body');
      if (newMetaBody) newMetaBody.scrollTop = prevScrollTop;
    }

    this.drawAllPreviewCanvases();
    this.bindUIEvents();
  }

  private drawAllPreviewCanvases(): void {
    this.uiRoot.querySelectorAll<HTMLCanvasElement>('.skin-preview-canvas').forEach((cv) => {
      const unit = cv.dataset.unit as OrderUnitType;
      const skin = (cv.dataset.skin as SkinId) || 'classic';
      const tier = Number(cv.dataset.tier ?? 3);
      const selected = cv.dataset.selected === '1';
      const wTier = cv.dataset.weaponTier !== undefined ? Number(cv.dataset.weaponTier) : undefined;
      const aTier = cv.dataset.armorTier !== undefined ? Number(cv.dataset.armorTier) : undefined;
      const sTier = cv.dataset.shieldTier !== undefined ? Number(cv.dataset.shieldTier) : undefined;
      drawSkinPreviewStickman(cv, unit, skin, tier, selected, wTier, aTier, sTier);
    });
    this.uiRoot.querySelectorAll<HTMLCanvasElement>('.statue-preview-canvas').forEach((cv) => {
      const model = cv.dataset.model || 'classic';
      const texKey = (cv.dataset.tex as StatueTextureId) || 'classic';
      const tex = STATUE_TEXTURES[texKey] || STATUE_TEXTURES.classic;
      const crownLv = cv.dataset.crown !== undefined ? Number(cv.dataset.crown) : undefined;
      const healthLv = cv.dataset.health !== undefined ? Number(cv.dataset.health) : undefined;
      drawStatuePreviewCanvas(cv, model, tex.stoneColor, tex.highlightColor, texKey, crownLv, healthLv);
    });
  }

  private bindUIEvents(): void {
    this.uiRoot.querySelectorAll<HTMLElement>('[data-nav]').forEach((el) => {
      el.addEventListener('click', () => {
        soundEngine.playClick();
        if (el.dataset.nav === 'endless_launch') {
          this.launchEndlessNight();
          return;
        }
        if (el.dataset.nav === 'tournament_launch') {
          this.launchTournamentMatch();
          return;
        }
        const next = el.dataset.nav as ScreenId;
        if (this.screen === 'multiplayer_hub' && next !== 'multiplayer_hub' && this.mp.status !== 'idle') {
          this.mp.destroy();
        }
        if (next === 'skins' || next === 'shop' || next === 'achievements') {
          if (this.screen !== 'skins' && this.screen !== 'shop' && this.screen !== 'achievements') {
            this.prevMetaScreen = this.screen;
          }
        }
        this.screen = next;
        this.renderUI();
      });
    });

    this.uiRoot.querySelectorAll<HTMLElement>('[data-open-shop-tab]').forEach((el) => {
      el.addEventListener('click', () => {
        soundEngine.playClick();
        if (this.screen !== 'skins' && this.screen !== 'shop' && this.screen !== 'achievements') {
          this.prevMetaScreen = this.screen;
        }
        this.shopTab = el.dataset.openShopTab as 'spells' | 'chests';
        this.screen = 'shop';
        this.renderUI();
      });
    });

    this.uiRoot.querySelectorAll<HTMLElement>('[data-open-chests]').forEach((el) => {
      el.addEventListener('click', () => {
        soundEngine.playClick();
        if (this.screen !== 'skins' && this.screen !== 'shop' && this.screen !== 'achievements') {
          this.prevMetaScreen = this.screen;
        }
        this.shopTab = 'chests';
        this.screen = 'shop';
        this.renderUI();
      });
    });

    this.uiRoot.querySelectorAll<HTMLElement>('[data-set-lang]').forEach((el) => {
      el.addEventListener('click', () => {
        soundEngine.playClick();
        saveManager.setLanguage(el.dataset.setLang as 'zh-TW' | 'en');
        this.renderUI();
      });
    });

    document.getElementById('btn-open-settings')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.showSettings = true;
      this.renderUI();
    });
    if (this.showSettings) {
      this.bindSettingsEvents(() => {
        this.showSettings = false;
        this.renderUI();
      });
    }

    document.getElementById('btn-title-play')?.addEventListener('click', () => {
      soundEngine.playClick();
      soundEngine.playTrack('menu');
      if (!saveManager.data.storySeen) {
        this.storyStep = 0;
        this.screen = 'story';
      } else {
        this.screen = 'modes';
      }
      this.renderUI();
    });
    document.getElementById('btn-replay-story')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.storyStep = 0;
      this.screen = 'story';
      this.renderUI();
    });

    document.getElementById('btn-story-skip')?.addEventListener('click', () => {
      soundEngine.playClick();
      saveManager.markStorySeen();
      this.screen = 'modes';
      this.renderUI();
    });
    document.getElementById('btn-story-next')?.addEventListener('click', () => {
      soundEngine.playClick();
      if (this.storyStep < UI_TEXT.storyIntroLines.length - 1) {
        this.storyStep++;
      } else {
        saveManager.markStorySeen();
        this.screen = 'modes';
      }
      this.renderUI();
    });

    document.getElementById('card-mode-campaign')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.showSaveSlots = true;
      this.renderUI();
    });
    document.getElementById('card-mode-endless')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.prevMetaScreen = 'endless_hub';
      this.screen = 'endless_hub';
      this.renderUI();
    });
    document.getElementById('card-mode-tournament')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.prevMetaScreen = 'tournament_hub';
      this.screen = 'tournament_hub';
      this.renderUI();
    });
    document.getElementById('card-mode-weekly')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.prevMetaScreen = 'weekly_hub';
      this.screen = 'weekly_hub';
      this.renderUI();
    });
    document.getElementById('card-mode-multiplayer')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.prevMetaScreen = 'multiplayer_hub';
      this.screen = 'multiplayer_hub';
      this.renderUI();
    });
    if (this.screen === 'multiplayer_hub') {
      this.bindMultiplayerHubEvents();
    }

    document.getElementById('btn-close-slots')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.showSaveSlots = false;
      this.renderUI();
    });
    this.uiRoot.querySelectorAll<HTMLElement>('[data-new-slot]').forEach((el) => {
      el.addEventListener('click', () => {
        soundEngine.playClick();
        saveManager.selectOrCreateCampaignSlot(Number(el.dataset.newSlot), el.dataset.diff as Difficulty);
        this.showSaveSlots = false;
        this.prevMetaScreen = 'campaign_map';
        this.screen = 'campaign_map';
        this.renderUI();
      });
    });
    this.uiRoot.querySelectorAll<HTMLElement>('[data-load-slot]').forEach((el) => {
      el.addEventListener('click', () => {
        soundEngine.playClick();
        saveManager.selectOrCreateCampaignSlot(Number(el.dataset.loadSlot));
        this.showSaveSlots = false;
        this.prevMetaScreen = 'campaign_map';
        this.screen = 'campaign_map';
        this.renderUI();
      });
    });

    document.getElementById('btn-open-armory')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.armoryTarget = 'campaign';
      this.screen = 'armory';
      this.renderUI();
    });
    document.getElementById('btn-toggle-bonus')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.showBonusOnMap = !this.showBonusOnMap;
      this.renderUI();
    });
    this.uiRoot.querySelectorAll<HTMLElement>('[data-stage-id]').forEach((el) => {
      if (el.id === 'btn-start-stage') return;
      el.addEventListener('click', () => {
        soundEngine.playClick();
        const st = getStageById(el.dataset.stageId!);
        if (st) {
          this.selectedStageModal = st;
          this.renderUI();
        }
      });
    });
    document.getElementById('btn-close-scroll')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.selectedStageModal = null;
      this.renderUI();
    });
    document.getElementById('btn-start-stage')?.addEventListener('click', (e) => {
      soundEngine.playClick();
      const id = (e.currentTarget as HTMLElement).dataset.stageId!;
      const st = getStageById(id);
      if (!st) return;
      const slot = saveManager.activeSlot;
      const save = saveManager.data;
      this.prevMetaScreen = 'campaign_map';
      this.startBattle({
        mode: 'campaign',
        difficulty: slot.difficulty,
        stage: st,
        playerUpgrades: { ...slot.upgrades },
        playerUnlockedUnits: [...slot.unlockedUnits],
        playerEquippedSkins: { ...save.equippedSkins },
        playerStatueModel: save.equippedStatueModel,
        playerStatueTexture: save.equippedStatueTexture,
        useClubmen: !!st.useClubmenInsteadOfSwordwrath && !slot.unlockedUnits.includes('swordwrath'),
      });
    });

    this.uiRoot.querySelectorAll<HTMLElement>('[data-select-upgrade]').forEach((el) => {
      el.addEventListener('click', () => {
        const key = el.dataset.selectUpgrade as ArmorySelectionKey;
        const target = (el.dataset.upgradeTarget as 'campaign' | 'endless' | 'tournament') || this.armoryTarget;
        // Clicking an ALREADY selected hotspot upgrades it directly by +1 for super smooth 1-tap upgrading!
        if (this.selectedArmoryKey === key && !el.classList.contains('locked')) {
          const ok =
            key === 'endlessBarricade'
              ? saveManager.buyBarricadeTonight()
              : saveManager.spendUpgradePoint(target, key);
          if (ok) {
            this.lastUpgradedKey = key;
            soundEngine.playGoldClink();
            this.renderUI();
            return;
          }
        }
        soundEngine.playClick();
        this.selectedArmoryKey = key;
        this.renderUI();
      });
    });

    this.uiRoot.querySelectorAll<HTMLElement>('[data-upgrade-key]').forEach((el) => {
      el.addEventListener('click', () => {
        const key = el.dataset.upgradeKey as ArmorySelectionKey;
        const target = el.dataset.upgradeTarget as 'campaign' | 'endless' | 'tournament';
        const ok =
          key === 'endlessBarricade'
            ? saveManager.buyBarricadeTonight()
            : saveManager.spendUpgradePoint(target, key);
        if (ok) {
          this.lastUpgradedKey = key;
          soundEngine.playGoldClink();
        } else {
          soundEngine.playClick();
        }
        this.renderUI();
      });
    });
    this.uiRoot.querySelectorAll<HTMLElement>('[data-downgrade-key]').forEach((el) => {
      el.addEventListener('click', () => {
        soundEngine.playClick();
        const key = el.dataset.downgradeKey as keyof ArmoryUpgrades;
        const target = el.dataset.upgradeTarget as 'campaign' | 'endless' | 'tournament';
        saveManager.refundSingleUpgradePoint(target, key);
        this.renderUI();
      });
    });
    this.uiRoot.querySelectorAll<HTMLElement>('[data-max-upgrade-key]').forEach((el) => {
      el.addEventListener('click', () => {
        const key = el.dataset.maxUpgradeKey as keyof ArmoryUpgrades;
        const target = el.dataset.upgradeTarget as 'campaign' | 'endless' | 'tournament';
        if (saveManager.maxUpgradeTrack(target, key)) {
          this.lastUpgradedKey = key;
          soundEngine.playGoldClink();
        } else {
          soundEngine.playClick();
        }
        this.renderUI();
      });
    });
    document.getElementById('btn-refund-upgrades')?.addEventListener('click', (e) => {
      soundEngine.playClick();
      const target = (e.currentTarget as HTMLElement).dataset.upgradeTarget as 'campaign' | 'endless' | 'tournament';
      saveManager.refundUpgrades(target);
      this.renderUI();
    });

    this.uiRoot.querySelectorAll<HTMLElement>('[data-skins-tab]').forEach((el) => {
      el.addEventListener('click', () => {
        soundEngine.playClick();
        this.skinsTab = el.dataset.skinsTab as 'units' | 'statues';
        this.renderUI();
      });
    });
    this.uiRoot.querySelectorAll<HTMLElement>('[data-skin-unit]').forEach((el) => {
      el.addEventListener('click', () => {
        soundEngine.playClick();
        this.skinsTab = 'units';
        this.selectedSkinUnit = el.dataset.skinUnit as OrderUnitType;
        this.previewSkinId = saveManager.data.equippedSkins[this.selectedSkinUnit];
        this.renderUI();
      });
    });
    this.uiRoot.querySelectorAll<HTMLElement>('[data-preview-skin]').forEach((el) => {
      el.addEventListener('click', () => {
        soundEngine.playClick();
        this.previewSkinId = el.dataset.previewSkin as SkinId;
        this.renderUI();
      });
    });
    this.uiRoot.querySelectorAll<HTMLElement>('[data-buy-skin]').forEach((el) => {
      el.addEventListener('click', () => {
        soundEngine.playClick();
        const skin = el.dataset.buySkin as SkinId;
        const unit = el.dataset.forUnit as OrderUnitType;
        saveManager.buyOrEquipSkin(unit, skin);
        this.previewSkinId = skin;
        this.renderUI();
      });
    });
    this.uiRoot.querySelectorAll<HTMLElement>('[data-equip-all-skin]').forEach((el) => {
      el.addEventListener('click', () => {
        soundEngine.playClick();
        saveManager.equipSkinToAllOwned(el.dataset.equipAllSkin as SkinId);
        this.renderUI();
      });
    });
    this.uiRoot.querySelectorAll<HTMLElement>('[data-buy-statue-tex]').forEach((el) => {
      el.addEventListener('click', () => {
        soundEngine.playClick();
        saveManager.buyOrEquipStatueTexture(el.dataset.buyStatueTex as StatueTextureId);
        this.renderUI();
      });
    });
    this.uiRoot.querySelectorAll<HTMLElement>('[data-buy-statue-model]').forEach((el) => {
      el.addEventListener('click', () => {
        soundEngine.playClick();
        saveManager.buyOrEquipStatueModel(el.dataset.buyStatueModel as StatueModelId);
        this.renderUI();
      });
    });

    this.uiRoot.querySelectorAll<HTMLElement>('[data-shop-page]').forEach((el) => {
      el.addEventListener('click', () => {
        soundEngine.playClick();
        this.shopPage = el.dataset.shopPage as 'order' | 'chaos';
        this.selectedSpellId = undefined;
        this.renderUI();
      });
    });
    this.uiRoot.querySelectorAll<HTMLElement>('[data-select-spell]').forEach((el) => {
      el.addEventListener('click', () => {
        soundEngine.playClick();
        this.selectedSpellId = el.dataset.selectSpell as SpellId;
        this.renderUI();
      });
    });
    this.uiRoot.querySelectorAll<HTMLElement>('[data-buy-spell]').forEach((el) => {
      el.addEventListener('click', () => {
        soundEngine.playClick();
        const sid = el.dataset.buySpell as SpellId;
        const qty = Number(el.dataset.qty || 1);
        if (saveManager.buySpell(sid, qty)) {
          this.showToast(`+${qty} ${t(SPELLS[sid].name, saveManager.data.language)}!`);
        }
      });
    });
    document.getElementById('btn-open-chest')?.addEventListener('click', () => {
      soundEngine.playVictory();
      const reward = saveManager.openChest();
      if (reward) {
        this.chestRewardModal = reward;
        this.renderUI();
      }
    });
    document.getElementById('btn-close-chest-reward')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.chestRewardModal = null;
      this.renderUI();
    });

    document.getElementById('btn-claim-daily')?.addEventListener('click', () => {
      soundEngine.playVictory();
      const r = saveManager.claimDailyReward();
      if (r) {
        this.showToast(`Day ${r.day}: +${r.gems} Gems & ${t(SPELLS[r.spell].name, saveManager.data.language)} ×${r.count}!`);
      }
    });

    this.uiRoot.querySelectorAll<HTMLElement>('[data-start-endless]').forEach((el) => {
      el.addEventListener('click', () => {
        soundEngine.playClick();
        saveManager.startNewEndlessRun(el.dataset.startEndless as Difficulty);
        this.launchEndlessNight();
      });
    });
    document.getElementById('btn-upgrade-barricade')?.addEventListener('click', () => {
      if (saveManager.buyBarricadeTonight()) {
        this.lastUpgradedKey = 'endlessBarricade';
        soundEngine.playGoldClink();
      } else {
        soundEngine.playClick();
      }
      this.renderUI();
    });
    document.getElementById('btn-play-endless-night')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.launchEndlessNight();
    });
    this.uiRoot.querySelectorAll<HTMLElement>('[data-pick-blessing]').forEach((el) => {
      el.addEventListener('click', () => {
        const bid = el.dataset.pickBlessing;
        if (bid && saveManager.pickEndlessBlessing(bid as import('./data/endlessExtras').EndlessBlessingId)) {
          soundEngine.playVictory();
          this.renderUI();
        }
      });
    });
    document.getElementById('btn-toggle-war-camp')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.showWarCamp = !this.showWarCamp;
      this.renderUI();
    });
    document.getElementById('btn-close-war-camp')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.showWarCamp = false;
      this.renderUI();
    });
    document.getElementById('war-camp-backdrop')?.addEventListener('click', (e) => {
      if (e.target === e.currentTarget) {
        soundEngine.playClick();
        this.showWarCamp = false;
        this.renderUI();
      }
    });
    this.uiRoot.querySelectorAll<HTMLButtonElement>('[data-buy-camp]').forEach((el) => {
      el.addEventListener('click', () => {
        const cid = el.dataset.buyCamp as import('./data/endlessExtras').EndlessCampContractId | undefined;
        if (!cid) return;
        const res = saveManager.buyEndlessCampContract(cid);
        if (res.ok) {
          soundEngine.playGoldClink();
          if (res.rewardSpell) {
            const spName = t(SPELLS[res.rewardSpell].name, saveManager.data.language);
            this.showToast(`⚡ ${spName} +1!`);
          }
          this.renderUI();
        } else {
          soundEngine.playClick();
        }
      });
    });

    this.uiRoot.querySelectorAll<HTMLElement>('[data-select-contestant]').forEach((el) => {
      el.addEventListener('click', () => {
        soundEngine.playClick();
        this.selectedContestantId = el.dataset.selectContestant;
        this.renderUI();
      });
    });
    this.uiRoot.querySelectorAll<HTMLElement>('[data-select-avatar]').forEach((el) => {
      el.addEventListener('click', () => {
        soundEngine.playClick();
        const av = el.dataset.selectAvatar as TournamentAvatarId;
        this.selectedTournamentAvatar = av;
        this.renderUI();
      });
    });
    this.uiRoot.querySelectorAll<HTMLElement>('[data-unlock-avatar]').forEach((el) => {
      el.addEventListener('click', () => {
        soundEngine.playGoldClink();
        const av = el.dataset.unlockAvatar as TournamentAvatarId;
        saveManager.unlockTournamentAvatar(av);
        this.selectedTournamentAvatar = av;
        this.showToast(saveManager.data.language === 'zh-TW' ? '化身已解鎖！' : 'Avatar Unlocked!');
      });
    });
    document.getElementById('btn-close-coi-ceremony')?.addEventListener('click', () => {
      soundEngine.playClick();
      saveManager.clearTournamentOutcomeModal();
      this.renderUI();
    });
    this.uiRoot.querySelectorAll<HTMLElement>('[data-select-weekly]').forEach((el) => {
      el.addEventListener('click', () => {
        soundEngine.playClick();
        this.selectedWeeklyId = el.dataset.selectWeekly;
        this.renderUI();
      });
    });
    this.uiRoot.querySelectorAll<HTMLElement>('[data-start-tournament]').forEach((el) => {
      el.addEventListener('click', () => {
        soundEngine.playClick();
        // Auto-unlock selected avatar via Infinite Gems if player launches with a locked avatar!
        if (!saveManager.isAvatarUnlocked(this.selectedTournamentAvatar)) {
          saveManager.unlockTournamentAvatar(this.selectedTournamentAvatar);
        }
        saveManager.startNewTournament(
          el.dataset.startTournament as Difficulty,
          this.selectedTournamentAvatar
        );
        this.renderUI();
      });
    });
    document.getElementById('btn-open-tournament-armory')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.armoryTarget = 'tournament';
      this.prevMetaScreen = 'tournament_hub';
      this.screen = 'armory';
      this.renderUI();
    });
    document.getElementById('btn-forfeit-tournament')?.addEventListener('click', () => {
      soundEngine.playClick();
      saveManager.data.tournamentState.active = false;
      saveManager.save();
      this.renderUI();
    });
    document.getElementById('btn-play-tournament-match')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.launchTournamentMatch();
    });
    document.getElementById('btn-tab-gem-store')?.addEventListener('click', () => {
      soundEngine.playGoldClink();
      this.showToast(
        saveManager.data.language === 'zh-TW'
          ? '💎 本版本已開啟無限鑽石，可直接購買所有咒語與造型！'
          : '💎 Infinite Gems enabled — buy any Spell or Skin freely!'
      );
    });

    this.uiRoot.querySelectorAll<HTMLElement>('[data-play-weekly]').forEach((el) => {
      el.addEventListener('click', () => {
        soundEngine.playClick();
        const wm = WEEKLY_MISSIONS.find((m) => m.id === el.dataset.playWeekly);
        if (!wm) return;
        const save = saveManager.data;
        this.prevMetaScreen = 'weekly_hub';
        this.startBattle({
          mode: 'weekly',
          difficulty: 'hard',
          weeklyMission: wm,
          playerUpgrades: { ...saveManager.activeSlot.upgrades },
          playerUnlockedUnits: [...wm.allowedPlayerUnits],
          playerEquippedSkins: { ...save.equippedSkins },
          playerStatueModel: save.equippedStatueModel,
          playerStatueTexture: save.equippedStatueTexture,
        });
      });
    });
  }

  private formatMatchClock(sec: number): string {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  private setupMultiplayerCallbacks(): void {
    this.mp.onStatusChange = () => {
      if (this.screen === 'multiplayer_hub') this.renderUI();
    };
    this.mp.onMatchTick = () => {
      const el = document.getElementById('mp-match-timer');
      if (el) el.textContent = this.formatMatchClock(this.mp.getMatchElapsedSec());
    };
    this.mp.onQuickMatchReady = (payload) => {
      soundEngine.playClick();
      this.mp.sendStartMatch(payload);
      this.startMultiplayerBattle(
        'host',
        payload.biome,
        payload.ruleset,
        payload.hostName,
        payload.guestName,
        payload.hostSkin,
        payload.guestSkin
      );
    };
    this.mp.onStartMatch = (payload) => {
      this.startMultiplayerBattle('guest', payload.biome, payload.ruleset, payload.hostName, payload.guestName, payload.hostSkin, payload.guestSkin);
    };
    this.mp.onGuestAction = (action) => {
      if (!this.engine || this.engine.config.mode !== 'multiplayer' || this.engine.config.multiplayerRole !== 'host') return;
      if (action.type === 'train') this.engine.queueUnit('enemy', action.unit);
      else if (action.type === 'cancel') this.engine.cancelQueuedUnit('enemy', action.unit);
      else if (action.type === 'command') this.engine.setCommand('enemy', action.cmd);
      else if (action.type === 'spell') this.engine.triggerSpell(action.spell, 'enemy');
      else if (action.type === 'control') this.engine.setRemoteControlledUnit(action.unitId);
    };
    this.mp.onGuestUcInput = (data) => {
      if (!this.engine || this.engine.config.mode !== 'multiplayer' || this.engine.config.multiplayerRole !== 'host') return;
      this.engine.applyRemoteUcInput(data);
    };
    this.mp.onSnapshot = (data) => {
      if (!this.engine || this.engine.config.mode !== 'multiplayer' || this.engine.config.multiplayerRole !== 'guest') return;
      this.engine.applyNetworkSnapshot(data);
    };
    this.mp.onRequestKeyframe = () => {
      if (!this.engine || this.engine.config.mode !== 'multiplayer' || this.engine.config.multiplayerRole !== 'host') return;
      this.mp.sendSnapshot(this.engine.exportNetworkSnapshot(true), true);
    };
    this.mp.onBattleEnd = (hostWon) => {
      if (!this.engine || this.engine.config.mode !== 'multiplayer' || this.engine.config.multiplayerRole !== 'guest') return;
      this.engine.finishMultiplayerAsGuest(hostWon);
    };
    this.mp.onDisconnect = (reason) => {
      this.showToast(reason);
      if (this.screen === 'battle' && this.engine?.config.mode === 'multiplayer') {
        this.engine.pushBanner(reason, '#ff6b6b');
      } else if (this.screen === 'multiplayer_hub') {
        this.renderUI();
      }
    };
  }

  private startMultiplayerBattle(
    role: 'local' | 'host' | 'guest',
    biome: BiomeId,
    ruleset: MultiplayerRuleset,
    hostName: string,
    guestName: string,
    hostSkin: SkinId,
    guestSkin: SkinId
  ): void {
    const save = saveManager.data;
    const eqSkins: Record<OrderUnitType, SkinId> = {
      miner: hostSkin,
      swordwrath: hostSkin,
      archidon: hostSkin,
      spearton: hostSkin,
      magikill: hostSkin,
      giant: hostSkin,
    };
    this.prevMetaScreen = 'multiplayer_hub';
    this.startBattle({
      mode: 'multiplayer',
      difficulty: 'normal',
      playerUpgrades: createUpgradesAtTier(2),
      playerUnlockedUnits: [...ORDER_UNIT_LIST],
      playerEquippedSkins: eqSkins,
      playerStatueModel: save.equippedStatueModel,
      playerStatueTexture: 'classic',
      multiplayerRole: role,
      multiplayerBiome: biome,
      multiplayerRuleset: ruleset,
      multiplayerHostName: hostName,
      multiplayerGuestName: guestName,
      multiplayerGuestSkin: guestSkin,
    });
  }

  private renderMultiplayerHubHTML(lang: 'zh-TW' | 'en'): string {
    const biomes: Array<{ id: BiomeId; label: string }> = [
      { id: 'grass_hills', label: lang === 'zh-TW' ? `${svgIcon('grass', 14)} 秩序草原` : `${svgIcon('grass', 14)} Grass Hills` },
      { id: 'desert', label: lang === 'zh-TW' ? `${svgIcon('desert', 14)} 烈日沙漠` : `${svgIcon('desert', 14)} Desert` },
      { id: 'red_highlands', label: lang === 'zh-TW' ? `${svgIcon('volcano', 14)} 赤紅高地` : `${svgIcon('volcano', 14)} Red Highlands` },
      { id: 'ice_hills', label: lang === 'zh-TW' ? `${svgIcon('ice', 14)} 寒霜冰原` : `${svgIcon('ice', 14)} Ice Hills` },
      { id: 'dark_barrens', label: lang === 'zh-TW' ? `${svgIcon('shadow', 14)} 暗影荒原` : `${svgIcon('shadow', 14)} Dark Barrens` },
    ];
    const rulesets: Array<{ id: MultiplayerRuleset; label: string }> = [
      { id: 'classic', label: lang === 'zh-TW' ? '經典 (500金)' : 'Classic (500g)' },
      { id: 'deathmatch', label: lang === 'zh-TW' ? '死鬥 (10000金)' : 'Deathmatch (10000g)' },
      { id: 'super_deathmatch', label: lang === 'zh-TW' ? '超級死鬥 (4500金)' : 'Super DM (4500g)' },
    ];

    const isMatching = this.mp.status === 'matching';
    const isMatched = this.mp.status === 'matched';
    const isHostWaiting = !this.mp.isQuickMatch && this.mp.role === 'host' && (this.mp.status === 'waiting' || this.mp.status === 'connected');
    const isHostReady = !this.mp.isQuickMatch && this.mp.role === 'host' && this.mp.status === 'connected';
    const isGuestConnected = !this.mp.isQuickMatch && this.mp.role === 'guest' && (this.mp.status === 'connecting' || this.mp.status === 'connected');
    const currentRulesetLabel = rulesets.find((r) => r.id === this.mpRuleset)?.label || '';
    const safeName = this.mpPlayerName.replace(/"/g, '&quot;');

    return `
      <div class="swl-mp-hub">
        <div class="swl-mp-tabs">
          <button class="swl-mp-tab ${this.mpTab === 'match' ? 'active' : ''}" data-mp-tab="match" type="button">
            ${svgIcon('bolt', 16)} ${lang === 'zh-TW' ? '快速匹配 1v1' : 'Quick Match 1v1'}
          </button>
          <button class="swl-mp-tab ${this.mpTab === 'online' ? 'active' : ''}" data-mp-tab="online" type="button">
            ${svgIcon('globe', 16)} ${lang === 'zh-TW' ? '好友房間 (代碼)' : 'Friend Room (Code)'}
          </button>
          <button class="swl-mp-tab ${this.mpTab === 'local' ? 'active' : ''}" data-mp-tab="local" type="button">
            ${svgIcon('gamepad', 16)} ${lang === 'zh-TW' ? '本機雙人同屏 1v1' : 'Local 1v1 (Same Device)'}
          </button>
        </div>

        <div class="swl-mp-card">
          <div class="swl-mp-settings-row">
            <div class="swl-mp-field">
              <label>${lang === 'zh-TW' ? '對戰地圖' : 'Battlefield'}</label>
              <div class="swl-mp-pills">
                ${biomes.map((b) => `<button type="button" class="swl-mp-pill ${this.mpBiome === b.id ? 'active' : ''}" data-mp-biome="${b.id}" ${isMatching || isMatched ? 'disabled' : ''}>${b.label}</button>`).join('')}
              </div>
            </div>
            <div class="swl-mp-field">
              <label>${lang === 'zh-TW' ? '對戰規則（匹配將依規則分流）' : 'Ruleset (Queue Pool)'}</label>
              <div class="swl-mp-pills">
                ${rulesets.map((r) => `<button type="button" class="swl-mp-pill ${this.mpRuleset === r.id ? 'active' : ''}" data-mp-rules="${r.id}" ${isMatching || isMatched ? 'disabled' : ''}>${r.label}</button>`).join('')}
              </div>
            </div>
            <div class="swl-mp-field swl-mp-field-name">
              <label>${svgIcon('user', 13)} ${lang === 'zh-TW' ? '指揮官名稱' : 'Commander Name'}</label>
              <input id="inp-mp-name" class="swl-mp-name-input" maxlength="14" value="${safeName}" placeholder="${lang === 'zh-TW' ? '秩序指揮官' : 'Commander'}" ${isMatching || isMatched ? 'disabled' : ''} />
            </div>
          </div>

          ${
            this.mpTab === 'match'
              ? `
            <div class="swl-mp-match-box">
              ${
                isMatching || isMatched
                  ? `
                <div class="swl-mp-radar-wrap ${isMatched ? 'matched' : ''}">
                  <div class="swl-mp-radar-ring"></div>
                  <div class="swl-mp-radar-core">${isMatched ? svgIcon('swords', 32) : svgIcon('radar', 32)}</div>
                </div>
                <div class="swl-mp-match-title">
                  ${
                    isMatched
                      ? (lang === 'zh-TW' ? '配對成功！即將進入戰場' : 'MATCH FOUND! STARTING...')
                      : (lang === 'zh-TW' ? `正在配對「${currentRulesetLabel}」對手` : `Searching ${currentRulesetLabel} Opponent`)
                  }
                </div>
                <div class="swl-mp-match-timer" id="mp-match-timer">${this.formatMatchClock(this.mp.getMatchElapsedSec())}</div>
                <div class="swl-mp-status ${isMatched ? 'ready' : ''}">${this.mp.statusMessage}</div>
                ${
                  isMatching
                    ? `
                  <div class="swl-mp-actions swl-mp-match-actions">
                    <button type="button" class="swl-mp-btn-cancel" id="btn-mp-cancel-match">${lang === 'zh-TW' ? '取消匹配' : 'Cancel Matchmaking'}</button>
                  </div>
                `
                    : ''
                }
              `
                  : `
                <div class="swl-mp-match-hero">
                  <div class="swl-mp-match-icon">${svgIcon('bolt', 36)}</div>
                  <h3>${lang === 'zh-TW' ? '全球線上 1v1 快速匹配' : 'Global Online 1v1 Quick Match'}</h3>
                  <p class="swl-mp-desc">
                    ${
                      lang === 'zh-TW'
                        ? '系統會自動為你配對相同規則的在線對手，雙方擁有完全對稱的金礦、科技與起始資源；配對成功後將自動開戰，並全程啟用弱網壓縮同步與自動重連保護。'
                        : 'Automatically pairs you with an online opponent in the same ruleset with symmetric mines & resources. Includes poor-network delta sync and auto-reconnect.'
                    }
                  </p>
                  <button type="button" class="swl-mp-btn-primary swl-mp-btn-big" id="btn-mp-quick-match">
                    ${svgIcon('bolt', 18)} ${lang === 'zh-TW' ? `開始快速匹配（${currentRulesetLabel}）` : `FIND MATCH (${currentRulesetLabel})`}
                  </button>
                </div>
              `
              }
            </div>
          `
              : this.mpTab === 'online'
              ? `
            <div class="swl-mp-online-grid">
              <div class="swl-mp-panel">
                <h3>${svgIcon('castle', 17)} ${lang === 'zh-TW' ? '建立房間（秩序方 · 左側）' : 'Host Room (Order · Left)'}</h3>
                <p class="swl-mp-desc">${lang === 'zh-TW' ? '建立 6 碼房間代碼並分享連結，好友輸入代碼即可直接連線對決。' : 'Create a 6-char room code and share the invite link with a friend.'}</p>
                ${
                  isHostWaiting
                    ? `
                  <div class="swl-mp-code-box">
                    <span class="swl-mp-code-label">${lang === 'zh-TW' ? '房間代碼' : 'ROOM CODE'}</span>
                    <strong class="swl-mp-code-val">${this.mp.roomCode}</strong>
                    <button type="button" class="swl-mp-btn-sec" id="btn-mp-copy-link">${svgIcon('copy', 14)} ${lang === 'zh-TW' ? '複製邀請連結' : 'Copy Invite Link'}</button>
                  </div>
                  <div class="swl-mp-status ${isHostReady ? 'ready' : ''}">${this.mp.statusMessage}</div>
                  <div class="swl-mp-actions">
                    <button type="button" class="swl-mp-btn-primary" id="btn-mp-start-online" ${isHostReady ? '' : 'disabled'}>
                      ${svgIcon('swords', 15)} ${lang === 'zh-TW' ? (isHostReady ? '開始線上對戰' : '等待對手加入中...') : (isHostReady ? 'START ONLINE MATCH' : 'Waiting for Opponent...')}
                    </button>
                    <button type="button" class="swl-mp-btn-cancel" id="btn-mp-close-room">${lang === 'zh-TW' ? '關閉房間' : 'Close Room'}</button>
                  </div>
                `
                    : `
                  <button type="button" class="swl-mp-btn-primary" id="btn-mp-host">
                    ${svgIcon('castle', 15)} ${lang === 'zh-TW' ? '建立線上房間' : 'Create Online Room'}
                  </button>
                `
                }
              </div>

              <div class="swl-mp-panel">
                <h3>${svgIcon('swords', 17)} ${lang === 'zh-TW' ? '加入房間（紅方 · 右側）' : 'Join Room (Red · Right)'}</h3>
                <p class="swl-mp-desc">${lang === 'zh-TW' ? '輸入房主提供的 6 碼房間代碼，或直接點開對方的邀請連結。' : 'Enter the 6-character code from the host to connect.'}</p>
                <div class="swl-mp-join-row">
                  <input id="inp-mp-code" class="swl-mp-code-input" maxlength="6" placeholder="XXXXXX" value="${this.mpJoinCode}" />
                  <button type="button" class="swl-mp-btn-primary" id="btn-mp-join" ${isGuestConnected ? 'disabled' : ''}>
                    ${lang === 'zh-TW' ? '加入房間' : 'Join Room'}
                  </button>
                </div>
                ${
                  !this.mp.isQuickMatch && this.mp.status !== 'idle' && this.mp.role !== 'host'
                    ? `<div class="swl-mp-status ${this.mp.status === 'connected' ? 'ready' : this.mp.status === 'error' ? 'err' : ''}">${this.mp.statusMessage}</div>`
                    : ''
                }
              </div>
            </div>
          `
              : `
            <div class="swl-mp-local-box">
              <div class="swl-mp-local-cols">
                <div class="swl-mp-local-side p1">
                  <h4>${svgIcon('shield', 16)} P1 秩序帝國（左側雕像）</h4>
                  <ul>
                    <li><strong>1 ~ 6</strong>（或點上方圓鈕）：訓練 礦工／劍士／弓手／矛士／巫師／巨人</li>
                    <li><strong>Q / W / E</strong>：駐守 ／ 防守 ／ 全軍進攻</li>
                    <li><strong>滑鼠點擊士兵</strong>：手控單兵（WASD 移動、空白鍵攻擊）</li>
                  </ul>
                </div>
                <div class="swl-mp-local-side p2">
                  <h4>${svgIcon('flame', 16)} P2 紅方軍團（右側雕像）</h4>
                  <ul>
                    <li><strong>7 / 8 / 9 / 0 / - / =</strong>（或小鍵盤 1~6、右下紅方指揮列）：訓練全部 6 兵種</li>
                    <li><strong>U / I / O</strong>（或右下紅方按鈕）：駐守 ／ 防守 ／ 全軍進攻</li>
                    <li><strong>公平對稱開局</strong>：雙方同等級裝備、等量金幣與對稱金礦</li>
                  </ul>
                </div>
              </div>
              <button type="button" class="swl-mp-btn-primary swl-mp-btn-big" id="btn-mp-start-local">
                ${svgIcon('swords', 17)} ${lang === 'zh-TW' ? '立即開始本機雙人 1v1 對戰' : 'START LOCAL 1v1 BATTLE'}
              </button>
            </div>
          `
          }
        </div>
      </div>
    `;
  }

  private bindMultiplayerHubEvents(): void {
    this.uiRoot.querySelectorAll<HTMLElement>('[data-mp-tab]').forEach((el) => {
      el.addEventListener('click', () => {
        soundEngine.playClick();
        const nextTab = el.dataset.mpTab as 'match' | 'online' | 'local';
        if (nextTab !== this.mpTab && this.mp.status === 'matching') {
          this.mp.destroy();
        }
        this.mpTab = nextTab;
        this.renderUI();
      });
    });
    this.uiRoot.querySelectorAll<HTMLElement>('[data-mp-biome]').forEach((el) => {
      el.addEventListener('click', () => {
        soundEngine.playClick();
        this.mpBiome = el.dataset.mpBiome as BiomeId;
        this.renderUI();
      });
    });
    this.uiRoot.querySelectorAll<HTMLElement>('[data-mp-rules]').forEach((el) => {
      el.addEventListener('click', () => {
        soundEngine.playClick();
        this.mpRuleset = el.dataset.mpRules as MultiplayerRuleset;
        this.renderUI();
      });
    });

    const nameInput = document.getElementById('inp-mp-name') as HTMLInputElement | null;
    nameInput?.addEventListener('input', () => {
      this.mpPlayerName = nameInput.value.slice(0, 14);
      try {
        localStorage.setItem('swl_mp_name', this.mpPlayerName.trim() || '秩序指揮官');
      } catch {
        // ignore
      }
    });

    const codeInput = document.getElementById('inp-mp-code') as HTMLInputElement | null;
    codeInput?.addEventListener('input', () => {
      this.mpJoinCode = codeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
      codeInput.value = this.mpJoinCode;
    });

    document.getElementById('btn-mp-quick-match')?.addEventListener('click', () => {
      soundEngine.playClick();
      const skin = saveManager.data.equippedSkins.spearton || 'classic';
      const displayName = this.mpPlayerName.trim() || '秩序指揮官';
      this.mp.startQuickMatch(displayName, this.mpBiome, this.mpRuleset, skin);
    });

    document.getElementById('btn-mp-cancel-match')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.mp.destroy();
      this.renderUI();
    });

    document.getElementById('btn-mp-host')?.addEventListener('click', () => {
      soundEngine.playClick();
      const hostSkin = saveManager.data.equippedSkins.spearton || 'classic';
      const displayName = this.mpPlayerName.trim() || '秩序指揮官';
      this.mp.hostRoom(displayName, this.mpBiome, this.mpRuleset, hostSkin);
    });

    document.getElementById('btn-mp-copy-link')?.addEventListener('click', () => {
      soundEngine.playClick();
      const url = buildInviteUrl(this.mp.roomCode);
      navigator.clipboard?.writeText(url).then(
        () => this.showToast(`已複製邀請連結（代碼 ${this.mp.roomCode}）！`),
        () => this.showToast(`房間代碼：${this.mp.roomCode}`)
      );
    });

    document.getElementById('btn-mp-close-room')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.mp.destroy();
      this.renderUI();
    });

    document.getElementById('btn-mp-start-online')?.addEventListener('click', () => {
      if (this.mp.role !== 'host' || this.mp.status !== 'connected') return;
      soundEngine.playClick();
      const hostSkin = saveManager.data.equippedSkins.spearton || 'classic';
      const guestSkin = this.mp.peerSkin || 'classic';
      const guestName = this.mp.peerName || '紅方指揮官';
      const displayName = this.mpPlayerName.trim() || '秩序指揮官';
      this.mp.sendStartMatch({
        biome: this.mpBiome,
        ruleset: this.mpRuleset,
        hostName: displayName,
        guestName,
        hostSkin,
        guestSkin,
      });
      this.startMultiplayerBattle('host', this.mpBiome, this.mpRuleset, displayName, guestName, hostSkin, guestSkin);
    });

    document.getElementById('btn-mp-join')?.addEventListener('click', () => {
      soundEngine.playClick();
      const guestSkin = saveManager.data.equippedSkins.spearton || 'classic';
      const displayName = this.mpPlayerName.trim() || '紅方指揮官';
      this.mp.joinRoom(this.mpJoinCode, displayName, guestSkin);
    });

    document.getElementById('btn-mp-start-local')?.addEventListener('click', () => {
      soundEngine.playClick();
      const p1Skin = saveManager.data.equippedSkins.spearton || 'classic';
      this.startMultiplayerBattle('local', this.mpBiome, this.mpRuleset, 'P1 秩序方', 'P2 紅方', p1Skin, 'classic');
    });
  }

  private bindSettingsEvents(onClose: () => void): void {
    document.getElementById('btn-close-settings')?.addEventListener('click', () => {
      soundEngine.playClick();
      onClose();
    });
    document.getElementById('btn-skip-endless-night')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.handleSkipEndlessNight();
    });
    document.getElementById('btn-release-all-endless-enemies')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.handleReleaseAllEndlessEnemies();
    });
    this.uiRoot.querySelectorAll<HTMLElement>('[data-set-lang]').forEach((el) => {
      el.addEventListener('click', () => {
        soundEngine.playClick();
        saveManager.setLanguage(el.dataset.setLang as 'zh-TW' | 'en');
        if (this.screen === 'battle') this.renderBattleOverlay();
        else this.renderUI();
      });
    });
    const rMusic = document.getElementById('rng-music') as HTMLInputElement | null;
    const rSfx = document.getElementById('rng-sfx') as HTMLInputElement | null;
    const syncVol = () => {
      const m = Number(rMusic?.value ?? saveManager.data.musicVolume);
      const s = Number(rSfx?.value ?? saveManager.data.sfxVolume);
      saveManager.setAudio(m, s);
      soundEngine.setVolumes(m, s);
    };
    rMusic?.addEventListener('input', syncVol);
    rSfx?.addEventListener('input', syncVol);
    document.getElementById('btn-toggle-blood')?.addEventListener('click', () => {
      soundEngine.playClick();
      saveManager.setBloodEnabled(!saveManager.data.bloodEnabled);
      if (this.engine) this.engine.bloodEnabled = saveManager.data.bloodEnabled;
      if (this.screen === 'battle') this.renderBattleOverlay();
      else this.renderUI();
    });
  }
}

new StickWarApp();
