import { soundEngine } from '../audio/SoundEngine';
import { BattleResult, GlobalSaveData, OrderUnitType, SpellId } from '../types/game';
import { ORDER_UNIT_LIST, UNIT_STATS } from '../data/units';
import { SPELL_LIST, SPELLS } from '../data/spells';
import { t, UI_TEXT } from '../data/i18n';
import { ASSETS } from '../assets/AssetLoader';
import { svgIcon } from './Icons';
import { GameEngine, MAX_POPULATION, WORLD_WIDTH } from '../engine/GameEngine';
import { EndlessSkipEvaluation } from '../engine/endlessSkip';
import {
  ENDLESS_MUTATORS,
  ENDLESS_SUPPORT_LIST,
  ENDLESS_SUPPORTS,
  EndlessSupportId,
} from '../data/endlessExtras';

// Authentic crisp black SVG silhouettes for the 6 golden circular unit train buttons (matching Battle_to_death.png & Lavish_Attacking_SWL.png!)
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
  // Giant Skull silhouette (Battle_to_death.png!)
  return `<svg viewBox="0 0 48 48" class="unit-sil-svg"><path d="M24 7 C14 7 10 14 10 22 C10 27 13 30 16 32 L16 38 L32 38 L32 32 C35 30 38 27 38 22 C38 14 34 7 24 7 Z M18 24 A3.5 3.5 0 1 1 18 17 A3.5 3.5 0 1 1 18 24 Z M30 24 A3.5 3.5 0 1 1 30 17 A3.5 3.5 0 1 1 30 24 Z M22 29 L24 25 L26 29 Z" fill="#111" fill-rule="evenodd"/></svg>`;
}

// Authentic pure-black vector icons for User Control circular buttons (exact Battle_to_death.png & Lavish_Attacking_SWL.png!)
function ucSpecialSvg(unitType: string): string {
  if (unitType === 'swordwrath' || unitType === 'elite_swordwrath') {
    // Swordwrath Leap Slam arc + blade
    return `<svg viewBox="0 0 44 44" width="30" height="30"><path d="M7,32 Q20,6 36,16" fill="none" stroke="#111" stroke-width="3.2" stroke-linecap="round"/><path d="M27,9 L38,16 L28,23" fill="none" stroke="#111" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M12,36 L34,14" stroke="#111" stroke-width="3.8" stroke-linecap="round"/></svg>`;
  }
  if (unitType === 'spearton' || unitType === 'golden_spearton' || unitType === 'elite_spearton') {
    // Spearton Spear Throw diagonal lance + speed streaks
    return `<svg viewBox="0 0 44 44" width="30" height="30"><line x1="8" y1="36" x2="32" y2="12" stroke="#111" stroke-width="3.4" stroke-linecap="round"/><polygon points="37,7 24,11 33,20" fill="#111"/><line x1="7" y1="26" x2="15" y2="18" stroke="#111" stroke-width="2.2" stroke-linecap="round"/><line x1="18" y1="37" x2="26" y2="29" stroke="#111" stroke-width="2.2" stroke-linecap="round"/></svg>`;
  }
  if (unitType === 'magikill') {
    // Magikill Summon Minion skull/rune burst
    return `<svg viewBox="0 0 44 44" width="30" height="30"><path d="M22,6 L25,16 L35,14 L27,22 L35,30 L25,28 L22,38 L19,28 L9,30 L17,22 L9,14 L19,16 Z" fill="#111"/></svg>`;
  }
  // Giant / Griffon Earthquake Stomp shockwave
  return `<svg viewBox="0 0 44 44" width="30" height="30"><path d="M17,8 L27,8 L29,26 L15,26 Z" fill="#111"/><path d="M6,32 Q14,25 22,32 Q30,25 38,32" fill="none" stroke="#111" stroke-width="3.4" stroke-linecap="round"/><path d="M10,38 L34,38" stroke="#111" stroke-width="3" stroke-linecap="round"/></svg>`;
}

function mobileHaptic(ms = 10): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(ms);
    }
  } catch {}
}

export class BattleHUDController {
  private container: HTMLElement;
  private spellDrawerOpen = false;
  private spellDrawerTab: 'order' | 'chaos' = 'order';
  private minimapCanvas: HTMLCanvasElement | null = null;
  private minimapCtx: CanvasRenderingContext2D | null = null;
  private lastMinimapWallMs = 0;
  private goldEl: HTMLElement | null = null;
  private popEl: HTMLElement | null = null;
  private objectiveEl: HTMLElement | null = null;
  private mutatorEl: HTMLElement | null = null;
  private comboEl: HTMLElement | null = null;
  private supportEnergyFillEl: HTMLElement | null = null;
  private supportEnergyTxtEl: HTMLElement | null = null;
  private supportBtnRefs: Partial<
    Record<EndlessSupportId, { btn: HTMLButtonElement | null; cd: HTMLElement | null; lastKey: string }>
  > = {};
  private lastEnergyTxt = '';
  private bannersEl: HTMLElement | null = null;
  private netPillEl: HTMLElement | null = null;
  private ucLayerEl: HTMLElement | null = null;
  private ucExitTabEl: HTMLElement | null = null;
  private spellDrawerEl: HTMLElement | null = null;
  private cmdBtnEls: Record<'garrison' | 'defend' | 'attack', HTMLElement | null> = {
    garrison: null,
    defend: null,
    attack: null,
  };
  private trainRefs: Partial<
    Record<
      OrderUnitType,
      {
        btn: HTMLButtonElement | null;
        cost: HTMLElement | null;
        badge: HTMLElement | null;
        cancel: HTMLElement | null;
        fill: HTMLElement | null;
        lastCost: string;
        lastBadge: string;
        lastFillDeg: number;
        lastFillVis: boolean;
        lastDisabled: boolean | null;
        lastCancelVis: boolean;
      }
    >
  > = {};
  private spellRefs: Array<{
    id: SpellId;
    btn: HTMLButtonElement;
    qty: HTMLElement | null;
    sweep: HTMLElement | null;
    num: HTMLElement | null;
    lastDeg: number;
    lastNum: string;
    lastOnCd: boolean;
    lastHasStock: boolean;
    lastQty: string;
  }> = [];
  private lastGoldTxt = '';
  private lastPopTxt = '';
  private lastObjHtml = '';
  private lastMutTxt = '';
  private lastComboTxt = '';
  private lastBannerHtml = '';
  private lastNetHtml = '';
  private lastNetVis = false;
  private lastUcKey = '';
  private ucCdSpcEl: HTMLElement | null = null;
  private ucCdSpcBtn: HTMLElement | null = null;
  private ucCdHbEl: HTMLElement | null = null;
  private ucCdHbBtn: HTMLElement | null = null;
  private ucCdAtkEl: HTMLElement | null = null;
  private ucCdAtkBtn: HTMLElement | null = null;
  private lastSpcDeg = -1;
  private lastSpcTxt = '';
  private lastHbDeg = -1;
  private lastHbTxt = '';
  private lastAtkDeg = -1;
  private lastAtkTxt = '';

  constructor(container: HTMLElement) {
    this.container = container;
  }

  public mount(
    engine: GameEngine,
    save: GlobalSaveData,
    callbacks: {
      onPause: () => void;
      onCastSpell: (id: SpellId) => void;
      onMultiplayerAction?: (
        action:
          | { type: 'train'; unit: OrderUnitType }
          | { type: 'cancel'; unit: OrderUnitType }
          | { type: 'command'; cmd: 'garrison' | 'defend' | 'attack' }
          | { type: 'spell'; spell: SpellId }
          | { type: 'control'; unitId: number | null }
      ) => void;
    }
  ): void {
    const lang = save.language;
    const unlocked = engine.config.playerUnlockedUnits;
    const isMp = engine.config.mode === 'multiplayer';
    const isMpGuest = isMp && engine.config.multiplayerRole === 'guest';
    const isMpLocal = isMp && engine.config.multiplayerRole === 'local';
    const localTeam = isMpGuest ? 'enemy' : 'player';
    const p2Hotkeys = ['7', '8', '9', '0', '-', '='];
    const p2DockHtml = isMpLocal
      ? `
        <div class="swl-p2-dock hud-interactive" id="hud-p2-dock">
          <div class="swl-p2-header">
            <span class="swl-p2-tag">${lang === 'zh-TW' ? 'P2 紅方指揮官' : 'P2 RED'}</span>
            <span class="swl-p2-res">${svgIcon("gold", 13)} <strong id="hud-p2-gold">0</strong> · ${svgIcon("pop", 13)} <strong id="hud-p2-pop">0</strong>/${MAX_POPULATION}</span>
            <div class="swl-p2-cmds">
              <button class="swl-p2-cmd-btn" data-p2-cmd="garrison" id="p2-cmd-garrison" title="U">${lang === 'zh-TW' ? '駐守(U)' : 'Gar(U)'}</button>
              <button class="swl-p2-cmd-btn active" data-p2-cmd="defend" id="p2-cmd-defend" title="I">${lang === 'zh-TW' ? '防守(I)' : 'Def(I)'}</button>
              <button class="swl-p2-cmd-btn" data-p2-cmd="attack" id="p2-cmd-attack" title="O">${lang === 'zh-TW' ? '進攻(O)' : 'Atk(O)'}</button>
            </div>
          </div>
          <div class="swl-p2-units">
            ${ORDER_UNIT_LIST.map((u, idx) => `
              <button class="swl-p2-unit-btn" data-p2-train="${u}" id="p2-train-${u}" title="${t(UNIT_STATS[u].name, lang)} (${p2Hotkeys[idx]})">
                <span class="swl-p2-hk">${p2Hotkeys[idx]}</span>
                ${unitSilhouetteSvg(u, false)}
                <span class="swl-p2-cost" id="p2-cost-${u}">${engine.getTrainCost('enemy', u)}</span>
                <span class="swl-p2-q" id="p2-q-${u}" style="display:none;">0</span>
              </button>
            `).join('')}
          </div>
        </div>
      `
      : '';

    const unitButtons = ORDER_UNIT_LIST.map((u, idx) => {
      const available = unlocked.includes(u) || (u === 'swordwrath' && engine.config.useClubmen);
      if (!available) return '';
      const cost = engine.getTrainCost('player', u);
      const titleName =
        u === 'swordwrath' && engine.config.useClubmen
          ? t(UNIT_STATS.clubman.name, lang)
          : t(UNIT_STATS[u].name, lang);
      return `
        <div class="swl-unit-slot">
          <button class="swl-unit-circle" data-train-unit="${u}" id="btn-train-${u}" title="${titleName} (${idx + 1})">
            <div class="swl-unit-progress" id="fill-train-${u}"></div>
            <span class="swl-hotkey-tag">${idx + 1}</span>
            ${unitSilhouetteSvg(u, Boolean(engine.config.useClubmen))}
            <span class="swl-unit-cost" id="cost-train-${u}">${cost}</span>
            <span class="swl-unit-queue-num" id="badge-train-${u}" style="display:none;">0</span>
          </button>
          <button class="swl-unit-cancel" data-cancel-unit="${u}" id="cancel-train-${u}" style="display:none;" title="${lang === 'zh-TW' ? '取消訓練並退還金幣' : 'Cancel queued unit (refund)'}">✕</button>
        </div>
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

        <!-- GOLDEN CIRCULAR LIGHTNING SPELL BUTTON UNDER MINER (enabled in all modes including PvP!) -->
        <button class="swl-spell-bolt-btn hud-interactive" id="btn-spell-drawer" title="${t(UI_TEXT.spells, lang)}">
          <svg viewBox="0 0 48 48" width="32" height="32">
            <polygon points="28,4 12,26 23,26 19,44 36,21 25,21" fill="#111"/>
          </svg>
        </button>

        <!-- ICONIC TOP-RIGHT QUARTER-CIRCLE WOODEN COMMAND WHEEL (exact Battle_to_death.png & Lavish_Attacking_SWL.png!) -->
        <div class="swl-cmd-wheel-wrap">
          <div class="swl-cmd-wheel hud-interactive">
            <!-- Exit User Control dark slate-blue collar tab with Red-Slashed Yellow Star (exact Battle_to_death.png!) -->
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
                <rect x="5" y="4" width="4.5" height="16" rx="1.2" fill="#d9a84c"/>
                <rect x="14.5" y="4" width="4.5" height="16" rx="1.2" fill="#d9a84c"/>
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
          <div class="swl-endless-mutator-pill" id="hud-endless-mutator" style="display:none;"></div>
          <div class="swl-endless-combo-pill" id="hud-endless-combo" style="display:none;"></div>
          <div class="swl-net-pill" id="hud-net-pill" style="display:none;"></div>
        </div>

        <div class="hud-banner-stack" id="hud-banners"></div>

        <!-- SOFT MOBILE PORTRAIT ROTATE / FULLSCREEN PILL (Dismissible, portrait-only via CSS) -->
        <div class="swl-portrait-hint hud-interactive" id="hud-portrait-hint">
          <button type="button" class="swl-portrait-hint-btn" id="btn-mobile-landscape">
            ${svgIcon('rotate', 15)}
            <span>${lang === 'zh-TW' ? '橫屏全螢幕視野更佳' : 'Rotate for Full View'}</span>
          </button>
          <button type="button" class="swl-portrait-hint-x" id="btn-dismiss-portrait-hint" aria-label="Dismiss">
            ${svgIcon('close', 12)}
          </button>
        </div>

        <!-- OFFICIAL STICK WAR: LEGACY HORIZONTAL WOODEN SPELL BAR -->
        <div class="swl-battle-spellbar hud-interactive" id="hud-spell-drawer" style="display:none;"></div>

        <!-- MOBILE & DESKTOP USER CONTROL OVERLAY (Bottom-Left Virtual Joystick + Bottom-Right Official Black-Outline Action Circles!) -->
        <div class="swl-uc-layer" id="hud-uc-layer"></div>

        <!-- COMPACT MINIMAP STRIP (Bottom-Center, unobtrusive on mobile!) -->
        <div class="swl-minimap-wrap" id="hud-minimap-wrap">
          <div class="minimap-box hud-interactive" id="hud-minimap-box">
            <canvas id="hud-minimap" width="260" height="36" style="width:100%; height:100%; display:block;"></canvas>
          </div>
        </div>
        ${
          engine.config.mode === 'endless_deads'
            ? `<div class="swl-support-bar hud-interactive" id="hud-endless-support-bar">
                <div class="swl-support-energy">
                  <span class="swl-support-energy-lbl">⚡</span>
                  <div class="swl-support-energy-track">
                    <div class="swl-support-energy-fill" id="hud-support-energy-fill" style="width:0%;"></div>
                  </div>
                  <strong class="swl-support-energy-txt" id="hud-support-energy-txt">0%</strong>
                </div>
                <div class="swl-support-btns">
                  ${ENDLESS_SUPPORT_LIST.map((sid) => {
                    const s = ENDLESS_SUPPORTS[sid];
                    return `<button type="button" class="swl-support-btn" id="btn-support-${sid}" data-endless-support="${sid}" style="--sup-accent:${s.accent};" title="${s.name[lang]} (${s.hotkey}) — ${s.shortDesc[lang]}">
                      <span class="swl-sup-ico">${s.icon}</span>
                      <span class="swl-sup-cost">${s.cost}</span>
                      <span class="swl-sup-key">${s.hotkey}</span>
                      <span class="swl-sup-cd" id="cd-support-${sid}"></span>
                    </button>`;
                  }).join('')}
                </div>
              </div>`
            : ''
        }
        ${p2DockHtml}
      </div>
    `;

    this.goldEl = document.getElementById('hud-gold');
    this.popEl = document.getElementById('hud-pop');
    this.objectiveEl = document.getElementById('hud-objective');
    this.mutatorEl = document.getElementById('hud-endless-mutator');
    this.comboEl = document.getElementById('hud-endless-combo');
    this.supportEnergyFillEl = document.getElementById('hud-support-energy-fill');
    this.supportEnergyTxtEl = document.getElementById('hud-support-energy-txt');
    this.supportBtnRefs = {};
    this.lastEnergyTxt = '';
    for (const sid of ENDLESS_SUPPORT_LIST) {
      this.supportBtnRefs[sid] = {
        btn: document.getElementById(`btn-support-${sid}`) as HTMLButtonElement | null,
        cd: document.getElementById(`cd-support-${sid}`),
        lastKey: '',
      };
    }
    this.container.querySelectorAll<HTMLButtonElement>('[data-endless-support]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        btn.blur();
        const sid = btn.dataset.endlessSupport as EndlessSupportId;
        if (sid) engine.triggerEndlessSupport(sid);
      });
    });
    this.bannersEl = document.getElementById('hud-banners');
    this.netPillEl = document.getElementById('hud-net-pill');
    this.ucLayerEl = document.getElementById('hud-uc-layer');
    this.ucExitTabEl = document.getElementById('btn-uc-exit-wheel');
    this.spellDrawerEl = document.getElementById('hud-spell-drawer');
    this.minimapCanvas = document.getElementById('hud-minimap') as HTMLCanvasElement | null;
    this.minimapCtx = this.minimapCanvas?.getContext('2d') ?? null;
    this.lastMinimapWallMs = 0;
    this.cmdBtnEls = {
      garrison: document.getElementById('cmd-garrison'),
      defend: document.getElementById('cmd-defend'),
      attack: document.getElementById('cmd-attack'),
    };
    this.trainRefs = {};
    for (const u of ORDER_UNIT_LIST) {
      this.trainRefs[u] = {
        btn: document.getElementById(`btn-train-${u}`) as HTMLButtonElement | null,
        cost: document.getElementById(`cost-train-${u}`),
        badge: document.getElementById(`badge-train-${u}`),
        cancel: document.getElementById(`cancel-train-${u}`),
        fill: document.getElementById(`fill-train-${u}`),
        lastCost: '',
        lastBadge: '',
        lastFillDeg: -1,
        lastFillVis: false,
        lastDisabled: null,
        lastCancelVis: false,
      };
    }
    this.spellRefs = [];
    this.lastGoldTxt = '';
    this.lastPopTxt = '';
    this.lastObjHtml = '';
    this.lastMutTxt = '';
    this.lastComboTxt = '';
    this.lastBannerHtml = '';
    this.lastNetHtml = '';
    this.lastNetVis = false;
    this.lastUcKey = '';
    this.ucCdSpcEl = null;
    this.ucCdSpcBtn = null;
    this.ucCdHbEl = null;
    this.ucCdHbBtn = null;
    this.ucCdAtkEl = null;
    this.ucCdAtkBtn = null;
    this.lastSpcDeg = -1;
    this.lastSpcTxt = '';
    this.lastHbDeg = -1;
    this.lastHbTxt = '';
    this.lastAtkDeg = -1;
    this.lastAtkTxt = '';
    this.spellDrawerOpen = false;

    // Bind Train buttons
    this.container.querySelectorAll<HTMLButtonElement>('[data-train-unit]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        btn.blur();
        mobileHaptic(8);
        const u = btn.dataset.trainUnit as OrderUnitType;
        if (isMpGuest && callbacks.onMultiplayerAction) {
          soundEngine.playClick();
          callbacks.onMultiplayerAction({ type: 'train', unit: u });
        } else {
          engine.queueUnit(localTeam, u);
        }
      });
    });

    // Bind Red X Cancel Queue buttons
    this.container.querySelectorAll<HTMLButtonElement>('[data-cancel-unit]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        btn.blur();
        const u = btn.dataset.cancelUnit as OrderUnitType;
        if (isMpGuest && callbacks.onMultiplayerAction) {
          soundEngine.playClick();
          callbacks.onMultiplayerAction({ type: 'cancel', unit: u });
        } else {
          engine.cancelQueuedUnit(localTeam, u);
        }
      });
    });

    // Bind Quarter-Circle Army Command Wheel
    this.container.querySelectorAll<HTMLButtonElement>('[data-cmd]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        btn.blur();
        mobileHaptic(10);
        const cmd = btn.dataset.cmd as 'garrison' | 'defend' | 'attack';
        if (isMpGuest && callbacks.onMultiplayerAction) {
          soundEngine.playWarHorn(cmd);
          callbacks.onMultiplayerAction({ type: 'command', cmd });
        } else {
          engine.setCommand(localTeam, cmd);
        }
      });
    });

    // Bind Local 1v1 P2 Command Dock
    this.container.querySelectorAll<HTMLButtonElement>('[data-p2-train]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        btn.blur();
        const u = btn.dataset.p2Train as OrderUnitType;
        engine.queueUnit('enemy', u);
      });
    });
    this.container.querySelectorAll<HTMLButtonElement>('[data-p2-cmd]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        btn.blur();
        const cmd = btn.dataset.p2Cmd as 'garrison' | 'defend' | 'attack';
        engine.setCommand('enemy', cmd);
      });
    });

    document.getElementById('btn-pause')?.addEventListener('click', (e) => {
      e.stopPropagation();
      (e.currentTarget as HTMLElement).blur();
      callbacks.onPause();
    });

    document.getElementById('btn-dismiss-portrait-hint')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const hint = document.getElementById('hud-portrait-hint');
      if (hint) hint.style.display = 'none';
    });

    document.getElementById('btn-mobile-landscape')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      try {
        if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen();
        }
        const ori = screen.orientation as unknown as { lock?: (mode: string) => Promise<void> };
        if (ori?.lock) {
          await ori.lock('landscape');
        }
      } catch {
        // iOS Safari does not support orientation.lock; keep hint dismissible gracefully
      }
    });

    this.ucExitTabEl?.addEventListener('click', (e) => {
      e.stopPropagation();
      engine.selectUnitForControl(null);
    });

    const spellToggleBtn = document.getElementById('btn-spell-drawer');
    spellToggleBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      (e.currentTarget as HTMLElement).blur();
      this.spellDrawerOpen = !this.spellDrawerOpen;
      spellToggleBtn.classList.toggle('is-open', this.spellDrawerOpen);
      if (this.spellDrawerEl) {
        this.spellDrawerEl.style.display = this.spellDrawerOpen ? 'flex' : 'none';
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
    mmBox?.addEventListener('lostpointercapture', () => {
      mmDragging = false;
    });
  }

  public closeSpellDrawer(): void {
    if (!this.spellDrawerOpen) return;
    this.spellDrawerOpen = false;
    document.getElementById('btn-spell-drawer')?.classList.remove('is-open');
    if (this.spellDrawerEl) this.spellDrawerEl.style.display = 'none';
  }

  private renderSpellDrawer(
    engine: GameEngine,
    save: GlobalSaveData,
    onCastSpell: (id: SpellId) => void
  ): void {
    if (!this.spellDrawerEl) return;
    const lang = save.language;
    const orderSpells = SPELL_LIST.filter((id) => SPELLS[id].category === 'order');
    const chaosSpells = SPELL_LIST.filter((id) => SPELLS[id].category === 'chaos');

    const renderSpellIconBtn = (id: SpellId) => {
      const sp = SPELLS[id];
      const inv = save.spellInventory[id] || 0;
      const rem = engine.spellCooldowns[id] || 0;
      const cdSec = Math.ceil(rem);
      const cdPct = rem > 0 ? Math.min(100, (rem / sp.cooldown) * 100) : 0;
      const orbUrl = ASSETS.spells[id];
      const ownedCls = inv > 0 ? 'has-stock' : '';
      return `
        <button type="button" class="swl-pill-spell-btn ${sp.category} ${ownedCls} ${rem > 0 ? 'on-cd' : ''}" data-cast-spell="${id}" title="${t(sp.name, lang)} — ${t(sp.description, lang)}" ${rem <= 0 ? '' : 'disabled'}>
          <img src="${orbUrl}" alt="${t(sp.name, lang)}" class="swl-pill-spell-img" />
          <div class="swl-pill-cd-sweep" data-spell-cd-sweep="${id}" style="opacity:${rem > 0 ? 1 : 0}; background:conic-gradient(rgba(10,14,24,0.82) ${cdPct * 3.6}deg, transparent 0deg);"></div>
          <span class="swl-pill-cd-num" data-spell-cd-num="${id}" style="display:${rem > 0 ? 'flex' : 'none'};">${cdSec}s</span>
          <span class="swl-pill-qty-badge ${ownedCls}" data-spell-qty="${id}">${inv > 0 ? inv : sp.cost}</span>
        </button>
      `;
    };

    const orderItems = orderSpells.map(renderSpellIconBtn).join('');
    const chaosItems = chaosSpells.map(renderSpellIconBtn).join('');

    // 1:1 Official Stick War: Legacy 2-Row Horizontal Translucent Pill Spell Bar
    // Row 1: Dark translucent pill extending right of yellow lightning bolt + 9 Order spells + purple Gem circle
    // Row 2: Olive-green translucent pill with hanging dagger emblem on left + 9 Chaos/Summon spells
    this.spellDrawerEl.innerHTML = `
      <div class="swl-official-spell-rows">
        <div class="swl-spell-pill-row row-order">
          <div class="swl-spell-bolt-spacer"></div>
          <div class="swl-spell-pill-icons">${orderItems}</div>
          <button type="button" class="swl-spell-gem-circle" id="btn-spell-gem-info" title="${lang === 'zh-TW' ? '鑽石無限 · 點擊任一法術即可施放' : 'Infinite Gems · Tap any spell to cast'}">
            <img src="${ASSETS.ui.gemIcon}" alt="Gems" />
          </button>
        </div>
        <div class="swl-spell-pill-row row-chaos">
          <div class="swl-spell-dagger-badge" aria-hidden="true">
            <svg viewBox="0 0 24 44" width="18" height="34">
              <polygon points="12,42 7,26 12,18 17,26" fill="#d9cbb0" stroke="#3c2a14" stroke-width="1.6"/>
              <line x1="12" y1="20" x2="12" y2="39" stroke="#7a684a" stroke-width="1.2"/>
              <rect x="6" y="13" width="12" height="4" rx="1.5" fill="#d8a228" stroke="#3c2a14" stroke-width="1.2"/>
              <rect x="10" y="4" width="4" height="10" rx="1" fill="#6b4423" stroke="#2c1a0a" stroke-width="1.2"/>
              <circle cx="12" cy="4" r="3" fill="#e5b93a" stroke="#3c2a14" stroke-width="1.1"/>
            </svg>
          </div>
          <div class="swl-spell-pill-icons">${chaosItems}</div>
        </div>
        <div class="swl-spell-mini-tip" id="swl-spell-drawer-tip" style="display:none;"></div>
      </div>
    `;

    const tipEl = this.spellDrawerEl.querySelector<HTMLElement>('#swl-spell-drawer-tip');
    this.spellRefs = [];
    this.spellDrawerEl.querySelectorAll<HTMLButtonElement>('[data-cast-spell]').forEach((btn) => {
      const sid = btn.dataset.castSpell as SpellId;
      this.spellRefs.push({
        id: sid,
        btn,
        qty: btn.querySelector<HTMLElement>(`[data-spell-qty="${sid}"]`),
        sweep: btn.querySelector<HTMLElement>(`[data-spell-cd-sweep="${sid}"]`),
        num: btn.querySelector<HTMLElement>(`[data-spell-cd-num="${sid}"]`),
        lastDeg: -1,
        lastNum: '',
        lastOnCd: false,
        lastHasStock: false,
        lastQty: '',
      });
      const showTip = () => {
        if (!tipEl) return;
        const sp = SPELLS[sid];
        tipEl.style.display = 'inline-flex';
        tipEl.innerHTML = `<strong class="swl-drawer-tip-name">${t(sp.name, lang)}</strong><span class="swl-drawer-tip-desc">${t(sp.description, lang)}</span><span class="swl-drawer-cd-tag">${svgIcon('clock', 12)} ${sp.cooldown}s</span>`;
      };
      btn.addEventListener('pointerenter', showTip);
      btn.addEventListener('focus', showTip);
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        showTip();
        mobileHaptic(14);
        onCastSpell(sid);
        this.syncSpellDrawerCooldowns(engine, save);
      });
    });

    document.getElementById('btn-spell-gem-info')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!tipEl) return;
      tipEl.style.display = 'inline-flex';
      tipEl.innerHTML = `<strong class="swl-drawer-tip-name">${lang === 'zh-TW' ? '💎 鑽石法術' : '💎 Gem Spells'}</strong><span class="swl-drawer-tip-desc">${lang === 'zh-TW' ? '庫存為 0 時自動以鑽石施放（目前無限鑽石）' : 'Auto-casts with gems when inventory is 0 (Infinite Gems)'}</span>`;
    });
  }

  private syncSpellDrawerCooldowns(engine: GameEngine, save: GlobalSaveData): void {
    if (!this.spellDrawerOpen || this.spellRefs.length === 0) return;
    for (let i = 0; i < this.spellRefs.length; i++) {
      const ref = this.spellRefs[i];
      const id = ref.id;
      const sp = SPELLS[id];
      const rem = engine.spellCooldowns[id] || 0;
      const inv = save.spellInventory[id] || 0;
      const onCd = rem > 0;
      const hasStock = inv > 0;
      if (ref.lastOnCd !== onCd) {
        ref.lastOnCd = onCd;
        ref.btn.disabled = onCd;
        ref.btn.classList.toggle('on-cd', onCd);
      }
      if (ref.lastHasStock !== hasStock) {
        ref.lastHasStock = hasStock;
        ref.btn.classList.toggle('has-stock', hasStock);
        ref.qty?.classList.toggle('has-stock', hasStock);
      }

      if (ref.qty) {
        const wantTxt = String(hasStock ? inv : sp.cost);
        if (ref.lastQty !== wantTxt) {
          ref.lastQty = wantTxt;
          ref.qty.textContent = wantTxt;
        }
      }

      if (ref.sweep) {
        if (onCd) {
          const deg = Math.min(360, Math.round((rem / sp.cooldown) * 360));
          if (ref.lastDeg !== deg) {
            ref.lastDeg = deg;
            ref.sweep.style.opacity = '1';
            ref.sweep.style.background = `conic-gradient(rgba(10,14,24,0.78) ${deg}deg, transparent 0deg)`;
          }
        } else if (ref.lastDeg !== 0) {
          ref.lastDeg = 0;
          ref.sweep.style.opacity = '0';
        }
      }
      if (ref.num) {
        const wantNum = onCd ? `${Math.ceil(rem)}s` : '';
        if (ref.lastNum !== wantNum) {
          ref.lastNum = wantNum;
          ref.num.style.display = onCd ? 'flex' : 'none';
          if (onCd) ref.num.textContent = wantNum;
        }
      }
    }
  }

  public sync(engine: GameEngine, save: GlobalSaveData, netInfo?: { rttMs: number; quality: 'good' | 'fair' | 'poor'; status: string }): void {
    const lang = save.language;
    const isMp = engine.config.mode === 'multiplayer';
    const isMpGuest = isMp && engine.config.multiplayerRole === 'guest';
    const isMpLocal = isMp && engine.config.multiplayerRole === 'local';
    const localTeam = isMpGuest ? 'enemy' : 'player';
    const localGold = localTeam === 'enemy' ? engine.enemyGold : engine.playerGold;
    const localCmd = localTeam === 'enemy' ? engine.enemyCommand : engine.playerCommand;
    const localQueue = localTeam === 'enemy' ? engine.enemyQueue : engine.playerQueue;

    if (this.goldEl) {
      const gTxt = String(Math.floor(localGold));
      if (this.lastGoldTxt !== gTxt) {
        this.lastGoldTxt = gTxt;
        this.goldEl.textContent = gTxt;
      }
    }
    const pop = engine.getPopulation(localTeam);
    if (this.popEl) {
      const pTxt = String(pop);
      if (this.lastPopTxt !== pTxt) {
        this.lastPopTxt = pTxt;
        this.popEl.textContent = pTxt;
      }
    }

    // Objective / Night / PvP readout cleanly tucked under top-right wheel (dirty-checked!)
    if (this.objectiveEl) {
      let wantHtml = '';
      let isHtml = false;
      if (isMp) {
        isHtml = true;
        wantHtml = isMpLocal
          ? `${svgIcon('gamepad', 14)} ${lang === 'zh-TW' ? '本機雙人 1v1' : 'Local 1v1 PvP'}`
          : `${svgIcon('globe', 14)} ${lang === 'zh-TW' ? '線上 PvP · 己方(黑) VS 對手(紅)' : 'Online PvP · YOU(BLK) VS OPP(RED)'}`;
      } else if (engine.objective === 'survive_sunset') {
        const rem = Math.max(0, Math.ceil(engine.surviveDuration - engine.elapsedTime));
        wantHtml = `${t(UI_TEXT.sunriseTimer, lang)}: ${rem}s`;
      } else if (engine.objective === 'endless_night') {
        const ws = engine.getEndlessWaveStatus();
        const nightTxt = t(UI_TEXT.nightLabel, lang).replace('{n}', String(engine.config.endlessNight || 1));
        wantHtml =
          lang === 'zh-TW'
            ? `${nightTxt} · W${ws.waveCur}/${ws.waveTotal} · 餘 ${ws.remainingTotal}`
            : `${nightTxt} · W${ws.waveCur}/${ws.waveTotal} · ${ws.remainingTotal} left`;
      } else if (engine.finalBossSpawned) {
        wantHtml = t(UI_TEXT.finalBossAwakens, lang);
      } else if (engine.config.stage) {
        wantHtml = t(engine.config.stage.objectiveText, lang);
      } else if (engine.config.tournamentOpponent) {
        wantHtml = `VS ${engine.config.tournamentOpponent.name}`;
      }
      if (this.lastObjHtml !== wantHtml) {
        this.lastObjHtml = wantHtml;
        if (isHtml) this.objectiveEl.innerHTML = wantHtml;
        else this.objectiveEl.textContent = wantHtml;
      }
    }

    // Endless Night Mutator & Live Combo Streak pills (dirty-checked!)
    if (this.mutatorEl) {
      let mutTxt = '';
      if (engine.objective === 'endless_night' && engine.endlessMutator !== 'calm') {
        const mut = ENDLESS_MUTATORS[engine.endlessMutator];
        mutTxt = `${mut.icon} ${mut.name[lang]}`;
      }
      if (this.lastMutTxt !== mutTxt) {
        this.lastMutTxt = mutTxt;
        this.mutatorEl.style.display = mutTxt ? 'inline-flex' : 'none';
        if (mutTxt) {
          this.mutatorEl.textContent = mutTxt;
          const mut = ENDLESS_MUTATORS[engine.endlessMutator];
          this.mutatorEl.title = `${mut.riskText[lang]} / ${mut.rewardText[lang]}`;
          this.mutatorEl.style.borderColor = mut.accent;
          this.mutatorEl.style.color = mut.accent;
        }
      }
    }
    if (this.comboEl) {
      const showCombo = engine.objective === 'endless_night' && engine.endlessCombo >= 5;
      const cTxt = showCombo ? `🔥 ×${engine.endlessCombo}` : '';
      if (this.lastComboTxt !== cTxt) {
        this.lastComboTxt = cTxt;
        this.comboEl.style.display = showCombo ? 'inline-flex' : 'none';
        if (showCombo) this.comboEl.textContent = cTxt;
      }
    }

    // Endless Tactical Support War Energy & cooldowns (dirty-checked!)
    if (engine.objective === 'endless_night' && this.supportEnergyFillEl) {
      const pct = Math.max(0, Math.min(100, Math.floor(engine.endlessEnergy)));
      const pTxt = `${pct}%`;
      if (this.lastEnergyTxt !== pTxt) {
        this.lastEnergyTxt = pTxt;
        this.supportEnergyFillEl.style.width = `${pct}%`;
        if (this.supportEnergyTxtEl) this.supportEnergyTxtEl.textContent = pTxt;
      }
      for (const sid of ENDLESS_SUPPORT_LIST) {
        const ref = this.supportBtnRefs[sid];
        if (!ref || !ref.btn) continue;
        const cdRem = Math.ceil(engine.endlessSupportCds[sid] || 0);
        const ready = cdRem <= 0 && engine.endlessEnergy >= ENDLESS_SUPPORTS[sid].cost;
        const key = `${ready ? 1 : 0}:${cdRem}`;
        if (ref.lastKey !== key) {
          ref.lastKey = key;
          ref.btn.classList.toggle('is-ready', ready);
          ref.btn.classList.toggle('on-cd', cdRem > 0);
          ref.btn.disabled = !ready;
          if (ref.cd) ref.cd.textContent = cdRem > 0 ? `${cdRem}s` : '';
        }
      }
    }

    // Active Army Command glow on wooden quarter-circle wheel
    this.cmdBtnEls.garrison?.classList.toggle('active', localCmd === 'garrison');
    this.cmdBtnEls.defend?.classList.toggle('active', localCmd === 'defend');
    this.cmdBtnEls.attack?.classList.toggle('active', localCmd === 'attack');

    // Golden Circular Unit Buttons (cached DOM refs + dirty-checked conic-gradients!)
    const activeQueueItem = localQueue[0];
    for (let i = 0; i < ORDER_UNIT_LIST.length; i++) {
      const u = ORDER_UNIT_LIST[i];
      const ref = this.trainRefs[u];
      if (!ref || !ref.btn) continue;
      const cost = engine.getTrainCost(localTeam, u);
      const popW = UNIT_STATS[u].population;
      const costStr = String(cost);
      if (ref.cost && ref.lastCost !== costStr) {
        ref.lastCost = costStr;
        ref.cost.textContent = costStr;
      }

      const disabled = localGold < cost || pop + popW > MAX_POPULATION || localQueue.length >= 8;
      if (ref.lastDisabled !== disabled) {
        ref.lastDisabled = disabled;
        ref.btn.disabled = disabled;
      }

      let queuedCount = 0;
      for (let q = 0; q < localQueue.length; q++) {
        if (localQueue[q].type === u) queuedCount++;
      }
      if (ref.badge) {
        const badgeStr = queuedCount > 0 ? String(queuedCount) : '';
        if (ref.lastBadge !== badgeStr) {
          ref.lastBadge = badgeStr;
          ref.badge.style.display = queuedCount > 0 ? 'flex' : 'none';
          if (queuedCount > 0) ref.badge.textContent = badgeStr;
        }
      }
      const wantCancelVis = queuedCount > 0;
      if (ref.cancel && ref.lastCancelVis !== wantCancelVis) {
        ref.lastCancelVis = wantCancelVis;
        ref.cancel.style.display = wantCancelVis ? 'flex' : 'none';
      }

      if (ref.fill) {
        if (activeQueueItem && activeQueueItem.type === u) {
          const deg = Math.max(0, Math.min(360, Math.round((1 - activeQueueItem.remaining / activeQueueItem.totalTime) * 360)));
          const remDeg = 360 - deg;
          if (!ref.lastFillVis || ref.lastFillDeg !== remDeg) {
            ref.lastFillVis = true;
            ref.lastFillDeg = remDeg;
            ref.fill.style.background = `conic-gradient(rgba(18,12,4,0.56) ${remDeg}deg, transparent 0deg)`;
            ref.fill.style.opacity = '1';
          }
        } else if (ref.lastFillVis) {
          ref.lastFillVis = false;
          ref.lastFillDeg = -1;
          ref.fill.style.opacity = '0';
        }
      }
    }

    // Sync Local 1v1 P2 Command Dock
    if (isMpLocal) {
      const p2GoldEl = document.getElementById('hud-p2-gold');
      const p2PopEl = document.getElementById('hud-p2-pop');
      const p2Pop = engine.getPopulation('enemy');
      if (p2GoldEl) p2GoldEl.textContent = String(Math.floor(engine.enemyGold));
      if (p2PopEl) p2PopEl.textContent = String(p2Pop);
      (['garrison', 'defend', 'attack'] as const).forEach((cmd) => {
        document.getElementById(`p2-cmd-${cmd}`)?.classList.toggle('active', engine.enemyCommand === cmd);
      });
      for (const u of ORDER_UNIT_LIST) {
        const b = document.getElementById(`p2-train-${u}`) as HTMLButtonElement | null;
        if (!b) continue;
        const c = engine.getTrainCost('enemy', u);
        const popW = UNIT_STATS[u].population;
        b.disabled = engine.enemyGold < c || p2Pop + popW > MAX_POPULATION || engine.enemyQueue.length >= 8;
        const qCount = engine.enemyQueue.filter((q) => q.type === u).length;
        const qEl = document.getElementById(`p2-q-${u}`);
        if (qEl) {
          qEl.style.display = qCount > 0 ? 'flex' : 'none';
          qEl.textContent = String(qCount);
        }
      }
    }

    // Event Banners (skip string/map alloc when empty!)
    if (this.bannersEl) {
      let html = '';
      if (engine.banners.length > 0) {
        for (let i = 0; i < engine.banners.length; i++) {
          const b = engine.banners[i];
          html += `<div class="hud-banner" style="color:${b.color};">${b.text}</div>`;
        }
      }
      if (this.lastBannerHtml !== html) {
        this.lastBannerHtml = html;
        this.bannersEl.innerHTML = html;
      }
    }

    // Mobile/Desktop User Control Joystick, Official Action Circles & Live Cooldown Sweeps!
    this.syncUserControlOverlay(engine, lang);
    this.syncUserControlCooldowns(engine);
    this.syncSpellDrawerCooldowns(engine, save);

    // Live Online PvP Network Signal & RTT Indicator
    if (this.netPillEl) {
      if (isMp && !isMpLocal && netInfo) {
        if (!this.lastNetVis) {
          this.lastNetVis = true;
          this.netPillEl.style.display = 'inline-flex';
        }
        const sigIcon =
          netInfo.quality === 'good'
            ? svgIcon('signalGood', 14)
            : netInfo.quality === 'fair'
            ? svgIcon('signalFair', 14)
            : svgIcon('signalPoor', 14);
        const label =
          netInfo.status === 'reconnecting'
            ? lang === 'zh-TW'
              ? '重連中...'
              : 'Reconnecting...'
            : `${netInfo.rttMs || '--'}ms${netInfo.quality === 'poor' ? (lang === 'zh-TW' ? ' 弱網模式' : ' LOW-BW') : ''}`;
        const nextHtml = `${sigIcon}<span>${label}</span>`;
        if (this.lastNetHtml !== nextHtml) {
          this.lastNetHtml = nextHtml;
          this.netPillEl.innerHTML = nextHtml;
        }
      } else if (this.lastNetVis) {
        this.lastNetVis = false;
        this.netPillEl.style.display = 'none';
      }
    }

    // Minimap (throttled to ~15Hz for lower canvas churn)
    const nowMs = performance.now();
    if (nowMs - this.lastMinimapWallMs >= 66) {
      this.lastMinimapWallMs = nowMs;
      this.drawMinimap(engine);
    }
  }

  private syncUserControlCooldowns(engine: GameEngine): void {
    const u = engine.getControlledUnit();
    if (!u) return;

    const spcCdEl = this.ucCdSpcEl;
    const spcBtn = this.ucCdSpcBtn;
    if (spcCdEl && spcBtn) {
      let rem = 0;
      let max = 1;
      if (u.type === 'swordwrath' || u.type === 'elite_swordwrath') {
        rem = u.leapCooldown;
        max = 5.0;
      } else if ((u.type === 'spearton' || u.type === 'golden_spearton' || u.type === 'elite_spearton') && !u.hasSpear && (u.spearRegenTimer || 0) > 0) {
        rem = u.spearRegenTimer || 0;
        max = 10.0;
      } else if (u.type === 'magikill') {
        rem = u.summonCooldown;
        max = 5.0;
      } else if (u.type === 'griffon' || u.type === 'stone_giant' || (u.type === 'giant' && u.skin !== 'classic')) {
        rem = u.earthquakeCooldown;
        max = 7.0;
      }
      if (rem > 0.05) {
        const deg = Math.min(360, Math.round((rem / max) * 360));
        const txt = String(Math.ceil(rem));
        if (this.lastSpcDeg !== deg) {
          this.lastSpcDeg = deg;
          spcCdEl.style.display = 'flex';
          spcCdEl.style.background = `conic-gradient(rgba(12,10,8,0.68) ${deg}deg, transparent 0deg)`;
          spcBtn.classList.add('on-cd');
        }
        if (this.lastSpcTxt !== txt) {
          this.lastSpcTxt = txt;
          spcCdEl.textContent = txt;
        }
      } else if (this.lastSpcDeg !== 0) {
        this.lastSpcDeg = 0;
        this.lastSpcTxt = '';
        spcCdEl.style.display = 'none';
        spcBtn.classList.remove('on-cd');
      }
    }

    const hbCdEl = this.ucCdHbEl;
    const hbBtn = this.ucCdHbBtn;
    if (hbCdEl && hbBtn) {
      if (u.headbuttCooldown > 0.05) {
        const deg = Math.min(360, Math.round((u.headbuttCooldown / 4.0) * 360));
        const txt = String(Math.ceil(u.headbuttCooldown));
        if (this.lastHbDeg !== deg) {
          this.lastHbDeg = deg;
          hbCdEl.style.display = 'flex';
          hbCdEl.style.background = `conic-gradient(rgba(12,10,8,0.68) ${deg}deg, transparent 0deg)`;
          hbBtn.classList.add('on-cd');
        }
        if (this.lastHbTxt !== txt) {
          this.lastHbTxt = txt;
          hbCdEl.textContent = txt;
        }
      } else if (this.lastHbDeg !== 0) {
        this.lastHbDeg = 0;
        this.lastHbTxt = '';
        hbCdEl.style.display = 'none';
        hbBtn.classList.remove('on-cd');
      }
    }

    // Giant-class player-controlled primary attack cooldown overlay during attack interval!
    const atkCdEl = this.ucCdAtkEl;
    const atkBtn = this.ucCdAtkBtn;
    if (atkCdEl && atkBtn) {
      const isGiantUc =
        u.type === 'giant' ||
        u.type === 'griffon' ||
        u.type === 'stone_giant' ||
        u.type === 'kai_rider' ||
        u.type === 'giant_dead' ||
        u.type === 'giant_spearton_dead';
      if (isGiantUc && u.attackTimer > 0.05) {
        const maxCd = Math.max(0.1, u.lastAttackCooldownMax || u.attackCooldown * 0.86);
        const deg = Math.min(360, Math.round((u.attackTimer / maxCd) * 360));
        const txt = u.attackTimer >= 1.0 ? String(Math.ceil(u.attackTimer)) : u.attackTimer.toFixed(1);
        if (this.lastAtkDeg !== deg) {
          this.lastAtkDeg = deg;
          atkCdEl.style.display = 'flex';
          atkCdEl.style.background = `conic-gradient(rgba(12,10,8,0.72) ${deg}deg, transparent 0deg)`;
          atkBtn.classList.add('on-cd');
        }
        if (this.lastAtkTxt !== txt) {
          this.lastAtkTxt = txt;
          atkCdEl.textContent = txt;
        }
      } else if (this.lastAtkDeg !== 0) {
        this.lastAtkDeg = 0;
        this.lastAtkTxt = '';
        atkCdEl.style.display = 'none';
        atkBtn.classList.remove('on-cd');
      }
    }
  }

  private syncUserControlOverlay(engine: GameEngine, lang: 'zh-TW' | 'en'): void {
    if (!this.ucLayerEl) return;
    const u = engine.getControlledUnit();
    const key = u ? `${u.id}_${u.type}_${u.hasSpear}_${u.skin}` : 'none';
    if (key === this.lastUcKey) return;
    this.lastUcKey = key;

    // Prevent stuck movement/attack/block flags when UC DOM elements unmount mid-touch!
    engine.clearManualInput();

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
        ? { label: lang === 'zh-TW' ? '跳斬' : 'LEAP' }
        : (u.type === 'spearton' || u.type === 'golden_spearton' || u.type === 'elite_spearton') && u.hasSpear
        ? { label: lang === 'zh-TW' ? '擲矛' : 'THROW' }
        : u.type === 'magikill'
        ? { label: lang === 'zh-TW' ? '召喚' : 'SUMMON' }
        : u.type === 'griffon' || u.type === 'stone_giant' || (u.type === 'giant' && u.skin !== 'classic')
        ? { label: lang === 'zh-TW' ? '震地' : 'STOMP' }
        : null;
    const hasHeadbutt = u.type === 'spearton' || u.type === 'golden_spearton' || u.type === 'elite_spearton';

    // Exact Battle_to_death.png & Lavish_Attacking_SWL.png Mobile Controls:
    // Bottom-Left Translucent Joystick + Bottom-Right Transparent Thin-Black-Outline Circles with Pure Black Vector Icons!
    this.ucLayerEl.innerHTML = `
      <div class="swl-joystick-base hud-interactive" id="swl-joystick-base">
        <div class="swl-joystick-knob" id="swl-joystick-knob"></div>
      </div>

      <div class="swl-action-cluster hud-interactive">
        <div class="swl-action-sub-arc">
          ${
            hasBlock
              ? `<button class="swl-act-circle swl-act-sm" id="uc-blk" title="${lang === 'zh-TW' ? '格擋' : 'Block'} (Shift)">
                   <!-- Exact Battle_to_death.png black shield with top-right deflection spark! -->
                   <svg viewBox="0 0 48 48" width="32" height="32">
                     <path d="M12,11 L32,11 L32,24 C32,33 22,39 22,39 C22,39 12,33 12,24 Z" fill="none" stroke="#111" stroke-width="3.4"/>
                     <path d="M22,11 L32,11 L32,24 C32,33 22,39 22,39 Z" fill="#111"/>
                     <path d="M35,8 L32,14 M41,13 L35,16 M39,20 L34,19" stroke="#111" stroke-width="2.6" stroke-linecap="round"/>
                   </svg>
                   <span class="swl-act-lbl">${lang === 'zh-TW' ? '格擋' : 'BLK'}</span>
                 </button>`
              : ''
          }
          ${
            isArchidon
              ? `<button class="swl-act-circle swl-act-sm ${engine.arrowCamFollow ? 'active' : ''}" id="uc-track" aria-pressed="${engine.arrowCamFollow}" title="${lang === 'zh-TW' ? '切換追蹤箭矢視角' : 'Toggle Follow Arrow Camera'} (Shift)">
                   <svg viewBox="0 0 44 44" width="28" height="28">
                     <circle cx="22" cy="22" r="13" fill="none" stroke="#111" stroke-width="3"/>
                     <circle cx="22" cy="22" r="4" fill="#111"/>
                     <line x1="22" y1="4" x2="22" y2="12" stroke="#111" stroke-width="3" stroke-linecap="round"/>
                     <line x1="22" y1="32" x2="22" y2="40" stroke="#111" stroke-width="3" stroke-linecap="round"/>
                     <line x1="4" y1="22" x2="12" y2="22" stroke="#111" stroke-width="3" stroke-linecap="round"/>
                     <line x1="32" y1="22" x2="40" y2="22" stroke="#111" stroke-width="3" stroke-linecap="round"/>
                   </svg>
                   <span class="swl-act-lbl">${lang === 'zh-TW' ? '追箭' : 'TRACK'}</span>
                 </button>`
              : ''
          }
          ${
            specialInfo
              ? `<button class="swl-act-circle swl-act-sm" id="uc-spc" title="${specialInfo.label} (F)">
                   ${ucSpecialSvg(u.type)}
                   <span class="swl-act-lbl">${specialInfo.label}</span>
                   <div class="swl-act-cd" id="uc-cd-spc" style="display:none;"></div>
                 </button>`
              : ''
          }
          ${
            hasHeadbutt
              ? `<button class="swl-act-circle swl-act-sm" id="uc-hb" title="${lang === 'zh-TW' ? '頭錘暈眩' : 'Headbutt Stun'} (G)">
                   <svg viewBox="0 0 44 44" width="28" height="28">
                     <path d="M13,26 C13,16 19,12 26,14 C31,15 34,20 33,27 L27,25 L26,20 L22,20 L21,26 L13,26 Z" fill="#111"/>
                     <path d="M35,14 L41,11 M37,20 L43,20 M35,26 L41,29" stroke="#111" stroke-width="2.6" stroke-linecap="round"/>
                   </svg>
                   <span class="swl-act-lbl">${lang === 'zh-TW' ? '頭錘' : 'BASH'}</span>
                   <div class="swl-act-cd" id="uc-cd-hb" style="display:none;"></div>
                 </button>`
              : ''
          }
        </div>

        <!-- Primary Large Action Circle (exact starburst / miner-ore-pick / Archidon directional Aim-Stick Pad!) -->
        <button class="swl-act-circle swl-act-main ${isArchidon ? 'swl-arch-aim-pad' : ''}" id="uc-atk" title="${isArchidon ? (lang === 'zh-TW' ? '按住並向目標方向拖曳瞄準，放開射箭' : 'Hold & drag toward target to aim, release to shoot') : (lang === 'zh-TW' ? '攻擊' : 'Attack')} (Space)">
          ${
            isArchidon
              ? `<div class="swl-aim-knob" id="uc-aim-knob">
                   <svg viewBox="0 0 48 48" width="38" height="38"><path d="M15,9 C31,13 33,33 15,39" fill="none" stroke="#111" stroke-width="3.6" stroke-linecap="round"/><line x1="15" y1="9" x2="15" y2="39" stroke="#111" stroke-width="2"/><line x1="9" y1="24" x2="39" y2="24" stroke="#111" stroke-width="3"/><polygon points="35,19 43,24 35,29" fill="#111"/></svg>
                 </div>`
              : u.type === 'miner'
              ? `<!-- Exact Lavish_Attacking_SWL.png pickaxe striking gold rock pile! -->
                 <svg viewBox="0 0 52 52" width="46" height="46">
                   <path d="M12,18 C19,10 31,10 38,18 L34,22 C28,16 21,16 15,22 Z" fill="#111"/>
                   <rect x="23" y="15" width="4.5" height="22" rx="2" transform="rotate(-38 25 25)" fill="#111"/>
                   <path d="M13,42 L18,32 L25,35 L31,29 L39,34 L42,42 Z" fill="#111"/>
                 </svg>`
              : `<svg viewBox="0 0 56 56" width="48" height="48"><polygon points="29,6 34,20 48,14 39,26 51,33 36,34 40,48 28,37 15,49 22,33 7,30 22,24 14,11 26,20" fill="#111"/><path d="M9,46 L26,29" stroke="#111" stroke-width="4" stroke-linecap="round"/></svg>`
          }
          <span class="swl-act-lbl">${isArchidon ? (lang === 'zh-TW' ? '拖曳射擊' : 'AIM') : u.type === 'miner' ? (lang === 'zh-TW' ? '採礦' : 'MINE') : (lang === 'zh-TW' ? '攻擊' : 'ATK')}</span>
          <div class="swl-act-cd" id="uc-cd-atk" style="display:none;"></div>
        </button>
      </div>
    `;

    this.ucCdSpcEl = document.getElementById('uc-cd-spc');
    this.ucCdSpcBtn = document.getElementById('uc-spc');
    this.ucCdHbEl = document.getElementById('uc-cd-hb');
    this.ucCdHbBtn = document.getElementById('uc-hb');
    this.ucCdAtkEl = document.getElementById('uc-cd-atk');
    this.ucCdAtkBtn = document.getElementById('uc-atk');
    this.lastSpcDeg = -1;
    this.lastSpcTxt = '';
    this.lastHbDeg = -1;
    this.lastHbTxt = '';
    this.lastAtkDeg = -1;
    this.lastAtkTxt = '';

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
        joyBase.classList.remove('active');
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
        joyBase.classList.add('active');
        mobileHaptic(6);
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
      joyBase.addEventListener('lostpointercapture', () => {
        if (activePointerId !== null) resetStick();
      });
    }

    // ---- PRIMARY ATTACK / ARCHIDON DIRECTIONAL AIM-STICK PAD ----
    const atkBtn = document.getElementById('uc-atk');
    const aimKnob = document.getElementById('uc-aim-knob');
    if (atkBtn) {
      let atkPid: number | null = null;
      const updateAimStick = (clientX: number, clientY: number) => {
        const rect = atkBtn.getBoundingClientRect();
        const cx = rect.left + rect.width * 0.5;
        const cy = rect.top + rect.height * 0.5;
        const maxR = Math.max(28, rect.width * 0.44);
        let dx = clientX - cx;
        let dy = clientY - cy;
        const dist = Math.hypot(dx, dy);
        if (dist > maxR) {
          dx = (dx / dist) * maxR;
          dy = (dy / dist) * maxR;
        }
        if (aimKnob) {
          aimKnob.style.transform = `translate(${dx * 0.55}px, ${dy * 0.55}px)`;
        }
        // Direct intuitive aim vector: push right = shoot right, up = higher arc, level = flat headshot, left = turn left!
        if (dist < 8) {
          engine.manualInput.aimStickX = u.facing * 0.85;
          engine.manualInput.aimStickY = -0.18;
        } else {
          engine.manualInput.aimStickX = dx / maxR;
          engine.manualInput.aimStickY = dy / maxR;
        }
      };

      atkBtn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        atkPid = e.pointerId;
        atkBtn.setPointerCapture?.(e.pointerId);
        atkBtn.classList.add('pressed');
        if (isArchidon) {
          engine.manualInput.aimMode = 'stick';
          engine.manualInput.isAimingBow = true;
          updateAimStick(e.clientX, e.clientY);
        } else {
          engine.manualInput.attack = true;
        }
      });
      atkBtn.addEventListener('pointermove', (e) => {
        if (!isArchidon || e.pointerId !== atkPid) return;
        e.stopPropagation();
        updateAimStick(e.clientX, e.clientY);
      });
      const releaseAtk = (e: PointerEvent) => {
        if (e.pointerId !== atkPid) return;
        atkPid = null;
        atkBtn.classList.remove('pressed');
        if (aimKnob) aimKnob.style.transform = 'translate(0px, 0px)';
        if (isArchidon) {
          engine.manualInput.isAimingBow = false;
        } else {
          engine.manualInput.attack = false;
        }
      };
      atkBtn.addEventListener('pointerup', releaseAtk);
      atkBtn.addEventListener('pointercancel', releaseAtk);
      atkBtn.addEventListener('lostpointercapture', () => {
        if (atkPid === null) return;
        atkPid = null;
        atkBtn.classList.remove('pressed');
        if (aimKnob) aimKnob.style.transform = 'translate(0px, 0px)';
        if (isArchidon) engine.manualInput.isAimingBow = false;
        else engine.manualInput.attack = false;
      });
    }

    // ---- BLOCK / SHIELD HOLD ----
    const blkBtn = document.getElementById('uc-blk');
    if (blkBtn) {
      blkBtn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        blkBtn.setPointerCapture?.(e.pointerId);
        engine.manualInput.block = true;
        blkBtn.classList.add('pressed');
      });
      const upBlock = () => {
        engine.manualInput.block = false;
        blkBtn.classList.remove('pressed');
      };
      blkBtn.addEventListener('pointerup', upBlock);
      blkBtn.addEventListener('pointercancel', upBlock);
      blkBtn.addEventListener('lostpointercapture', upBlock);
    }

    // ---- ARCHIDON ARROW-FOLLOW CAMERA TOGGLE ----
    const trackBtn = document.getElementById('uc-track');
    if (trackBtn) {
      trackBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        engine.arrowCamFollow = !engine.arrowCamFollow;
        trackBtn.classList.toggle('active', engine.arrowCamFollow);
        trackBtn.setAttribute('aria-pressed', String(engine.arrowCamFollow));
      });
    }

    document.getElementById('uc-spc')?.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      mobileHaptic(14);
      engine.manualInput.special = true;
    });
    document.getElementById('uc-hb')?.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      mobileHaptic(14);
      engine.manualInput.headbutt = true;
    });
  }

  private drawMinimap(engine: GameEngine): void {
    const canvas = this.minimapCanvas;
    const ctx = this.minimapCtx;
    if (!canvas || !ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = 'rgba(46, 30, 12, 0.88)';
    ctx.fillRect(0, 0, w, h);

    const invW = w / WORLD_WIDTH;
    const spanY = h - 16;

    ctx.fillStyle = '#ffe138';
    for (let i = 0; i < engine.mines.length; i++) {
      const m = engine.mines[i];
      if (m.infinite || m.gold > 0) {
        ctx.fillRect(m.x * invW - 1.5, h - 8, 3, 5);
      }
    }

    const flip = engine.isPerspectiveFlipped();
    ctx.fillStyle = flip ? '#f02424' : '#58e324';
    ctx.fillRect(engine.playerStatue.x * invW - 3, 7, 6, h - 12);
    if (engine.enemyStatue.hp > 0) {
      ctx.fillStyle = flip ? '#58e324' : '#f02424';
      ctx.fillRect(engine.enemyStatue.x * invW - 3, 7, 6, h - 12);
    }

    // Batch ally, enemy, and UC unit dots into 3 paths instead of N fill() calls
    const allyPts: number[] = [];
    const enemyPts: number[] = [];
    let ucDot: [number, number, number] | null = null;
    for (let i = 0; i < engine.units.length; i++) {
      const u = engine.units[i];
      if (u.state === 'dead' || u.state === 'garrisoned') continue;
      const ux = u.x * invW;
      const uy = 10 + u.y * spanY;
      const r = u.sizeScale > 1.5 ? 3 : 1.8;
      if (u.isUserControlled) {
        ucDot = [ux, uy, r];
      } else if (flip ? u.team === 'enemy' : u.team === 'player') {
        allyPts.push(ux, uy, r);
      } else {
        enemyPts.push(ux, uy, r);
      }
    }
    if (allyPts.length > 0) {
      ctx.fillStyle = '#58e324';
      ctx.beginPath();
      for (let i = 0; i < allyPts.length; i += 3) {
        ctx.moveTo(allyPts[i] + allyPts[i + 2], allyPts[i + 1]);
        ctx.arc(allyPts[i], allyPts[i + 1], allyPts[i + 2], 0, Math.PI * 2);
      }
      ctx.fill();
    }
    if (enemyPts.length > 0) {
      ctx.fillStyle = '#f02424';
      ctx.beginPath();
      for (let i = 0; i < enemyPts.length; i += 3) {
        ctx.moveTo(enemyPts[i] + enemyPts[i + 2], enemyPts[i + 1]);
        ctx.arc(enemyPts[i], enemyPts[i + 1], enemyPts[i + 2], 0, Math.PI * 2);
      }
      ctx.fill();
    }
    if (ucDot) {
      ctx.fillStyle = '#ffe53b';
      ctx.beginPath();
      ctx.arc(ucDot[0], ucDot[1], ucDot[2], 0, Math.PI * 2);
      ctx.fill();
    }

    const vx = engine.cameraX * invW;
    const vw = engine.viewportWidth * invW;
    ctx.strokeStyle = 'rgba(255, 240, 170, 0.92)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(vx, 2, vw, h - 4);
  }
}

function formatDurationSWL(sec: number, lang: 'zh-TW' | 'en'): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (lang === 'zh-TW') {
    return m > 0 ? `${m} 分 ${s} 秒` : `${s} 秒`;
  }
  return m > 0 ? `${m}m and ${s}s` : `${s}s`;
}

function unitControlGuideLines(u: OrderUnitType, lang: 'zh-TW' | 'en'): string[] {
  if (lang === 'zh-TW') {
    if (u === 'archidon') return ['** 長按拖曳 / SPACE 蓄力射箭', '** Shift / 追箭鈕 追蹤箭矢視角', '** WASD / 虛擬搖桿 移動'];
    if (u === 'spearton') return ['** SPACE / 攻擊鍵 刺擊', '** Shift / 格擋鍵 舉盾格擋', '** F 擲出長矛 · G 盾擊頭錘', '** WASD / 虛擬搖桿 移動'];
    if (u === 'magikill') return ['** SPACE / 攻擊鍵 雷電爆破', '** F / 召喚鍵 召喚傀儡小兵', '** WASD / 虛擬搖桿 移動'];
    if (u === 'giant') return ['** SPACE / 攻擊鍵 巨棒重擊', '** F / 震地鍵 地震踐踏 (造型)', '** WASD / 虛擬搖桿 移動'];
    return ['** SPACE / 攻擊鍵 三連揮斬', '** Shift / 格擋鍵 舉劍格擋', '** F / 跳斬鍵 躍起猛擊', '** WASD / 虛擬搖桿 移動'];
  }
  if (u === 'archidon') return ['** Hold/Drag or SPACE to shoot.', '** Shift / TRACK to follow arrow.', '** WASD / Joystick to move.'];
  if (u === 'spearton') return ['** SPACE to attack.', '** Shift / BLK to block.', '** F to throw spear · G headbutt.', '** WASD or Joystick to move.'];
  if (u === 'magikill') return ['** SPACE for electric blast.', '** F to summon Minions.', '** WASD or Joystick to move.'];
  if (u === 'giant') return ['** SPACE for club smash.', '** F for Earthquake Stomp.', '** WASD or Joystick to move.'];
  return ['** SPACE to attack.', '** Shift / BLK to block.', '** F for Leap Attack.', '** WASD or Joystick to move.'];
}

export function renderBattleResultModalHTML(
  result: BattleResult,
  lang: 'zh-TW' | 'en',
  newAchievements: string[]
): string {
  // 1:1 OFFICIAL ENDLESS DEADS LOSS SCREEN (LossScreen_Stick_War_Legacy.jpg!)
  if (result.mode === 'endless_deads' && !result.victory) {
    const nights = Math.max(0, (result.endlessNight || 1) - 1);
    const headline =
      lang === 'zh-TW'
        ? `你撐過了 ${nights} 個夜晚！`
        : `You have survived for ${nights} ${nights === 1 ? 'night' : 'nights'}!`;
    return `
      <div class="modal-backdrop swl-endless-loss-backdrop">
        <div class="swl-endless-loss-frame" style="background-image:url('${ASSETS.ui.endlessLoss}');">
          <div class="swl-endless-loss-top">
            <h2 class="swl-endless-loss-headline">${headline}</h2>
            <div class="swl-endless-loss-stats">
              <span>${svgIcon('skull', 14)} ${lang === 'zh-TW' ? '累計擊殺殭屍' : 'Deads Killed'}: ${result.endlessTotalKills ?? result.kills}</span>
              <span>${svgIcon('clock', 14)} ${formatDurationSWL(result.durationSec, lang)}</span>
              <span>${svgIcon('pickaxe', 14)} ${result.goldMined}</span>
            </div>
          </div>
          <div class="swl-endless-loss-actions">
            <button class="swl-btn-blue swl-endless-mainmenu-btn" id="btn-result-continue">
              ${lang === 'zh-TW' ? '主選單' : 'Main Menu'}
            </button>
            <button class="swl-btn-wood swl-endless-retry-btn" id="btn-result-retry">
              ↺ ${t(UI_TEXT.restart, lang)}
            </button>
          </div>
        </div>
      </div>
    `;
  }

  // 1:1 OFFICIAL ENDLESS DEADS NIGHT SURVIVED SETTLEMENT SCREEN
  if (result.mode === 'endless_deads' && result.victory) {
    const survivedNight = result.endlessNight || 1;
    const survivors = result.survivingArmy ? result.survivingArmy.length : 0;
    const remGold = Math.floor(result.remainingGold ?? 0);
    const remStatue = Math.ceil(result.remainingStatueHp ?? 0);
    const achHtml =
      newAchievements.length > 0
        ? `<div class="swl-scroll-ach-line">${svgIcon('trophy', 15)} +${newAchievements.length} ${lang === 'zh-TW' ? '項成就解鎖！' : 'Achievement(s) Unlocked!'}</div>`
        : '';
    const bonusTagsHtml =
      result.endlessBonusTags && result.endlessBonusTags.length > 0
        ? `<div class="swl-endless-bonus-list">${result.endlessBonusTags
            .map((tag) => `<span class="swl-endless-bonus-tag">${tag}</span>`)
            .join('')}</div>`
        : '';
    const chestPillHtml =
      result.bonusChestsEarned && result.bonusChestsEarned > 0
        ? `<span class="swl-reward-pill pts">🎁 +${result.bonusChestsEarned}</span>`
        : '';
    return `
      <div class="modal-backdrop swl-endless-win-backdrop">
        <div class="swl-scroll-modal swl-result-scroll swl-endless-win-scroll">
          <div class="swl-endless-dawn-tag">${svgIcon('moon', 15)} ${lang === 'zh-TW' ? `黎明破曉 · 第 ${survivedNight} 夜` : `DAWN BREAKS · NIGHT ${survivedNight}`}</div>
          <h2 class="swl-scroll-type-h2">
            ${lang === 'zh-TW' ? `成功撐過第 ${survivedNight} 夜！` : `Night ${survivedNight} Survived!`}
          </h2>
          ${achHtml}
          <div class="swl-scroll-time-line">
            ${
              lang === 'zh-TW'
                ? `本夜堅守時間：${formatDurationSWL(result.durationSec, lang)}`
                : `Night lasted ${formatDurationSWL(result.durationSec, lang)}`
            }
          </div>
          <div class="swl-result-rewards-row">
            <span class="swl-reward-pill gems"><img src="${ASSETS.ui.gemIcon}" class="mini-gem-ico" /> +${result.gemsEarned}</span>
            <span class="swl-reward-pill pts"><img src="${ASSETS.ui.upgradePoint}" class="mini-gem-ico" /> +${result.upgradePointsEarned}</span>
            ${chestPillHtml}
          </div>
          ${bonusTagsHtml}
          <div class="swl-result-ledger">
            <span>${svgIcon('skull', 14)} ${lang === 'zh-TW' ? '本夜擊殺' : 'Deads Killed'}: ${result.kills}</span>
            <span>${svgIcon('pop', 14)} ${lang === 'zh-TW' ? '存活部隊' : 'Survivors'}: ${survivors}</span>
            <span>${svgIcon('gold', 14)} ${lang === 'zh-TW' ? '剩餘黃金' : 'Gold'}: ${remGold}</span>
            <span>${svgIcon('shield', 14)} ${lang === 'zh-TW' ? '雕像血量' : 'Statue HP'}: ${remStatue}</span>
          </div>
          <div class="swl-scroll-footer-actions">
            <button class="swl-scroll-splat-btn" id="btn-result-continue">
              <span class="splat-mark"></span>
              <span>${lang === 'zh-TW' ? '前往軍械庫' : 'Armory'}</span>
            </button>
          </div>
        </div>
      </div>
    `;
  }

  // 1:1 OFFICIAL DEFEAT PARCHMENT SCROLL (Defeat_Scroll_The_War_Begins.png!)
  if (!result.victory) {
    return `
      <div class="modal-backdrop">
        <div class="swl-scroll-modal swl-result-scroll swl-defeat-scroll">
          <h2 class="swl-scroll-type-h2">
            ${lang === 'zh-TW' ? '你的雕像已被摧毀' : 'Your statue has been destroyed'}
          </h2>
          <p class="swl-scroll-subtext">
            ${
              lang === 'zh-TW'
                ? '敵軍攻破了秩序陣線。調整軍械升級與法術配置，再戰一場！'
                : 'The Order line has fallen. Revisit the Armory or adjust your strategy and strike back!'
            }
          </p>
          <div class="swl-result-ledger">
            <span>${svgIcon('clock', 14)} ${formatDurationSWL(result.durationSec, lang)}</span>
            <span>${svgIcon('swords', 14)} ${lang === 'zh-TW' ? '擊殺' : 'Kills'}: ${result.kills}</span>
            <span>${svgIcon('target', 14)} ${lang === 'zh-TW' ? '爆頭' : 'Headshots'}: ${result.headshots}</span>
            <span>${svgIcon('pickaxe', 14)} ${lang === 'zh-TW' ? '採金' : 'Gold'}: ${result.goldMined}</span>
          </div>
          <div class="swl-scroll-footer-actions">
            <button class="swl-scroll-splat-btn" id="btn-result-retry">
              <span class="splat-mark"></span>
              <span>${lang === 'zh-TW' ? '再試一次' : 'Try Again'}</span>
            </button>
            <button class="swl-scroll-secondary-link" id="btn-result-continue">
              ◀ ${lang === 'zh-TW' ? '返回地圖' : 'Return to Map'}
            </button>
          </div>
        </div>
      </div>
    `;
  }

  // 1:1 OFFICIAL VICTORY PARCHMENT SCROLL (Victory_Scroll_Attack_the_Spearton.png!)
  const titleText = result.stageTitle
    ? lang === 'zh-TW'
      ? `勝利！已征服 ${result.stageTitle}`
      : `You Have Defeated ${result.stageTitle}!`
    : t(UI_TEXT.victory, lang);

  const unlockHtml = result.unlockedUnit
    ? `
      <div class="swl-scroll-unlock-section">
        <div class="swl-scroll-unlock-blue">
          ${lang === 'zh-TW' ? `你已解鎖新兵種：${t(UNIT_STATS[result.unlockedUnit].name, lang)}！` : 'You have unlocked a new unit.'}
        </div>
        <div class="swl-scroll-unlock-row">
          <canvas id="victory-unlock-canvas" width="96" height="120" class="swl-unlock-unit-cv"></canvas>
          <div class="swl-unlock-controls">
            <div class="swl-unlock-ctrl-title">${t(UNIT_STATS[result.unlockedUnit].name, lang)} ${lang === 'zh-TW' ? '操控指南：' : 'Controls:'}</div>
            ${unitControlGuideLines(result.unlockedUnit, lang)
              .map((line) => `<div>${line}</div>`)
              .join('')}
          </div>
        </div>
      </div>
    `
    : '';

  const achHtml =
    newAchievements.length > 0
      ? `<div class="swl-scroll-ach-line">${svgIcon('trophy', 15)} +${newAchievements.length} ${lang === 'zh-TW' ? '項成就解鎖！' : 'Achievement(s) Unlocked!'}</div>`
      : '';

  const starsHtml =
    result.starsEarned > 0
      ? `<span class="swl-reward-pill stars">★ +${result.starsEarned}</span>`
      : '';

  return `
    <div class="modal-backdrop">
      <div class="swl-scroll-modal swl-result-scroll swl-victory-scroll">
        <h2 class="swl-scroll-type-h2">${titleText}</h2>
        ${unlockHtml}
        ${achHtml}

        <div class="swl-scroll-time-line">
          ${
            lang === 'zh-TW'
              ? `通關耗時：${formatDurationSWL(result.durationSec, lang)}`
              : `Level completed in ${formatDurationSWL(result.durationSec, lang)}`
          }
        </div>

        <div class="swl-result-rewards-row">
          ${
            result.gemsEarned > 0
              ? `<span class="swl-reward-pill gems"><img src="${ASSETS.ui.gemIcon}" class="mini-gem-ico" /> +${result.gemsEarned}</span>`
              : ''
          }
          ${
            result.upgradePointsEarned > 0
              ? `<span class="swl-reward-pill pts"><img src="${ASSETS.ui.upgradePoint}" class="mini-gem-ico" /> +${result.upgradePointsEarned}</span>`
              : ''
          }
          ${starsHtml}
        </div>

        <div class="swl-result-ledger">
          <span>${svgIcon('swords', 14)} ${lang === 'zh-TW' ? '擊殺' : 'Kills'}: ${result.kills}</span>
          <span>${svgIcon('target', 14)} ${lang === 'zh-TW' ? '爆頭' : 'Headshots'}: ${result.headshots}</span>
          <span>${svgIcon('pickaxe', 14)} ${lang === 'zh-TW' ? '採金' : 'Gold'}: ${result.goldMined}</span>
          <span>${svgIcon('shield', 14)} ${lang === 'zh-TW' ? '損失' : 'Lost'}: ${result.unitsLost}</span>
        </div>

        <div class="swl-scroll-footer-actions">
          <button class="swl-scroll-splat-btn" id="btn-result-continue">
            <span class="splat-mark"></span>
            <span>${
              result.mode === 'endless_deads'
                ? lang === 'zh-TW'
                  ? '備戰下一夜'
                  : 'Prepare Next Night'
                : t(UI_TEXT.continue, lang)
            }</span>
          </button>
          ${
            result.mode === 'endless_deads'
              ? ''
              : `<button class="swl-scroll-secondary-link" id="btn-result-retry">
            ↺ ${t(UI_TEXT.restart, lang)}
          </button>`
          }
        </div>
      </div>
    </div>
  `;
}

export function renderPauseModalHTML(save: GlobalSaveData, endlessSkip?: EndlessSkipEvaluation | null): string {
  const lang = save.language;
  const sfxOn = save.sfxVolume > 0.01;
  const musicOn = save.musicVolume > 0.01;
  return `
    <div class="modal-backdrop" id="pause-backdrop">
      <div class="swl-wood-modal swl-pause-plank">
        <div class="swl-pause-banner-head">${t(UI_TEXT.paused, lang)}</div>

        <div class="swl-pause-quick-row">
          <button class="swl-quick-pill ${sfxOn ? 'on' : ''}" id="btn-pause-sfx">
            <span>${svgIcon(sfxOn ? 'soundOn' : 'soundOff', 18)}</span>
            <span>${lang === 'zh-TW' ? '音效' : 'SFX'}</span>
          </button>
          <button class="swl-quick-pill ${musicOn ? 'on' : ''}" id="btn-pause-music">
            <span>${svgIcon(musicOn ? 'musicOn' : 'musicOff', 18)}</span>
            <span>${lang === 'zh-TW' ? '音樂' : 'BGM'}</span>
          </button>
          <button class="swl-quick-pill ${save.bloodEnabled ? 'on' : ''}" id="btn-pause-blood">
            <span>${svgIcon('blood', 18)}</span>
            <span>${lang === 'zh-TW' ? '血跡' : 'Blood'}</span>
          </button>
          ${typeof document !== 'undefined' && document.fullscreenEnabled ? `
          <button class="swl-quick-pill ${document.fullscreenElement ? 'on' : ''}" id="btn-pause-fullscreen">
            <span>${svgIcon('fullscreen', 18)}</span>
            <span>${lang === 'zh-TW' ? '全螢幕' : 'Full'}</span>
          </button>` : ''}
        </div>

        <div class="swl-pause-btn-col">
          <button class="swl-btn-green" id="btn-pause-resume">▶ ${t(UI_TEXT.resume, lang)}</button>
          ${endlessSkip ? (() => {
            const pct = endlessSkip.requiredPower > 0
              ? Math.min(999, Math.round((endlessSkip.playerPower / endlessSkip.requiredPower) * 100))
              : 100;
            const barPct = Math.min(100, pct);
            const statusMsg = endlessSkip.reasonKey === 'ready'
              ? t(UI_TEXT.skipTonightReady, lang)
              : endlessSkip.reasonKey === 'no_army'
              ? t(UI_TEXT.skipTonightNoArmy, lang).replace('{n}', String(endlessSkip.minCombatUnits))
              : t(UI_TEXT.skipTonightLowPower, lang);
            return `
          <div class="swl-skip-night-box ${endlessSkip.canSkip ? 'is-ready' : 'is-locked'}">
            <div class="swl-skip-night-meta">
              <span>${lang === 'zh-TW' ? `第 ${endlessSkip.night} 夜戰力檢測` : `Night ${endlessSkip.night} Power Check`}</span>
              <strong>${endlessSkip.playerPower} / ${endlessSkip.requiredPower} (${pct}%)</strong>
            </div>
            <div class="swl-skip-night-bar"><div class="swl-skip-night-fill" style="width:${barPct}%"></div></div>
            <button class="${endlessSkip.canSkip ? 'swl-btn-gold' : 'swl-btn-wood'} swl-skip-night-btn" id="btn-skip-endless-night" ${endlessSkip.canSkip ? '' : 'disabled'}>
              ⏭ ${t(UI_TEXT.skipTonight, lang)}
            </button>
            <div class="swl-skip-night-hint">${statusMsg}</div>
            <button class="swl-btn-red swl-release-all-btn" id="btn-release-all-endless-enemies" style="width:100%;">
              💀 ${t(UI_TEXT.releaseAllEnemies, lang)}
            </button>
          </div>`;
          })() : ''}
          <button class="swl-btn-blue" id="btn-pause-settings">${svgIcon('gear', 15)} ${t(UI_TEXT.settings, lang)}</button>
          <button class="swl-btn-wood" id="btn-pause-restart">↺ ${t(UI_TEXT.restart, lang)}</button>
          <button class="swl-btn-red" id="btn-pause-exit">${svgIcon('flag', 15)} ${t(UI_TEXT.surrender, lang)}</button>
        </div>
      </div>
    </div>
  `;
}
