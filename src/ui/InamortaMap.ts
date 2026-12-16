import { CampaignSaveSlot, Language, StageConfig } from '../types/game';
import { BONUS_STAGES, CAMPAIGN_STAGES } from '../data/stages';
import { t, UI_TEXT } from '../data/i18n';
import { UNIT_STATS } from '../data/units';

export function isStageUnlocked(stage: StageConfig, slot: CampaignSaveSlot): boolean {
  if (!stage.isBonus) {
    if (!stage.requiredStageId) return true;
    return slot.completedStages.includes(stage.requiredStageId);
  }
  const doneCount = slot.completedStages.filter((id) => id.startsWith('stage_')).length;
  const bonusIdx = stage.index - 100; // 1..6
  return doneCount >= Math.max(2, bonusIdx * 2 - 1);
}

// Clean untangled coordinates for the 12 main stages + 6 bonus stages on Inamorta parchment map
const MAP_COORDS: Record<string, { x: number; y: number }> = {
  stage_1: { x: 22, y: 44 },
  stage_2: { x: 30, y: 58 },
  stage_3: { x: 39, y: 73 },
  stage_4: { x: 52, y: 69 },
  stage_5: { x: 54, y: 51 },
  stage_6: { x: 48, y: 36 },
  stage_7: { x: 35, y: 27 },
  stage_8: { x: 46, y: 19 },
  stage_9: { x: 64, y: 34 },
  stage_10: { x: 75, y: 45 },
  stage_11: { x: 79, y: 21 },
  stage_12: { x: 86, y: 66 },
  bonus_1: { x: 61, y: 15 },
  bonus_2: { x: 24, y: 77 },
  bonus_3: { x: 34, y: 12 },
  bonus_4: { x: 66, y: 79 },
  bonus_5: { x: 88, y: 44 },
  bonus_6: { x: 20, y: 24 },
};

export function renderInamortaMapHTML(
  slot: CampaignSaveSlot,
  lang: Language,
  showBonus: boolean
): string {
  const stages = showBonus ? [...CAMPAIGN_STAGES, ...BONUS_STAGES] : CAMPAIGN_STAGES;

  // Build smooth curved SVG roads connecting main stages in progression order!
  let roadPaths = '';
  const firstPos = MAP_COORDS.stage_1;
  roadPaths += `<path d="M 118,285 Q 165,260 ${firstPos.x * 10},${firstPos.y * 5.75}" fill="none" stroke="#8f2518" stroke-width="3.2" opacity="0.85" />`;

  for (let i = 0; i < CAMPAIGN_STAGES.length - 1; i++) {
    const a = CAMPAIGN_STAGES[i];
    const b = CAMPAIGN_STAGES[i + 1];
    const pa = MAP_COORDS[a.id] || { x: a.mapX, y: a.mapY };
    const pb = MAP_COORDS[b.id] || { x: b.mapX, y: b.mapY };
    const conquered = slot.completedStages.includes(a.id);
    const x1 = pa.x * 10;
    const y1 = pa.y * 5.75;
    const x2 = pb.x * 10;
    const y2 = pb.y * 5.75;
    const mx = (x1 + x2) / 2 + (i % 2 === 0 ? 10 : -10);
    const my = (y1 + y2) / 2 + (i % 2 === 0 ? -12 : 12);
    roadPaths += `<path d="M ${x1},${y1} Q ${mx},${my} ${x2},${y2}" fill="none" stroke="${
      conquered ? '#8f2518' : '#735838'
    }" stroke-width="${conquered ? 3.2 : 2.2}" stroke-dasharray="${conquered ? '' : '7 5'}" opacity="0.85" />`;
  }

  const nodesHTML = stages
    .map((st) => {
      const pos = MAP_COORDS[st.id] || { x: st.mapX, y: st.mapY };
      const done = slot.completedStages.includes(st.id);
      const unlocked = isStageUnlocked(st, slot);
      const cls = done ? 'completed' : !unlocked ? 'locked' : st.isBonus ? 'bonus' : 'available';
      const labelNum = st.isBonus ? `B${st.index - 100}` : `${st.index}`;
      return `
        <div class="map-node" style="left:${pos.x}%; top:${pos.y}%;" data-stage-id="${st.id}">
          <div class="map-pin ${cls}">${done ? '★' : unlocked ? labelNum : '🔒'}</div>
          <div class="map-label">${t(st.name, lang)}</div>
        </div>
      `;
    })
    .join('');

  return `
    <div class="map-container">
      <div class="map-board">
        <svg class="map-svg" viewBox="0 0 1000 575" preserveAspectRatio="none">
          <!-- Sea parchment tint & subtle wave lines -->
          <rect width="1000" height="575" fill="#92a8a1" opacity="0.34" />
          <g stroke="#5e756e" stroke-width="1.3" opacity="0.3" fill="none">
            <path d="M 18,92 q 16,-7 32,0 t 32,0" />
            <path d="M 885,78 q 16,-7 32,0 t 32,0" />
            <path d="M 28,530 q 16,-7 32,0 t 32,0" />
            <path d="M 865,538 q 16,-7 32,0 t 32,0" />
          </g>
          <!-- Inamorta Continent Coastline -->
          <path d="M 78,165 C 122,68 295,38 465,52 C 625,38 835,54 915,152 C 954,242 948,425 890,498 C 765,548 555,532 392,512 C 232,526 105,468 74,362 C 56,282 56,216 78,165 Z"
                fill="#e2ca95" stroke="#634221" stroke-width="5" />
          <path d="M 86,170 C 128,78 298,48 465,62 C 620,48 826,64 904,158 C 942,244 936,418 880,488 C 760,536 555,520 392,502 C 238,514 114,458 84,358 C 68,282 68,218 86,170 Z"
                fill="none" stroke="#9e7a48" stroke-width="1.6" stroke-dasharray="4 4" opacity="0.5" />
          <!-- Biomes: Ice Hills North, Desert South-East, Dark Barrens East -->
          <path d="M 465,58 C 615,45 818,58 892,145 C 830,210 682,226 560,185 C 485,155 448,104 465,58 Z" fill="#c7e2f2" opacity="0.54" />
          <path d="M 555,335 C 712,318 885,358 895,482 C 770,535 588,520 512,468 Z" fill="#d99f52" opacity="0.44" />
          <path d="M 588,215 C 722,200 882,224 916,348 C 792,366 655,342 588,288 Z" fill="#6b615d" opacity="0.3" />
          <!-- Illustrated Parchment Mountain Ridges -->
          <g fill="none" stroke="#6e502d" stroke-width="2" opacity="0.45">
            <path d="M 650,115 l 16,-24 l 16,24 M 674,115 l 18,-28 l 18,28 M 700,115 l 15,-22 l 15,22" />
            <path d="M 695,275 l 18,-26 l 18,26 M 722,275 l 20,-30 l 20,30" />
            <path d="M 270,390 l 14,-20 l 14,20 M 292,390 l 16,-22 l 16,22" />
          </g>
          <!-- Order Home Citadel Emblem (generously sized!) -->
          <g transform="translate(115, 285)">
            <circle r="33" fill="#1e40af" stroke="#fde047" stroke-width="3.5" />
            <circle r="27" fill="none" stroke="rgba(255,255,255,0.35)" stroke-width="1.2" />
            <text y="5" text-anchor="middle" fill="#fff9db" font-size="13" font-weight="900" font-family="Cinzel" letter-spacing="1.2">ORDER</text>
          </g>
          <!-- Decorative Compass Rose (tucked cleanly bottom-left) -->
          <g transform="translate(88, 505)" opacity="0.58">
            <circle r="28" fill="none" stroke="#5c3e1e" stroke-width="2" />
            <path d="M0,-32 L6,-6 L32,0 L6,6 L0,32 L-6,6 L-32,0 L-6,-6 Z" fill="#5c3e1e" />
            <text y="-36" text-anchor="middle" fill="#4a2f13" font-size="11" font-weight="900">N</text>
          </g>
          <!-- Roads -->
          ${roadPaths}
          <!-- Map Title Watermark -->
          <text x="500" y="556" text-anchor="middle" fill="#593a1a" opacity="0.7" font-family="Cinzel" font-size="22" font-weight="900" letter-spacing="9">INAMORTA</text>
        </svg>
        ${nodesHTML}
      </div>
    </div>
  `;
}

export function renderStageScrollModalHTML(
  stage: StageConfig,
  slot: CampaignSaveSlot,
  lang: Language
): string {
  const completed = slot.completedStages.includes(stage.id);
  const unlocked = isStageUnlocked(stage, slot);
  const unlockBadge = stage.unlocksUnit
    ? `<div style="margin-bottom:12px; padding:8px 12px; background:rgba(212,158,36,0.22); border:1.5px solid #9c6f18; border-radius:6px; font-weight:800; color:#5e3906;">
         ✨ ${lang === 'zh-TW' ? '過關解鎖新兵種：' : 'Victory Unlocks Unit: '}${t(UNIT_STATS[stage.unlocksUnit].name, lang)}
       </div>`
    : '';

  return `
    <div class="modal-backdrop" id="stage-scroll-backdrop">
      <div class="parchment-panel scroll-modal">
        <h2>${t(stage.scrollTitle, lang)}</h2>
        <div style="font-size:14px; font-weight:800; color:#754b20; margin-bottom:10px;">
          ⚔️ ${t(stage.nationName, lang)} ${completed ? `· ★ ${t(UI_TEXT.completed, lang)}` : ''}
        </div>
        <p>${t(stage.scrollBody, lang)}</p>
        <div class="scroll-objective">🎯 ${t(stage.objectiveText, lang)}</div>
        ${unlockBadge}
        <div style="display:flex; gap:14px; font-weight:800; font-size:15px; color:#4f3314; margin-bottom:18px;">
          <span>💎 +${stage.rewardGems}</span>
          <span>⭐ +${stage.rewardPoints} ${t(UI_TEXT.upgradePoints, lang)}</span>
        </div>
        <div style="display:flex; justify-content:space-between; gap:12px;">
          <button class="sw-btn" id="btn-close-scroll">${t(UI_TEXT.back, lang)}</button>
          ${
            unlocked
              ? `<button class="sw-btn sw-btn-crimson" id="btn-start-stage" data-stage-id="${stage.id}">⚔️ ${t(UI_TEXT.attackBtn, lang)}</button>`
              : `<button class="sw-btn" disabled>🔒 ${t(UI_TEXT.locked, lang)}</button>`
          }
        </div>
      </div>
    </div>
  `;
}
