import { BattleResult, GlobalSaveData, OrderUnitType, SpellId } from '../types/game';
import { ORDER_UNIT_LIST, UNIT_STATS } from '../data/units';
import { SPELL_LIST, SPELLS } from '../data/spells';
import { t, UI_TEXT } from '../data/i18n';
import { ASSETS } from '../assets/AssetLoader';
import { GameEngine, MAX_POPULATION, WORLD_WIDTH } from '../engine/GameEngine';

// Authentic crisp black SVG silhouettes for the 6 golden circular unit train buttons (matching hud_3.png & ref_fb1.jpg!)
function unitSilhouetteSvg(u: OrderUnitType, useClubmen: boolean): string {
  if (u === 'miner') {
    return `<svg viewBox="0 0 48 48" class="unit-sil-svg"><path d="M12 16 C18 9 30 9 36 16 L32 20 C27 15 21 15 16 20 Z" fill="#111"/><rect x="21.5" y="14" width="5" height="26" rx="2.5" transform="rotate(-40 24 24)" fill="#111"/></svg>`;
  }
  if (u === 'swordwrath') {
    if (useClubmen) {
      return `<svg viewBox="0 0 48 48" class="unit-sil-svg"><path d="M15 37 L28 11 C31 8 36 10 35 15 L21 39 Z" fill="#111"/></svg>`;
    }
    return `<svg viewBox="0 0 48 48" class="unit-sil-svg"><path d="M35 9 L38 12 L21 30 L24 33 L21 36 L18 33 L13 38 L10 35 L15 30 L12 27 L15 24 L18 27 Z" fill="#111"/></svg>`;
  }
  if (u === 'archidon') {
    return `<svg viewBox="0 0 48 48" class="unit-sil-svg"><path d="M16 10 C32 14 34 32 16 38" fill="none" stroke="#111" stroke-width="4" stroke-linecap="round"/><line x1="16" y1="10" x2="16" y2="38" stroke="#111" stroke-width="2"/><line x1="11" y1="24" x2="38" y2="24" stroke="#111" stroke-width="3"/><polygon points="35,19 42,24 35,29" fill="#111"/></svg>`;
  }
  if (u === 'spearton') {
    return `<svg viewBox="0 0 48 48" class="unit-sil-svg"><path d="M10 22 C10 10 22 6 35 12 C33 14 30 15 28 16 C33 20 35 28 33 36 L27 33 L26 26 L22 26 L21 34 L15 36 C13 30 13 25 10 22 Z" fill="#111"/></svg>`;
  }
  if (u === 'magikill') {
    return `<svg viewBox="0 0 48 48" class="unit-sil-svg"><path d="M22 7 L34 33 C37 34 39 36 37 37 C28 39 17 39 10 36 C8 35 11 33 14 32 Z" fill="#111"/></svg>`;
  }
  // Giant Skull silhouette!
  return `<svg viewBox="0 0 48 48" class="unit-sil-svg"><path d="M24 7 C14 7 10 14 10 22 C10 27 13 30 16 32 L16 38 L32 38 L32 32 C35 30 38 27 38 22 C38 14 34 7 24 7 Z M18 24 A3.5 3.5 0 1 1 18 17 A3.5 3.5 0 1 1 18 24 Z M30 24 A3.5 3.5 0 1 1 30 17 A3.5 3.5 0 1 1 30 24 Z M22 29 L24 25 L26 29 Z" fill="#111" fill-rule="evenodd"/></svg>`;
}

export class BattleHUDController {
  private container: HTMLElement;
  private spellDrawerOpen = false;
  private minimapCanvas: HTMLCanvasElement | null = null;
  private goldEl: HTMLElement | null = null;
  private popEl: HTMLElement | null = null;
  private objectiveEl: HTMLElement | null = null;
  private bannersEl: HTMLElement | null = null;
  private ucLayerEl: HTMLElement | null = null;
  private ucExitTabEl: HTMLElement | null = null;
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
      const cost = engine.getTrainCost('player', u);
      const titleName =
        u === 'swordwrath' && engine.config.useClubmen
          ? t(UNIT_STATS.clubman.name, lang)
          : t(UNIT_STATS[u].name, lang);
      return `
        <button class="swl-unit-circle" data-train-unit="${u}" id="btn-train-${u}" title="${titleName} (${idx + 1})">
          <div class="swl-unit-progress" id="fill-train-${u}"></div>
          <span class="swl-hotkey-tag">${idx + 1}</span>
          ${unitSilhouetteSvg(u, Boolean(engine.config.useClubmen))}
          <span class="swl-unit-cost" id="cost-train-${u}">${cost}</span>
          <span class="swl-unit-queue" id="badge-train-${u}" style="display:none;">0</span>
        </button>
      `;
    }).join('');

    this.container.innerHTML = `
      <div class="battle-hud">
        <!-- 1:1 OFFICIAL STICK WAR: LEGACY TOP WOODEN PLANK + GOLDEN UNIT CIRCLES + RESOURCE BOX -->
        <div class="swl-top-bar">
          <div class="swl-wood-plank">
            <div class="swl-unit-row">${unitButtons}</div>
          </div>

          <div class="swl-res-tray">
            <div class="swl-res-line">
              <img src="${ASSETS.battle.goldMine}" alt="Gold" class="swl-res-img" />
              <span id="hud-gold">0</span>
            </div>
            <div class="swl-res-line">
              <span class="swl-pop-dot">
                <svg viewBox="0 0 24 24" width="15" height="15"><circle cx="9" cy="7" r="3" fill="#222"/><path d="M5 19 v-5 a4 4 0 0 1 8 0 v5" fill="#222"/><circle cx="16" cy="8" r="2.5" fill="#444"/><path d="M13 19 v-4 a3 3 0 0 1 6 0 v4" fill="#444"/></svg>
              </span>
              <span><span id="hud-pop">0</span>/${MAX_POPULATION}</span>
            </div>
          </div>
        </div>

        <!-- GOLDEN CIRCULAR LIGHTNING SPELL BUTTON UNDER MINER (exact hud_3.png position!) -->
        <button class="swl-spell-bolt-btn hud-interactive" id="btn-spell-drawer" title="${t(UI_TEXT.spells, lang)}">
          <svg viewBox="0 0 48 48" width="32" height="32">
            <polygon points="28,4 12,26 23,26 19,44 36,21 25,21" fill="#111"/>
          </svg>
        </button>

        <!-- ICONIC TOP-RIGHT QUARTER-CIRCLE WOODEN COMMAND WHEEL (exact hud_3.png & ref_ss5.png!) -->
        <div class="swl-cmd-wheel-wrap">
          <div class="swl-cmd-wheel hud-interactive">
            <!-- Exit User Control red-slashed star tab (anchored cleanly outside curved rim!) -->
            <button class="swl-uc-exit-tab hud-interactive" id="btn-uc-exit-wheel" style="display:none;" title="${t(UI_TEXT.exitControl, lang)} (Esc)">
              <svg viewBox="0 0 44 44" width="34" height="34">
                <polygon points="22,4 27,16 40,17 30,26 33,39 22,32 11,39 14,26 4,17 17,16" fill="#ffe124" stroke="#805000" stroke-width="1.5"/>
                <circle cx="22" cy="22" r="18" fill="none" stroke="#e61c1c" stroke-width="4.5"/>
                <line x1="9" y1="9" x2="35" y2="35" stroke="#e61c1c" stroke-width="4.5"/>
              </svg>
            </button>

            <!-- Corner Pause Button -->
            <button class="swl-wheel-pause" id="btn-pause" title="${t(UI_TEXT.paused, lang)} (Esc)">
              <svg viewBox="0 0 24 24" width="20" height="20">
                <rect x="5" y="4" width="4.5" height="16" rx="1.2" fill="#2b1a06"/>
                <rect x="14.5" y="4" width="4.5" height="16" rx="1.2" fill="#2b1a06"/>
              </svg>
            </button>

            <!-- GARRISON (Left Arrow + Castle Tower) -->
            <button class="swl-wheel-btn swl-w-garrison" id="cmd-garrison" data-cmd="garrison" title="${t(UI_TEXT.garrison, lang)} (Q)">
              <svg viewBox="0 0 56 44" width="44" height="36">
                <path d="M4,22 L22,5 L22,12 L52,12 L52,32 L22,32 L22,39 Z" class="swl-cmd-shape" stroke="#3b2508" stroke-width="2.5" stroke-linejoin="round"/>
                <path d="M26,15 h4 v3 h3 v-3 h4 v3 h3 v-3 h4 v14 h-18 z" fill="#3a250a"/>
              </svg>
            </button>

            <!-- DEFEND (Shield Circle) -->
            <button class="swl-wheel-btn swl-w-defend active" id="cmd-defend" data-cmd="defend" title="${t(UI_TEXT.defend, lang)} (W)">
              <svg viewBox="0 0 48 48" width="42" height="42">
                <circle cx="24" cy="24" r="21" class="swl-cmd-shape" stroke="#3b2508" stroke-width="2.5"/>
                <path d="M15,13 L33,13 L33,24 C33,31 24,36 24,36 C24,36 15,31 15,24 Z" fill="none" stroke="#3a250a" stroke-width="3.2"/>
                <path d="M24,13 L33,13 L33,24 C33,31 24,36 24,36 Z" fill="#3a250a"/>
              </svg>
            </button>

            <!-- ATTACK (Right Arrow + Crossed Swords) -->
            <button class="swl-wheel-btn swl-w-attack" id="cmd-attack" data-cmd="attack" title="${t(UI_TEXT.charge, lang)} (E)">
              <svg viewBox="0 0 56 44" width="44" height="36">
                <path d="M52,22 L34,5 L34,12 L4,12 L4,32 L34,32 L34,39 Z" class="swl-cmd-shape" stroke="#3b2508" stroke-width="2.5" stroke-linejoin="round"/>
                <path d="M14,15 L30,29 M30,15 L14,29 M12,26 L18,31 M32,26 L26,31" stroke="#3a250a" stroke-width="3.2" stroke-linecap="round"/>
              </svg>
            </button>
          </div>
          <div class="swl-objective-tag" id="hud-objective"></div>
        </div>

        <div class="hud-banner-stack" id="hud-banners"></div>

        <!-- OFFICIAL WOODEN SPELL DRAWER -->
        <div class="swl-wood-modal spell-drawer hud-interactive" id="hud-spell-drawer" style="display:none;"></div>

        <!-- MOBILE & DESKTOP USER CONTROL OVERLAY (Bottom-Left Virtual Joystick + Bottom-Right Circular Action Buttons!) -->
        <div class="swl-uc-layer" id="hud-uc-layer"></div>

        <!-- COMPACT MINIMAP STRIP (Bottom-Center, unobtrusive on mobile!) -->
        <div class="swl-minimap-wrap" id="hud-minimap-wrap">
          <div class="minimap-box hud-interactive" id="hud-minimap-box">
            <canvas id="hud-minimap" width="260" height="36" style="width:100%; height:100%; display:block;"></canvas>
          </div>
        </div>
      </div>
    `;

    this.goldEl = document.getElementById('hud-gold');
    this.popEl = document.getElementById('hud-pop');
    this.objectiveEl = document.getElementById('hud-objective');
    this.bannersEl = document.getElementById('hud-banners');
    this.ucLayerEl = document.getElementById('hud-uc-layer');
    this.ucExitTabEl = document.getElementById('btn-uc-exit-wheel');
    this.spellDrawerEl = document.getElementById('hud-spell-drawer');
    this.minimapCanvas = document.getElementById('hud-minimap') as HTMLCanvasElement | null;
    this.lastUcKey = '';
    this.spellDrawerOpen = false;

    // Bind Train buttons (pointerdown feels instantaneous on mobile touch!)
    this.container.querySelectorAll<HTMLButtonElement>('[data-train-unit]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        btn.blur();
        const u = btn.dataset.trainUnit as OrderUnitType;
        engine.queueUnit('player', u);
      });
    });

    // Bind Quarter-Circle Army Command Wheel
    this.container.querySelectorAll<HTMLButtonElement>('[data-cmd]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        btn.blur();
        const cmd = btn.dataset.cmd as 'garrison' | 'defend' | 'attack';
        engine.setCommand('player', cmd);
      });
    });

    document.getElementById('btn-pause')?.addEventListener('click', (e) => {
      e.stopPropagation();
      (e.currentTarget as HTMLElement).blur();
      callbacks.onPause();
    });

    this.ucExitTabEl?.addEventListener('click', (e) => {
      e.stopPropagation();
      engine.selectUnitForControl(null);
    });

    document.getElementById('btn-spell-drawer')?.addEventListener('click', (e) => {
      e.stopPropagation();
      (e.currentTarget as HTMLElement).blur();
      this.spellDrawerOpen = !this.spellDrawerOpen;
      if (this.spellDrawerEl) {
        this.spellDrawerEl.style.display = this.spellDrawerOpen ? 'block' : 'none';
        if (this.spellDrawerOpen) this.renderSpellDrawer(engine, save, callbacks.onCastSpell);
      }
    });

    // Minimap tap & drag jump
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
      e.stopPropagation();
      mmDragging = true;
      mmBox.setPointerCapture?.(e.pointerId);
      jumpFromEvent(e.clientX);
    });
    mmBox?.addEventListener('pointermove', (e) => {
      if (mmDragging) jumpFromEvent(e.clientX);
    });
    mmBox?.addEventListener('pointerup', () => {
      mmDragging = false;
    });
    mmBox?.addEventListener('pointercancel', () => {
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
      const orbUrl = ASSETS.spells[id];
      return `
        <button class="swl-spell-orb-card ${sp.category}" data-cast-spell="${id}" ${affordable && cd <= 0 ? '' : 'disabled'}>
          <div class="swl-orb-img-wrap">
            <img src="${orbUrl}" alt="${t(sp.name, lang)}" class="swl-orb-img" />
            ${inv > 0 ? `<span class="swl-orb-qty">${inv}</span>` : ''}
          </div>
          <span class="swl-orb-name">${t(sp.name, lang)}</span>
          <span class="swl-orb-cost">
            ${cd > 0 ? `${cd}s` : inv > 0 ? (lang === 'zh-TW' ? '施放' : 'CAST') : `<img src="${ASSETS.ui.gemIcon}" class="mini-gem-ico" />${sp.cost}`}
          </span>
        </button>
      `;
    }).join('');

    this.spellDrawerEl.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
        <div style="display:flex; align-items:center; gap:8px;">
          <strong style="font-family:var(--font-display); color:#ffe552; font-size:18px; text-shadow:0 2px 3px #000;">${t(UI_TEXT.spells, lang)}</strong>
          <span class="swl-gem-badge"><img src="${ASSETS.ui.gemIcon}" class="mini-gem-ico" /> ${save.gems}</span>
        </div>
        <button class="swl-red-x-btn" id="btn-close-spells">✕</button>
      </div>
      <div class="spell-mini-grid">${items}</div>
    `;

    document.getElementById('btn-close-spells')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.spellDrawerOpen = false;
      if (this.spellDrawerEl) this.spellDrawerEl.style.display = 'none';
    });

    this.spellDrawerEl.querySelectorAll<HTMLButtonElement>('[data-cast-spell]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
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

    // Objective / Night readout cleanly tucked under top-right wheel!
    if (this.objectiveEl) {
      if (engine.objective === 'survive_sunset') {
        const rem = Math.max(0, Math.ceil(engine.surviveDuration - engine.elapsedTime));
        this.objectiveEl.textContent = `${t(UI_TEXT.sunriseTimer, lang)}: ${rem}s`;
      } else if (engine.objective === 'endless_night') {
        const aliveEnemies = engine.units.filter((u) => u.team === 'enemy' && u.state !== 'dead').length;
        this.objectiveEl.textContent = `${t(UI_TEXT.nightLabel, lang).replace('{n}', String(engine.config.endlessNight || 1))} · ${aliveEnemies}`;
      } else if (engine.finalBossSpawned) {
        this.objectiveEl.textContent = t(UI_TEXT.finalBossAwakens, lang);
      } else if (engine.config.stage) {
        this.objectiveEl.textContent = t(engine.config.stage.objectiveText, lang);
      } else if (engine.config.tournamentOpponent) {
        this.objectiveEl.textContent = `VS ${engine.config.tournamentOpponent.name}`;
      } else {
        this.objectiveEl.textContent = '';
      }
    }

    // Active Army Command glow on wooden quarter-circle wheel
    (['garrison', 'defend', 'attack'] as const).forEach((cmd) => {
      document.getElementById(`cmd-${cmd}`)?.classList.toggle('active', engine.playerCommand === cmd);
    });

    // Golden Circular Unit Buttons radial training progress & affordability
    for (const u of ORDER_UNIT_LIST) {
      const btn = document.getElementById(`btn-train-${u}`) as HTMLButtonElement | null;
      if (!btn) continue;
      const cost = engine.getTrainCost('player', u);
      const popW = UNIT_STATS[u].population;
      const costEl = document.getElementById(`cost-train-${u}`);
      if (costEl && costEl.textContent !== String(cost)) costEl.textContent = String(cost);

      btn.disabled = engine.playerGold < cost || pop + popW > MAX_POPULATION || engine.playerQueue.length >= 8;

      const queuedCount = engine.playerQueue.filter((q) => q.type === u).length;
      const badge = document.getElementById(`badge-train-${u}`);
      if (badge) {
        badge.style.display = queuedCount > 0 ? 'flex' : 'none';
        badge.textContent = String(queuedCount);
      }

      const fill = document.getElementById(`fill-train-${u}`);
      if (fill) {
        const active = engine.playerQueue[0];
        if (active && active.type === u) {
          const deg = Math.max(0, Math.min(360, (1 - active.remaining / active.totalTime) * 360));
          fill.style.background = `conic-gradient(rgba(18,12,4,0.48) ${360 - deg}deg, transparent 0deg)`;
          fill.style.opacity = '1';
        } else {
          fill.style.opacity = '0';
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

    // Mobile/Desktop User Control Joystick & Action Buttons!
    this.syncUserControlOverlay(engine, lang);

    // Minimap
    this.drawMinimap(engine);
  }

  private syncUserControlOverlay(engine: GameEngine, lang: 'zh-TW' | 'en'): void {
    if (!this.ucLayerEl) return;
    const u = engine.getControlledUnit();
    const key = u ? `${u.id}_${u.type}_${u.hasSpear}_${u.skin}` : 'none';
    if (key === this.lastUcKey) return;
    this.lastUcKey = key;

    if (this.ucExitTabEl) {
      this.ucExitTabEl.style.display = u ? 'flex' : 'none';
    }
    const mmWrap = document.getElementById('hud-minimap-wrap');
    if (mmWrap) {
      mmWrap.classList.toggle('uc-active', Boolean(u));
    }

    if (!u) {
      this.ucLayerEl.innerHTML = '';
      return;
    }

    const isArchidon = u.type === 'archidon' || u.type === 'golden_archidon' || u.type === 'elite_archidon';
    const hasBlock =
      u.type === 'swordwrath' ||
      u.type === 'elite_swordwrath' ||
      u.type === 'spearton' ||
      u.type === 'golden_spearton' ||
      u.type === 'elite_spearton';
    const specialInfo =
      u.type === 'swordwrath' || u.type === 'elite_swordwrath'
        ? { label: lang === 'zh-TW' ? '跳斬' : 'LEAP', icon: '⚡' }
        : (u.type === 'spearton' || u.type === 'golden_spearton' || u.type === 'elite_spearton') && u.hasSpear
        ? { label: lang === 'zh-TW' ? '擲矛' : 'THROW', icon: '↗' }
        : u.type === 'magikill'
        ? { label: lang === 'zh-TW' ? '召喚' : 'SUMMON', icon: '✦' }
        : u.type === 'griffon' || u.type === 'stone_giant' || (u.type === 'giant' && u.skin !== 'classic')
        ? { label: lang === 'zh-TW' ? '震地' : 'STOMP', icon: '💥' }
        : null;
    const hasHeadbutt = u.type === 'spearton' || u.type === 'golden_spearton' || u.type === 'elite_spearton';

    // Exact ref_ss5.png Mobile Controls: Bottom-Left 3D Virtual Joystick + Bottom-Right Circular Glass Action Buttons!
    this.ucLayerEl.innerHTML = `
      <div class="swl-joystick-base hud-interactive" id="swl-joystick-base">
        <div class="swl-joystick-knob" id="swl-joystick-knob"></div>
      </div>

      <div class="swl-action-cluster hud-interactive">
        <div class="swl-action-sub-arc">
          ${
            hasBlock
              ? `<button class="swl-act-circle swl-act-sm" id="uc-blk" title="${lang === 'zh-TW' ? '格擋' : 'Block'} (Shift)">
                   <svg viewBox="0 0 40 40" width="26" height="26"><path d="M10,8 L30,8 L30,20 C30,28 20,34 20,34 C20,34 10,28 10,20 Z" fill="none" stroke="#111" stroke-width="3.2"/><path d="M20,8 L30,8 L30,20 C30,28 20,34 20,34 Z" fill="#111"/></svg>
                   <span class="swl-act-lbl">${lang === 'zh-TW' ? '格擋' : 'BLK'}</span>
                 </button>`
              : ''
          }
          ${
            specialInfo
              ? `<button class="swl-act-circle swl-act-sm" id="uc-spc" title="${specialInfo.label} (F)">
                   <span style="font-size:20px; font-weight:900; color:#111; line-height:1;">${specialInfo.icon}</span>
                   <span class="swl-act-lbl">${specialInfo.label}</span>
                 </button>`
              : ''
          }
          ${
            hasHeadbutt
              ? `<button class="swl-act-circle swl-act-sm" id="uc-hb" title="${lang === 'zh-TW' ? '頭錘' : 'Headbutt'} (G)">
                   <svg viewBox="0 0 40 40" width="24" height="24"><circle cx="20" cy="20" r="10" fill="#111"/><path d="M8,12 L13,16 M32,12 L27,16 M20,4 L20,9" stroke="#111" stroke-width="3" stroke-linecap="round"/></svg>
                   <span class="swl-act-lbl">${lang === 'zh-TW' ? '頭錘' : 'BASH'}</span>
                 </button>`
              : ''
          }
        </div>

        <!-- Primary Large Action Circle (exact starburst icon from ref_ss5.png!) -->
        <button class="swl-act-circle swl-act-main" id="uc-atk" title="${isArchidon ? (lang === 'zh-TW' ? '長按拖曳瞄準' : 'Hold & Drag Aim') : (lang === 'zh-TW' ? '攻擊' : 'Attack')} (Space)">
          ${
            isArchidon
              ? `<svg viewBox="0 0 48 48" width="44" height="44"><path d="M15,9 C31,13 33,33 15,39" fill="none" stroke="#111" stroke-width="3.6" stroke-linecap="round"/><line x1="15" y1="9" x2="15" y2="39" stroke="#111" stroke-width="2"/><line x1="9" y1="24" x2="39" y2="24" stroke="#111" stroke-width="3"/><polygon points="35,19 43,24 35,29" fill="#111"/></svg>`
              : u.type === 'miner'
              ? `<svg viewBox="0 0 48 48" width="42" height="42"><path d="M11,16 C18,8 30,8 37,16 L33,20 C27,15 21,15 15,20 Z" fill="#111"/><rect x="21.5" y="14" width="5" height="27" rx="2.5" transform="rotate(-40 24 24)" fill="#111"/></svg>`
              : `<svg viewBox="0 0 56 56" width="48" height="48"><polygon points="29,6 34,20 48,14 39,26 51,33 36,34 40,48 28,37 15,49 22,33 7,30 22,24 14,11 26,20" fill="#111"/><path d="M9,46 L26,29" stroke="#111" stroke-width="4" stroke-linecap="round"/></svg>`
          }
          <span class="swl-act-lbl">${isArchidon ? (lang === 'zh-TW' ? '拖曳射擊' : 'AIM') : u.type === 'miner' ? (lang === 'zh-TW' ? '採礦' : 'MINE') : (lang === 'zh-TW' ? '攻擊' : 'ATK')}</span>
        </button>
      </div>
    `;

    // ---- MULTI-TOUCH VIRTUAL JOYSTICK HANDLER ----
    const joyBase = document.getElementById('swl-joystick-base');
    const joyKnob = document.getElementById('swl-joystick-knob');
    if (joyBase && joyKnob) {
      let activePointerId: number | null = null;
      const updateStick = (clientX: number, clientY: number) => {
        const rect = joyBase.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const maxR = rect.width * 0.36;
        let dx = clientX - cx;
        let dy = clientY - cy;
        const dist = Math.hypot(dx, dy);
        if (dist > maxR) {
          dx = (dx / dist) * maxR;
          dy = (dy / dist) * maxR;
        }
        joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
        const dead = maxR * 0.22;
        engine.manualInput.left = dx < -dead;
        engine.manualInput.right = dx > dead;
        engine.manualInput.up = dy < -dead;
        engine.manualInput.down = dy > dead;
      };
      const resetStick = () => {
        activePointerId = null;
        joyKnob.style.transform = 'translate(0px, 0px)';
        engine.manualInput.left = false;
        engine.manualInput.right = false;
        engine.manualInput.up = false;
        engine.manualInput.down = false;
      };
      joyBase.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        activePointerId = e.pointerId;
        joyBase.setPointerCapture?.(e.pointerId);
        updateStick(e.clientX, e.clientY);
      });
      joyBase.addEventListener('pointermove', (e) => {
        if (e.pointerId !== activePointerId) return;
        e.stopPropagation();
        updateStick(e.clientX, e.clientY);
      });
      joyBase.addEventListener('pointerup', (e) => {
        if (e.pointerId === activePointerId) resetStick();
      });
      joyBase.addEventListener('pointercancel', (e) => {
        if (e.pointerId === activePointerId) resetStick();
      });
    }

    // ---- PRIMARY ATTACK / ARCHIDON DRAG-TO-AIM BUTTON ----
    const atkBtn = document.getElementById('uc-atk');
    if (atkBtn) {
      let atkPid: number | null = null;
      let startX = 0;
      let startY = 0;
      atkBtn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        atkPid = e.pointerId;
        startX = e.clientX;
        startY = e.clientY;
        atkBtn.setPointerCapture?.(e.pointerId);
        atkBtn.classList.add('pressed');
        if (isArchidon) {
          engine.manualInput.isAimingBow = true;
          engine.manualInput.aimWorldX = u.x + u.facing * 260;
          engine.manualInput.aimWorldY = window.innerHeight * 0.45;
        } else {
          engine.manualInput.attack = true;
        }
      });
      atkBtn.addEventListener('pointermove', (e) => {
        if (!isArchidon || e.pointerId !== atkPid) return;
        // Dragging on the Archidon attack button pulls back / adjusts aim arc!
        const dx = startX - e.clientX;
        const dy = e.clientY - startY;
        const aimDir = Math.abs(dx) > 12 ? (dx > 0 ? 1 : -1) : u.facing;
        engine.manualInput.aimWorldX = u.x + aimDir * (180 + Math.abs(dx) * 3.5);
        engine.manualInput.aimWorldY = window.innerHeight * 0.56 - 90 - Math.max(-60, dy * 2.8);
      });
      const releaseAtk = (e: PointerEvent) => {
        if (e.pointerId !== atkPid) return;
        atkPid = null;
        atkBtn.classList.remove('pressed');
        if (isArchidon) engine.manualInput.isAimingBow = false;
        else engine.manualInput.attack = false;
      };
      atkBtn.addEventListener('pointerup', releaseAtk);
      atkBtn.addEventListener('pointercancel', releaseAtk);
    }

    // ---- BLOCK / SHIELD HOLD BUTTON ----
    const blkBtn = document.getElementById('uc-blk');
    if (blkBtn) {
      blkBtn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        blkBtn.setPointerCapture?.(e.pointerId);
        engine.manualInput.block = true;
        blkBtn.classList.add('pressed');
      });
      const upBlk = () => {
        engine.manualInput.block = false;
        blkBtn.classList.remove('pressed');
      };
      blkBtn.addEventListener('pointerup', upBlk);
      blkBtn.addEventListener('pointercancel', upBlk);
    }

    document.getElementById('uc-spc')?.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      engine.manualInput.special = true;
    });
    document.getElementById('uc-hb')?.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      engine.manualInput.headbutt = true;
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

    ctx.fillStyle = 'rgba(46, 30, 12, 0.88)';
    ctx.fillRect(0, 0, w, h);

    const sx = (x: number) => (x / WORLD_WIDTH) * w;

    ctx.fillStyle = '#ffe138';
    for (const m of engine.mines) {
      if (m.infinite || m.gold > 0) {
        ctx.fillRect(sx(m.x) - 1.5, h - 8, 3, 5);
      }
    }

    ctx.fillStyle = '#58e324';
    ctx.fillRect(sx(engine.playerStatue.x) - 3, 7, 6, h - 12);
    if (engine.enemyStatue.hp > 0) {
      ctx.fillStyle = '#f02424';
      ctx.fillRect(sx(engine.enemyStatue.x) - 3, 7, 6, h - 12);
    }

    for (const u of engine.units) {
      if (u.state === 'dead' || u.state === 'garrisoned') continue;
      ctx.fillStyle = u.isUserControlled ? '#ffe53b' : u.team === 'player' ? '#58e324' : '#f02424';
      const r = u.sizeScale > 1.5 ? 3 : 1.8;
      ctx.beginPath();
      ctx.arc(sx(u.x), 10 + u.y * (h - 16), r, 0, Math.PI * 2);
      ctx.fill();
    }

    const vx = sx(engine.cameraX);
    const vw = sx(engine.viewportWidth);
    ctx.strokeStyle = 'rgba(255, 240, 170, 0.92)';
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
    ? `<div style="margin:12px 0; padding:10px 14px; background:rgba(245,198,42,0.22); border:2px solid #b88116; border-radius:8px; font-weight:900; color:#5c3405;">
         🔓 ${t(UI_TEXT.newTechUnlocked, lang)} ${t(UNIT_STATS[result.unlockedUnit].name, lang)}!
       </div>`
    : '';
  const achHtml =
    newAchievements.length > 0
      ? `<div style="margin:8px 0; font-weight:800; color:#1f6128;">🏆 +${newAchievements.length} Achievement(s) Unlocked!</div>`
      : '';

  return `
    <div class="modal-backdrop">
      <div class="swl-scroll-modal" style="text-align:center;">
        <div style="margin-bottom:6px;">
          <img src="${result.victory ? ASSETS.ui.crownHard : ASSETS.ui.chestIcon}" style="width:62px; height:62px; object-fit:contain; filter:${result.victory ? 'none' : 'grayscale(1) brightness(0.6)'};" />
        </div>
        <h2 style="font-size:34px; color:${result.victory ? '#8c1710' : '#2e2420'};">
          ${result.victory ? t(UI_TEXT.victory, lang) : t(UI_TEXT.defeat, lang)}
        </h2>
        ${unlockHtml}
        ${achHtml}
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin:14px 0; text-align:left; background:rgba(70,45,15,0.14); padding:12px 14px; border-radius:8px; font-weight:800; color:#2b1a08;">
          <span>⏱ ${result.durationSec}s</span>
          <span>⚔️ ${lang === 'zh-TW' ? '擊殺' : 'Kills'}: ${result.kills}</span>
          <span>🎯 ${lang === 'zh-TW' ? '爆頭' : 'Headshots'}: ${result.headshots}</span>
          <span>⛏️ ${lang === 'zh-TW' ? '採金' : 'Gold'}: ${result.goldMined}</span>
          ${result.victory ? `<span style="color:#a1178c;"><img src="${ASSETS.ui.gemIcon}" class="mini-gem-ico" /> +${result.gemsEarned}</span>` : '<span></span>'}
          ${result.victory && result.upgradePointsEarned > 0 ? `<span style="color:#8c5806;">⭐ +${result.upgradePointsEarned}</span>` : '<span></span>'}
        </div>
        <div style="display:flex; justify-content:center; gap:12px; margin-top:16px; flex-wrap:wrap;">
          <button class="swl-btn-wood" id="btn-result-retry">↺ ${t(UI_TEXT.restart, lang)}</button>
          <button class="swl-btn-red" id="btn-result-continue">${t(UI_TEXT.continue, lang)} ▶</button>
        </div>
      </div>
    </div>
  `;
}

export function renderPauseModalHTML(lang: 'zh-TW' | 'en'): string {
  return `
    <div class="modal-backdrop" id="pause-backdrop">
      <div class="swl-wood-modal" style="max-width:360px; text-align:center;">
        <h2 style="font-family:var(--font-display); color:#ffe552; margin-bottom:16px; text-shadow:0 2px 4px #000;">${t(UI_TEXT.paused, lang)}</h2>
        <div style="display:flex; flex-direction:column; gap:10px;">
          <button class="swl-btn-green" id="btn-pause-resume">▶ ${t(UI_TEXT.resume, lang)}</button>
          <button class="swl-btn-blue" id="btn-pause-settings">⚙️ ${t(UI_TEXT.settings, lang)}</button>
          <button class="swl-btn-wood" id="btn-pause-restart">↺ ${t(UI_TEXT.restart, lang)}</button>
          <button class="swl-btn-red" id="btn-pause-exit">🏳 ${t(UI_TEXT.surrender, lang)}</button>
        </div>
      </div>
    </div>
  `;
}
