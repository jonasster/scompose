// Kept free of zod so the learner player can import it without bundling the validator.

/** Column layout presets. Values are relative widths (grid fr units). */
export const COLUMN_LAYOUTS = {
  '50-50': [1, 1],
  '33-67': [1, 2],
  '67-33': [2, 1],
  '25-75': [1, 3],
  '75-25': [3, 1],
  '33-33-33': [1, 1, 1],
  '50-25-25': [2, 1, 1],
  '25-50-25': [1, 2, 1],
  '25-25-50': [1, 1, 2],
} as const satisfies Record<string, readonly number[]>;
export type ColumnLayout = keyof typeof COLUMN_LAYOUTS;
export const COLUMN_LAYOUT_IDS = Object.keys(COLUMN_LAYOUTS) as [ColumnLayout, ...ColumnLayout[]];
