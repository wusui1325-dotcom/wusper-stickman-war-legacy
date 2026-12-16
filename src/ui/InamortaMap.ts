import { CampaignSaveSlot, Language, StageConfig } from '../types/game';
import { BONUS_STAGES, CAMPAIGN_STAGES } from '../data/stages';
import { t, UI_TEXT } from '../data/i18n';
import { UNIT_STATS } from '../data/units';
import { ASSETS } from '../assets/AssetLoader';

export function isStageUnlocked(stage: StageConfig, slot: CampaignSaveSlot): boolean {
  if (!stage.isBonus) {
    if (!stage.requiredStageId) return true;
    return slot.completedStages.includes(stage.requiredStageId);
  }
  const doneCount = slot.completedStages.filter((id) => id.startsWith('stage_')).length;
  const bonusIdx = stage.index - 100;
  return doneCount >= Math.max(2, bonusIdx * 2 - 1);
}

// 1:1 Coordinates mapped directly onto official SWL Inamorta Map.svg territories!
// Official map geography: Order (far east ~85,45), Archidons (NE ~67,25), Swordwrath (mid-east ~63,43),
// Speartons (SE ~61,62), Pertland (S ~58,79), Magikill (center ~48,50), No Man's (NC ~35,35),
// Ice Hills (N ~44,18), Westwind (W ~28,54), Desert (NW ~22,20).
const MAP_COORDS: Record<string, { x: number; y: number }> = {
  stage_1: { x: 75, y: 39 }, // Borderland -> Archidons border
  stage_2: { x: 67, y: 24 }, // Archidons
  stage_3: { x: 63, y: 46 }, // Swordwrath
  stage_4: { x: 60, y: 63 }, // Speartons
  stage_5: { x: 52, y: 54 }, // Ambush near river
  stage_6: { x: 58, y: 80 }, // Pertland
  stage_7: { x: 29, y: 56 }, // Westwind
  stage_8: { x: 44, y: 19 }, // Ice Hills
  stage_9: { x: 45, y: 67 }, // Magikill
  stage_10: { x: 35, y: 36 }, // No Man's Land
  stage_11: { x: 22, y: 21 }, // Desert
  stage_12: { x: 14, y: 40 }, // Last Stand Citadel!
  // 6 Bonus territories
  bonus_1: { x: 41, y: 81 }, // Rebel Mage Camp
  bonus_2: { x: 18, y: 61 }, // Savage Tribes
  bonus_3: { x: 39, y: 10 }, // Glacial Uprising
  bonus_4: { x: 28, y: 12 }, // Gold Rush Desert
  bonus_5: { x: 75, y: 58 }, // Borderland Flame Feeders
  bonus_6: { x: 50, y: 33 }, // Deal with the Dead
};

export function renderInamortaMapHTML(
  slot: CampaignSaveSlot,
  lang: Language,
  showBonus: boolean
): string {
  const stages = showBonus ? [...CAMPAIGN_STAGES, ...BONUS_STAGES] : CAMPAIGN_STAGES;

  // Determine active frontier stage (first uncompleted unlocked main stage)
  const frontierStage =
    CAMPAIGN_STAGES.find((st) => !slot.completedStages.includes(st.id) && isStageUnlocked(st, slot)) ||
    CAMPAIGN_STAGES[CAMPAIGN_STAGES.length - 1];

  // Official black-dot marching trail from Order (85,45) -> active frontier!
  let trailDots = '';
  const orderPt = { x: 84, y: 44 };
  const targetPt = MAP_COORDS[frontierStage.id] || { x: 67, y: 24 };
  for (let i = 1; i <= 4; i++) {
    const f = i / 5;
    const dx = orderPt.x + (targetPt.x - orderPt.x) * f;
    const dy = orderPt.y + (targetPt.y - orderPt.y) * f;
    trailDots += `<circle cx="${dx * 10}" cy="${dy * 6.2}" r="6" fill="#141414" stroke="#f5e6c8" stroke-width="2" />`;
  }

  // Conquered path lines between main stages
  let roadPaths = '';
  for (let i = 0; i < CAMPAIGN_STAGES.length - 1; i++) {
    const a = CAMPAIGN_STAGES[i];
    const b = CAMPAIGN_STAGES[i + 1];
    const pa = MAP_COORDS[a.id];
    const pb = MAP_COORDS[b.id];
    const conquered = slot.completedStages.includes(a.id);
    if (!conquered) continue;
    roadPaths += `<line x1="${pa.x * 10}" y1="${pa.y * 6.2}" x2="${pb.x * 10}" y2="${pb.y * 6.2}" stroke="#167a26" stroke-width="3.5" stroke-dasharray="7 6" opacity="0.72" />`;
  }

  const nodesHTML = stages
    .map((st) => {
      const pos = MAP_COORDS[st.id] || { x: st.mapX, y: st.mapY };
      const done = slot.completedStages.includes(st.id);
      const unlocked = isStageUnlocked(st, slot);
      const isFrontier = st.id === frontierStage.id && !done;
      const cls = done ? 'completed' : isFrontier ? 'frontier' : !unlocked ? 'locked' : st.isBonus ? 'bonus' : 'available';
      const labelNum = st.isBonus ? `B${st.index - 100}` : `${st.index}`;
      return `
        <button class="map-node ${cls}" style="left:${pos.x}%; top:${pos.y}%;" data-stage-id="${st.id}" type="button">
          ${
            isFrontier
              ? `<div class="map-crown-marker">
                   <img src="${ASSETS.ui.crownHard}" alt="Target" class="map-crown-img" />
                   <div class="map-crown-arrow">▼</div>
                 </div>`
              : ''
          }
          <div class="map-pin ${cls}">${done ? '✓' : unlocked ? labelNum : '🔒'}</div>
          <div class="map-label">${t(st.name, lang)}</div>
        </button>
      `;
    })
    .join('');

  // Order Homeland Red Crown Banner (exact campaign.png homeland flag!)
  const orderBannerHTML = `
    <div class="map-order-banner" style="left:85.5%; top:43.5%;" title="Order Homeland">
      <svg viewBox="0 0 46 62" width="38" height="52">
        <rect x="20" y="3" width="6" height="54" rx="2" fill="#8b6b3e" stroke="#180d04" stroke-width="2.2"/>
        <rect x="4" y="10" width="38" height="5" rx="2" fill="#8b6b3e" stroke="#180d04" stroke-width="2"/>
        <path d="M9 14h28v29l-7-5-7 5-7-5-7 5V14z" fill="#e61c10" stroke="#180d04" stroke-width="2.4"/>
        <path d="M14 29l2.5-8 4 4.5 2.5-5.5 2.5 5.5 4-4.5 2.5 8H14z" fill="#ffd81c" stroke="#180d04" stroke-width="1.6"/>
      </svg>
    </div>
  `;

  return `
    <div class="map-container">
      <div class="map-wood-frame">
        <div class="map-board">
          <!-- OFFICIAL HD VECTOR INAMORTA MAP! -->
          <img src="${ASSETS.ui.inamortaMapSvg}" onerror="this.src='${ASSETS.ui.inamortaMapWebp}'" alt="Inamorta Map" class="map-official-img" draggable="false" />
          <svg class="map-overlay-svg" viewBox="0 0 1000 620" preserveAspectRatio="none">
            ${roadPaths}
            ${trailDots}
          </svg>
          ${orderBannerHTML}
          ${nodesHTML}
        </div>
      </div>
    </div>
  `;
}

// 1:1 Official Rolled Parchment Mission Briefing Scroll (exact match to Stage1Scroll.png!)
export function renderStageScrollModalHTML(
  stage: StageConfig,
  slot: CampaignSaveSlot,
  lang: Language
): string {
  const completed = slot.completedStages.includes(stage.id);
  const unlocked = isStageUnlocked(stage, slot);
  const unlockBadge = stage.unlocksUnit
    ? `<div class="scroll-unlock-banner">
         ${lang === 'zh-TW' ? '過關解鎖新兵種：' : 'You will unlock a new unit: '}<strong>${t(UNIT_STATS[stage.unlocksUnit].name, lang)}</strong>
       </div>`
    : '';

  return `
    <div class="modal-backdrop" id="stage-scroll-backdrop">
      <div class="swl-scroll-modal">
        <h2>${t(stage.scrollTitle, lang)}</h2>
        <div class="scroll-nation-sub">
          ${t(stage.nationName, lang)} ${completed ? `· ★ ${t(UI_TEXT.completed, lang)}` : ''}
        </div>
        <p>${t(stage.scrollBody, lang)}</p>
        <div class="scroll-objective">
          <strong>${lang === 'zh-TW' ? '勝利條件：' : 'To win:'}</strong><br/>
          • ${t(stage.objectiveText, lang)}
        </div>
        ${unlockBadge}
        <div class="scroll-rewards-row">
          <span class="scroll-reward-chip"><img src="${ASSETS.ui.gemIcon}" class="mini-gem-ico" /> +${stage.rewardGems}</span>
          <span class="scroll-reward-chip"><img src="${ASSETS.ui.upgradePoint}" class="mini-gem-ico" /> +${stage.rewardPoints} ${t(UI_TEXT.upgradePoints, lang)}</span>
        </div>
        <div class="scroll-actions-row">
          <button class="swl-btn-wood" id="btn-close-scroll">${t(UI_TEXT.back, lang)}</button>
          ${
            unlocked
              ? `<button class="swl-scroll-splat-btn" id="btn-start-stage" data-stage-id="${stage.id}">
                   <svg class="scroll-blood-splat" viewBox="0 0 64 64" width="42" height="42">
                     <path d="M32 6l4 15 11-11-6 15 17-3-14 9 13 9-16-2 6 16-12-11-5 15-4-15-13 10 6-15-16 1 13-9-14-10 17 3-6-15 11 11z" fill="#b80d06"/>
                     <circle cx="52" cy="14" r="3" fill="#b80d06"/><circle cx="11" cy="48" r="2.5" fill="#b80d06"/>
                   </svg>
                   <span>${t(UI_TEXT.attackBtn, lang)}</span>
                 </button>`
              : `<button class="swl-btn-wood" disabled>🔒 ${t(UI_TEXT.locked, lang)}</button>`
          }
        </div>
      </div>
    </div>
  `;
}
