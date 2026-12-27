// Light and dark toggle: the [data-look-toggle] button or the L key. Dark by default, like the games.
const KEY = 'games_hub_look'
const root = document.documentElement
const button = document.querySelector('[data-look-toggle]')

function read() {
  try { return localStorage.getItem(KEY) } catch { return null }
}

function apply(look) {
  root.dataset.look = look
  button.textContent = look === 'dark' ? 'Light mode' : 'Dark mode'
}

function toggle() {
  const look = root.dataset.look === 'dark' ? 'light' : 'dark'
  apply(look)
  try { localStorage.setItem(KEY, look) } catch { /* storage is blocked, so the choice lasts for this page */ }
}

apply(read() === 'light' ? 'light' : 'dark')
button.hidden = false
button.addEventListener('click', toggle)
addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() === 'l' && !e.ctrlKey && !e.metaKey && !e.altKey) toggle()
})
