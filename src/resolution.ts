// Budget pixels, not CSS width. A 1440p desktop and a 1280×720 Retina
// viewport can both render 1:1, without allocating a full 5K framebuffer.
export function pixelRatio(w: number, h: number, dpr: number, high: boolean, fullRoom: boolean) {
  if (!high || !fullRoom) {
    // Keep the existing power-saving preset and cropped mobile view.
    return Math.min(dpr, high ? 1.65 : 1) * Math.min(1, 1870 / w) * (high ? 1 : 0.74)
  }
  return Math.min(dpr, 2, 4096 / w, Math.sqrt((3072 * 1728) / (w * h)))
}

export function reducedRatio(base: number, high: boolean, fullRoom: boolean) {
  if (!high || !fullRoom) return base * 0.73
  // Shed oversampling first. Never shrink a native 1× desktop below 1×.
  return Math.min(base, Math.max(1, base * 0.83))
}

// Count consecutive three-second windows. Short stalls while compiling shaders,
// switching tabs or resizing should not leave the scene permanently downscaled.
export class DetailMonitor {
  private streak = 0
  reduced = false

  reset() {
    this.streak = 0
    this.reduced = false
  }

  sample(fps: number, busyRoom: boolean) {
    if (!busyRoom) this.reset()
    else {
      const change = this.reduced ? fps >= 40 : fps < 26
      this.streak = change ? this.streak + 1 : 0
      if (this.streak >= (this.reduced ? 3 : 2)) {
        this.reduced = !this.reduced
        this.streak = 0
      }
    }
    return this.reduced
  }
}
