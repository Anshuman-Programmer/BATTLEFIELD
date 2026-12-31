// The controls over the picture: score, places, what to watch, and strikes. Every button has a sign and a tooltip.
// This file builds them; src/main.js says what they do.
import { icon } from './icons.js'

const PLACES = [
  ['battle', 'The front', 'Go to the hottest fight', '1'], ['field', 'Whole field', 'See the full map from above', '2'],
  ['trench', 'Trench', 'Look into the human trenches', '3'], ['strip', 'No man’s land', 'The craters between the lines', '4'],
  ['town', 'Town', 'The ruined town in the middle', '5'], ['street', 'Street', 'Stand in a street of the town', '6'],
  ['river', 'River', 'The big river and its bridge', '7'], ['farm', 'Farm', 'A farm beside the trenches', '8'],
  ['hills', 'Hills', 'Look over the field from the hills', '9'], ['north', 'North village', 'The village at the north end', '0'],
  ['south', 'South village', 'The village by the river', ''], ['rear', 'Rear village', 'The village behind the human lines', ''],
  ['camp', 'Camp', 'Tents and supplies of the humans', ''],
]
const HUMANS = [
  ['human', 'Soldier', 'Follow one soldier on foot'], ['tank', 'Tank', 'Follow a human tank'], ['mortar', 'Mortar', 'Watch the big mortar cannon'],
  ['jeep', 'Jeep', 'Follow a jeep'], ['truck', 'Truck', 'Follow a supply truck'],
]
const ROBOTS = [
  ['robot', 'Robot', 'Follow one robot on foot'], ['walker', 'Walker', 'Follow a big walking robot'], ['crawler', 'Tank', 'Follow a robot tank'],
  ['twin', 'Mortar', 'Watch the robots’ twin mortar'], ['scout', 'Scout car', 'Follow a robot scout car'], ['hauler', 'Truck', 'Follow a robot truck'],
]
const STRIKES = [
  ['id="shell" aria-pressed="false"', 'shell', 'Shell', 'Turn on, then click the ground to hit it', 'X'],
  ['id="barrage"', 'barrage', 'Barrage', 'Many shells on the middle of the screen', 'B', true],
  ['data-raid="0"', 'raid0', 'Air raid', 'Human bombers hit the middle of the screen', 'N', true],
  ['data-raid="1"', 'raid1', 'Robot raid', 'Robot bombers hit the middle of the screen', 'M', true],
]
const CAMERA = [
  ['Equal', 'closer', 'Zoom in', 'Hold to go closer. Or scroll', '+'], ['Minus', 'further', 'Zoom out', 'Hold to go further away. Or scroll', '−'],
  ['KeyQ', 'left', 'Turn left', 'Hold to turn. Or drag with the right button', 'Q'], ['KeyE', 'right', 'Turn right', 'Hold to turn. Or drag with the right button', 'E'],
  ['KeyR', 'higher', 'Look from higher', 'Hold to see the field more from above', 'R'], ['KeyF', 'lower', 'Look from lower', 'Hold to go down to the ground', 'F'],
]
const button = (attrs, sign, name, tell, key = '', label = false) =>
  `<button type="button" ${attrs} aria-label="${name}" data-tip="${tell}"${key ? ` data-key="${key}" aria-keyshortcuts="${key}"` : ''}>${icon(sign)}${label ? `<b>${name}</b>` : ''}</button>`
const watch = ([name, title, tell]) => button(`data-watch="${name}"`, name, title, tell, '', true)

const side = (army, sign, name) => `
  <div class="side ${army}">
    <span class="badge">${icon(sign)}</span>
    <span class="count" data-tip="${name} fighting right now" data-name="${name}"><i>${name}</i><b id="${army}">0</b></span>
    <span class="count lost" data-tip="${name} killed so far" data-name="${name} lost">${icon('lost')}<b id="${army}Lost">0</b></span>
  </div>`

document.body.insertAdjacentHTML('beforeend', `
  <header class="hud" id="score">
    ${side('humans', 'human', 'Humans')}
    <div class="balance" data-name="Balance" data-tip="Who has more fighters left"><span id="share"></span></div>
    ${side('robots', 'robot', 'Robots')}
  </header>
  <nav class="hud plate" id="places" aria-label="Places to look">${PLACES.map(([p, name, tell, key]) => button(`data-place="${p}"`, p, name, tell, key)).join('')}</nav>
  <div class="hud plate" id="tools">
    ${button('id="edge" aria-pressed="true"', 'edge', 'Smoke edge', 'Hide the edge of the map in smoke', 'G')}
    ${button('id="hide"', 'hide', 'Hide controls', 'Clear the screen. Press H to bring them back', 'H')}
    <a class="button" href="/about" target="_blank" aria-label="About" data-tip="How it works and all controls">${icon('about')}</a>
    <span class="stat" data-name="Craters" data-tip="Shell holes in the ground">${icon('crater')}<b id="craters">0</b></span>
    <span class="stat" data-name="Speed" data-tip="Pictures drawn every second">${icon('speed')}<b id="fps">0</b></span>
  </div>
  <div class="hud plate" id="camera" role="group" aria-label="Camera">${CAMERA.map(([code, sign, name, tell, key]) => button(`data-hold="${code}"`, sign, name, tell, key)).join('')}</div>
  <div class="hud plate" id="hint" role="note" hidden>
    <p class="mouse"><span><b>Drag</b> to move</span><span><b>Right-drag</b> to turn</span><span><b>Scroll</b> to zoom</span><span><b>Click a fighter</b> to follow</span></p>
    <p class="touch"><span><b>One finger</b> to move</span><span><b>Two fingers</b> to zoom and turn</span><span><b>Tap a fighter</b> to follow</span></p>
    <button type="button" id="known"><b>Got it</b></button>
  </div>
  <div class="hud" id="dock">
    <section class="plate humans" aria-label="Watch the humans"><h2>Humans</h2><div>${HUMANS.map(watch).join('')}${button('id="bomber"', 'bomber', 'Bomber', 'Fly along with a bomber', '', true)}</div></section>
    <section class="plate strikes" aria-label="Strikes"><h2>Strikes</h2><div>${STRIKES.map(([attrs, sign, name, tell, key, here]) => button(`${attrs}${here ? ' data-here' : ''}`, sign, name, tell, key, true)).join('')}</div></section>
    <section class="plate robots" aria-label="Watch the robots"><h2>Robots</h2><div>${ROBOTS.map(watch).join('')}</div></section>
  </div>
  <div id="reticle" aria-hidden="true"></div>
  <div id="tip" role="tooltip" hidden></div>`)

// --- Tooltips: after a moment's rest on a button, and at once from one to the next. ---
const tip = document.getElementById('tip')
let on = null, wait = 0, left = 0
function show(el) {
  on = el
  const title = el.dataset.name ?? el.getAttribute('aria-label')
  tip.innerHTML = `<strong>${title}</strong>${el.dataset.key ? `<kbd>${el.dataset.key}</kbd>` : ''}<span>${el.dataset.tip}</span>`
  tip.hidden = false
  const box = el.getBoundingClientRect(), own = tip.getBoundingClientRect(), gap = 10
  // Beside the column of places, below what is at the top, above what is at the bottom.
  let x = box.left + box.width / 2 - own.width / 2, y = box.top > innerHeight / 2 ? box.top - own.height - gap : box.bottom + gap
  const dock = el.closest('#dock section')
  if (dock) y = dock.getBoundingClientRect().top - own.height - gap
  if (el.closest('#places') && innerWidth > 760) { x = box.right + gap; y = box.top + box.height / 2 - own.height / 2 }
  tip.style.transform = `translate(${Math.round(Math.min(Math.max(x, 8), innerWidth - own.width - 8))}px, ${Math.round(Math.min(Math.max(y, 8), innerHeight - own.height - 8))}px)`
  document.body.classList.toggle('here', 'here' in el.dataset)
}
function hide() {
  clearTimeout(wait)
  if (on) left = performance.now()
  on = null; tip.hidden = true
  document.body.classList.remove('here')
}
const tipped = (e) => e.target.closest?.('[data-tip]')
document.addEventListener('pointerover', (e) => {
  const el = tipped(e)
  if (el === on || e.pointerType === 'touch') return
  hide()
  if (el) { if (performance.now() - left < 300) show(el); else wait = setTimeout(show, 260, el) }
})
document.addEventListener('focusin', (e) => { const el = tipped(e); if (el?.matches(':focus-visible')) { hide(); show(el) } })
document.addEventListener('focusout', hide)
document.documentElement.addEventListener('pointerleave', hide)

// --- Which place or fighter is on the screen, until the visitor moves the camera. ---
const mark = (el) => { for (const b of document.querySelectorAll('.hud [aria-current]')) b.removeAttribute('aria-current'); el?.setAttribute('aria-current', 'true') }
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('.hud button')
  if (!b) return
  if (b.matches('[data-place], [data-watch], #bomber')) mark(b)
  if ('here' in b.dataset) {
    b.classList.remove('fired'); void b.offsetWidth; b.classList.add('fired')
    document.body.classList.remove('struck'); void b.offsetWidth; document.body.classList.add('struck')
  }
})
/** The camera has left the place or the fighter. */
export const release = () => mark(null)

// --- How to move, for those who are here for the first time. ---
const hint = document.getElementById('hint')
let going = 0
const known = () => { hint.hidden = true; try { localStorage.setItem('knows-the-controls', '1') } catch { /* Then it is told again next time. */ } }
document.getElementById('known').onclick = known
/** The visitor has moved the camera: soon there is no more need to say how. */
export const used = () => { if (!hint.hidden && !going) going = setTimeout(known, 7000) }

// --- Keys do what the buttons do. ---
const toggle = () => { hide(); document.body.classList.toggle('bare') }
document.getElementById('hide').onclick = toggle
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
  const key = e.key.toUpperCase()
  if (key === 'H') return toggle()
  if (key === 'ESCAPE') return hide()
  document.querySelector(`.hud button[data-key="${CSS.escape(key)}"]`)?.click()
})

/** How the armies stand: the bar between the two numbers. */
export function balance(humans, robots) {
  document.getElementById('share').style.transform = `scaleX(${humans / Math.max(humans + robots, 1)})`
}
/** The field is ready to be seen. */
export function open() {
  const screen = document.getElementById('loading')
  document.body.classList.remove('waiting')
  screen.classList.add('done')
  try { hint.hidden = !!localStorage.getItem('knows-the-controls') } catch { hint.hidden = false }
  setTimeout(() => screen.remove(), 700)
}
