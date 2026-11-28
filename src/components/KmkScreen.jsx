import { useEffect, useRef, useState } from 'react'
import { setKmkPicks, setKmkRevealed, setRoomStatus, startKmk } from '../lib/room'
import { randomPeople, wikiUrl } from '../lib/wikipedia'
import { imageUrl, openExternal } from '../discord'
import { sfx } from '../sounds'

const FATES = [
  { key: 'kiss', label: '💋 Kiss' },
  { key: 'marry', label: '💍 Marry' },
  { key: 'kill', label: '🔪 Kill' },
]

function isComplete(picks) {
  const labels = Object.values(picks ?? {})
  return FATES.every(({ key }) => labels.includes(key))
}

export default function KmkScreen({ room, roomCode, playerId }) {
  const isHost = room.hostId === playerId
  const people = room.kmk?.people ?? []
  const allPicks = room.kmk?.picks ?? {}
  const myPicks = allPicks[playerId] ?? {}
  const revealed = Boolean(room.kmk?.revealed)

  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const players = Object.entries(room.players ?? {}).sort(
    ([, a], [, b]) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0),
  )
  const participants = players.filter(([, p]) => p.connected !== false)
  const doneCount = participants.filter(([id]) => isComplete(allPicks[id])).length
  const everyoneDone =
    participants.length > 0 &&
    participants.every(([id]) => isComplete(allPicks[id]))

  // Reveal is sticky per trio: once everyone connected has locked in,
  // any client may flip it (idempotent), and late joiners wait for the
  // next trio instead of un-revealing this one.
  useEffect(() => {
    if (everyoneDone && !revealed) setKmkRevealed(roomCode)
  }, [everyoneDone, revealed, roomCode])

  // Sound cues: pop when someone locks in, flourish on reveal
  const prevRef = useRef({ done: 0, revealed: false })
  useEffect(() => {
    const prev = prevRef.current
    if (revealed && !prev.revealed) sfx.roundOver()
    else if (doneCount > prev.done) sfx.vote()
    prevRef.current = { done: doneCount, revealed }
  }, [doneCount, revealed])

  function assign(personIdx, fate) {
    if (revealed) return
    const next = {}
    // keep existing picks except the fate being (re)assigned
    Object.entries(myPicks).forEach(([idx, label]) => {
      if (label !== fate && Number(idx) !== personIdx) next[idx] = label
    })
    next[personIdx] = fate
    setKmkPicks(roomCode, playerId, next)
  }

  async function nextTrio() {
    setBusy(true)
    setError(null)
    try {
      const trio = await randomPeople(3)
      await startKmk(roomCode, trio)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const iAmDone = isComplete(myPicks)

  return (
    <main className="shell shell-wide">
      <h1>💋 💍 🔪</h1>
      <p className="muted">
        {revealed
          ? 'The votes are in!'
          : iAmDone
            ? `Locked in — waiting for the others (${doneCount}/${participants.length})`
            : 'Deal each of the three exactly one fate. Picks stay secret until everyone locks in.'}
      </p>

      <div className="board kmk-board">
        {people.map((person, idx) => (
          <div key={idx} className="card">
            {person.thumbnailUrl ? (
              <img
                className="card-img"
                src={imageUrl(person.thumbnailUrl)}
                alt={person.title}
              />
            ) : (
              <div className="card-img mystery">–</div>
            )}
            <div className="card-body">
              <div className="card-character">{person.title}</div>
              <div className="card-player">{person.description}</div>
              <button
                className="wiki-link"
                onClick={() => openExternal(wikiUrl(person.title))}
              >
                Wikipedia ↗
              </button>
              {!revealed && (
                <div className="fate-row">
                  {FATES.map(({ key, label }) => (
                    <button
                      key={key}
                      className={`fate ${myPicks[idx] === key ? 'sel' : ''}`}
                      onClick={() => assign(idx, key)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
              {revealed && (
                <div className="fate-results">
                  {FATES.map(({ key, label }) => {
                    const voters = players.filter(
                      ([id]) => (allPicks[id] ?? {})[idx] === key,
                    )
                    if (voters.length === 0) return null
                    return (
                      <div key={key} className="fate-result-row">
                        <span>{label.split(' ')[0]}</span>
                        {voters.map(([id, p]) => (
                          <span
                            key={id}
                            className="fate-voter"
                            style={p.color ? { borderColor: p.color } : undefined}
                          >
                            {p.name}
                          </span>
                        ))}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {error && <p className="error">{error}</p>}

      {isHost ? (
        <>
          <button className="primary" onClick={nextTrio} disabled={busy}>
            {busy ? 'Drawing…' : revealed ? 'Next 3' : 'Skip these 3'}
          </button>
          <button className="ghost" onClick={() => setRoomStatus(roomCode, 'lobby')}>
            Back to lobby
          </button>
        </>
      ) : (
        revealed && <p className="muted">Waiting for the host to deal the next 3…</p>
      )}
    </main>
  )
}
