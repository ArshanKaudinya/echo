export type Viewport = { width: number; height: number };

export const DESIGN_VIEWPORTS: readonly Viewport[] = [
  { width: 375, height: 760 },
  { width: 800, height: 900 },
  { width: 1280, height: 800 },
];

const FALLBACK_HEIGHT = 800;

export function viewportForWidth(width: number): Viewport {
  return DESIGN_VIEWPORTS.find((viewport) => viewport.width === width) ?? { width, height: FALLBACK_HEIGHT };
}
