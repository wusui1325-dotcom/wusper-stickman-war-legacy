import { BattleUnit, SkinId } from '../../types/game';
import { UnitPoseState } from './poseRig';

export interface IKJoint {
  x: number;
  y: number;
  ex: number;
  ey: number;
}

// Calibrated per-sword sprite alignment (verified directly against official PNG cutouts!)
// naturalAngle: clockwise rad from straight-up (0 = vertical up, +PI/4 = +45° up-right)
export interface SwordSpriteMeta {
  naturalAngle: number;
  pivotX: number; // normalized hilt grip X (0..1)
  pivotY: number; // normalized hilt grip Y (0..1)
  heightBase: number;
}

export interface WeaponsAndArmsArgs {
  u: BattleUnit;
  rig: UnitPoseState;
  visualSkin: SkinId;
  sx: number;
  sy: number;
  headX: number;
  headY: number;
  swingAngle: number;
  walkCycle: number;
  bodyColor: string;
  gearColor: string;
  accentColor: string;
  isGoldUnit: boolean;
  isGiantClass: boolean;
  isSpeartonClass: boolean;
  isMinerActivelyMining: boolean;
  mineCycle: number;
  depositP: number;
  isHeadbutt: boolean;
  hbP: number;
  spearThrowActive: boolean;
  spearThrowP: number;
  flingP: number;
  isSummoning: boolean;
  summonP: number;
  ucSaluteP: number;
  time: number;
  armW: number;
  upperArm: number;
  foreArm: number;
  hipX?: number;
  hipY?: number;
  bloodEnabled?: boolean;
  isAlly?: boolean;
  landingP?: number;
  crawlDropP?: number;
  roarP?: number;
  layerPass?: 'all' | 'back' | 'front';
  backBodyColor?: string;
}
