// Layout in the reference window's 1768 × 889 room coordinates, before
// orthographic cropping. The offline painter and Three.js share these bounds.
export const frame = { width: 1768, height: 889, sill: 338 }
export const atlas = { width: 1920, height: 1472, scale: 1.5 }
export const strips = {
  clouds: { x: 0, y: 0, width: 1920, top: 0, bottom: 350 },
  peak: { x: 0, y: 358, width: 944, top: 112, bottom: 298 },
  mist: { x: 960, y: 358, width: 960, top: 160, bottom: 320 },
  hills: { x: 0, y: 554, width: 1920, top: 144, bottom: 318 },
  forest: { x: 0, y: 738, width: 1920, top: 176, bottom: 326 },
  hamlet: { x: 0, y: 898, width: 1920, top: 220, bottom: 338 },
  village: { x: 0, y: 1026, width: 1920, top: 252, bottom: 350 },
  banks: { x: 0, y: 1134, width: 1920, top: 16, bottom: 346 },
}
