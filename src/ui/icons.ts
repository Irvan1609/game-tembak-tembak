// Ikon buatan sendiri (bentuk geometris sederhana), 24x24, warna dari currentColor.
const svg = (body: string, extra = '') =>
  `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false" ${extra}>${body}</svg>`;

export const icons = {
  pistol: svg(
    '<g fill="currentColor"><rect x="3" y="7" width="16" height="4" rx="1"/><rect x="19" y="8" width="2.5" height="2"/>' +
      '<path d="M6 11h5l-1.6 7.5H4.6z"/></g><path d="M10.5 11.5q2.5 0 2.5 2.5h-2.8" fill="none" stroke="currentColor" stroke-width="1.2"/>',
  ),
  smg: svg(
    '<g fill="currentColor"><rect x="3" y="8" width="15" height="5" rx="1"/><rect x="18" y="9.5" width="4" height="2"/>' +
      '<rect x="9.5" y="13" width="2.8" height="7" rx=".6"/><path d="M4 13h3.2l-1 5H3z"/><rect x="1" y="9" width="2" height="3"/></g>',
  ),
  rocket: svg(
    '<g fill="currentColor"><rect x="1" y="8.5" width="19" height="5" rx="2.5"/><path d="M20 8l3 3-3 3z"/>' +
      '<rect x="7" y="13.5" width="2.4" height="5" rx=".6"/><rect x="11" y="5.5" width="3" height="3" rx=".5"/></g>',
  ),
  rifle: svg(
    '<g fill="currentColor"><rect x="1" y="9" width="18" height="3.6" rx=".8"/><rect x="19" y="10" width="4" height="1.6"/>' +
      '<path d="M9 12.6h3l-.6 6H8.6z"/><rect x="13" y="12.6" width="2.2" height="4.5" rx=".5"/><rect x="6" y="6.5" width="6" height="2.5" rx=".6"/></g>',
  ),
  marksman: svg(
    '<g fill="currentColor"><rect x="1" y="10" width="21" height="2.6" rx=".8"/><rect x="6" y="6" width="8" height="3" rx="1.4"/>' +
      '<path d="M4 12.6h3.5l-1 5.4H3z"/><rect x="10" y="12.6" width="2" height="3.5" rx=".5"/></g>',
  ),
  shotgun: svg(
    '<g fill="currentColor"><rect x="5" y="8.5" width="17" height="2.6" rx=".6"/><rect x="8" y="11.4" width="12" height="2.2" rx=".8"/>' +
      '<path d="M1 9h5v3.2L3 17H1z"/></g>',
  ),
  lmg: svg(
    '<g fill="currentColor"><rect x="2" y="8" width="17" height="5" rx="1"/><rect x="19" y="9.5" width="4" height="2"/>' +
      '<rect x="8" y="13" width="6" height="5" rx="1.2"/><path d="M19 13l2 6h-1.4L17.5 13z"/><rect x="1" y="9" width="2" height="3.5"/></g>',
  ),
  frag: svg('<g fill="currentColor"><circle cx="12" cy="14" r="6.5"/><rect x="10" y="4.5" width="4" height="3.5" rx=".8"/><path d="M14 5.5h4v2h-4z"/></g>'),
  flash: svg('<path fill="currentColor" fill-rule="evenodd" d="M9.5 7h5a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zM12.8 9.5l-3 4.5h2.6l-1.2 4 3.4-5h-2.6z"/><rect x="10" y="3.5" width="4" height="3" rx=".8" fill="currentColor"/>'),
  smoke: svg('<g fill="currentColor"><rect x="8" y="9" width="8" height="12" rx="1.5"/><rect x="10" y="6" width="4" height="2.5" rx=".6"/></g><g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M11 4.5q-2-1.5 0-3M14.5 4.5q2-1.5 0-3"/></g>'),
  fire: svg(
    '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/>' +
      '<path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1"/></g>' +
      '<circle cx="12" cy="12" r="1.6" fill="currentColor"/>',
  ),
  aim: svg(
    '<g fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="8"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/></g>' +
      '<circle cx="12" cy="12" r="1.5" fill="currentColor"/>',
  ),
  pause: svg('<g fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></g>'),
  shield: svg('<path d="M12 2.5l8 3v6c0 5-3.4 8.6-8 10-4.6-1.4-8-5-8-10v-6z" fill="currentColor"/>'),
  health: svg('<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z" fill="currentColor"/>'),
  reload: svg(
    '<g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M19 12a7 7 0 1 1-2.1-5"/><path d="M19.5 3.5v4.5H15"/></g>',
  ),
} as const;

export type IconName = keyof typeof icons;
