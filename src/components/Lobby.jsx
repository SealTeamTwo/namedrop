import { useState } from 'react'
import {
  leaveRoom,
  setGameMode,
  setPlayerColor,
  setTurnOrder,
  startGame,
  startKmk,
} from '../lib/room'
import { randomPeople } from '../lib/wikipedia'
import { isDiscordActivity, useSpeaking } from '../discord'
import { getVolume, setVolume } from '../sounds'

const CARD_COLORS = [
  '#8a8aa0', '#f0f0f0', '#7c6cf0', '#b868f0', '#f068c0', '#f07068', '#f09848',
  '#f0b856', '#e8c878', '#c8f068', '#4fd08c', '#68f0c8', '#8ce0f0', '#56b8f0',
]

export default function Lobby({ room, roomCode, playerId, onLeft }) {
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const speaking = useSpeaking()
  const mode = room.mode ?? 'whoami'

  const isHost = room.hostId === playerId
  const players = Object.entries(room.players ?? {}).sort(
    ([, a], [, b]) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0),
  )
  const canStart = players.length >= 2

  async function handleCopyLink() {
    const url = new URL(window.location.href)
    url.searchParams.set('room', roomCode)
    await navigator.clipboard.writeText(url.toString())
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  async function handleStart() {
    setBusy(true)
    setError(null)
    try {
      if (mode === 'kmk') {
        await startKmk(roomCode, await randomPeople(3))
      } else {
        await startGame(roomCode)
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleLeave() {
    try {
      await leaveRoom(roomCode, playerId)
    } finally {
      onLeft()
    }
  }

  return (
    <main className="shell">
      <h1>Lobby</h1>
      {isDiscordActivity ? (
        // The voice channel is the invite — codes and links don't apply
        <p className="muted">Anyone in this voice channel can jump in.</p>
      ) : (
        <>
          <div className="room-code" aria-label="Room code">
            {roomCode}
          </div>
          <button onClick={handleCopyLink}>
            {copied ? 'Copied!' : 'Copy invite link'}
          </button>
        </>
      )}

      <ul className="player-list">
        {players.map(([id, player]) => {
          const isSpeaking = player.discordId && speaking.has(player.discordId)
          const accent = player.color ?? '#23a55a'
          const style = {}
          if (player.color) style.borderLeft = `4px solid ${player.color}`
          if (isSpeaking) style.outline = `2px solid ${accent}`
          return (
            <li
              key={id}
              className={player.connected ? '' : 'disconnected'}
              style={style}
            >
              {player.avatarUrl ? (
                <img
                  className="avatar"
                  src={player.avatarUrl}
                  alt=""
                  onError={(e) => (e.target.style.display = 'none')}
                />
              ) : (
                <span className={`presence-dot ${player.connected ? 'on' : 'off'}`} />
              )}
              <span className="player-name">{player.name}</span>
              {id === room.hostId && <span className="badge">host</span>}
              {id === playerId && <span className="badge you">you</span>}
            </li>
          )
        })}
      </ul>

      <div className="toggle-row">
        <span className="toggle-label">Sounds</span>
        <input
          type="range"
          min="0"
          max="1"
          step="0.05"
          defaultValue={getVolume()}
          onChange={(e) => setVolume(parseFloat(e.target.value))}
          className="volume-slider"
          aria-label="sound effects volume"
        />
      </div>

      <div className="toggle-row">
        <span className="toggle-label">Card color</span>
        <div className="color-row">
          {CARD_COLORS.map((color) => (
            <button
              key={color}
              className={`swatch ${room.players?.[playerId]?.color === color ? 'sel' : ''}`}
              style={{ background: color }}
              aria-label={`card color ${color}`}
              onClick={() => setPlayerColor(roomCode, playerId, color)}
            />
          ))}
        </div>
      </div>

      <div className="toggle-row">
        <span className="toggle-label">Game</span>
        {[
          ['whoami', 'Who Am I?'],
          ['kmk', 'Kiss Marry Kill'],
        ].map(([m, label]) => (
          <button
            key={m}
            className={`seg ${mode === m ? 'active' : ''}`}
            disabled={!isHost}
            onClick={() => setGameMode(roomCode, m)}
          >
            {label}
          </button>
        ))}
      </div>

      {mode === 'whoami' && (
        <div className="toggle-row">
          <span className="toggle-label">Turns</span>
          {['rotating', 'free'].map((m) => (
            <button
              key={m}
              className={`seg ${(room.turnOrder ?? 'rotating') === m ? 'active' : ''}`}
              disabled={!isHost}
              onClick={() => setTurnOrder(roomCode, m)}
            >
              {m === 'free' ? 'Free-for-all' : 'Take turns'}
            </button>
          ))}
        </div>
      )}

      {isHost ? (
        <>
          <button className="primary" onClick={handleStart} disabled={!canStart || busy}>
            {busy ? 'Drawing…' : 'Start game'}
          </button>
          {!canStart && <p className="muted">Need at least 2 players to start.</p>}
        </>
      ) : (
        <p className="muted">Waiting for the host to start…</p>
      )}

      <button className="ghost" onClick={handleLeave}>
        Leave room
      </button>

      {error && <p className="error">{error}</p>}
    </main>
  )
}
