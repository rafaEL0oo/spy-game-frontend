export const standard = [
  'Co robisz tu zaraz po przyjściu?',
  'Jaką porę dnia wybierasz na wizytę?',
  'Co mogłoby cię tutaj zaskoczyć?',
  'Jak się tu ubierasz?',
  'Czy wolisz przyjść tu w grupie?',
  'Co najczęściej słychać w tym miejscu?',
  'Jak długo zwykle tu zostajesz?',
  'Co zapamiętasz po pierwszej wizycie?',
]

export function shuffle(items) {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

export function draw(pool, used, previous) {
  const available = pool.filter(place => !used.includes(place) && place !== previous)
  const choices = available.length ? available : pool.filter(place => place !== previous && place !== used.at(-1))
  const place = choices[Math.floor(Math.random() * choices.length)]
  return { place, used: [...(available.length ? used : []), place] }
}

export const maxSpies = count => count < 6 ? 1 : 3
export const keyFor = text => text.trim().normalize('NFC').toLowerCase()

export function join(lobby, id, name) {
  if (!lobby?.host) throw Error('Nie znaleziono pokoju. Sprawdź kod.')
  if (lobby.status !== 'waiting') throw Error('Runda już trwa. Poczekaj na kolejną.')
  if (!name.trim()) throw Error('Podaj swoje imię.')
  const players = lobby.players || {}
  if (Object.values(players).some(p => keyFor(p) === keyFor(name))) {
    throw Error('To imię jest już zajęte. Wybierz inne.')
  }
  return { ...lobby, players: { ...players, [id]: name.trim() } }
}

export function deal(lobby, host, place, count, order) {
  if (lobby?.host !== host || lobby.status !== 'waiting') throw Error('Nie można rozpocząć rundy.')
  if (!place.trim()) throw Error('Wybierz lokalizację.')
  const ids = Object.keys(lobby.players || {})
  if (ids.length < 2 || !Number.isInteger(count) || count < 1 || count > maxSpies(ids.length)) {
    throw Error('Sprawdź liczbę graczy i szpiegów.')
  }
  if (order.length !== ids.length || !ids.every(id => order.includes(id))) {
    throw Error('Skład się zmienił. Spróbuj ponownie.')
  }
  const round = lobby.round + 1
  const cards = { [host]: { round, place, agents: order.slice(0, count).map(id => lobby.players[id]) } }
  order.forEach((id, i) => {
    cards[id] = i < count ? { round, spy: true } : { round, place }
  })
  return { lobby: { ...lobby, round, count, status: 'playing' }, cards }
}
