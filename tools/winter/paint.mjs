// Offline only. Run with node tools/winter/paint.mjs. The game ships just
// the packed, independently movable strips, not these full-size art sources.
import { chromium } from 'playwright'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { atlas, frame, strips } from '../../src/art/winterTerrain.ts'

const sources = ['clouds', 'peak', 'cedars', 'grove', 'houses']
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
  const { sin, cos, exp, PI } = Math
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
  function vapour(w, h, level, depth, strength, colour) {
    const map = canvas(w,h)
    const g = map.getContext('2d', { willReadFrequently: true })
    g.imageSmoothingQuality = 'high'
    g.fillStyle = '#808080'
    g.fillRect(0,0,w,h)
    for (let n = 1; n <= 16; n *= 2) {
      g.globalAlpha = .84 / n ** .81
      g.drawImage(noise(w / 150 * n,h / 45 * n), 0,0,w,h)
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
    c.drawImage(images.clouds, start, 0, atlas.width, 289)
    c.fillStyle = gradient(92, 170, ['#6c7ea116', '#576d9844', '#7188b1'])
    c.fillRect(start, 0, atlas.width, 350)
    c.drawImage(vapour(1920,300, x => 110 + 25*sin(.008*x) + 18*cos(.019*x),
      82,.58,[108,129,181]), start,0)
    c.drawImage(vapour(1920,300, x => 84 + 28*cos(.009*x),
      115,.5,[14,23,45]), start,0)
    c.drawImage(vapour(1920,300, x => 163 + 15*sin(.016*x),
      65,.53,[124,145,197]), start,0)
  })
  layer('peak', () => {
    // Trace the skyline and snow fingers in the wide window's coordinates.
    c.save()
    c.translate(-613, 0)
    const fill = (path, color) => {
      c.fillStyle = color
      c.fill(new Path2D(path))
    }
    const ridge = 'M630 270 Q932 202 1074 126 L1082 127 1095 125 1106 127 1126 125 Q1258 191 1538 226'
    const body = new Path2D(ridge + ' V300 H630 Z')
    c.clip(body)
    c.fillStyle = gradient(125,135,['#304778','#344e82','#7893c1'])
    c.fillRect(610,110,950,200)
    c.globalAlpha = .25
    c.drawImage(images.peak,613,36,944,262)
    c.globalAlpha = 1
    fill(ridge + ' L1211 183 1227 188 1185 170 1199 181 1161 164 1180 180 1157 169 1169 182 1149 168 1157 180 1137 166 1149 182 1127 165 1132 175 1114 158 1123 174 1110 162 1104 178 1099 170 1093 185 1092 175 1086 179 1090 166 1066 184 1075 171 1056 181 1061 174 1034 187 1052 172 1002 193 1018 181 962 199 986 185 908 204 Z',
      gradient(125,76,['#bec8e2','#9badcf','#536b99']))
    fill('M1101 124 L1127 124 1290 184 1245 189 1183 170 1200 182 1160 164 1177 177 1130 154 1147 172 1110 144 Z','#506899be')
    fill('M1075 126 Q1015 167 894 202 L987 178 980 184 1033 162 Z','#d9e0f27b')
    fill('M1094 125 L1035 176 1065 156 1056 166 1083 143 1071 161 Z','#e0e5f06b')
    fill('M1104 127 L1094 158 1095 146 1070 175 1086 150 Z','#647fafaa')
    fill('M1110 130 L1151 166 1121 146 1133 163 Z','#425d92a8')
    c.restore()
    // Dissolve the foot of the mountain into the distant valley.
    c.globalCompositeOperation = 'destination-in'
    c.fillStyle = gradient(193, 85, ['white', '#ffffffd0', '#ffffff00'])
    c.fillRect(0, 0, 944, 320)
    const sides = c.createLinearGradient(0, 0, 944, 0)
    for (const [x, a] of [[0,0], [.18,1], [.82,1], [1,0]]) sides.addColorStop(x, 'rgba(0,0,0,' + a + ')')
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
    [images.cedars, 0, 0, 597, 1008], [images.cedars, 600, 161, 498, 848],
    [images.cedars, 1145, 178, 390, 829], [images.grove, 0, 0, 409, 705],
    [images.grove, 450, 0, 492, 705], [images.grove, 955, 165, 642, 540],
    [images.grove, 1598, 390, 574, 315],
  ]
  function tree(type, x, y, h, spread = 1) {
    const [image, sx, sy, sw, sh] = trees[type === 3 ? 4 : type]
    const w = h * spread * sw / sh
    c.drawImage(image, sx, sy, sw, sh, x - w/2, y - h, w, h)
  }
  // Tiny undulating treelines at the skyline. Closer ridges use actual
  // snow-covered canopies with changing heights and areas of exposed slope.
  function hillside(points, high, low, height, detail) {
    const ridge = contour(points)
    const profile = x => ridge(x) + 1.2 * sin(.084*x) + .54 * sin(.26*x)
    const top = Math.min(...points.map(p => p[1]))
    ground(profile, gradient(top + 32, 76, [high, low]))
    for (let x = start; x < end;) {
      const h = range(.34, 1.12) * height * (.82 + .25 * sin(x*.08))
      const y = profile(x) + .34*h
      c.fillStyle = high
      c.globalAlpha = range(.74, .98)
      c.beginPath()
      c.moveTo(x - .48*h, y)
      c.lineTo(x - .2*h, y - .5*h)
      c.lineTo(x, y - h)
      c.lineTo(x + .18*h, y - .56*h)
      c.lineTo(x + .41*h, y)
      c.fill()
      x += range(.17, .44) * h
    }
    c.globalAlpha = 1
    if (detail) {
      for (let pass = 0; pass < 3; pass++) {
        for (let x = start; x < end; x += range(3, 8)) {
          const h = height * range(.64, 1.8) * (1 + .2 * sin(x / 21 + pass))
          c.globalAlpha = range(.018, .055)
          tree(Math.floor(random() * 5), x, profile(x) + pass * 12 + .53*h, h, .87)
        }
      }
      c.globalAlpha = 1
    }
    // Atmospheric perspective follows the contours, not a straight stripe.
    for (let x = start; x <= end; x += range(24, 75))
      wash(x, profile(x) + range(28, 46), range(80, 194), range(18, 38), '#9ab7ea19')
  }
  layer('hills', () => {
    hillside([[-90,193],[160,196],[336,172],[421,193],[526,177],[688,206],[837,224],
      [997,253],[1126,245],[1287,187],[1410,212],[1591,177],[1860,194]], '#33466e','#7186b3',6)
    hillside([[-90,229],[172,186],[394,220],[514,202],[672,235],[802,230],[927,258],
      [1009,243],[1124,255],[1360,215],[1592,227],[1860,197]], '#2a416b','#516fa0',8)
    brush(.032)
  })
  layer('forest', () => {
    hillside([[-90,211],[255,247],[405,219],[580,267],[709,251],[854,278],
      [979,251],[1087,272],[1237,246],[1450,233],[1635,204],[1860,254]], '#283e69','#617eab',13,true)
    hillside([[-90,282],[175,254],[370,261],[501,278],[694,253],[808,273],[940,294],
      [1090,282],[1170,268],[1360,257],[1489,265],[1603,242],[1860,243]], '#192b4c','#455c88',18,true)
    tint('#273e6a29')
    brush(.032)
    // Low mist gathers in the saddles between the wooded ridges.
    tint(gradient(218,87,['#263d6430','#33497565','#6a80aa78']))
    for (const [x,y,w,h] of [[462,259,164,28],[605,234,143,24],[810,276,115,28],
      [937,291,163,24],[1052,256,135,22],[1135,280,91,24],[1365,247,143,19]]) {
      wash(x,y,w,h,'#9ab9e44c')
    }
  })

  // Source bounds and the actual warm window centres, local to each house.
  // Empty list = a closed, unlit storehouse.
  const buildings = [
    [10,79,525,240, [[.397,.80],[.47,.80],[.545,.80]]],
    [586,8,371,311, [[.435,.64],[.55,.64],[.5,.412]]],
    [1004,58,525,260, [[.247,.81],[.31,.81],[.379,.81]]],
    [13,367,501,305, [[.285,.435],[.615,.405],[.687,.405],[.487,.87]]],
    [610,362,314,310, []],
    [997,407,527,264, [[.411,.776],[.51,.776]]],
    [8,720,503,274, [[.225,.81],[.306,.81],[.657,.37],[.732,.37]]],
    [520,714,505,280, [[.21,.82],[.5,.82],[.79,.82]]],
    [1034,788,500,205, [[.285,.69]]],
  ]
  function house(type, x, y, width, brightness) {
    const [sx,sy,w,h,windows] = buildings[type]
    const height = width * h/w * (type === 3 ? .74 : .87)
    wash(x, y + .5, width*.64, height*.26, '#132645be')
    c.save()
    c.filter = "saturate(55%)"
    c.drawImage(images.houses,sx,sy,w,h,x-width/2,y-height,width,height)
    c.restore()
    c.save()
    c.globalCompositeOperation = 'source-over'
    c.globalAlpha = brightness
    for (const [u,v] of windows) {
      const cx = x + (u-.5)*width, cy = y - (1-v)*height
      // Different bays are shuttered in repeated cottages. At this distance
      // a lit shoji panel is only two or three screen pixels wide.
      const lit = (Math.round(u*100) + x) % 5 !== 0 || windows.length === 1
      const w = Math.max(1, width * .049), h = Math.max(1, Math.min(width * .08, height * .18))
      if (lit) wash(cx, cy, w*2.8, h*2, '#ff962e65')
      c.fillStyle = lit ? '#ffbd63' : '#2a344a'
      c.fillRect(cx - w/2, cy - h/2, w, h)
    }
    c.restore()
    for (let i = 0; i < 4; i++) {
      const dx = range(-.4,.4)*width
      wash(x + dx, y, range(.1,.35)*width, range(.035,.09)*height, '#9fafd9bb')
    }
  }
  function terrace(points, homes, distant) {
    const slope = contour(points)
    ground(slope, gradient(285,60, distant ? ['#7385a9','#384f75'] : ['#b1bbd6','#455b83']))
    const level = x => slope(x) + 4
    for (let x = start; x < end; x += range(6,21)) {
      const gap = Math.min(...homes.map(([id, cx, w]) => Math.abs(cx - x) - w*.42))
      if (!distant || gap < 2 || sin(x*.041) < -.65) continue
      const h = Math.min(gap*3, range(8, 21) * (1 + .25 * sin(x*.17)))
      if (h > 7) tree(Math.floor(random()*5), x, level(x) + range(-1, 4), h)
    }
    for (const [type,x,w,brightness] of homes) house(type,x,level(x),w,brightness)
    tint(distant ? '#4e65982c' : '#314b750f')
    for (let x = start; x < end; x += range(15,64)) {
      wash(x, level(x) + 8, range(20,100), 8, '#aec5ed57')
      if (random() < .5) tree(6,x,level(x)+6,range(4,9))
    }
  }
  layer('hamlet', () => {
    for (let x = start; x < end; x += range(5,17)) {
      const h = range(18,46) * (.79 + .26*cos(x*.043))
      tree(Math.floor(random()*5), x, 307 + 6*sin(x*.027), h)
    }
    tint('#293f68de')
    terrace([[-90,299],[325,301],[492,309],[637,309],[735,313],[857,310],[975,309],
      [1097,305],[1217,305],[1341,303],[1446,306],[1860,293]], [
      [8,636,25,.95],[5,796,32,.95],[1,856,18,.84],[6,1111,36,.95],
      [2,1246,39,.99],[7,1315,39,.96],
    ], true)
  })
  layer('village', () => {
    terrace([[-90,330],[380,314],[578,323],[695,316],[773,317],[890,314],
      [979,326],[1053,313],[1124,313],[1244,316],[1316,315],[1460,312],[1860,316]], [
      [4,730,14,0],[0,902,49,1],[2,1056,49,1],[3,1158,55,1],
    ], false)
    for (const [x,h,type] of [[479,50,1],[527,72,2],[677,55,2],[717,26,4],
      [854,42,2],[932,17,0],[1019,25,3],[1092,19,4],[1212,47,2],[1286,28,3],[1392,55,0]])
      tree(type,x,325,h)
    // Soft smoke trails are painted with the homes and stay anchored to the roofs.
    for (const [x,y,h] of [[730,304,35],[1159,291,45],[1247,293,25]]) {
      for (let i = 0; i < 32; i++) {
        const t = i/32
        wash(x+12*t+3*Math.sin(t*8), y-h*t, 3+12*t, 6+5*t, '#c3d5fa10')
      }
    }
    tint('#364e7627')
  })
  layer('banks', () => {
    const edge = contour([[-90,299],[80,277],[175,292],[272,313],[355,308],[497,332],[618,314],
      [820,333],[934,332],[1025,319],[1150,333],[1340,326],[1400,317],[1490,302],[1730,291],[1860,302]])
    for (const [x,h,type,spread] of [
      [58,157,2,1.1],[105,186,3,1],[174,92,1,1],[231,276,0,1.24],[288,103,4,.94],
      [341,125,2,1.12],[398,82,3,1],[456,95,2,1.14],[537,48,3,1],
      [1412,104,3,1],[1470,156,2,1.1],[1549,184,1,1.12],[1648,85,4,1],[1735,149,3,1],
    ]) tree(type,x,edge(x)+8,h,spread)
    for (const [x,h] of [[271,31],[307,16],[403,26],[450,37],[572,57],[1396,67],[1417,38],[1557,31]])
      tree(5,x,edge(x)+5,h)
    for (const [x,h] of [[199,20],[330,13],[389,15],[523,17],[560,12],[1390,15],[1520,18],[1630,22]])
      tree(6,x,edge(x)+4,h)
    tint('#12294850')
    // Rolling drifts with cool reflected light, and hollows under the trees.
    ground(edge,gradient(280,73,['#9daed1','#697fa6','#3b527e']))
    c.save()
    c.clip()
    for (let x = start; x < end; x += range(70,180)) {
      wash(x,edge(x),range(58,167),range(14,46),'#d7e0f88e')
      wash(x+83,edge(x)-2,range(32,97),range(9,26),'#1a305876')
    }
    c.restore()
    ground(x => edge(x) + 13 + 12*sin(x*.014),gradient(292,58,['#aabbd7','#435982']))
    // Curved, rim-lit folds of snow sweep in from either side of the valley.
    const drift = contour([[-90,302],[135,311],[330,312],[532,341],[659,321],
      [846,337],[1012,327],[1110,337],[1262,317],[1390,334],[1530,305],[1860,311]])
    for (let x = start; x < end; x++) {
      const y = Math.max(edge(x), drift(x))
      c.fillStyle = gradient(y, 23, ['#c6d3ed99','#8296bf66','#43588644'])
      c.fillRect(x,y,1,40)
    }
    brush(.024)
  })
  return packed.toDataURL('image/webp', .95)
}
