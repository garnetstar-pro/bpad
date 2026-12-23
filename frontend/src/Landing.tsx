import { useState, type CSSProperties } from 'react'
import BpadMark from './BpadMark'
import GuestEditor from './GuestEditor'
import { useTranslation } from './i18n'
import { SAMPLE_CT, SAMPLE_IMAGE, SAMPLE_IV } from './landingSample'
import appShot from './assets/landing-app.webp'
import shelfShot from './assets/landing-shelf.webp'
import slideShot from './assets/landing-slide.webp'
import './Landing.css'

const SOURCE_URL = 'https://github.com/garnetstar-pro/bpad'

const STEPS = ['open', 'write', 'close']
const SAFETY = ['password', 'code', 'leave', 'offline']
const FIT = ['fitStudy', 'fitSwitch', 'fitPrivate', 'fitMarkdown']
const NO_FIT = ['noFitShare', 'noFitOffline', 'noFitFiles', 'noFitHandwriting']

// The same note twice, on top of each other: readable, and as the server
// stores it. An invisible range input over both moves the boundary, which
// gives dragging, touch and arrow keys for free.
function CompareNote() {
  const { t } = useTranslation()
  const [reveal, setReveal] = useState(52)

  return (
    <figure>
      <div className="landing-compare-ends">
        <span>{t('landing.compareYou')}</span>
        <span>{t('landing.compareServer')}</span>
      </div>
      <div className="landing-compare" style={{ '--reveal': `${reveal}%` } as CSSProperties}>
        <div className="landing-cipher" aria-hidden="true">
          <div>
            <p>iv {SAMPLE_IV}</p>
            <p>{SAMPLE_CT}</p>
            <p>{SAMPLE_IMAGE}</p>
          </div>
        </div>
        <div className="landing-note">
          <div className="landing-note-title">{t('landing.sampleTitle')}</div>
          <p>
            {t('landing.sampleText')} <strong>{t('landing.sampleStrong')}</strong>
          </p>
          <ul>
            <li>☑ {t('landing.sampleDone')}</li>
            <li>☐ {t('landing.sampleTodo1')}</li>
            <li>☐ {t('landing.sampleTodo2')}</li>
          </ul>
          <img src={slideShot} width={1350} height={600} alt={t('landing.sampleImageAlt')} />
        </div>
        <div className="landing-compare-line" />
        <input
          type="range"
          min={0}
          max={100}
          value={reveal}
          onChange={(e) => setReveal(Number(e.target.value))}
          aria-label={t('landing.compareLabel')}
        />
      </div>
      <figcaption>{t('landing.compareCaption')}</figcaption>
    </figure>
  )
}

// Public landing page shown to visitors before sign-up. The CTAs open the
// auth form in register / login mode (App owns that state).
export default function Landing({
  onGetStarted,
  onLogin,
}: {
  onGetStarted: () => void
  onLogin: () => void
}) {
  const { t } = useTranslation()

  return (
    <div className="landing">
      {new URLSearchParams(window.location.search).has('deleted') && (
        <p className="landing-notice" role="status">{t('landing.accountDeleted')}</p>
      )}
      <div className="landing-blue">
        <div className="landing-wrap">
          <header className="landing-top">
            <div className="landing-brand">
              <BpadMark size={38} />
              bpad
            </div>
            <a className="landing-optional" href="#fit">{t('landing.navFit')}</a>
            <a className="landing-optional" href={SOURCE_URL}>{t('landing.navSource')}</a>
            <button className="landing-login" onClick={onLogin} type="button">
              {t('landing.login')}
            </button>
          </header>
          <div className="landing-hero">
            <div>
              <h1>{t('landing.h1')}</h1>
              <p>{t('landing.intro')}</p>
              <div className="landing-hero-note">{t('landing.heroNote')}</div>
            </div>
            <GuestEditor onSave={onGetStarted} />
          </div>
        </div>
      </div>

      <div className="landing-proof-band">
        <section className="landing-wrap landing-proof">
          <div>
            <h2>{t('landing.compareHeading')}</h2>
            <p>{t('landing.compareBody')}</p>
          </div>
          <CompareNote />
        </section>
      </div>

      <section className="landing-wrap">
        <h2>{t('landing.stepsHeading')}</h2>
        <dl className="landing-facts landing-facts-three">
          {STEPS.map((k) => (
            <div key={k}>
              <dt>{t(`landing.steps.${k}Title`)}</dt>
              <dd>{t(`landing.steps.${k}Body`)}</dd>
            </div>
          ))}
        </dl>
        <p className="landing-limits">{t('landing.stepsLimits')}</p>
      </section>

      <div className="landing-pale">
        <section className="landing-wrap landing-pics">
          <div>
            <h2>{t('landing.imagesHeading')}</h2>
            <p>{t('landing.imagesBody1')}</p>
            <p>{t('landing.imagesBody2')}</p>
          </div>
          <img src={shelfShot} width={744} height={978} loading="lazy" alt={t('landing.imagesAlt')} />
        </section>
      </div>

      <div className="landing-dark">
        <section className="landing-wrap">
          <h2>{t('landing.listHeading')}</h2>
          <p>{t('landing.listBody')}</p>
          <img src={appShot} width={2140} height={1485} loading="lazy" alt={t('landing.listAlt')} />
        </section>
      </div>

      <div className="landing-blue">
        <section className="landing-wrap">
          <h2>{t('landing.linkHeading')}</h2>
          <div className="landing-address">
            <b>bpad.pro/</b>
            <span>https://example.com/article-for-later</span>
          </div>
          <p>{t('landing.linkBody')}</p>
        </section>
      </div>

      <section className="landing-wrap">
        <h2>{t('landing.safetyHeading')}</h2>
        <dl className="landing-facts">
          {SAFETY.map((k) => (
            <div key={k}>
              <dt>{t(`landing.safety.${k}Title`)}</dt>
              <dd>{t(`landing.safety.${k}Body`)}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="landing-pale" id="fit">
        <section className="landing-wrap">
          <h2>{t('landing.fitHeading')}</h2>
          <div className="landing-fit">
            <div>
              <h3>{t('landing.fitYes')}</h3>
              <ul>{FIT.map((k) => <li key={k}>{t(`landing.${k}`)}</li>)}</ul>
            </div>
            <div>
              <h3>{t('landing.fitNo')}</h3>
              <ul>{NO_FIT.map((k) => <li key={k}>{t(`landing.${k}`)}</li>)}</ul>
            </div>
          </div>
        </section>
      </div>

      {/* The SEO pages are static files outside the SPA, so they need a real
          page load: plain <a>, not <Link>. */}
      <section className="landing-wrap landing-trust">
        <h2>{t('landing.trustHeading')}</h2>
        <div>
          <p>
            {t('landing.trustSource')} <a href={SOURCE_URL}>{t('landing.trustSourceLink')}</a>
          </p>
          <p>
            {t('landing.trustServer')} <a href="/encrypted-notes">{t('landing.trustServerLink')}</a>
          </p>
        </div>
      </section>

      <div className="landing-blue">
        <section className="landing-wrap landing-end">
          <div>
            <h2>{t('landing.endHeading')}</h2>
            <p>{t('landing.endBody')}</p>
          </div>
          <button className="landing-primary" onClick={onGetStarted} type="button">
            {t('landing.getStarted')}
          </button>
        </section>
      </div>

      <footer className="landing-dark">
        <nav className="landing-wrap landing-footer" aria-label={t('landing.footerLabel')}>
          <a href="/private-notes">{t('landing.seoPrivate')}</a>
          <a href="/encrypted-notes">{t('landing.seoEncrypted')}</a>
          <a href="/markdown-notes">{t('landing.seoMarkdown')}</a>
          <a href="/developer-notes">{t('landing.seoDev')}</a>
          <a href="/privacy">{t('landing.privacy')}</a>
        </nav>
      </footer>
    </div>
  )
}
