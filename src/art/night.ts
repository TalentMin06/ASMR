// Indoor palette. Hex swatches are sRGB, multipliers act on linear light.
// Values are read when materials are created. Reload to rebuild the room cache.
export const night = {
  // The baked room and the moving actors share these six directional/point
  // contributions and one hemisphere. The outdoor shaders are unlit.
  ambient: { sky: 0xc9d3ff, ground: 0x9987ae, strength: 1.47 },
  key: { color: 0xffe3c7, strength: 1.46 },
  rim: { color: 0xaebdff, strength: 2.07 },
  lantern: {
    color: 0xffb476, strength: 8.8, range: 5.8,
    paper: ['#bf5d38', '#f99456', '#ffe6ba', '#fff5d6', '#ffc181', '#c75832'],
    floorGlow: .62,
  },
  shadow: {
    contact: 0x211e39, foot: .83, occlusion: .128,
    // Skylight scattered into the shaded portions of the room.
    bounce: 0x201b32,
  },
  // Reflection gains affect only the deck, after the board colour is lit.
  floor: {
    boards: [0x794d40, 0x875746, 0x915f4d, 0x70463a, 0x8e5644, 0x7b4e40],
    sky: 0x536fea, skyStrength: .33,
    amber: 0xffae74, amberStrength: .43,
  },
  foliage: [0x6e9170, 0x9da86a, 0x386446, 0x517d5c, 0x728d55],
  stone: { moss: 0x709746, light: 0xffc6a2, edge: 0xabaef2, bounce: .057 },
  // Local lantern bounce in linear light. Other baths keep their original palette.
  fill: { color: 0xffae69, spring: .19, mist: .235, fur: .135 },
  // Pigment-coloured inner light, then the halo outside the silhouette.
  headGlow: { core: .065, edge: .26, tint: 0xffd386, strength: 2.95, spread: 1.12 },
  // Basin depth ramp, then window, paper lantern and wave-crest highlights.
  // Speed controls the reflection field, not the shoreline or player rings.
  water: {
    deep: 0x113046, jade: 0x246d79, clear: 0x4bb1a6,
    sky: 0x589be3, gold: 0xffc980, foam: 0xc5fff5,
    skyStrength: .44, goldStrength: .86, glint: .37,
    speed: .28,
  },
  // Local face fill, grazing light and variation in the plush texture.
  fur: { color: 0xfbab64, faceFill: 1.09, rim: .93, pile: .085 },
  // Peak opacity scale and lateral drift in units of a plume's width.
  steam: { opacity: .132, bend: .11, low: 0xffeed9, high: 0xd8e2ff },
  holiday: { snowShade: 0x534666, glow: 1.14 },
}
