function arrow(path) {
  return `<svg class="sf-arrow" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="${path}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

export const outward = arrow('M4 12l8-8M4 4h8v8');
export const down = arrow('M8 2v11m-5-5 5 5 5-5');
