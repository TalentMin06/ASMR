// Offline only. Run with node tools/winter/paint.mjs. The game ships just
// the packed, independently movable strips, not these full-size art sources.
import { chromium } from 'playwright'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { atlas, frame, strips } from '../../src/art/winterTerrain.ts'

const sources = ['alpine', 'ridges', 'minka', 'sugi']
const images = Object.fromEntries(sources.map(name => [name,
  'data:image/webp;base64,' + readFileSync(new URL(name + '.webp', import.meta.url)).toString('base64'),
]))
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
})
try {
  const page = await browser.newPage()
  const result = await page.evaluate(paint, { images, frame, strips, atlas })
  writeFileSync(new URL('../../public/satoyama.webp', import.meta.url), Buffer.from(result.split(',')[1], 'base64'))
} finally {
  await browser.close()
}

async function paint({ images, frame, strips, atlas }) {
  const { sin, cos, exp } = Math
  let seed = 82991
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const range = (a, b) => a + (b - a) * random()
  const canvas = (w, h) => {
    const el = document.createElement('canvas')
    el.width = w
    el.height = h
    return el
  }
  for (const [key, url] of Object.entries(images)) {
    const img = new Image()
    img.src = url
    await img.decode()
    images[key] = img
  }
  const packed = canvas(atlas.width * atlas.scale, atlas.height * atlas.scale)
  const output = packed.getContext('2d')
  output.imageSmoothingQuality = 'high'
  const start = (frame.width - atlas.width) / 2
  const end = start + atlas.width
  let c
  function layer(key, draw) {
    const { x, y, width, top, bottom } = strips[key]
    const work = canvas(width * 2, (bottom - top) * 2)
    c = work.getContext('2d', { willReadFrequently: true })
    c.imageSmoothingQuality = 'high'
    c.scale(2, 2)
    c.translate(width === atlas.width ? -start : 0, -top)
    draw()
    // The gutter keeps bilinear and mip samples inside each strip.
    output.drawImage(work, x * atlas.scale, y * atlas.scale,
      width * atlas.scale, (bottom - top) * atlas.scale)
  }
  const gradient = (y, h, stops) => {
    const g = c.createLinearGradient(0, y, 0, y + h)
    stops.forEach((color, i) => g.addColorStop(i / (stops.length - 1), color))
    return g
  }
  function wash(x, y, rx, ry, color) {
    c.save()
    c.translate(x, y)
    c.scale(rx, ry)
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
    g.addColorStop(0, color)
    g.addColorStop(1, color.slice(0,7) + '00')
    c.fillStyle = g
    c.fillRect(-1, -1, 2, 2)
    c.restore()
  }
  function tint(color) {
    c.globalCompositeOperation = 'source-atop'
    c.fillStyle = color
    c.fillRect(start, 0, atlas.width, 360)
    c.globalCompositeOperation = 'source-over'
  }
  // A soft, correlated brush texture. Different scales break up clean
  // contours without adding grain to the windows or the indoor furniture.
  function noise(w, h) {
    const field = canvas(w, h)
    const ctx = field.getContext('2d')
    const data = ctx.createImageData(w, h)
    for (let i = 0; i < data.data.length; i += 4) {
      data.data.fill(random() * 255, i, i + 3)
      data.data[i + 3] = 255
    }
    ctx.putImageData(data, 0, 0)
    return field
  }
  function brush(strength) {
    const { width, height } = c.canvas
    const original = c.getImageData(0, 0, width, height)
    c.save()
    c.globalCompositeOperation = 'soft-light'
    c.globalAlpha = strength
    for (const n of [56, 140, 360, 950]) c.drawImage(noise(n, n / 2), start, 0, atlas.width, 360)
    c.restore()
    const painted = c.getImageData(0, 0, width, height)
    for (let i = 3; i < original.data.length; i += 4) painted.data[i] = original.data[i]
    c.putImageData(painted, 0, 0)
  }
  // Several stretched octaves of noise make irregular soft cloud edges.
  function vapour(w, h, level, depth, strength, colour, cellWidth = 150) {
    const map = canvas(w,h)
    const g = map.getContext('2d', { willReadFrequently: true })
    g.imageSmoothingQuality = 'high'
    g.fillStyle = '#808080'
    g.fillRect(0,0,w,h)
    for (let n = 1; n <= 16; n *= 2) {
      g.globalAlpha = .84 / n ** .81
      g.drawImage(noise(w / cellWidth * n,h / 45 * n), 0,0,w,h)
    }
    const pixels = g.getImageData(0,0,w,h)
    const data = pixels.data
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y*w + x)*4
      const v = (y-level(x))/depth
      const n = (data[i] - 128) / 72
      data[i+3] = 255 * strength * Math.min(1, Math.max(0, .57+n)) * exp(-v*v*2)
      data[i] = colour[0]
      data[i+1] = colour[1]
      data[i+2] = colour[2]
    }
    g.putImageData(pixels,0,0)
    return map
  }
  layer('clouds', () => {
    // The upper half of alpine is a dedicated, overscanned cloud deck.
    c.drawImage(images.alpine, 0, 0, 1536, 509, start, 0, atlas.width, 251)
    c.fillStyle = gradient(0, 248, ['#1b263d54','#1c2d4638','#748fc43b','#7993bd'])
    c.fillRect(start, 0, atlas.width, 350)
    c.drawImage(vapour(1920,300, x => 99 + 17*cos(x/69) + 24*sin(x/177),
      85,.44,[14,25,52]), start,0)
    c.drawImage(vapour(1920,300, x => 144 + 19*sin(.016*x),
      78,.54,[120,147,207],86), start,0)
    c.drawImage(vapour(1300,295, x => 110 + 28*sin(x/174) - 25*cos(x/78),
      112,.53,[16,27,51],91), start,0,atlas.width,295)
    c.drawImage(vapour(1920,290, x => 207+15*cos(x/74), 57,.49,[144,164,208],64), start,0)
    brush(.018)
  })
  layer('peak', () => {
    // The lower study is on white. Remove only the sky connected to
    // the top of each column, preserving all the pale snow in the print.
    const mount = canvas(1536, 388)
    const ctx = mount.getContext('2d')
    ctx.drawImage(images.alpine, 0, -636)
    const pixels = ctx.getImageData(0, 0, mount.width, mount.height)
    const data = pixels.data
    for (let x = 0; x < mount.width; x++) {
      for (let i = 4*x; i < data.length; i += mount.width*4) {
        if (data[i] < 220) break
        data[i+3] = 0
      }
    }
    ctx.putImageData(pixels, 0, 0)
    c.drawImage(mount, 103, 119, 738, 137)
    tint(gradient(125, 122, ['#5366934c','#43598731','#4057853c','#849dcac4']))
    c.globalCompositeOperation = 'destination-in'
    c.fillStyle = gradient(211, 44, ['white', '#ffffffc4', '#ffffff00'])
    c.fillRect(0, 0, 944, 320)
    const sides = c.createLinearGradient(103, 0, 841, 0)
    for (const [x, a] of [[0,0], [.12,1], [.88,1], [1,0]]) sides.addColorStop(x, 'rgba(0,0,0,' + a + ')')
    c.fillStyle = sides
    c.fillRect(0, 0, 944, 320)
  })
  layer('mist', () => {
    // One translucent horizontal wisp, used at two elevations.
    c.drawImage(vapour(1540,256, x => 130 + 12*sin(x/106) + 19*cos(x/67),
      90, .78, [166,192,236]), 0,160,960,160)
  })

  // Cubic Hermite interpolation along hand-plotted hillsides.
  function contour(points) {
    return x => {
      let i = 0
      while (i < points.length - 2 && x > points[i + 1][0]) i++
      const [, a] = points[Math.max(0, i - 1)]
      const [u, b] = points[i], [v, d] = points[i + 1]
      const [, e] = points[Math.min(points.length - 1, i + 2)]
      const t = Math.max(0, Math.min(1, (x - u) / (v - u)))
      return b + .5 * t * (d - a + t * (2*a - 5*b + 4*d - e + t * (3*(b - d) + e - a)))
    }
  }
  function ground(height, paint) {
    c.beginPath()
    for (let x = start; x <= end; x++) c.lineTo(x, height(x))
    c.lineTo(end, 365)
    c.lineTo(start, 365)
    c.closePath()
    c.fillStyle = paint
    c.fill()
  }
  const trees = [
    [35,7,411,522], [576,7,384,522], [1114,16,359,515], [101,573,288,423],
    [533,601,456,389], [1050,705,470,255],
  ]
  function tree(type, x, y, h, spread = 1) {
    const [sx, sy, sw, sh] = trees[type]
    const w = h * spread * sw / sh
    c.drawImage(images.sugi, sx, sy, sw, sh, x - w/2, y - h, w, h)
  }

  // Fit only the large undulations of a painted treeline to the valley.
  // Measuring the local mean over a canopy preserves its individual tips.
  function ridge(top, bottom, scale, points) {
    const level = contour(points)
    const w = c.canvas.width, h = Math.round((bottom - top) * scale * 2)
    const work = canvas(w, h).getContext('2d', { willReadFrequently: true })
    work.drawImage(images.ridges, 10, top, 1516, bottom - top, 0, 0, w, h)
    const pixels = work.getImageData(0,0,w,h).data
    const sums = [0]
    for (let x = 0; x < w; x++) {
      let y = 0
      while (y < h && pixels[4*(y*w + x)+3] < 128) y++
      sums.push(sums[x] + y)
    }
    const shift = c.getTransform().f
    const out = c.createImageData(w, c.canvas.height)
    for (let x = 0; x < w; x++) {
      const l = Math.max(0, x-62), r = Math.min(w, x+63)
      const mean = (sums[r] - sums[l]) / (r-l)
      const offset = Math.round(level(start + x/2)*2 + shift - mean)
      for (let y = Math.max(0, offset); y < out.height; y++) {
        const src = 4*(Math.min(y-offset, h-1)*w + x), dst = 4*(y*w + x)
        for (let i = 0; i < 4; i++) out.data[dst+i] = pixels[src+i]
      }
    }
    c.putImageData(out, 0, 0)
  }
  // Use the painted cedar silhouettes again at a much smaller scale. At
  // this distance each crown contributes just a few pixels to the skyline.
  function canopy(level, height, shade, falloff) {
    const art = canvas(c.canvas.width, c.canvas.height)
    const g = art.getContext('2d')
    g.setTransform(c.getTransform())
    for (let x = start; x < end;) {
      const [sx,sy,w,h] = trees[Math.floor(random()*4)]
      const size = height * range(.71,1.25) * (.91+.16*cos(.14*x)+.06*sin(.4*x))
      const span = size*range(.47,.72)
      const y = level(x) + height*.6 + range(-1,1)
      g.drawImage(images.sugi,sx,sy,w,h,x-span/2,y-size,span,size)
      x += size*range(.085,.225)
    }
    g.globalCompositeOperation = 'source-atop'
    g.fillStyle = shade
    g.fillRect(start, 0, atlas.width, 350)
    c.drawImage(art,start,-c.getTransform().f/2,atlas.width,art.height/2)
    // Follow each slope with its own air perspective. Align to the
    // supersampled grid to avoid seams between neighbouring columns.
    for (let x = start; x < end; x += .5) {
      const y = Math.round(2*level(x))/2
      const depth = falloff + 5*sin(.02*x) + 5*cos(.064*x)
      c.fillStyle = gradient(y, depth, [shade, shade.slice(0,7)+'99', shade.slice(0,7)+'00'])
      c.fillRect(x, y, .5, depth)
    }
  }
  layer('hills', () => {
    const far = [[-76,192],[137,209],[335,168],[424,188],[527,174],[675,199],
      [827,222],[980,241],[1077,253],[1284,189],[1423,211],[1609,176],[1850,198]]
    ridge(79, 298, .58, far)
    tint(gradient(166,119,['#283c6740','#3449763f','#889ed063']))
    canopy(contour(far), 5, '#384f7ce5', 35)
    const shoulder = contour([[-76,219],[137,224],[332,225],[498,196],[598,203],[729,244],
      [827,229],[933,246],[977,236],[1074,266],[1170,236],[1313,249],[1454,241],[1668,202],[1850,249]])
    canopy(shoulder, 7, '#213757f6', 65)
    c.drawImage(vapour(1920,322,x => 242+18*sin(x/107)+6*cos(x/37),
      36,.43,[137,158,210],70), start,0)
  })
  layer('forest', () => {
    const crest = [[-76,237],[122,258],[297,229],[397,244],[505,278],
      [692,247],[799,265],[922,295],[1064,279],[1196,268],[1334,258],[1490,236],
      [1620,256],[1850,218]]
    ridge(396, 631, .85, crest)
    tint(gradient(233,80,['#11264870','#23365c60','#6e88ba9c']))
    const level = contour(crest)
    canopy(level, 17, '#213558ed', 52)
    c.drawImage(vapour(1920,342,x => 284+11*sin(x/73)+10*cos(x/28),
      39,.48,[148,163,209],59), start,0)
  })

  // Distinct rooflines, storeys, annexes and shoji are in the source art.
  // Only warm pixels of actual window panes receive a little extra light
  // before downsizing. The unlit storehouse has no such pixels.
  const buildings = [
    [44,102,464,208], [596,97,357,226], [1031,51,456,272],
    [39,415,485,237], [626,398,282,252], [1058,386,413,264],
    [31,732,494,230], [579,765,362,192], [1007,713,503,251],
  ].map(([sx,sy,w,h]) => {
    const tile = canvas(w,h)
    const ctx = tile.getContext('2d')
    ctx.drawImage(images.minka,sx,sy,w,h,0,0,w,h)
    const pixels = ctx.getImageData(0,0,w,h)
    const d = pixels.data
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] - d[i+2] > 32) {
        d[i] *= 1.29
        d[i+1] *= 1.07
        d[i+2] *= .91
      }
    }
    ctx.putImageData(pixels,0,0)
    return tile
  })
  function house(type, x, y, width) {
    const tile = buildings[type]
    const h = width * tile.height/tile.width
    wash(x, y+.5, width*.74, h*.22, '#182c50be')
    c.drawImage(tile,x-width/2,y-h,width,h)
    wash(x - width*.23, y, width*.29, h*.08, '#9aaddaaa')
    wash(x + width*.29, y, width*.22, h*.13, '#b9c8e88d')
  }
  function terrace(points, homes, saplings, distant) {
    const edge = contour(points)
    ground(edge, gradient(292,48, distant ? ['#778cb4','#3a527e'] : ['#b7c6df','#506895']))
    c.save()
    c.clip()
    for (let x = start; x < end; x += range(39,105)) {
      wash(x,edge(x)+1,range(44,102),range(5,10),'#a9b9db88')
      wash(x+47,edge(x)+9,range(42,102),range(4,13),'#243b6580')
    }
    c.restore()
    for (const [type,x,width] of homes) house(type,x,edge(x)+4,width)
    for (const [x,h,type] of saplings) tree(type,x,edge(x)+6,h)
    for (let x = start; x < end; x += range(16,44)) {
      if (sin(.065*x) < .1) continue
      tree(5,x,edge(x)+range(6,11),range(4,9))
    }
    tint(distant ? '#465f9136' : '#30467318')
  }
  layer('hamlet', () => {
    c.drawImage(images.ridges,10,711,1516,259,start,238,atlas.width,86)
    for (let x = start; x <= end; x += range(4,12)) {
      const y = 306 + 6*sin(x*.027)
      const h = range(11,27) * (1+.22*sin(.042*x) + .16*cos(.023*x))
      tree(Math.floor(random()*4),x,y,h,.92)
    }
    tint('#354f7fba')
    terrace([[-76,296],[325,307],[520,303],[637,309],[741,316],[862,304],[975,316],
      [1111,303],[1182,309],[1246,302],[1319,303],[1446,311],[1850,292]], [
      [7,636,24],[5,856,21],[1,1110,33],[6,1246,38],[3,1315,34],
    ], [
      [585,30,3],[623,17,1],[662,24,3],[734,24,1],[825,18,0],[850,23,1],
      [880,17,3],[944,27,2],[976,14,3],[1089,35,3],[1207,41,1],[1289,23,2],[1343,37,3],
    ], true)
  })
  layer('village', () => {
    terrace([[-76,330],[410,313],[548,329],[650,319],[721,315],[794,311],
      [857,320],[902,312],[983,319],[1056,311],[1112,322],[1158,311],
      [1248,319],[1325,313],[1450,327],[1850,314]], [
      [4,720,13],[2,796,32],[8,902,47],[3,1056,46],[0,1158,56],
    ], [
      [552,34,2],[611,27,1],[677,53,3],[701,17,2],[750,25,3],[774,19,1],
      [829,20,3],[856,41,0],[873,19,3],[937,19,2],[1018,28,1],[1030,16,3],
      [1082,24,2],[1111,21,4],[1207,28,3],[1220,21,1],[1337,26,2],
    ], false)
    // Vapour from the main longhouse chimney, attached to this terrace.
    for (let i = 0; i < 18; i++)
      wash(1165 + .68*i - 2*sin(i/2), 291 - i*1.5, 3 + i*.48, 5 + i*.26, '#bed5fd17')
  })
  layer('banks', () => {
    const edge = contour([[-76,291],[72,277],[175,292],[279,313],[340,308],[490,332],
      [551,335],[638,314],[794,327],[887,336],[1027,319],[1090,333],[1251,316],
      [1355,333],[1475,301],[1537,303],[1664,289],[1850,292]])
    // Framing trees. The second parameter places the tip, roots are buried.
    for (const [x,top,type,spread] of [
      [54,130,2,1.05],[103,187,3,1],[170,208,1,1],[234,35,0,.93],[293,219,3,.98],
      [341,194,2,1.02],[399,241,3,.92],[456,227,1,.95],[525,254,3,.83],
      [1412,224,3,.89],[1476,155,1,.93],[1545,120,2,1.02],[1652,211,0,1],[1713,165,3,1],
    ]) tree(type,x,edge(x)+10,edge(x)+10-top,spread)
    for (const [x,top,spread] of [[271,281,1.4],[403,289,1.36],[450,291,1.17],[570,282,1.2],[1396,263,1.34],[1557,281,1.15]])
      tree(4,x,edge(x)+5,edge(x)+5-top,spread)
    for (const [x,h] of [[198,21],[234,14],[322,14],[380,16],[431,14],[480,17],[523,17],
      [548,12],[597,17],[1349,23],[1373,19],[1431,18],[1520,16],[1610,26]])
      tree(5,x,edge(x)+4,h)
    tint('#172c4c33')
    ground(edge, gradient(282,64,['#b1c2e2','#8195bd','#596e96']))
    c.save()
    c.clip()
    for (let x = start; x < end; x += range(65,156)) {
      wash(x-42,edge(x)-5,range(68,123),range(15,37),'#dce5fc91')
      wash(x+27,edge(x)-1,range(40,80),range(14,30),'#263e6a65')
    }
    c.restore()
    const drift = contour([[-76,308],[131,290],[261,333],[355,321],[507,345],[637,320],
      [835,350],[939,334],[1031,332],[1127,328],[1302,318],[1359,336],[1501,303],
      [1672,336],[1770,310],[1850,317]])
    ground(drift,gradient(297,53,['#afbfdf','#8196be','#536995']))
    c.save()
    c.clip()
    for (let x = start; x < end; x += range(85,169))
      wash(x,drift(x),range(60,110),range(16,30),'#ecf0ff60')
    c.restore()
    brush(.026)
  })
  return packed.toDataURL('image/webp', .96)
}
