import { useCallback, useEffect, useRef, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import Logo from '/image/SPYGAMELOGO.png'
import places from './places.json'
import { draw, keyFor, maxSpies, standard } from './game'
import { createRoom, finish, joinRoom, removePlayer, start, watch } from './rooms'

const locations = Object.keys(places).sort((a, b) => a.localeCompare(b, 'pl'))
const storage = 'spy-room-v2'
function invitation() {
  const code = new URLSearchParams(window.location.search).get('pokoj')?.trim().toUpperCase()
  return /^[A-Z2-9]{6}$/.test(code) ? code : ''
}

function read() {
  const saved = JSON.parse(sessionStorage.getItem(storage) || 'null')
  const code = invitation()
  return code && code !== saved?.id ? null : saved
}

function clearInvite() {
  if (invitation()) window.history.replaceState(null, '', window.location.pathname)
}
const errorText = error => error.code || error instanceof TypeError
  ? 'Nie udało się połączyć z pokojem. Sprawdź połączenie i spróbuj ponownie.'
  : error.message

function Entry({ enter, run, busy }) {
  const [name, setName] = useState('')
  const [code, setCode] = useState(invitation)
  return <>
    <div className="badge">Gra dedukcyjna · online</div>
    <div className="radar"><img src={Logo} alt="" /></div>
    <h1>Szpieg<span>.</span></h1>
    <p className="intro">Jedno miejsce. Ukryte role. Kto blefuje?</p>
    <div className="panel stack">
      <form className="stack" onSubmit={e => {
        e.preventDefault()
        run(async () => enter(await joinRoom(code, name)))
      }}>
        <label>Twoje imię<input required maxLength={24} value={name} placeholder="np. Maja"
          autoComplete="off" onChange={e => setName(e.target.value)} /></label>
        <label>Kod pokoju<input required maxLength={6} value={code} placeholder="6 znaków"
          autoComplete="off" autoCapitalize="characters" onChange={e => setCode(e.target.value.trim().toUpperCase())} /></label>
        <button className="primary" disabled={busy}>Dołącz do gry <span aria-hidden="true">→</span></button>
      </form>
      <div className="divider">lub</div>
      <button disabled={busy} onClick={() => run(async () => enter(await createRoom()))}>Utwórz pokój jako mistrz gry</button>
      <p className="hint">Mistrz prowadzi grę dla co najmniej 2 graczy.</p>
    </div>
  </>
}

function Setup({ lobby, session, busy, run }) {
  const [place, setPlace] = useState(() => sessionStorage.getItem('spy-draft-' + session.id) || '')
  useEffect(() => {
    sessionStorage.setItem('spy-draft-' + session.id, place)
  }, [session.id, place])
  const [count, setCount] = useState(1)
  const size = Object.keys(lobby.players || {}).length
  const limit = maxSpies(size)
  const spies = Math.min(count, limit)
  const location = locations.find(value => keyFor(value) === keyFor(place)) || place.trim()
  const historyKey = storage + '-draws'
  function randomize() {
    const used = JSON.parse(sessionStorage.getItem(historyKey) || '[]')
    const result = draw(locations, used, location)
    sessionStorage.setItem(historyKey, JSON.stringify(result.used))
    setPlace(result.place)
  }
  return <section className="panel stack">
    <h2>Ustawienia rundy</h2>
    <label>Lokalizacja<input value={place} maxLength={60} list="places" autoComplete="off"
      onChange={e => setPlace(e.target.value)} placeholder="Wybierz lub wpisz własną" /></label>
    <datalist id="places">{locations.map(p => <option key={p}>{p}</option>)}</datalist>
    <button onClick={randomize} disabled={busy}>Losuj miejsce · {locations.length} lokalizacji</button>
    {limit > 1 && <label>Liczba szpiegów<select value={spies} onChange={e => setCount(Number(e.target.value))}>
      {[1,2,3].map(n => <option key={n}>{n}</option>)}
    </select></label>}
    <button className="primary" disabled={busy || !location || size < 2}
      onClick={() => run(async () => {
        await start(session, lobby, location, spies)
        sessionStorage.removeItem('spy-draft-' + session.id)
      })}>Rozpocznij rundę</button>
    <p className="hint">{size < 2 ? 'Czekaj na co najmniej 2 graczy.' : 'Po starcie zobaczysz pytania do tego miejsca.'}</p>
  </section>
}

function Briefing({ card, host, next, busy }) {
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    function hide() { if (document.hidden) setVisible(false) }
    document.addEventListener('visibilitychange', hide)
    return () => document.removeEventListener('visibilitychange', hide)
  }, [])
  const [index, setIndex] = useState(0)
  const [reveal, setReveal] = useState(false)
  if (!card) return <p>Odbieranie karty…</p>
  if (!host) return <section className="panel stack">
    <div className="badge">Prywatna karta</div>
    {visible ? <>
      <h2 className={card.spy ? 'spy' : 'place'}>{card.spy ? 'Jesteś szpiegiem' : card.place}</h2>
      <p>{card.spy ? 'Blefuj i spróbuj odgadnąć miejsce.' : 'Znasz lokalizację. Odpowiadaj dyskretnie i wypatruj szpiega.'}</p>
    </> : <p>Upewnij się, że tylko Ty widzisz ekran.</p>}
    <button className="primary" onClick={() => setVisible(!visible)}>{visible ? 'Ukryj kartę' : 'Pokaż moją rolę'}</button>
  </section>

  const questions = [...(Object.hasOwn(places, card.place) ? places[card.place] : []), ...standard]
  return <section className="panel stack">
    <div className="badge">Tylko dla mistrza gry</div>
    <h2 className="place">{card.place}</h2>
    <div className="question">
      <small>Pytanie {index + 1} / {questions.length}</small>
      <p aria-live="polite">{questions[index]}</p>
    </div>
    <div className="row">
      <button aria-label="Poprzednie pytanie" onClick={() => setIndex((index + questions.length - 1) % questions.length)}>←</button>
      <button onClick={() => setIndex((index + 1) % questions.length)}>Kolejne pytanie →</button>
    </div>
    {reveal && <p className="spy">{card.agents.length === 1 ? 'Szpieg' : 'Szpiedzy'} · {card.agents.join(', ')}</p>}
    <button onClick={() => setReveal(!reveal)}>{reveal ? 'Ukryj wynik' : 'Sprawdź, kto jest szpiegiem'}</button>
    <button className="primary" disabled={busy} onClick={next}>Zakończ rundę</button>
  </section>
}

function Room({ session, leave, run, busy }) {
  const [lobby, setLobby] = useState(null)
  const [card, setCard] = useState(null)
  const [copied, setCopied] = useState('')
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(''), 1800)
    return () => clearTimeout(timer)
  }, [copied])
  const { id, uid } = session
  useEffect(() => {
    const path = 'games/' + id
    const failed = () => leave('Nie udało się otworzyć pokoju.')
    const off = watch(path + '/lobby', data => {
      if (!data) return leave('Pokój został zamknięty lub wygasł.')
      if (data.host !== uid && !data.players?.[uid]) return leave('Nie jesteś już w tym pokoju.')
      setLobby(data)
    }, failed)
    const offCard = watch(path + '/cards/' + uid, setCard, failed)
    return () => { off(); offCard() }
  }, [id, uid, leave])

  if (!lobby) return <p>Łączenie z pokojem…</p>
  const host = lobby.host === uid
  const waiting = lobby.status === 'waiting'
  const players = Object.entries(lobby.players || {})
  const link = window.location.origin + window.location.pathname + '?pokoj=' + id
  async function copy(value) {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(value)
    } catch {
      window.prompt(value === id ? 'Skopiuj kod pokoju' : 'Skopiuj link do pokoju', value)
    }
  }
  return <>
    <div className="roomTitle"><img src={Logo} alt="" /><h1>Szpieg<span>.</span></h1></div>
    <section className="panel invitation">
      <div className="code">
        <div>
          <small>{host ? 'Mistrz gry' : lobby.players[uid]} · Kod pokoju</small>
          <strong>{id}</strong>
          <button onClick={() => copy(id)}>{copied === id ? 'Skopiowano' : 'Kopiuj kod'}</button>
        </div>
        {waiting && <QRCodeSVG value={link} level="M" marginSize={4} size={164}
          title="Zeskanuj, aby dołączyć do pokoju" />}
      </div>
      {waiting && <>
        <p className="hint">Zeskanuj kod QR i wpisz swoje imię.</p>
        <button onClick={() => copy(link)}>{copied === link ? 'Skopiowano!' : 'Kopiuj link do pokoju'}</button>
      </>}
    </section>
    <div className="badge">{waiting ? 'Poczekalnia' : 'Runda ' + lobby.round + ' · Szpiedzy: ' + lobby.count}</div>
    {waiting ? (host ? <Setup {...{ session, lobby, run, busy }} /> :
      <p className="panel">Jesteś w grze. Poczekaj na start rundy.</p>) :
      <Briefing key={lobby.round} host={host} busy={busy} card={card?.round === lobby.round ? card : null}
        next={() => run(() => finish(session, lobby.round))} />}
    <section className="panel roster">
      <h2>Gracze <span>· {players.length}</span></h2>
      {!players.length && <p>Podaj graczom kod pokoju.</p>}
      <ul>{players.map(([key, name]) => <li key={key}>
        <span>{name}{key === uid && ' (Ty)'}</span>
        {host && waiting && <button className="link" disabled={busy} onClick={() => run(() => removePlayer(session, key))}>Usuń</button>}
      </li>)}</ul>
    </section>
    {(waiting || host) && <button className="link" disabled={busy} onClick={() => {
      if (host && !window.confirm('Zamknąć pokój dla wszystkich graczy?')) return
      run(() => host ? finish(session, lobby.round, true) : removePlayer(session, uid))
    }}>{host ? 'Zamknij pokój' : 'Opuść pokój'}</button>}
  </>
}

function Rules() {
  return <details className="panel">
    <summary>Jak grać?</summary>
    <p>Każdy korzysta ze swojego urządzenia. Mistrz gry tworzy pokój. Pozostali skanują kod QR, otwierają link lub wpisują kod pokoju. Mistrz nie bierze udziału w losowaniu ról. Od 6 graczy może wybrać do 3 szpiegów.</p>
    <p>Mistrz wybiera miejsce i kolejno zadaje pytania. Gracze odpowiadają krótko, bez nazywania miejsca. Szpieg nie zna lokalizacji i próbuje ją odgadnąć.</p>
    <p>Powiedz „Wiem, kto jest szpiegiem” i wskaż gracza. Szpieg może wcześniej odgadnąć miejsce. Mistrz sprawdza role i kończy rundę.</p>
    <h3>Punkty zapiszcie samodzielnie</h3>
    <p>Trafne wskazanie · zgadujący +3, szpieg −2.<br/>Pomyłka · zgadujący −2, szpieg +3.<br/>Odgadnięcie miejsca · szpieg +4, pozostali −2.</p>
  </details>
}

export default function App() {
  const [session, setSession] = useState(read)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [online, setOnline] = useState(null)
  const lock = useRef(false)
  const leave = useCallback(message => {
    sessionStorage.removeItem('spy-draft-' + session.id)
    sessionStorage.removeItem(storage)
    clearInvite()
    setSession(null)
    setError(message)
  }, [session])
  useEffect(() => watch('.info/connected', setOnline, () => setOnline(false)), [])
  async function run(action) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    try { await action() }
    catch (e) { setError(errorText(e)) }
    finally { lock.current = false; setBusy(false) }
  }
  function enter(next) {
    clearInvite()
    sessionStorage.setItem(storage, JSON.stringify(next))
    setSession(next)
  }
  const controls = { run, busy: busy || !online }
  return <main className={session ? 'room' : 'home'}>
    {!session && <a className="more-games" href="https://rafael0oo.github.io/party_games_site/">
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="2" y="2" width="6" height="6" rx="1.5" />
        <rect x="12" y="2" width="6" height="6" rx="1.5" />
        <rect x="2" y="12" width="6" height="6" rx="1.5" />
        <rect x="12" y="12" width="6" height="6" rx="1.5" />
      </svg>
      Zobacz więcej gier
    </a>}
    {online !== true && <p role="status">{online === null ? 'Łączenie…' : 'Brak połączenia. Trwa ponawianie…'}</p>}
    {error && <p role="alert">{error}</p>}
    {session ? <Room {...controls} session={session} leave={leave} /> : <Entry {...controls} enter={enter} />}
    <Rules />
  </main>
}
