import { customAlphabet, nanoid } from 'nanoid'
import { onValue, ref, runTransaction } from 'firebase/database'
import { db } from './firebase'
import { deal, join, shuffle } from './game'

const code = customAlphabet('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 6)
const room = id => ref(db, 'games/' + id)
export const watch = (path, receive, error) =>
  onValue(ref(db, path), snap => receive(snap.val()), error)

// Keep the initial snapshot cached through retries, including on a fresh client.
async function change(target, transform) {
  let unsubscribe
  let failure
  try {
    await new Promise((resolve, reject) => {
      unsubscribe = onValue(target, resolve, reject)
    })
    const result = await runTransaction(target, current => {
      try { return transform(current) }
      catch (error) {
        failure = error
        return undefined
      }
    }, { applyLocally: false })
    if (!result.committed) throw failure || Error('Pokój uległ zmianie. Spróbuj ponownie.')
  } finally {
    unsubscribe?.()
  }
}

export async function createRoom() {
  const id = code()
  const uid = nanoid()
  const createdAt = Date.now()
  await change(room(id), current => current ? undefined : {
    createdAt, lobby: { host: uid, status: 'waiting', round: 0 },
  })
  return { id, uid }
}

export async function joinRoom(id, name) {
  if (!/^[A-Z2-9]{6}$/.test(id)) throw Error('Kod pokoju ma 6 znaków.')
  const uid = nanoid()
  await change(room(id + '/lobby'), lobby => join(lobby, uid, name))
  return { id, uid }
}

export function removePlayer({ id, uid }, player) {
  return change(room(id + '/lobby'), lobby => {
    if (!lobby || lobby.status !== 'waiting' || (uid !== player && lobby.host !== uid)) return
    const players = { ...lobby.players }
    delete players[player]
    return { ...lobby, players }
  })
}

export function start({ id, uid }, lobby, place, count) {
  const order = shuffle(Object.keys(lobby.players || {}))
  return change(room(id), game => {
    if (game?.lobby?.round !== lobby.round) return
    return { ...game, ...deal(game.lobby, uid, place, count, order) }
  })
}

export function finish({ id, uid }, round, close = false) {
  return change(room(id), game => {
    if (game?.lobby?.host !== uid || game.lobby.round !== round) return
    if (close) return null
    if (game.lobby.status !== 'playing') return
    return { ...game, cards: null, lobby: { ...game.lobby, status: 'waiting', count: null } }
  })
}
