export type IconName =
  | 'swords'
  | 'globe'
  | 'gamepad'
  | 'castle'
  | 'copy'
  | 'shield'
  | 'flame'
  | 'crown'
  | 'skull'
  | 'moon'
  | 'scroll'
  | 'trophy'
  | 'gear'
  | 'gold'
  | 'pop'
  | 'target'
  | 'pickaxe'
  | 'flag'
  | 'soundOn'
  | 'soundOff'
  | 'musicOn'
  | 'musicOff'
  | 'blood'
  | 'warn'
  | 'grass'
  | 'desert'
  | 'volcano'
  | 'ice'
  | 'shadow'
  | 'signalGood'
  | 'signalFair'
  | 'signalPoor'
  | 'bolt'
  | 'radar'
  | 'user'
  | 'clock'
  | 'chevronRight'
  | 'chevronLeft'
  | 'close'
  | 'rotate'
  | 'fullscreen';

const PATHS: Record<IconName, string> = {
  swords: `<path d="M5 19L19 5M14 4h6v6M4 14l6 6M19 19L5 5M10 4H4v6M20 14l-6 6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
  globe: `<circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2" fill="none"/><path d="M3 12h18M12 3a13 13 0 0 1 0 18M12 3a13 13 0 0 0 0 18" stroke="currentColor" stroke-width="1.8" fill="none"/>`,
  gamepad: `<rect x="2.5" y="7" width="19" height="10" rx="4.5" stroke="currentColor" stroke-width="2" fill="none"/><path d="M7.5 10v4M5.5 12h4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="15.5" cy="11" r="1.1" fill="currentColor"/><circle cx="18" cy="13" r="1.1" fill="currentColor"/>`,
  castle: `<path d="M4 20V7h3v3h3V7h4v3h3V7h3v13H4zM10 20v-5a2 2 0 0 1 4 0v5" stroke="currentColor" stroke-width="2" stroke-linejoin="round" fill="none"/>`,
  copy: `<rect x="9" y="9" width="11" height="11" rx="2" stroke="currentColor" stroke-width="2" fill="none"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" stroke="currentColor" stroke-width="2" fill="none"/>`,
  shield: `<path d="M12 3l8 3v6c0 5-3.4 8.2-8 9.5C7.4 20.2 4 17 4 12V6l8-3z" stroke="currentColor" stroke-width="2" stroke-linejoin="round" fill="none"/>`,
  flame: `<path d="M12 2.5c2 3 5.5 5.3 5.5 10.2A5.5 5.5 0 0 1 6.5 12.7c0-2.1 1-4.1 2.4-5.4.1 1.7 1 2.7 2.2 2.7-.5-2.2-.3-5.1.9-7.5z" stroke="currentColor" stroke-width="2" stroke-linejoin="round" fill="none"/>`,
  crown: `<path d="M3 18h18l-1.5-10-4.5 4-3-6-3 6-4.5-4L3 18z" stroke="currentColor" stroke-width="2" stroke-linejoin="round" fill="none"/>`,
  skull: `<path d="M6 12a6 6 0 1 1 12 0c0 2.1-1 3.7-2.2 4.7V19H8.2v-2.3C7 15.7 6 14.1 6 12z" stroke="currentColor" stroke-width="2" fill="none"/><circle cx="9.8" cy="11.5" r="1.2" fill="currentColor"/><circle cx="14.2" cy="11.5" r="1.2" fill="currentColor"/><path d="M10.5 19v-2M13.5 19v-2" stroke="currentColor" stroke-width="1.8"/>`,
  moon: `<path d="M19.5 14.5A7.5 7.5 0 1 1 9.5 4.5a6 6 0 0 0 10 10z" stroke="currentColor" stroke-width="2" stroke-linejoin="round" fill="none"/>`,
  scroll: `<path d="M6 4h11a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM8 9h7M8 13h7M8 17h4" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/>`,
  trophy: `<path d="M7 4h10v5a5 5 0 0 1-10 0V4zM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3M12 14v5M8 19h8" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
  gear: `<circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="2" fill="none"/><path d="M12 2.5v2.3M12 19.2v2.3M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.5 12h2.3M19.2 12h2.3M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`,
  gold: `<polygon points="12,3 20,9 17,19 7,19 4,9" stroke="currentColor" stroke-width="2" fill="none"/><path d="M8 12l4-4 4 4" stroke="currentColor" stroke-width="1.8" fill="none"/>`,
  pop: `<circle cx="9" cy="8" r="3" stroke="currentColor" stroke-width="2" fill="none"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0" stroke="currentColor" stroke-width="2" fill="none"/><circle cx="16.5" cy="9" r="2.2" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M15.5 19a4.5 4.5 0 0 1 5.5-4.3" stroke="currentColor" stroke-width="1.8" fill="none"/>`,
  target: `<circle cx="12" cy="12" r="8" stroke="currentColor" stroke-width="2" fill="none"/><circle cx="12" cy="12" r="4" stroke="currentColor" stroke-width="2" fill="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/>`,
  pickaxe: `<path d="M5 7c4-3 10-3 14 0M12 5v15" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" fill="none"/>`,
  flag: `<path d="M5 3v18M5 4h13l-2.5 4.5L18 13H5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
  soundOn: `<polygon points="4,9 9,9 14,5 14,19 9,15 4,15" stroke="currentColor" stroke-width="2" fill="none"/><path d="M17.5 8.5a5 5 0 0 1 0 7M20 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/>`,
  soundOff: `<polygon points="4,9 9,9 14,5 14,19 9,15 4,15" stroke="currentColor" stroke-width="2" fill="none"/><path d="M17 9l4 6M21 9l-4 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`,
  musicOn: `<path d="M9 18V6l11-2v12" stroke="currentColor" stroke-width="2" fill="none"/><circle cx="6.5" cy="18" r="2.5" stroke="currentColor" stroke-width="2" fill="none"/><circle cx="17.5" cy="16" r="2.5" stroke="currentColor" stroke-width="2" fill="none"/>`,
  musicOff: `<path d="M9 18V6l11-2v8M4 4l16 16" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/><circle cx="6.5" cy="18" r="2.5" stroke="currentColor" stroke-width="2" fill="none"/>`,
  blood: `<path d="M12 3s6 7.2 6 11a6 6 0 1 1-12 0c0-3.8 6-11 6-11z" stroke="currentColor" stroke-width="2" fill="currentColor" fill-opacity="0.35"/>`,
  warn: `<path d="M12 3L2.5 20h19L12 3zM12 10v4.5M12 17.5h.01" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
  grass: `<path d="M4 19h16M7 19c0-5 2-9 5-13 3 4 5 8 5 13M12 19V9" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/>`,
  desert: `<path d="M3 19l5-8 4 5 3-4 6 7H3z" stroke="currentColor" stroke-width="2" stroke-linejoin="round" fill="none"/><circle cx="17.5" cy="6.5" r="2.3" stroke="currentColor" stroke-width="1.8" fill="none"/>`,
  volcano: `<path d="M3 19l6-11h6l6 11H3zM10 8c0-2 1-3.5 2-4.5 1 1 2 2.5 2 4.5" stroke="currentColor" stroke-width="2" stroke-linejoin="round" fill="none"/>`,
  ice: `<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`,
  shadow: `<circle cx="12" cy="12" r="8" stroke="currentColor" stroke-width="2" fill="currentColor" fill-opacity="0.25"/><path d="M12 4a8 8 0 0 1 0 16" fill="currentColor"/>`,
  signalGood: `<rect x="3" y="15" width="3.5" height="6" rx="1" fill="#5bf58c"/><rect x="8.5" y="11" width="3.5" height="10" rx="1" fill="#5bf58c"/><rect x="14" y="7" width="3.5" height="14" rx="1" fill="#5bf58c"/><rect x="19.5" y="3" width="3.5" height="18" rx="1" fill="#5bf58c"/>`,
  signalFair: `<rect x="3" y="15" width="3.5" height="6" rx="1" fill="#ffd24d"/><rect x="8.5" y="11" width="3.5" height="10" rx="1" fill="#ffd24d"/><rect x="14" y="7" width="3.5" height="14" rx="1" fill="rgba(255,255,255,0.22)"/><rect x="19.5" y="3" width="3.5" height="18" rx="1" fill="rgba(255,255,255,0.22)"/>`,
  signalPoor: `<rect x="3" y="15" width="3.5" height="6" rx="1" fill="#ff665c"/><rect x="8.5" y="11" width="3.5" height="10" rx="1" fill="rgba(255,255,255,0.22)"/><rect x="14" y="7" width="3.5" height="14" rx="1" fill="rgba(255,255,255,0.22)"/><rect x="19.5" y="3" width="3.5" height="18" rx="1" fill="rgba(255,255,255,0.22)"/>`,
  bolt: `<polygon points="13,2 4.5,13.5 11.5,13.5 10.5,22 19.5,10.5 12.5,10.5" stroke="currentColor" stroke-width="2" stroke-linejoin="round" fill="currentColor" fill-opacity="0.22"/>`,
  radar: `<circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.8" fill="none" opacity="0.55"/><circle cx="12" cy="12" r="5" stroke="currentColor" stroke-width="1.8" fill="none" opacity="0.8"/><path d="M12 12L18.4 5.6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/>`,
  user: `<circle cx="12" cy="8" r="3.6" stroke="currentColor" stroke-width="2" fill="none"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/>`,
  clock: `<circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2" fill="none"/><path d="M12 7v5l3.5 2" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
  chevronRight: `<path d="M9 5l7 7-7 7" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
  chevronLeft: `<path d="M15 5l-7 7 7 7" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
  close: `<path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>`,
  rotate: `<rect x="5" y="7" width="14" height="10" rx="2" stroke="currentColor" stroke-width="2" fill="none"/><path d="M16 4l3 2.5L16 9M8 20l-3-2.5L8 15" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
  fullscreen: `<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
};

export function svgIcon(name: IconName, size = 16, cls = ''): string {
  return `<svg class="swl-svg-ico ${cls}" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${PATHS[name]}</svg>`;
}
