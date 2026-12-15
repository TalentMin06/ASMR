import { isInvite, roomSize } from '../shared/world'

function readRoom() {
  if (!location.hash.startsWith('#room=')) return undefined
  return location.hash.slice(6)
}

export function invites(switchRoom: () => void) {
  const el = (id: string) => document.getElementById(id)!
  const create = el('create-room'),
    copy = el('copy-link'),
    leave = el('public-room')
  const link = el('invite-link') as HTMLInputElement
  const status = el('room-status')
  let code = readRoom()
  const preview = location.hostname.endsWith('--preview.chatgpt.site')

  function note(message: string) {
    status.hidden = !message
    status.textContent = message
  }
  function showRoom() {
    const privateRoom = code !== undefined
    create.hidden = privateRoom
    copy.hidden = !isInvite(code)
    leave.hidden = !privateRoom
    link.hidden = true
    link.value = isInvite(code) ? location.origin + '/#room=' + code : ''
    el('private-badge').hidden = !privateRoom
    el('room-title').textContent = privateRoom ? 'Private room' : 'With friends'
    el('room-info').textContent = privateRoom
      ? 'Anyone with this link can join. Up to ' + roomSize + ' guests.'
      : 'Move to a separate room and invite friends by link.'
    note(privateRoom && preview ? 'This cloud preview is only accessible to its owner.' : '')
  }
  function navigate(next?: string) {
    history.pushState(null, '', next ? '/#room=' + next : '/')
    update()
  }
  function update() {
    if (code === readRoom()) return
    code = readRoom()
    showRoom()
    switchRoom()
  }
  window.addEventListener('hashchange', update)
  window.addEventListener('popstate', update)
  create.onclick = () => {
    const bytes = crypto.getRandomValues(new Uint8Array(16))
    navigate(Array.from(bytes, (n) => n.toString(16).padStart(2, '0')).join(''))
  }
  leave.onclick = () => navigate()
  copy.onclick = async () => {
    const url = link.value
    if (!url) return
    try {
      await navigator.clipboard.writeText(url)
      if (url === link.value)
        note(preview ? 'Copied. Only the preview owner can open this link.' : 'Invite link copied')
    } catch {
      if (url !== link.value) return
      link.hidden = false
      link.focus()
      link.select()
      note('Copy the selected link.' + (preview ? ' This preview is owner-only.' : ''))
    }
  }
  showRoom()
  return {
    get code() {
      return code
    },
    problem(error: string) {
      note(
        error === 'Room full'
          ? 'Room full. Reload when a spot opens.'
          : 'Invalid link. Ask for a new invitation.',
      )
    },
  }
}
