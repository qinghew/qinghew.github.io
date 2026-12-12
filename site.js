const root = document.documentElement
const theme = document.querySelector('#theme')
try { root.classList.toggle('dark', localStorage.theme === 'dark') } catch {}
theme.onclick = () => {
  const dark = root.classList.toggle('dark')
  try { localStorage.theme = dark ? 'dark' : 'light' } catch {}
  draw()
}

const filters = document.querySelectorAll('.filters button')
for (const button of filters) button.onclick = () => {
  for (const item of filters) item.setAttribute('aria-pressed', item === button)
  for (const paper of document.querySelectorAll('[data-year]')) {
    paper.hidden = button.textContent !== 'All' && paper.dataset.year !== button.textContent
  }
}

const anchors = [...document.querySelectorAll('nav a')]
function trackSection() {
  const active = anchors.filter(a => document.querySelector(a.hash).getBoundingClientRect().top <= 125).pop()
  for (const a of anchors) a.classList.toggle('active', a === active)
}
addEventListener('scroll', trackSection, { passive:true })
addEventListener('resize', trackSection)
trackSection()

const canvas = document.querySelector('canvas')
const ctx = canvas.getContext('2d')
const pause = document.querySelector('#pause')
const motion = matchMedia('(prefers-reduced-motion: reduce)')
let playing = !motion.matches, visible = false, frame, last = 0
const {sin, cos, PI, sqrt, random} = Math
let yaw = 0, pitch = .32, drag = null, speed = 0
const slider = document.querySelector('#denoise')
let shape = 0, progress = playing ? 0 : 1, generating = playing

// Fixed Gaussian samples keep scrubbing reversible.
function gaussian() {
  return .72 * sqrt(-2*Math.log(1-random())) * cos(2*PI*random())
}
slider.oninput = () => {
  generating = false
  progress = slider.valueAsNumber / 100
  draw()
}
document.querySelector('#generate').onclick = morph

// Coordinates are in model space, with positive Y pointing down.
// Samples 7000–10499 form the contrasting details on each sculpture.
function temple(i,t,v) {
  const circle = (r,y) => [r*sin(t),y,r*cos(t)]
  if(i<6000) {
    const tier = Math.floor(i/2000)
    const u = random(), radius = 1.05+.19*tier
    const start = tier ? .63+.16*tier : .06
    const h = tier ? .34 : .75
    const r = start+(radius-start)*u
    const a = Math.round(t*48/PI)*PI/48
    return [r*sin(a),-.73+tier*.46-h*(1-u)**2+.035*u,r*cos(a)]
  }
  if(i<6700) {
    const a = Math.round(t*8/PI)*PI/8
    return [1.06*sin(a)+.028*cos(v),.22+random()*.68,1.06*cos(a)+.028*sin(v)]
  }
  if(i<7000) return circle(.075*sin(v),-1.48-random()*.26)
  if(i<8200) {
    const tier = i%3
    return circle(1.05+.19*tier,-.7+tier*.46+.045*random())
  }
  if(i<9100) return circle(.98,.27+random()*.61)
  const level = i%3
  const a = Math.round(t*32/PI)*PI/32
  const r = 1.3+.18*level
  if(i<10100) return circle(r,.92+.19*level+.04*random())
  return [r*sin(a),.92+.19*level-.15*random(),r*cos(a)]
}

function whale(i,t,v) {
  const u = random(), side = i%2 ? 1 : -1
  if(i<5500 || i>=7900) {
    const x = -1.74+3*u
    const r = .79*sqrt(1-(2*u-1)**2)*(1.17-u)
    const a = i<5500 ? PI*(.88+1.24*random()) : PI*(.12+.76*random())
    return [x,.16-.95*u**5+r*sin(a),r*cos(a)]
  }
  if(i<6500) return [1.24+u*.49+.16*sin(PI*u)*cos(t),-.76-.48*u+.12*sin(t)*sin(PI*u),side*u*.72]
  if(i<7000) return [.15+.33*u,-.28-.37*u+.1*cos(t),.05*sin(t)]
  if(i<7700) return [-.58+u*.9,.35+.83*u+.18*sin(PI*u)*cos(t),side*(.46+.48*u)]
  return [-1.15+.06*cos(t),.08+.06*sin(t),side*.61]
}

// Surface samplers in model space. The last third of each cloud is the accent layer.
function orb(x,y,z,rx,ry=rx,rz=rx,angle=0) {
  const a=random()*2*PI, h=2*random()-1, radius=sqrt(1-h*h)
  const u=radius*cos(a)*rx, v=h*ry
  return [x+u*cos(angle)-v*sin(angle),y+u*sin(angle)+v*cos(angle),z+radius*sin(a)*rz]
}

// A half twist joins the two sides of the strip into one continuous surface.
function mobius(i,t) {
  const v = i<7000 ? random()*2-1 : (i%2 ? 1 : -1)*(.97+.03*random())
  const radius = 1.24+.51*v*cos(t/2)
  return [radius*cos(t),radius*sin(t),.51*v*sin(t/2)]
}

const systems=[[0,0,.12,.26],[-1.17,0,.14,.16],[1.17,0,-.13,.16],[-.7,-.85,.45,.14],[.7,-.85,-.45,.14],[0,-.77,.04,.09],[-.68,.8,-.4,.11],[.68,.8,.4,.11],[0,1.4,.2,.16],[-.51,1.4,.1,.06],[.51,1.4,-.1,.06]]
function orbits(i,t) {
  if(i>=7000) return orb(...systems[i<7800?0:i%systems.length])
  const k=i%9, radius=k<3?1.74:k<6?1.16:.58
  const center=k<3?0:k<6?(k%2?-.58:.58):(k-7)*1.16
  const tilt=[.07,.07,.07,-.51,.51,-.51,.65,-.48,.65][k]
  return [center+radius*cos(t),radius*sin(t)*cos(tilt),radius*sin(t)*sin(tilt)]
}
function galaxy(i) {
  if(i<1800) return [.23*gaussian(),.19*gaussian(),.23*gaussian()]
  const r=.16+random()*1.68
  const angle=3.6*Math.log(1+r)+(i%3)*2*PI/3+gaussian()*(i < 7000 ? .17 : .4)
  return [r*cos(angle),r*sin(angle),gaussian()*.11]
}
function leaf(i,t) {
  const u=random()
  let v=2*random()-1
  if(i>=7000) v=i<8360?0:Math.sign(v)*random()
  const along=i<8360?u:(1+Math.floor(u*11))/13+.11*Math.abs(v)
  const width=sin(PI*along)**.87
  const x=(along-.5)*3.6, y=v*width*.76
  return [x,y,.51*v*v*width+.25*sin(x*2)+.18*x*v+.033*cos(t)]
}

const scenes = [
  ['Cosmic orbits',orbits,0,0],
  ['Spiral galaxy',galaxy,.68,-.45],
  ['Leaf',leaf,.15,-.72],
  ['Temple of Heaven', temple, -.14, 0],
  ['Whale', whale, -.32, -.1],
  ['Saturn', (i,t,v,planet)=>planet, .32, -.43],
  ['Möbius strip',mobius,.94,-.42],
]
pitch = scenes[0][2]
function labelScene() {
  canvas.title = scenes[shape][0] + ' · Drag to rotate · Click to generate'
  canvas.setAttribute('aria-label',canvas.title + '. Arrow keys rotate. Enter changes shape.')
}
labelScene()

const points = Array.from({length:10500}, (_,i) => {
  const t = random()*2*PI, v = random()*2*PI
  const ring = i >= 7000
  const y = random()*2-1
  const r = ring ? 1.32 + .64*random() : sqrt(1-y*y)
  const planet = [r*cos(t),ring ? .018*y : y,r*sin(t)]
  return {eye:i>=7700 && i<7900,forms:scenes.map(([,sample])=>sample(i,t,v,planet)),noise:[gaussian(),gaussian(),gaussian()],size:1+random()*1.35,ring}
})
function morph() {
  generating = playing && visible
  shape = (shape+1)%scenes.length
  pitch = scenes[shape][2]
  speed = 0
  labelScene()
  progress = generating ? 0 : 1
  yaw = 0
  draw()
}
function draw() {
  const w = canvas.width, h = canvas.height
  const unit = Math.min(w/4.2,h/4.05)
  const dark = root.classList.contains('dark')
  const cy = cos(yaw), sy = sin(yaw), cx = cos(pitch), sx = sin(pitch)
  const signal = sin(progress*PI/2)
  const noise = cos(progress*PI/2)
  slider.value = Math.round(progress*100)
  ctx.clearRect(0,0,w,h)
  ctx.save()
  ctx.translate(w/2,h/2)
  ctx.rotate(scenes[shape][3])
  ctx.scale(unit,unit)
  ctx.fillStyle = dark ? '#ff773c' : '#ea4812'
  let usingRingColor = false
  for(const p of points) {
    const a = p.noise, b = p.forms[shape]
    const x = a[0]*noise+b[0]*signal
    const y = a[1]*noise+b[1]*signal
    const z = a[2]*noise+b[2]*signal
    const X = x*cy-z*sy, depth = z*cy+x*sy
    const Y = y*cx-depth*sx, Z = depth*cx+y*sx
    const behind = (scenes[shape][0]==='Saturn' && p.ring && Z<0 && X*X+Y*Y<1) ||
      (scenes[shape][1]===whale && p.eye && z*cy*cx<0)
    if(p.ring && !usingRingColor) {
      ctx.fillStyle = dark ? '#ffdbb5' : '#382e27'
      usingRingColor = true
    }
    const size = p.size*(1+(shape < 3 ? .13 : .22)*Z)/100
    ctx.globalAlpha = (behind ? Math.min(1,noise*4) : 1) * Math.min(1,Math.max(shape < 3 ? .32 : .12,.60+.28*Z-.12*Y))
    ctx.fillRect(X,Y,size,size)
  }
  ctx.restore()
}
new ResizeObserver(() => {
  const dpr = Math.min(devicePixelRatio,2)
  canvas.width = canvas.clientWidth*dpr
  canvas.height = canvas.clientHeight*dpr
  draw()
}).observe(canvas)
canvas.onpointerdown = e => {
  if(!e.isPrimary) return
  canvas.setPointerCapture(e.pointerId)
  drag = {x:e.clientX,y:e.clientY,distance:0}
  speed = 0
}
canvas.onpointermove = e => {
  if(!drag || !e.isPrimary) return
  const dx = e.clientX-drag.x, dy = e.clientY-drag.y
  drag.distance += Math.hypot(dx,dy)
  drag.x = e.clientX
  drag.y = e.clientY
  yaw -= dx*.012
  pitch -= dy*.012 + (e.pointerType === "touch" ? dx*.006 : 0)
  speed = Math.max(-.12,Math.min(.12,-dx*.01))
  draw()
}
canvas.onpointerup = e => {
  if(!e.isPrimary) return
  if(drag && drag.distance<5) morph()
  drag = null
}
canvas.onpointercancel = () => { drag = null }
canvas.onkeydown = e => {
  if(e.key==='Enter' || e.key===' ') morph()
  else if(e.key==='ArrowLeft') yaw += .2
  else if(e.key==='ArrowRight') yaw -= .2
  else if(e.key==='ArrowUp') pitch += .2
  else if(e.key==='ArrowDown') pitch -= .2
  else return
  e.preventDefault()
  draw()
}
function tick(now) {
  if(now-last >= 30) {
    const dt = Math.min(now-last,65)
    last = now
    if(generating) {
      progress = Math.min(1,progress+dt/2100)
      if(progress===1) generating = false
    }
    if(!drag) {
      const model = scenes[shape][1]
      let rotation = .006
      if(model === leaf || model === temple) rotation = .005*cos(now/2800)
      else if(model === galaxy || model === whale) rotation = .004*cos(now/3500)
      yaw += (speed + rotation)*dt/33
      speed *= .93
    }
    draw()
  }
  frame = requestAnimationFrame(tick)
}
function sync() {
  cancelAnimationFrame(frame)
  pause.textContent = playing ? 'Ⅱ' : '▶'
  pause.title = playing ? 'Pause animation' : 'Play animation'
  pause.setAttribute('aria-label',pause.title)
  if(playing && visible) frame = requestAnimationFrame(tick)
}
pause.onclick = () => { playing = !playing; sync() }
motion.onchange = () => { playing = !motion.matches; sync() }
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting
  sync()
}).observe(canvas)

// Keep the last known count visible while the GitHub API refreshes.
const hour = 3600000
async function refreshStars(link) {
  const repo = link.pathname.slice(1).replace(/\/$/, '')
  const key = 'stars:' + repo
  const count = link.querySelector('.count')
  const show = value => {
    count.textContent = value.toLocaleString('en-US')
    link.setAttribute('aria-label', 'Code on GitHub, ' + value + ' stars')
  }
  show(Number(count.textContent.replaceAll(',', '')))
  try {
    const cached = JSON.parse(localStorage.getItem(key))
    if (Number.isInteger(cached?.value)) {
      show(cached.value)
      if (Date.now() - cached.time < hour) return
    }
  } catch {}
  try {
    const response = await fetch('https://api.github.com/repos/' + repo, {
      signal: AbortSignal.timeout(10000)
    })
    if (!response.ok) return
    const { stargazers_count: value } = await response.json()
    if (!Number.isInteger(value)) return
    show(value)
    localStorage.setItem(key, JSON.stringify({value, time: Date.now()}))
  } catch { /* Offline, rate limited, or storage disabled. */ }
}
function updateStars() {
  document.querySelectorAll('.refs .code').forEach(refreshStars)
}
updateStars()
setInterval(updateStars, hour)
