import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { draw, deal, join, shuffle, standard, keyFor } from './game.js'

const places = JSON.parse(readFileSync(new URL('./places.json', import.meta.url)))
const names = Object.keys(places)
const lobby = { host: 'host', round: 0, status: 'waiting', players: { a: 'Adam', b: 'Basia' } }
const order = ['a', 'b']

test('każda lokalizacja ma własne pytania bez nazwy miejsca', () => {
  assert.equal(new Set(names.map(keyFor)).size, 100)
  for (const [place, questions] of Object.entries(places)) {
    assert.equal(questions.length, 3)
    const all = [...questions, ...standard]
    assert.equal(new Set(all).size, all.length)
    for (const question of all) {
      assert.ok(question.endsWith('?'))
      assert.ok(!keyFor(question).includes(keyFor(place)), question)
    }
  }
})

test('losowanie nie powtarza miejsc w talii ani na granicy dwóch talii', () => {
  let used = []
  for (let i = 0; i < 201; i++) {
    const next = draw(names, used, '')
    assert.notEqual(next.place, used.at(-1))
    assert.ok(names.includes(next.place))
    used = next.used
    assert.equal(new Set(used).size, i % 100 + 1)
  }
})

test('dołączenie odrzuca zły kod, puste lub powtórzone imię i trwającą rundę', () => {
  assert.throws(() => join(null, 'c', 'Jan'))
  assert.throws(() => join(lobby, 'c', ' '))
  assert.throws(() => join(lobby, 'c', ' ADAM '))
  assert.throws(() => join({ ...lobby, status: 'playing' }, 'c', 'Jan'))
  assert.equal(join(lobby, 'c', ' Jan ').players.c, 'Jan')
})

test('szpieg nie otrzymuje lokalizacji, a poczekalnia nie zawiera kart', () => {
  const result = deal(lobby, 'host', 'Kino', 1, order)
  assert.deepEqual(result.cards.a, { spy: true, round: 1 })
  assert.deepEqual(result.cards.b, { place: 'Kino', round: 1 })
  assert.deepEqual(result.cards.host.agents, ['Adam'])
  assert.ok(!JSON.stringify(result.lobby).includes('Kino'))
  assert.throws(() => deal(result.lobby, 'host', 'Las', 1, order))
})

test('gra wymaga mistrza, lokalizacji, odpowiedniej liczby osób i aktualnego składu', () => {
  assert.throws(() => deal(lobby, 'a', 'Las', 1, order))
  assert.throws(() => deal(lobby, 'host', ' ', 1, order))
  assert.throws(() => deal({ ...lobby, players: { a: 'Adam' } }, 'host', 'Las', 1, ['a']))
  assert.throws(() => deal(lobby, 'host', 'Las', 2, order))
  assert.throws(() => deal(lobby, 'host', 'Las', 1, ['a', 'c']))
})

test('w grupie sześciu osób można wylosować trzech różnych szpiegów', () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f']
  const players = Object.fromEntries(ids.map(id => [id, id]))
  const { cards } = deal({ ...lobby, players }, 'host', 'Las', 3, shuffle(ids))
  assert.equal(new Set(cards.host.agents).size, 3)
  assert.equal(ids.filter(id => cards[id].spy).length, 3)
  assert.equal(ids.filter(id => cards[id].place === 'Las').length, 3)
})
