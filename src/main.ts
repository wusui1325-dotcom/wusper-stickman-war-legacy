import './styles/main.css';
import {
  BattleConfig,
  BattleResult,
  Difficulty,
  OrderUnitType,
  SkinId,
  SpellId,
  StageConfig,
  StatueModelId,
  StatueTextureId,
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
import { GameEngine, WORLD_WIDTH } from './engine/GameEngine';
import { BattleRenderer } from './engine/Renderer';
import { drawSkinPreviewStickman, drawStatuePreviewCanvas } from './engine/StickmanRenderer';
import { renderTitleBackground } from './ui/TitleBackground';
import { renderInamortaMapHTML, renderStageScrollModalHTML } from './ui/InamortaMap';
import {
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
  private showPause = false;
  private skinsTab: 'units' | 'statues' = 'units';
  private selectedSkinUnit: OrderUnitType = 'spearton';
  private shopTab: 'spells' | 'chests' = 'spells';
  private armoryTarget: 'campaign' | 'endless' | 'tournament' = 'campaign';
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
  private lastFrameTime = performance.now();
  private animTime = 0;

  constructor() {
    this.canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
    this.ctx = this.canvas.getContext('2d')!;
    this.uiRoot = document.getElementById('ui-root') as HTMLElement;
    this.hud = new BattleHUDController(this.uiRoot);

    preloadCoreAssets();
    soundEngine.setVolumes(saveManager.data.musicVolume, saveManager.data.sfxVolume);
    this.bindGlobalEvents();
    this.resizeCanvas();
    this.renderUI();
    requestAnimationFrame((now) => this.loop(now));
  }

  private resizeCanvas(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private bindGlobalEvents(): void {
    window.addEventListener('resize', () => this.resizeCanvas());
    window.addEventListener('orientationchange', () => {
      window.setTimeout(() => this.resizeCanvas(), 120);
    });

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

        if (e.key >= '1' && e.key <= '6') {
          const idx = Number(e.key) - 1;
          const unitType = ORDER_UNIT_LIST[idx];
          if (
            unitType &&
            (eng.config.playerUnlockedUnits.includes(unitType) ||
              (unitType === 'swordwrath' && eng.config.useClubmen))
          ) {
            eng.queueUnit('player', unitType);
          }
          return;
        }

        if (e.code === 'KeyQ') eng.setCommand('player', 'garrison');
        if (e.code === 'KeyW' && !eng.getControlledUnit()) eng.setCommand('player', 'defend');
        if (e.code === 'KeyE') eng.setCommand('player', 'attack');
        if (e.code === 'Tab') {
          e.preventDefault();
          e.stopPropagation();
          (document.activeElement as HTMLElement | null)?.blur?.();
          eng.cycleControlledUnit();
          return;
        }

        if (e.code === 'KeyA' || e.code === 'ArrowLeft') eng.manualInput.left = true;
        if (e.code === 'KeyD' || e.code === 'ArrowRight') eng.manualInput.right = true;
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
      if (!this.engine) return;
      const inp = this.engine.manualInput;
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') inp.left = false;
      if (e.code === 'KeyD' || e.code === 'ArrowRight') inp.right = false;
      if (e.code === 'KeyW' || e.code === 'ArrowUp') inp.up = false;
      if (e.code === 'KeyS' || e.code === 'ArrowDown') inp.down = false;
      if (e.code === 'Space') inp.attack = false;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') inp.block = false;
    });

    // Canvas Multi-Touch / Mouse: Swipe to pan camera, Tap unit for User Control, Aim Archidon bow!
    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.screen !== 'battle' || !this.engine || this.engine.paused) return;
      const eng = this.engine;
      if (eng.finalBossQTE.active) {
        eng.tapFinalBossQTE();
        return;
      }
      const controlled = eng.getControlledUnit();
      const worldX = e.clientX + eng.cameraX;
      eng.manualInput.aimWorldX = worldX;
      eng.manualInput.aimWorldY = e.clientY;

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
        eng.manualInput.isAimingBow = true;
        return;
      }

      this.isDraggingCanvas = true;
      this.dragPointerId = e.pointerId;
      this.dragStartX = e.clientX;
      this.dragCamStart = eng.targetCameraX;
      this.pointerDownTime = performance.now();
    });

    window.addEventListener('pointermove', (e) => {
      if (this.screen !== 'battle' || !this.engine) return;
      const eng = this.engine;
      if (eng.manualInput.isAimingBow) {
        eng.manualInput.aimWorldX = e.clientX + eng.cameraX;
        eng.manualInput.aimWorldY = e.clientY;
      }
      if (this.isDraggingCanvas && e.pointerId === this.dragPointerId) {
        const dx = e.clientX - this.dragStartX;
        if (Math.abs(dx) > 6) {
          eng.manualCameraControl = true;
          eng.targetCameraX = Math.max(
            0,
            Math.min(WORLD_WIDTH - eng.viewportWidth, this.dragCamStart - dx)
          );
        }
      }
    });

    const endDrag = (e: PointerEvent) => {
      if (this.screen !== 'battle' || !this.engine) return;
      const eng = this.engine;
      if (eng.manualInput.isAimingBow && e.target === this.canvas) {
        eng.manualInput.isAimingBow = false;
        return;
      }
      if (this.isDraggingCanvas && e.pointerId === this.dragPointerId) {
        const moved = Math.abs(e.clientX - this.dragStartX);
        const dt = performance.now() - this.pointerDownTime;
        this.isDraggingCanvas = false;
        this.dragPointerId = null;
        if (moved < 14 && dt < 360) {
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
    const h = window.innerHeight;
    // Match Renderer.ts groundStartY & groundBandH exactly!
    const groundStartY = h * 0.56;
    const groundBandH = h * 0.34;
    const worldX = clientX + this.engine.cameraX;

    let best = null;
    let bestDist = 66; // Generous mobile-friendly touch radius!
    for (const u of this.engine.units) {
      if (u.team !== 'player' || u.state === 'dead' || u.state === 'garrisoned') continue;
      if (!UNIT_STATS[u.type].canUserControl) continue;
      const uy = groundStartY + u.y * groundBandH - 32 * u.sizeScale;
      const d = Math.hypot(u.x - worldX, uy - clientY);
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

    const w = window.innerWidth;
    const h = window.innerHeight;

    if (this.screen === 'battle' && this.engine) {
      if (!this.engine.paused && !this.engine.getControlledUnit()) {
        const panSpeed = 720;
        if (this.engine.manualInput.left) {
          this.engine.targetCameraX = Math.max(0, this.engine.targetCameraX - panSpeed * dt);
        }
        if (this.engine.manualInput.right) {
          this.engine.targetCameraX = Math.min(
            WORLD_WIDTH - w,
            this.engine.targetCameraX + panSpeed * dt
          );
        }
      }
      this.engine.update(dt);
      this.renderer.render(this.ctx, this.engine, w, h);
      this.hud.sync(this.engine, saveManager.data);
    } else {
      const bgMode = this.screen === 'title' ? 'title' : this.screen === 'skins' ? 'skins' : 'menu';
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
    this.engine.paused = !this.engine.paused;
    this.showPause = this.engine.paused;
    this.renderBattleOverlay();
  }

  private startBattle(config: BattleConfig): void {
    this.lastBattleConfig = config;
    this.selectedStageModal = null;
    this.showPause = false;
    this.screen = 'battle';
    this.engine = new GameEngine(config, saveManager.data.bloodEnabled);
    this.engine.onBattleEnd = (result) => this.handleBattleEnd(result);

    this.hud.mount(this.engine, saveManager.data, {
      onPause: () => this.togglePause(),
      onCastSpell: (spellId) => {
        if (!this.engine) return;
        if (saveManager.consumeSpell(spellId)) {
          this.engine.triggerSpell(spellId);
        }
      },
    });
  }

  private handleBattleEnd(result: BattleResult): void {
    const newAch = saveManager.recordBattleResult(result);
    const lang = saveManager.data.language;

    const modalWrap = document.createElement('div');
    modalWrap.innerHTML = renderBattleResultModalHTML(result, lang, newAch);
    this.uiRoot.appendChild(modalWrap);

    modalWrap.querySelector('#btn-result-retry')?.addEventListener('click', () => {
      soundEngine.playClick();
      if (this.lastBattleConfig) this.startBattle(this.lastBattleConfig);
    });

    modalWrap.querySelector('#btn-result-continue')?.addEventListener('click', () => {
      soundEngine.playClick();
      this.engine = null;
      soundEngine.playTrack('menu');
      if (result.mode === 'campaign') this.screen = 'campaign_map';
      else if (result.mode === 'endless_deads') this.screen = 'endless_hub';
      else if (result.mode === 'tournament') this.screen = 'tournament_hub';
      else if (result.mode === 'weekly') this.screen = 'weekly_hub';
      else this.screen = 'modes';
      this.renderUI();
    });
  }

  private renderBattleOverlay(): void {
    document.getElementById('pause-backdrop')?.remove();
    document.getElementById('settings-backdrop')?.remove();
    const lang = saveManager.data.language;

    if (this.showSettings) {
      const wrap = document.createElement('div');
      wrap.innerHTML = renderSettingsModalHTML(saveManager.data);
      this.uiRoot.appendChild(wrap);
      this.bindSettingsEvents(() => {
        this.showSettings = false;
        this.renderBattleOverlay();
      });
      return;
    }

    if (this.showPause) {
      const wrap = document.createElement('div');
      wrap.innerHTML = renderPauseModalHTML(lang);
      this.uiRoot.appendChild(wrap);
      document.getElementById('btn-pause-resume')?.addEventListener('click', () => {
        soundEngine.playClick();
        this.togglePause();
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
            <div class="swl-cur-pill gem-pill">
              <img src="${ASSETS.ui.gemIcon}" alt="Gems" class="swl-cur-ico" />
              <span>${save.gems}</span>
            </div>
            <div class="swl-cur-pill chest-pill" data-open-chests="1" style="cursor:pointer;">
              <img src="${ASSETS.ui.chestIcon}" alt="Chests" class="swl-cur-ico" />
              <span>${save.chestsAvailable}</span>
            </div>
          </div>
          <button class="swl-icon-sq-btn" id="btn-open-settings" title="Settings">⚙️</button>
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
          ${lang === 'zh-TW' ? '法術' : 'SPELLS'}
        </button>
        <button class="swl-tab-pill tab-gold ${isSkins ? 'active' : ''}" data-nav="skins">
          ${lang === 'zh-TW' ? '皮膚' : 'SKINS'}
        </button>
        <button class="swl-tab-pill tab-green ${isChests ? 'active' : ''}" data-open-shop-tab="chests">
          ${lang === 'zh-TW' ? '寶箱' : 'CHESTS'}
        </button>
      </div>
    `;
  }

  private renderUI(): void {
    const save = saveManager.data;
    const lang = save.language;
    let html = '';

    // ---- 1:1 OFFICIAL TITLE SCREEN (exact match to screen_1.png!) ----
    if (this.screen === 'title') {
      const canDaily = saveManager.canClaimDailyReward();
      html = `
        <div class="swl-title-screen">
          <div class="swl-title-right-col">
            <img src="${ASSETS.ui.swlLogo}" alt="Stick War: Legacy" class="swl-official-logo" />
            <div class="swl-title-sub-tag">${lang === 'zh-TW' ? '火柴人戰爭：遺產' : 'THE ORDER EMPIRE'}</div>

            <div class="swl-title-cta-stack">
              <button class="swl-big-candy-btn btn-candy-red" id="btn-title-play">
                ${lang === 'zh-TW' ? '開始遊戲' : 'PLAY'}
              </button>
              <button class="swl-big-candy-btn btn-candy-blue" data-nav="skins">
                ${lang === 'zh-TW' ? '皮膚裝備' : 'SKINS'}
              </button>
            </div>
          </div>

          <!-- Official Circular Golden Bottom-Right Icon Bar (exact screen_1.png!) -->
          <div class="swl-title-icon-dock">
            <button class="swl-circle-gold-ico ${canDaily ? 'has-dot' : ''}" data-nav="achievements" title="${t(UI_TEXT.achievements, lang)}">
              <span>🏆</span>
            </button>
            <button class="swl-circle-gold-ico" id="btn-replay-story" title="${lang === 'zh-TW' ? '世界觀序章' : 'Story Lore'}">
              <span>📖</span>
            </button>
            <button class="swl-circle-gold-ico" data-set-lang="${lang === 'zh-TW' ? 'en' : 'zh-TW'}" title="${t(UI_TEXT.language, lang)}">
              <span style="font-size:16px; font-weight:900;">${lang === 'zh-TW' ? 'Aa' : '繁'}</span>
            </button>
            <button class="swl-circle-gold-ico" data-open-shop-tab="spells" title="${t(UI_TEXT.shop, lang)}">
              <span>🛒</span>
            </button>
            <button class="swl-circle-gold-ico ${save.chestsAvailable > 0 ? 'has-dot' : ''}" data-open-shop-tab="chests" title="${t(UI_TEXT.chests, lang)}">
              <img src="${ASSETS.ui.chestIcon}" style="width:28px; height:28px;" />
            </button>
            <button class="swl-circle-gold-ico" id="btn-open-settings" title="${t(UI_TEXT.settings, lang)}">
              <span>⚙️</span>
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
                <div class="swl-poster-badge">${lang === 'zh-TW' ? `錦標賽 · 👑 ${totalCrowns}` : `👑 ${totalCrowns} Crowns`}</div>
              </button>
              <button class="swl-mode-poster" id="card-mode-endless" type="button">
                <img src="${ASSETS.modes.endless}" alt="Endless Deads" class="swl-poster-img" />
                <div class="swl-poster-badge">${lang === 'zh-TW' ? `無盡殭屍 · 最高第${bestNight}夜` : `Best: Night ${bestNight}`}</div>
              </button>
              <button class="swl-mode-poster" id="card-mode-weekly" type="button">
                <img src="${ASSETS.modes.weekly}" alt="Weekly Missions" class="swl-poster-img" />
                <div class="swl-poster-badge">${lang === 'zh-TW' ? `每週挑戰 · ${save.completedWeeklyMissions.length}/${WEEKLY_MISSIONS.length}` : `${save.completedWeeklyMissions.length}/${WEEKLY_MISSIONS.length} Clear`}</div>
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
                 ⚒️ ${t(UI_TEXT.armory, lang)} ${slot.upgradePoints > 0 ? `(+${slot.upgradePoints})` : ''}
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
      html = `
        <div class="screen-full swl-armory-backdrop" style="background-image: linear-gradient(rgba(15,10,5,0.58), rgba(15,10,5,0.72)), url('${ASSETS.ui.armoryBg}');">
          ${this.renderWoodenTopBar('campaign_map', `<div class="swl-wood-title-sign">⚒️ ${t(UI_TEXT.armory, lang)}</div>`)}
          <div class="meta-body">${renderArmoryHTML(save, this.armoryTarget)}</div>
        </div>
      `;
    } else if (this.screen === 'skins') {
      html = `
        <div class="screen-full">
          ${this.renderWoodenTopBar(this.prevMetaScreen, this.renderShopSkinsTabs())}
          <div class="meta-body">${renderSkinsHTML(save, this.skinsTab, this.selectedSkinUnit)}</div>
        </div>
      `;
    } else if (this.screen === 'shop') {
      html = `
        <div class="screen-full">
          ${this.renderWoodenTopBar(this.prevMetaScreen, this.renderShopSkinsTabs())}
          <div class="meta-body">${renderShopHTML(save, this.shopTab)}</div>
        </div>
      `;
    } else if (this.screen === 'endless_hub') {
      html = `
        <div class="screen-full">
          ${this.renderWoodenTopBar('modes', `<div class="swl-wood-title-sign">🧟 ${t(UI_TEXT.endlessDeads, lang)}</div>`)}
          <div class="meta-body">${renderEndlessHubHTML(save)}</div>
        </div>
      `;
    } else if (this.screen === 'tournament_hub') {
      html = `
        <div class="screen-full">
          ${this.renderWoodenTopBar('modes', `<div class="swl-wood-title-sign">👑 ${t(UI_TEXT.tournament, lang)}</div>`)}
          <div class="meta-body">${renderTournamentHTML(save)}</div>
        </div>
      `;
    } else if (this.screen === 'weekly_hub') {
      html = `
        <div class="screen-full">
          ${this.renderWoodenTopBar('modes', `<div class="swl-wood-title-sign">📜 ${t(UI_TEXT.weeklyMissions, lang)}</div>`)}
          <div class="meta-body">${renderWeeklyMissionsHTML(save)}</div>
        </div>
      `;
    } else if (this.screen === 'achievements') {
      html = `
        <div class="screen-full">
          ${this.renderWoodenTopBar(this.prevMetaScreen, `<div class="swl-wood-title-sign">🏆 ${t(UI_TEXT.achievements, lang)}</div>`)}
          <div class="meta-body">${renderAchievementsHTML(save)}</div>
        </div>
      `;
    }

    if (this.showSaveSlots) html += renderSaveSlotsModalHTML(save);
    if (this.showSettings) html += renderSettingsModalHTML(save);
    if (this.chestRewardModal) html += renderChestRewardModalHTML(this.chestRewardModal, lang);
    if (this.toastMessage) {
      html += `<div class="hud-banner-stack"><div class="hud-banner" style="color:#ffe552;">${this.toastMessage}</div></div>`;
    }

    this.uiRoot.innerHTML = html;
    this.drawAllPreviewCanvases();
    this.bindUIEvents();
  }

  private drawAllPreviewCanvases(): void {
    this.uiRoot.querySelectorAll<HTMLCanvasElement>('.skin-preview-canvas').forEach((cv) => {
      const unit = cv.dataset.unit as OrderUnitType;
      const skin = (cv.dataset.skin as SkinId) || 'classic';
      const tier = Number(cv.dataset.tier || 3);
      const selected = cv.dataset.selected === '1';
      drawSkinPreviewStickman(cv, unit, skin, tier, selected);
    });
    this.uiRoot.querySelectorAll<HTMLCanvasElement>('.statue-preview-canvas').forEach((cv) => {
      const model = cv.dataset.model || 'classic';
      const texKey = (cv.dataset.tex as StatueTextureId) || 'classic';
      const tex = STATUE_TEXTURES[texKey] || STATUE_TEXTURES.classic;
      drawStatuePreviewCanvas(cv, model, tex.stoneColor, tex.highlightColor, texKey);
    });
  }

  private bindUIEvents(): void {
    this.uiRoot.querySelectorAll<HTMLElement>('[data-nav]').forEach((el) => {
      el.addEventListener('click', () => {
        soundEngine.playClick();
        const next = el.dataset.nav as ScreenId;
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

    this.uiRoot.querySelectorAll<HTMLElement>('[data-upgrade-key]').forEach((el) => {
      el.addEventListener('click', () => {
        soundEngine.playClick();
        const target = el.dataset.upgradeTarget as 'campaign' | 'endless' | 'tournament';
        saveManager.spendUpgradePoint(target, el.dataset.upgradeKey as keyof typeof saveManager.activeSlot.upgrades);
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
        this.renderUI();
      });
    });
    this.uiRoot.querySelectorAll<HTMLElement>('[data-buy-skin]').forEach((el) => {
      el.addEventListener('click', () => {
        soundEngine.playClick();
        const skin = el.dataset.buySkin as SkinId;
        const unit = el.dataset.forUnit as OrderUnitType;
        saveManager.buyOrEquipSkin(unit, skin);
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
        this.renderUI();
      });
    });
    document.getElementById('btn-upgrade-barricade')?.addEventListener('click', () => {
      soundEngine.playClick();
      saveManager.upgradeEndlessBarricade();
      this.renderUI();
    });
    document.getElementById('btn-play-endless-night')?.addEventListener('click', () => {
      soundEngine.playClick();
      const save = saveManager.data;
      const es = save.endlessSave;
      this.prevMetaScreen = 'endless_hub';
      this.startBattle({
        mode: 'endless_deads',
        difficulty: es.difficulty,
        endlessNight: es.night,
        playerUpgrades: { ...es.upgrades },
        playerUnlockedUnits: [...ORDER_UNIT_LIST],
        playerEquippedSkins: { ...save.equippedSkins },
        playerStatueModel: save.equippedStatueModel,
        playerStatueTexture: save.equippedStatueTexture,
        initialPlayerArmy: [...es.survivingArmy],
        initialPlayerGold: es.gold,
        initialPlayerStatueHp: es.statueHp,
        barricadeLevel: es.barricadeLevel,
        barricadeHp: es.barricadeHp,
      });
    });

    this.uiRoot.querySelectorAll<HTMLElement>('[data-start-tournament]').forEach((el) => {
      el.addEventListener('click', () => {
        soundEngine.playClick();
        saveManager.startNewTournament(el.dataset.startTournament as Difficulty);
        this.renderUI();
      });
    });
    document.getElementById('btn-forfeit-tournament')?.addEventListener('click', () => {
      soundEngine.playClick();
      saveManager.data.tournamentState.active = false;
      saveManager.save();
      this.renderUI();
    });
    document.getElementById('btn-play-tournament-match')?.addEventListener('click', () => {
      soundEngine.playClick();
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
        playerUpgrades: { ...ts.upgrades },
        playerUnlockedUnits: [...ORDER_UNIT_LIST],
        playerEquippedSkins: { ...save.equippedSkins },
        playerStatueModel: save.equippedStatueModel,
        playerStatueTexture: save.equippedStatueTexture,
      });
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

  private bindSettingsEvents(onClose: () => void): void {
    document.getElementById('btn-close-settings')?.addEventListener('click', () => {
      soundEngine.playClick();
      onClose();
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
