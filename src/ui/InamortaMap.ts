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
// Official map geography: Order (far east ~85,44), Archidons (NE 68.7,25.5), Ambush (63.5,36),
// Swordwrath (61.5,44.5), Speartons (60,62), Swordwrath Counter (55,39.5), Magikill (48.3,49.4),
// Pertland (57.9,77.1), Westwind (28.8,52.3), No Man's Land (35.2,33.5), Ambush North (39.5,25.5),
// Ice Hills (44.3,17.5), Last Stand / Desert-Volcanic (22.5,18.5).
const MAP_COORDS: Record<string, { x: number; y: number }> = {
  stage_1: { x: 68.7, y: 25.5 }, // Archidons
  stage_2: { x: 63.5, y: 36.0 }, // Ambush between Archidons & Swordwrath
  stage_3: { x: 61.5, y: 44.5 }, // Swordwrath
  stage_4: { x: 60.0, y: 62.0 }, // Speartons
  stage_5: { x: 55.0, y: 39.5 }, // Swordwrath Counter — river crossing
  stage_6: { x: 48.3, y: 49.4 }, // Magikill
  stage_7: { x: 57.9, y: 77.1 }, // Pertland
  stage_8: { x: 28.8, y: 52.3 }, // Westwind
  stage_9: { x: 35.2, y: 33.5 }, // No Man's Land
  stage_10: { x: 39.5, y: 25.5 }, // Ambush North border
  stage_11: { x: 44.3, y: 17.5 }, // Ice Hills
  stage_12: { x: 22.5, y: 18.5 }, // Last Stand / Desert-Volcanic
  // 6 Bonus territories (cleanly spaced off main campaign markers)
  bonus_1: { x: 41.0, y: 78.0 }, // Rebel Mage Camp
  bonus_2: { x: 18.0, y: 62.5 }, // Savage Tribes
  bonus_3: { x: 55.0, y: 13.0 }, // Glacial Uprising
  bonus_4: { x: 75.5, y: 58.0 }, // Woodland Gold Rush
  bonus_5: { x: 15.5, y: 34.0 }, // Flame Feeders
  bonus_6: { x: 48.5, y: 30.5 }, // Deal with the Dead
};

export function renderInamortaMapHTML(
  slot: CampaignSaveSlot,
  lang: Language,
  showBonus: boolean
): string {
  const stages = showBonus ? [...CAMPAIGN_STAGES, ...BONUS_STAGES] : CAMPAIGN_STAGES;

  // Determine active frontier stage (first uncompleted unlocked main stage)
  const frontierStage = CAMPAIGN_STAGES.find(
    (st) => !slot.completedStages.includes(st.id) && isStageUnlocked(st, slot)
  );
  const allMainConquered = !frontierStage;

  // Match bouncing target Crown icon to the active Campaign slot's difficulty!
  const targetCrownImg =
    slot.difficulty === 'insane'
      ? ASSETS.ui.crownInsane
      : slot.difficulty === 'hard'
      ? ASSETS.ui.crownHard
      : ASSETS.ui.crownNormal;

  // Find the last conquered main territory (or Order Homeland if none conquered yet)
  const orderPt = { x: 84.5, y: 44.0 };
  let lastConqueredPt = orderPt;
  for (let i = CAMPAIGN_STAGES.length - 1; i >= 0; i--) {
    const st = CAMPAIGN_STAGES[i];
    if (slot.completedStages.includes(st.id)) {
      lastConqueredPt = MAP_COORDS[st.id] || { x: st.mapX, y: st.mapY };
      break;
    }
  }

  // Official black-dot marching trail from LAST CONQUERED TERRITORY -> active frontier target!
  let trailDots = '';
  if (frontierStage) {
    const targetPt = MAP_COORDS[frontierStage.id] || { x: frontierStage.mapX, y: frontierStage.mapY };
    const dist = Math.hypot(targetPt.x - lastConqueredPt.x, targetPt.y - lastConqueredPt.y);
    const dotCount = Math.max(3, Math.min(6, Math.round(dist / 4.2)));
    for (let i = 1; i <= dotCount; i++) {
      const f = i / (dotCount + 1);
      const dx = lastConqueredPt.x + (targetPt.x - lastConqueredPt.x) * f;
      const dy = lastConqueredPt.y + (targetPt.y - lastConqueredPt.y) * f;
      trailDots += `<circle cx="${(dx * 10).toFixed(1)}" cy="${(dy * 6.2).toFixed(1)}" r="5.5" fill="#141414" stroke="#f5e6c8" stroke-width="2" />`;
    }
  }

  // Conquered campaign path lines from Order Homeland -> stage_1 -> ... -> last conquered
  let roadPaths = '';
  const firstPt = MAP_COORDS[CAMPAIGN_STAGES[0].id];
  if (slot.completedStages.includes(CAMPAIGN_STAGES[0].id) && firstPt) {
    roadPaths += `<line x1="${orderPt.x * 10}" y1="${orderPt.y * 6.2}" x2="${firstPt.x * 10}" y2="${firstPt.y * 6.2}" stroke="#167a26" stroke-width="3.2" stroke-dasharray="7 6" opacity="0.72" />`;
  }
  for (let i = 0; i < CAMPAIGN_STAGES.length - 1; i++) {
    const a = CAMPAIGN_STAGES[i];
    const b = CAMPAIGN_STAGES[i + 1];
    const pa = MAP_COORDS[a.id];
    const pb = MAP_COORDS[b.id];
    const conquered = slot.completedStages.includes(a.id) && slot.completedStages.includes(b.id);
    if (!conquered || !pa || !pb) continue;
    roadPaths += `<line x1="${pa.x * 10}" y1="${pa.y * 6.2}" x2="${pb.x * 10}" y2="${pb.y * 6.2}" stroke="#167a26" stroke-width="3.2" stroke-dasharray="7 6" opacity="0.72" />`;
  }

  const nodesHTML = stages
    .map((st) => {
      const pos = MAP_COORDS[st.id] || { x: st.mapX, y: st.mapY };
      const done = slot.completedStages.includes(st.id);
      const unlocked = isStageUnlocked(st, slot);
      const isFrontier = !allMainConquered && st.id === frontierStage?.id && !done;
      const cls = done ? 'completed' : isFrontier ? 'frontier' : !unlocked ? 'locked' : st.isBonus ? 'bonus' : 'available';
      const labelNum = st.isBonus ? `B${st.index - 100}` : `${st.index}`;
      return `
        <button class="map-node ${cls}" style="left:${pos.x}%; top:${pos.y}%;" data-stage-id="${st.id}" type="button" title="${t(st.name, lang)}">
          ${
            isFrontier
              ? `<div class="map-crown-marker">
                   <img src="${targetCrownImg}" alt="Target" class="map-crown-img" />
                   <div class="map-crown-arrow">▼</div>
                 </div>`
              : ''
          }
          ${
            done
              ? `<div class="map-flag-pin" aria-label="${t(UI_TEXT.completed, lang)}">
                   <img src="${ASSETS.ui.mapFlagOrder}" alt="Order Flag" class="map-conquered-flag" draggable="false" />
                 </div>`
              : `<div class="map-pin ${cls}">${unlocked ? labelNum : '🔒'}</div>`
          }
          <div class="map-label">${t(st.name, lang)}</div>
        </button>
      `;
    })
    .join('');

  // Official Order Homeland Red Crown Banner (planted on Order capital!)
  const orderBannerHTML = `
    <div class="map-order-banner" style="left:85.5%; top:43.5%;" title="Order Homeland">
      <img src="${ASSETS.ui.mapFlagOrder}" alt="Order Homeland" class="map-order-flag-img" draggable="false" />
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
  const firstClearBadge = stage.firstClearReward
    ? `<div class="scroll-unlock-banner first-clear">
         ${lang === 'zh-TW' ? '首通限定獎勵：' : 'First-Clear Reward: '}<strong>${lang === 'zh-TW' ? stage.firstClearReward.labelZh : stage.firstClearReward.labelEn}</strong>
       </div>`
    : '';
  const bannedBanner =
    stage.banPlayerUnits && stage.banPlayerUnits.length > 0
      ? `<div class="scroll-ban-banner">
           ${
             lang === 'zh-TW'
               ? `本關禁用兵種：${stage.banPlayerUnits.map((u) => t(UNIT_STATS[u].name, lang)).join('、')}`
               : `Restricted Units: ${stage.banPlayerUnits.map((u) => t(UNIT_STATS[u].name, lang)).join(', ')}`
           }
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
        ${firstClearBadge}
        ${bannedBanner}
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
