// Karopapier's own map colours (manifest: map, colours). Not in its CSS: the
// map is a server image. Measured from /map/{id}.png (references/maps/):
// fill per map letter, and the 1 px cell edge of the image with border.

export const FIELD_COLORS = {
  O: '#808080',
  X: '#00c800',
  Y: '#e6e673',
  Z: '#644600',
  T: '#000000',
  L: '#f00000',
  N: '#ffffff',
  P: '#c8c8c8',
  V: '#646464',
  W: '#003cc8',
  G: '#ffc90e',
};

// Unknown letters are walls; drawn like X.
export const UNKNOWN_COLOR = FIELD_COLORS.X;

// Dark cells of night maps: floor at 50 % over black.
export const DARK_COLOR = '#404040';

// Cell edges: X and Y have their own darker shade, everything else #646464.
export const EDGE_COLORS = { X: '#00b400', Y: '#c8c864' };
export const EDGE_COLOR = '#646464';

// Checkmark and "geplant" (manifest: ui, colours).
export const CHECK_COLOR = '#00a000';
// Errors in the status line and on the map (as --error in view.css).
export const ERROR_COLOR = '#ff0000';
// The autopilot: its orders, its pressed button, the ring at its last move (Ben).
export const ORDER_COLOR = '#ff6601';
// The pilot's stops for an error: red marks in the lists, ✖ in the log.
export const STOP_COLOR = '#c00';

// The planner's next fields (manifest: planner): possible, crash unavoidable
// after it, unknown (dark).
export const NEXT_COLORS = { free: '#ffffff', doomed: '#ff0000', dark: '#909090' };
export const NEXT_ALPHA = 0.8; // 20 % transparent: what lies under it stays visible (Ben)
// Where braking from the plan's end on would stop: an off-red diamond, 50 % transparent.
export const STOP_POINT_COLOR = '#e04848';
export const STOP_POINT_ALPHA = 0.5;

export const fieldColor = (char) => FIELD_COLORS[char] || UNKNOWN_COLOR;
export const edgeColor = (char) => EDGE_COLORS[char] || EDGE_COLOR;

// CSS colour as the page shows it ("rgb(153, 204, 254)" or "#99ccfe") → "99ccfe"
// (the API's format, without "#"). Null if it is not a plain colour.
export function cssColorToHex(value) {
  if (!value) return null;
  const text = value.trim().toLowerCase();
  const hex = text.match(/^#([0-9a-f]{6})$/);
  if (hex) return hex[1];
  const short = text.match(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/);
  if (short) return short.slice(1).map((c) => c + c).join('');
  const rgb = text.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/);
  if (!rgb || (rgb[4] !== undefined && Number(rgb[4]) === 0)) return null;
  return rgb.slice(1, 4).map((v) => Math.min(255, Number(v)).toString(16).padStart(2, '0')).join('');
}
