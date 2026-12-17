// Display text → speakable text (units, ranges, designations) so TTS reads numbers naturally.
export function speechify(s) {
  return s
    .replace(/\((\d{4}) ([A-Z]{1,2})(\d*)\)/g, (_, y, l, n) => `${y} ${l.split('').join(' ')}${n ? ' ' + n : ''}`) // (2026 XS9) → 2026 X S 9
    .replace(/(\d)\s*–\s*(\d)/g, '$1 to $2')
    .replace(/(\d[\d,.]*)\s*km\/s/g, '$1 kilometres per second').replace(/(\d[\d,.]*)\s*km\/h/g, '$1 kilometres per hour')
    .replace(/(\d[\d,.]*)\s*km\b/g, '$1 kilometres').replace(/(\d[\d,.]*)\s*m\b/g, '$1 metres').replace(/(\d)\s*°C/g, '$1 degrees Celsius').replace(/(\d)\s*K\b/g, '$1 kelvin')
    .replace(/\bUTC\b/g, 'U T C').replace(/\bKp\b/g, 'K P').replace(/\s*\(([^)]*)\)/g, ', $1,').replace(/,\s*([.,])/g, '$1').replace(/\s+/g, ' ').trim();
}
