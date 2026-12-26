import { useState, useEffect } from 'react'
import { useParams, useNavigate, useSearchParams, Link } from 'react-router-dom'
import ReactMarkdown from 'react-markdown'
import type { Note } from './types'
import { getNote, updateNote, deleteNote } from './api'
import { contentWithoutTitleHeading } from './noteContent'
import { markdownComponents, markdownPlugins, bpadUrlTransform } from './markdown'
import { isOfflineReadOnly } from './session'
import Editor from './Editor'
import { useTranslation, translate } from './i18n'
import { TagPills } from './TagPills'
import { tagFilterSearch } from './tags'
import { toWhatsApp } from './whatsapp'
import { noteSlot } from './draftStore'
import { schedulePendingDelete } from './pendingDelete'
import DetailFooter from './DetailFooter'

function NoteDetail() {
  const { t } = useTranslation()
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  // Back to the list as the user left it, filter included.
  const listUrl = `/${tagFilterSearch(searchParams)}`
  const [note, setNote] = useState<Note | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [copied, setCopied] = useState(false)
  // The detail flows with the page (it has no inner scroll), so when the open
  // note changes, reset the window to the top — otherwise a long note you
  // scrolled down leaves the next one opening mid-page.
  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [id])

  const copyForWhatsApp = async () => {
    if (!note) return
    const text = toWhatsApp(note.content)
    let ok = false
    try {
      await navigator.clipboard.writeText(text)
      ok = true
    } catch {
      // Fallback for contexts without the async clipboard API.
      const ta = document.createElement('textarea')
      ta.value = text
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      try {
        ok = document.execCommand('copy')
      } catch {
        /* give up */
      }
      document.body.removeChild(ta)
    }
    if (ok) {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  useEffect(() => {
    if (!id) return
    let active = true
    setLoading(true)
    getNote(id)
      .then((n) => active && setNote(n))
      .catch(() => active && setError(translate('notes.notFound')))
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [id])

  const handleUpdate = async (content: string, title?: string, tags?: string[]) => {
    if (!id) return
    const updated = await updateNote(id, content, title, tags ?? [])
    setNote(updated)
    setEditing(false)
  }

  // No confirm dialog: the note disappears immediately and the API call is
  // deferred, so the undo toast is the safety net (see pendingDelete.ts). That
  // is a stronger guard than a modal people click through without reading.
  const handleDelete = () => {
    if (!id || !note) return
    schedulePendingDelete(id, note.title, deleteNote)
    navigate(listUrl)
  }

  if (loading) return <div className="detail-page"><div className="empty-state">{t('common.loading')}</div></div>
  if (error || !note) {
    return (
      <div className="detail-page">
        <div className="error-banner">{error ?? t('notes.notFound')}</div>
        <Link className="back-link" to={listUrl}>{t('notes.back')}</Link>
      </div>
    )
  }

  return (
    <div className="detail-page">
      <Link className="back-link" to={listUrl}>{t('notes.back')}</Link>

      {editing ? (
        <Editor
          submitLabel={t('notes.save')}
          onSubmit={handleUpdate}
          initialContent={note.content}
          initialTitle={note.title}
          initialTags={note.tags}
          editableTitle
          onCancel={() => setEditing(false)}
          draftSlot={noteSlot(note.id)}
        />
      ) : (
        <article className="note-detail">
          <div className="note-detail-stamp">
            {new Date(note.created_at).toLocaleString()}
          </div>
          <div className="note-detail-head">
            <div className="note-detail-headmain">
              <h1 className="note-detail-title">{note.title}</h1>
              <TagPills tags={note.tags} />
            </div>
            <button
              className={`copy-btn ${copied ? 'is-done' : ''}`}
              onClick={copyForWhatsApp}
              title={t('notes.copyWa')}
              aria-label={t('notes.copyWa')}
              type="button"
            >
              {copied ? (
                <span className="copy-done">{t('notes.copied')}</span>
              ) : (
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="9" y="9" width="11" height="11" rx="2" />
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                </svg>
              )}
            </button>
          </div>
          <div className="markdown-body">
            <ReactMarkdown remarkPlugins={markdownPlugins} components={markdownComponents} urlTransform={bpadUrlTransform}>
              {contentWithoutTitleHeading(note.content, note.title)}
            </ReactMarkdown>
          </div>
          {!isOfflineReadOnly() && (
          <div className="note-detail-actions">
            <button className="save-btn" onClick={() => setEditing(true)} type="button">
              {t('notes.edit')}
            </button>
            <button className="ghost-btn danger" onClick={handleDelete} type="button">
              {t('notes.delete')}
            </button>
          </div>
          )}
        </article>
      )}

      {!editing && <DetailFooter note={note} />}
    </div>
  )
}

export default NoteDetail
