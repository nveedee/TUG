/**
 * Central colour palette for TUG.
 */
export const COLORS = {
  background: '#080A12',
  surface: '#111522',
  surfaceRaised: '#171C2C',
  border: '#1C2233',
  text: '#F5F6FA',
  muted: '#858B9D',
  faint: '#3A4153',
  line: '#C9CEDD',
  aqua: '#55E6D0',
  violet: '#A77BFF',
  yellow: '#FFD45A',
  pink: '#FF70B7',
} as const;

/** Node colours, indexed by ColorId (0..3). */
export const NODE_COLORS = [COLORS.aqua, COLORS.violet, COLORS.yellow, COLORS.pink] as const;

/** Lighter centre tone for the radial gradient of each node colour. */
export const NODE_COLORS_LIGHT = ['#B9FFF4', '#DCCBFF', '#FFF0B8', '#FFC4E2'] as const;

/** Darker rim tone for the radial gradient of each node colour. */
export const NODE_COLORS_DARK = ['#1F9E8C', '#6A43C9', '#C79A1E', '#C23C80'] as const;

export const NODE_COLOR_NAMES = ['Aqua', 'Violet', 'Yellow', 'Pink'] as const;
