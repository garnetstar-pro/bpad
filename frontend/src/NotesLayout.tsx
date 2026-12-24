import { useEffect, useRef, useState } from 'react'
import { Outlet, useMatch } from 'react-router-dom'
import Home from './Home'
import NewEntryComposer from './NewEntryComposer'
import { isOfflineReadOnly } from './session'
import { useWideLayout } from './device'
import { getKnownNoteCount } from './api'
import { useTranslation } from './i18n'
import { useMaximized } from './useMaximized'
import WindowTitle from './WindowTitle'
import './Notepad.css'

// Desktop: list (left) + detail outlet (right), both always visible. The
// new-entry composer lives above the detail outlet on desktop, so it persists
// across note navigation; on mobile it stays inside Home's list pane.
// Mobile: CSS shows one pane at a time — the list, or the detail when a note
// is selected (root gets `has-selection`).
// `notepad` wraps the same panes in a notepad window (Notepad.css).
export default function NotesLayout({ notepad }: { notepad: boolean }) {
  const { t } = useTranslation()
  const selected = useMatch('/notes/:id')
  const wide = useWideLayout()
  const root = useRef<HTMLDivElement>(null)
  const [maximized, setMaximized] = useMaximized(root, '.app')
  const [count, setCount] = useState(getKnownNoteCount)
  const id = selected?.params.id

  useEffect(() => {
    const sync = () => setCount(getKnownNoteCount())
    window.addEventListener('bpad:notes-changed', sync)
    return () => window.removeEventListener('bpad:notes-changed', sync)
  }, [])

  // The maximized window scrolls instead of the page, so a newly opened note
  // has to start at its top here as well (see NoteDetail).
  useEffect(() => {
    root.current?.scrollTo({ top: 0 })
  }, [id])

  return (
    <div
      className={`notes-layout ${selected ? 'has-selection' : ''} ${notepad ? 'notepad' : ''} ${maximized ? 'is-max' : ''}`}
      ref={root}
    >
      {notepad && <WindowTitle title={t('notepad.title')} maximized={maximized} onMaximize={setMaximized} />}
      <div className="list-pane">
        <Home />
      </div>
      <div className="detail-pane">
        {wide && !isOfflineReadOnly() && <NewEntryComposer />}
        <Outlet />
      </div>
      {notepad && <div className="notepad-status">{count !== null && t('notepad.count', { count })}</div>}
    </div>
  )
}
