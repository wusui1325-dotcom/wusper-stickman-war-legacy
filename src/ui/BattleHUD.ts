import { BattleResult, GlobalSaveData, OrderUnitType, SpellId } from '../types/game';
import { ORDER_UNIT_LIST, UNIT_STATS } from '../data/units';
import { SPELL_LIST, SPELLS } from '../data/spells';
import { t, UI_TEXT } from '../data/i18n';
import { GameEngine, MAX_POPULATION, WORLD_WIDTH } from '../engine/GameEngine';

const UNIT_ICONS: Record<OrderUnitType, string> = {
  miner: '⛏️',
  swordwrath: '⚔️',
  archidon: '🏹',
  spearton: '🛡️',
  magikill: '🧙',
  giant: '👹',
};

export class BattleHUDController {
  private container: HTMLElement;
  private spellDrawerOpen = false;
  private minimapCanvas: HTMLCanvasElement | null = null;
  private goldEl: HTMLElement | null = null;
  private popEl: HTMLElement | null = null;
  private objectiveEl: HTMLElement | null = null;
  private bannersEl: HTMLElement | null = null;
  private ucContainerEl: HTMLElement | null = null;
  private spellDrawerEl: HTMLElement | null = null;
  private lastUcKey = '';

  constructor(container: HTMLElement) {
    this.container = container;
  }

  public mount(
    engine: GameEngine,
    save: GlobalSaveData,
    callbacks: {
      onPause: () => void;
      onCastSpell: (id: SpellId) => void;
    }
  ): void {
    const lang = save.language;
    const unlocked = engine.config.playerUnlockedUnits;

    const unitButtons = ORDER_UNIT_LIST.map((u, idx) => {
      const available = unlocked.includes(u) || (u === 'swordwrath' && engine.config.useClubmen);
      if (!available) return '';
      const label =
        u === 'swordwrath' && engine.config.useClubmen
          ? t(UNIT_STATS.clubman.name, lang)
          : t(UNIT_STATS[u].name, lang);
      const cost = engine.getTrainCost('player', u);
      return `
        <button class="unit-train-btn" data-train-unit="${u}" id="btn-train-${u}">
          <span class="unit-train-hotkey">${idx + 1}</span>
          <div class="unit-train-fill" id="fill-train-${u}" style="height:0%;"></div>
          <span style="font-size:21px; position:relative; z-index:2;">${u === 'swordwrath' && engine.config.useClubmen ? '🪵' : UNIT_ICONS[u]}</span>
          <span style="font-size:10px; font-weight:800; position:relative; z-index:2;">${label}</span>
          <span style="font-size:11px; color:#ffd84d; font-weight:800; position:relative; z-index:2;">${cost}</span>
          <span class="unit-train-badge" id="badge-train-${u}" style="display:none;">0</span>
        </button>
      `;
    }).join('');

    this.container.innerHTML = `
      <div class="battle-hud">
        <div class="hud-top">
          <div class="hud-left-group">
            <div class="hud-stats-row">
              <div class="hud-stat-box">🪙 <span id="hud-gold">0</span></div>
              <div class="hud-stat-box">👥 <span id="hud-pop">0</span> / ${MAX_POPULATION}</div>
              <div class="hud-stat-box" style="border-color:#4cd4ff; color:#aef0ff;">💎 <span id="hud-gems">${save.gems}</span></div>
            </div>
            <div class="hud-train-row">${unitButtons}</div>
          </div>

          <div class="hud-center-info">
            <div class="hud-objective-pill" id="hud-objective"></div>
          </div>

          <div class="hud-right-group">
            <div class="hud-commands">
              <button class="cmd-btn" id="cmd-garrison" data-cmd="garrison" title="Q">
                <span style="font-size:20px;">🏰</span>
                <span>${t(UI_TEXT.garrison, lang)}</span>
              </button>
              <button class="cmd-btn active" id="cmd-defend" data-cmd="defend" title="W">
                <span style="font-size:20px;">🛡️</span>
                <span>${t(UI_TEXT.defend, lang)}</span>
              </button>
              <button class="cmd-btn" id="cmd-attack" data-cmd="attack" title="E">
                <span style="font-size:20px;">⚔️</span>
                <span>${t(UI_TEXT.charge, lang)}</span>
              </button>
              <button class="cmd-btn" id="btn-spell-drawer" style="border-color:#4cd4ff;">
                <span style="font-size:20px;">⚡</span>
                <span>${t(UI_TEXT.spells, lang)}</span>
              </button>
              <button class="cmd-btn" id="btn-pause" style="width:48px;">
                <span style="font-size:20px;">⏸</span>
              </button>
            </div>
          </div>
        </div>

        <div class="hud-banner-stack" id="hud-banners"></div>

        <div class="iron-panel spell-drawer" id="hud-spell-drawer" style="display:none;"></div>

        <div class="hud-bottom">
          <div class="minimap-box hud-interactive" id="hud-minimap-box">
            <canvas id="hud-minimap" width="300" height="46" style="width:100%; height:100%; display:block;"></canvas>
          </div>
          <div id="hud-uc-slot"></div>
        </div>
      </div>
    `;

    this.goldEl = document.getElementById('hud-gold');
    this.popEl = document.getElementById('hud-pop');
    this.objectiveEl = document.getElementById('hud-objective');
    this.bannersEl = document.getElementById('hud-banners');
    this.ucContainerEl = document.getElementById('hud-uc-slot');
    this.spellDrawerEl = document.getElementById('hud-spell-drawer');
    this.minimapCanvas = document.getElementById('hud-minimap') as HTMLCanvasElement | null;
    this.lastUcKey = '';
    this.spellDrawerOpen = false;

    // Bind Train buttons
    this.container.querySelectorAll<HTMLButtonElement>('[data-train-unit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        btn.blur();
        const u = btn.dataset.trainUnit as OrderUnitType;
        engine.queueUnit('player', u);
      });
    });

    // Bind Army Commands
    this.container.querySelectorAll<HTMLButtonElement>('[data-cmd]').forEach((btn) => {
      btn.addEventListener('click', () => {
        btn.blur();
        const cmd = btn.dataset.cmd as 'garrison' | 'defend' | 'attack';
        engine.setCommand('player', cmd);
      });
    });

    document.getElementById('btn-pause')?.addEventListener('click', (e) => {
      (e.currentTarget as HTMLElement).blur();
      callbacks.onPause();
    });
    document.getElementById('btn-spell-drawer')?.addEventListener('click', (e) => {
      (e.currentTarget as HTMLElement).blur();
      this.spellDrawerOpen = !this.spellDrawerOpen;
      if (this.spellDrawerEl) {
        this.spellDrawerEl.style.display = this.spellDrawerOpen ? 'block' : 'none';
        if (this.spellDrawerOpen) this.renderSpellDrawer(engine, save, callbacks.onCastSpell);
      }
    });

    // Minimap click & drag camera jump
    const mmBox = document.getElementById('hud-minimap-box');
    const jumpFromEvent = (clientX: number) => {
      if (!mmBox) return;
      const rect = mmBox.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      engine.manualCameraControl = true;
      engine.targetCameraX = Math.max(
        0,
        Math.min(WORLD_WIDTH - engine.viewportWidth, ratio * WORLD_WIDTH - engine.viewportWidth * 0.5)
      );
    };
    let mmDragging = false;
    mmBox?.addEventListener('pointerdown', (e) => {
      mmDragging = true;
      jumpFromEvent(e.clientX);
    });
    window.addEventListener('pointermove', (e) => {
      if (mmDragging) jumpFromEvent(e.clientX);
    });
    window.addEventListener('pointerup', () => {
      mmDragging = false;
    });
  }

  private renderSpellDrawer(
    engine: GameEngine,
    save: GlobalSaveData,
    onCastSpell: (id: SpellId) => void
  ): void {
    if (!this.spellDrawerEl) return;
    const lang = save.language;
    const items = SPELL_LIST.map((id) => {
      const sp = SPELLS[id];
      const inv = save.spellInventory[id] || 0;
      const cd = Math.ceil(engine.spellCooldowns[id] || 0);
      const affordable = inv > 0 || save.gems >= sp.cost;
      return `
        <button class="spell-mini-btn" data-cast-spell="${id}" ${affordable && cd <= 0 ? '' : 'disabled'}>
          <span style="font-size:20px;">${sp.icon}</span>
          <span>${t(sp.name, lang)}</span>
          <span style="color:${inv > 0 ? '#7ef58a' : '#7be0ff'};">
            ${cd > 0 ? `${cd}s` : inv > 0 ? `×${inv}` : `💎${sp.cost}`}
          </span>
        </button>
      `;
    }).join('');

    this.spellDrawerEl.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <strong style="font-family:var(--font-display); color:#ffd84d;">⚡ ${t(UI_TEXT.spells, lang)}</strong>
        <button class="sw-btn sw-btn-sm" id="btn-close-spells">✕</button>
      </div>
      <div class="spell-mini-grid">${items}</div>
    `;

    document.getElementById('btn-close-spells')?.addEventListener('click', () => {
      this.spellDrawerOpen = false;
      if (this.spellDrawerEl) this.spellDrawerEl.style.display = 'none';
    });

    this.spellDrawerEl.querySelectorAll<HTMLButtonElement>('[data-cast-spell]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sid = btn.dataset.castSpell as SpellId;
        onCastSpell(sid);
        this.renderSpellDrawer(engine, save, onCastSpell);
      });
    });
  }

  public sync(engine: GameEngine, save: GlobalSaveData): void {
    const lang = save.language;
    if (this.goldEl) this.goldEl.textContent = String(Math.floor(engine.playerGold));
    const pop = engine.getPopulation('player');
    if (this.popEl) this.popEl.textContent = String(pop);
    const gemEl = document.getElementById('hud-gems');
    if (gemEl) gemEl.textContent = String(save.gems);

    // Objective pill
    if (this.objectiveEl) {
      if (engine.objective === 'survive_sunset') {
        const rem = Math.max(0, Math.ceil(engine.surviveDuration - engine.elapsedTime));
        this.objectiveEl.textContent = `🌅 ${t(UI_TEXT.sunriseTimer, lang)}: ${rem}s`;
      } else if (engine.objective === 'endless_night') {
        const aliveEnemies = engine.units.filter((u) => u.team === 'enemy' && u.state !== 'dead').length;
        const pendingWaves = engine.waves.filter((w) => !w.spawned).length;
        this.objectiveEl.textContent = `🌙 ${t(UI_TEXT.nightLabel, lang).replace('{n}', String(engine.config.endlessNight || 1))} · 🧟 ${aliveEnemies}${pendingWaves > 0 ? ` (+${pendingWaves} ${t(UI_TEXT.waveTimer, lang)})` : ''}`;
      } else if (engine.finalBossSpawned) {
        this.objectiveEl.textContent = `👹 ${t(UI_TEXT.finalBossAwakens, lang)}`;
      } else if (engine.config.stage) {
        this.objectiveEl.textContent = `🎯 ${t(engine.config.stage.objectiveText, lang)}`;
      } else if (engine.config.tournamentOpponent) {
        this.objectiveEl.textContent = `🏆 VS ${engine.config.tournamentOpponent.name}`;
      } else {
        this.objectiveEl.textContent = `⚔️ ${t(UI_TEXT.gameTitle, lang)}`;
      }
    }

    // Command active states
    (['garrison', 'defend', 'attack'] as const).forEach((cmd) => {
      document.getElementById(`cmd-${cmd}`)?.classList.toggle('active', engine.playerCommand === cmd);
    });

    // Training buttons progress & affordability
    for (const u of ORDER_UNIT_LIST) {
      const btn = document.getElementById(`btn-train-${u}`) as HTMLButtonElement | null;
      if (!btn) continue;
      const cost = engine.getTrainCost('player', u);
      const popW = UNIT_STATS[u].population;
      btn.disabled = engine.playerGold < cost || pop + popW > MAX_POPULATION || engine.playerQueue.length >= 8;

      const queuedCount = engine.playerQueue.filter((q) => q.type === u).length;
      const badge = document.getElementById(`badge-train-${u}`);
      if (badge) {
        badge.style.display = queuedCount > 0 ? 'inline-block' : 'none';
        badge.textContent = String(queuedCount);
      }

      const fill = document.getElementById(`fill-train-${u}`);
      if (fill) {
        const active = engine.playerQueue[0];
        if (active && active.type === u) {
          const pct = Math.max(0, Math.min(100, (1 - active.remaining / active.totalTime) * 100));
          fill.style.height = `${pct}%`;
        } else {
          fill.style.height = '0%';
        }
      }
    }

    // Event Banners
    if (this.bannersEl) {
      const html = engine.banners
        .map((b) => `<div class="hud-banner" style="color:${b.color};">${b.text}</div>`)
        .join('');
      if (this.bannersEl.innerHTML !== html) this.bannersEl.innerHTML = html;
    }

    // User Control panel
    this.syncUserControlPanel(engine, lang);

    // Minimap render
    this.drawMinimap(engine);
  }

  private syncUserControlPanel(engine: GameEngine, lang: 'zh-TW' | 'en'): void {
    if (!this.ucContainerEl) return;
    const u = engine.getControlledUnit();
    const key = u ? `${u.id}_${u.type}_${u.hasSpear}_${u.skin}` : 'none';
    if (key === this.lastUcKey) return;
    this.lastUcKey = key;

    if (!u) {
      this.ucContainerEl.innerHTML = `
        <div class="hud-stat-box" style="font-size:13px; color:#dfd1b4;">
          🎮 ${t(UI_TEXT.userControlHint, lang)}
        </div>
      `;
      return;
    }

    const name = t(UNIT_STATS[u.type].name, lang);
    const hasBlock =
      u.type === 'swordwrath' ||
      u.type === 'elite_swordwrath' ||
      u.type === 'spearton' ||
      u.type === 'golden_spearton' ||
      u.type === 'elite_spearton';
    const specialLabel =
      u.type === 'swordwrath' || u.type === 'elite_swordwrath'
        ? lang === 'zh-TW'
          ? '跳斬 (F)'
          : 'LEAP (F)'
        : (u.type === 'spearton' || u.type === 'golden_spearton' || u.type === 'elite_spearton') && u.hasSpear
        ? lang === 'zh-TW'
          ? '擲矛 (F)'
          : 'SPEAR THROW (F)'
        : u.type === 'magikill'
        ? lang === 'zh-TW'
          ? '召喚僕從 (F)'
          : 'SUMMON (F)'
        : u.type === 'griffon' || u.type === 'stone_giant' || (u.type === 'giant' && u.skin !== 'classic')
        ? lang === 'zh-TW'
          ? '地震重踏 (F)'
          : 'EARTHQUAKE (F)'
        : '';

    const hasHeadbutt = u.type === 'spearton' || u.type === 'golden_spearton' || u.type === 'elite_spearton';

    this.ucContainerEl.innerHTML = `
      <div class="uc-panel hud-interactive">
        <strong style="color:#ffd84d; font-size:15px;">👑 ${name}</strong>
        <button class="uc-btn" id="uc-left">◀</button>
        <button class="uc-btn" id="uc-right">▶</button>
        <button class="uc-btn" id="uc-atk" style="background:#9e1e1a;">⚔️ ${u.type === 'miner' ? (lang === 'zh-TW' ? '採礦' : 'MINE') : (lang === 'zh-TW' ? '攻擊' : 'ATK')} (Space)</button>
        ${hasBlock ? `<button class="uc-btn" id="uc-blk">🛡️ ${lang === 'zh-TW' ? '格擋' : 'BLK'} (Shift)</button>` : ''}
        ${specialLabel ? `<button class="uc-btn" id="uc-spc" style="background:#8a4f12;">✨ ${specialLabel}</button>` : ''}
        ${hasHeadbutt ? `<button class="uc-btn" id="uc-hb">💥 ${lang === 'zh-TW' ? '頭錘 (G)' : 'HEADBUTT (G)'}</button>` : ''}
        <button class="uc-btn" id="uc-exit">✕ ${t(UI_TEXT.exitControl, lang)}</button>
      </div>
    `;

    const hold = (id: string, prop: 'left' | 'right' | 'attack' | 'block') => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('pointerdown', () => {
        engine.manualInput[prop] = true;
        el.classList.add('pressed');
      });
      const up = () => {
        engine.manualInput[prop] = false;
        el.classList.remove('pressed');
      };
      el.addEventListener('pointerup', up);
      el.addEventListener('pointerleave', up);
    };
    hold('uc-left', 'left');
    hold('uc-right', 'right');
    hold('uc-atk', 'attack');
    hold('uc-blk', 'block');

    document.getElementById('uc-spc')?.addEventListener('click', () => {
      engine.manualInput.special = true;
    });
    document.getElementById('uc-hb')?.addEventListener('click', () => {
      engine.manualInput.headbutt = true;
    });
    document.getElementById('uc-exit')?.addEventListener('click', () => {
      engine.selectUnitForControl(null);
    });
  }

  private drawMinimap(engine: GameEngine): void {
    const canvas = this.minimapCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Background strip
    ctx.fillStyle = 'rgba(42, 30, 18, 0.9)';
    ctx.fillRect(0, 0, w, h);

    const sx = (x: number) => (x / WORLD_WIDTH) * w;

    // Gold Mines
    ctx.fillStyle = '#ffd84d';
    for (const m of engine.mines) {
      if (m.infinite || m.gold > 0) {
        ctx.fillRect(sx(m.x) - 1.5, h - 10, 3, 5);
      }
    }

    // Statues
    ctx.fillStyle = '#3b82f6';
    ctx.fillRect(sx(engine.playerStatue.x) - 3, 10, 6, h - 16);
    if (engine.enemyStatue.hp > 0) {
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(sx(engine.enemyStatue.x) - 3, 10, 6, h - 16);
    }

    // Units
    for (const u of engine.units) {
      if (u.state === 'dead' || u.state === 'garrisoned') continue;
      ctx.fillStyle = u.isUserControlled ? '#ffe047' : u.team === 'player' ? '#60a5fa' : '#f87171';
      const r = u.sizeScale > 1.5 ? 3.5 : 2;
      ctx.beginPath();
      ctx.arc(sx(u.x), 14 + u.y * (h - 22), r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Camera viewport box
    const vx = sx(engine.cameraX);
    const vw = sx(engine.viewportWidth);
    ctx.strokeStyle = 'rgba(255, 240, 180, 0.9)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(vx, 2, vw, h - 4);
  }
}

export function renderBattleResultModalHTML(
  result: BattleResult,
  lang: 'zh-TW' | 'en',
  newAchievements: string[]
): string {
  const unlockHtml = result.unlockedUnit
    ? `<div style="margin:12px 0; padding:10px 14px; background:rgba(212,158,36,0.22); border:2px solid #b88116; border-radius:8px; font-weight:900; color:#5c3405;">
         🔓 ${t(UI_TEXT.newTechUnlocked, lang)} ${t(UNIT_STATS[result.unlockedUnit].name, lang)}!
       </div>`
    : '';
  const achHtml =
    newAchievements.length > 0
      ? `<div style="margin:8px 0; font-weight:800; color:#1f6128;">🏆 +${newAchievements.length} Achievement(s) Unlocked!</div>`
      : '';

  return `
    <div class="modal-backdrop">
      <div class="parchment-panel scroll-modal" style="text-align:center;">
        <div style="font-size:52px;">${result.victory ? '🏆👑' : '💀'}</div>
        <h2 style="font-size:34px; color:${result.victory ? '#7c1a14' : '#3a2d28'};">
          ${result.victory ? t(UI_TEXT.victory, lang) : t(UI_TEXT.defeat, lang)}
        </h2>
        ${unlockHtml}
        ${achHtml}
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin:16px 0; text-align:left; background:rgba(70,45,15,0.12); padding:14px; border-radius:8px; font-weight:700;">
          <span>⏱ ${result.durationSec}s</span>
          <span>⚔️ Kills: ${result.kills}</span>
          <span>🎯 Headshots: ${result.headshots}</span>
          <span>🪙 Gold Mined: ${result.goldMined}</span>
          ${result.victory ? `<span style="color:#0b6b8a;">💎 +${result.gemsEarned} Gems</span>` : '<span></span>'}
          ${result.victory && result.upgradePointsEarned > 0 ? `<span style="color:#8c5806;">⭐ +${result.upgradePointsEarned} Upgrade Pts</span>` : '<span></span>'}
        </div>
        <div style="display:flex; justify-content:center; gap:14px; margin-top:16px;">
          <button class="sw-btn" id="btn-result-retry">↺ ${t(UI_TEXT.restart, lang)}</button>
          <button class="sw-btn sw-btn-crimson" id="btn-result-continue">${t(UI_TEXT.continue, lang)} ▶</button>
        </div>
      </div>
    </div>
  `;
}

export function renderPauseModalHTML(lang: 'zh-TW' | 'en'): string {
  return `
    <div class="modal-backdrop" id="pause-backdrop">
      <div class="iron-panel scroll-modal" style="max-width:420px; text-align:center;">
        <h2 style="font-family:var(--font-display); color:#ffd84d; margin-bottom:18px;">⏸ ${t(UI_TEXT.paused, lang)}</h2>
        <div style="display:flex; flex-direction:column; gap:12px;">
          <button class="sw-btn sw-btn-gold" id="btn-pause-resume">▶ ${t(UI_TEXT.resume, lang)}</button>
          <button class="sw-btn" id="btn-pause-settings">⚙️ ${t(UI_TEXT.settings, lang)}</button>
          <button class="sw-btn" id="btn-pause-restart">↺ ${t(UI_TEXT.restart, lang)}</button>
          <button class="sw-btn sw-btn-crimson" id="btn-pause-exit">🏳 ${t(UI_TEXT.surrender, lang)}</button>
        </div>
      </div>
    </div>
  `;
}
