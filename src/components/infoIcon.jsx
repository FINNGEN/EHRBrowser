import React from 'react';

// Outlined info icon: a rounded ring with an "i" (dot + rounded stem).
// Drawn in currentColor, so it takes the colour (and hover colour) of its element.
const SVG_NS = 'http://www.w3.org/2000/svg';
const RING = { cx: 12, cy: 12, r: 9.25 };
const STEM = { x1: 12, y1: 11, x2: 12, y2: 16.5 };
const DOT = { cx: 12, cy: 7.75, r: 1.35 };

// React version (header)
export function InfoIcon({ className = '', ...props }) {
  return (
    <svg className={`info-svg ${className}`} viewBox="0 0 24 24" aria-hidden="true" {...props}>
      <circle {...RING} fill="none" stroke="currentColor" strokeWidth="2" />
      <line {...STEM} stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" />
      <circle {...DOT} fill="currentColor" />
    </svg>
  );
}

// DOM version for d3: selection.append(() => createInfoIconNode())
export function createInfoIconNode() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const el = (tag, attrs) => {
    const node = document.createElementNS(SVG_NS, tag);
    Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, v));
    svg.appendChild(node);
  };
  el('circle', { ...RING, fill: 'none', stroke: 'currentColor', 'stroke-width': 2 });
  el('line', { ...STEM, stroke: 'currentColor', 'stroke-width': 2.25, 'stroke-linecap': 'round' });
  el('circle', { ...DOT, fill: 'currentColor' });
  return svg;
}
