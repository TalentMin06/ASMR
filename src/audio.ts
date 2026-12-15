export class Sound {
  private context?: AudioContext
  private gain?: GainNode
  private playing = false
  private data?: Promise<ArrayBuffer>
  level = 52
  muted = false
  update() {
    if (this.gain && this.context) {
      this.gain.gain.setTargetAtTime(
        this.muted ? 0 : (this.level / 100) ** 1.45,
        this.context.currentTime,
        0.054,
      )
    }
  }
  async start() {
    this.context ??= new AudioContext()
    const ctx = this.context
    await ctx.resume()
    if (this.playing) return
    this.playing = true
    try {
      this.data ??= fetch('/onsen.mp3').then((r) => {
        if (!r.ok) throw new Error('Audio unavailable')
        return r.arrayBuffer()
      })
      const buffer = await ctx.decodeAudioData((await this.data).slice(0))
      const source = ctx.createBufferSource()
      source.buffer = buffer
      source.loop = true
      source.loopEnd = Math.min(buffer.duration, 72)
      this.gain = ctx.createGain()
      this.gain.gain.value = 0
      source.connect(this.gain).connect(ctx.destination)
      source.start()
      this.update()
    } catch (error) {
      this.playing = false
      this.data = undefined
      throw error
    }
  }
  resume() {
    if (this.context?.state === 'suspended') void this.context.resume()
  }
}
