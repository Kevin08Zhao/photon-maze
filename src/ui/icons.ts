export type IconName =
  | 'play'
  | 'grid'
  | 'settings'
  | 'help'
  | 'pause'
  | 'undo'
  | 'redo'
  | 'reset'
  | 'hint'
  | 'sound'
  | 'back'
  | 'rotate-left'
  | 'rotate-right'
  | 'return';

const paths: Record<IconName, string> = {
  play: '<path d="M8 5v14l11-7z"/>',
  grid: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>',
  settings:
    '<circle cx="12" cy="12" r="3"/><path d="M19 13.5v-3l-2-.7a7 7 0 0 0-.7-1.6l.9-1.9-2.1-2.1-1.9.9a7 7 0 0 0-1.6-.7L10.5 2h-3l-.7 2a7 7 0 0 0-1.6.7l-1.9-.9-2.1 2.1.9 1.9a7 7 0 0 0-.7 1.6L0 10.5v3l2 .7a7 7 0 0 0 .7 1.6l-.9 1.9 2.1 2.1 1.9-.9a7 7 0 0 0 1.6.7l.7 2h3l.7-2a7 7 0 0 0 1.6-.7l1.9.9 2.1-2.1-.9-1.9a7 7 0 0 0 .7-1.6z" transform="translate(2) scale(.83)"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.7 9a2.5 2.5 0 1 1 3.5 2.3c-.9.4-1.2 1-1.2 2.2M12 17h.01"/>',
  pause: '<path d="M8 5h3v14H8zM14 5h3v14h-3z"/>',
  undo: '<path d="M9 7 4 12l5 5v-3h5a5 5 0 0 0 5-5V7a7 7 0 0 1-7 7H9z"/>',
  redo: '<path d="m15 7 5 5-5 5v-3h-5a5 5 0 0 1-5-5V7a7 7 0 0 0 7 7h3z"/>',
  reset: '<path d="M4 8V3l2 2a9 9 0 1 1-2.2 9M4 5h5"/>',
  hint: '<path d="M9 18h6M10 21h4M8 14c-1.3-1.1-2-2.7-2-4.5a6 6 0 1 1 12 0c0 1.8-.7 3.4-2 4.5-.8.7-1 1.2-1 2H9c0-.8-.2-1.3-1-2z"/>',
  sound: '<path d="M4 10v4h4l5 4V6l-5 4zM16 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12"/>',
  back: '<path d="m14 5-7 7 7 7M7 12h13"/>',
  'rotate-left': '<path d="M5 8V3m0 0h5M5 3l3 3a8 8 0 1 1-2 8"/>',
  'rotate-right': '<path d="M19 8V3m0 0h-5m5 0-3 3a8 8 0 1 0 2 8"/>',
  return: '<path d="M9 4h10v16H9M14 12H3m0 0 4-4m-4 4 4 4"/>',
};

export function icon(name: IconName): string {
  return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>`;
}
