// Generates static SEO landing pages after `vite build`.
// Usage: node scripts/generate-seo-pages.js
// Run automatically via the `build` npm script.

import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const distDir = path.join(__dirname, '..', 'dist')

// The Vite-generated index.html, which gets extra structured data below.
let distHtml
try {
  distHtml = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8')
} catch {
  console.error('generate-seo-pages: dist/index.html not found — run `npm run build` first.')
  process.exit(1)
}

const css = fs.readFileSync(path.join(__dirname, 'seo-pages.css'), 'utf8')

// BpadMark.tsx in the lighter blues the landing page uses on its blue band.
const mark = `<svg width="38" height="38" viewBox="11 16 42 42" aria-hidden="true"><path d="M12 18 L32 23.5 L32 48 L12 42.5 Z" fill="#7ea2ea"/><path d="M52 18 L32 23.5 L32 48 L52 42.5 Z" fill="#5b83d3"/><path d="M27 46 L37 46 L32 55 Z" fill="#22b183"/><path d="M26 30 v-2.4 a6 6 0 0 1 12 0 V30" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/><rect x="23.5" y="30" width="17" height="14" rx="2.6" fill="#fff"/><circle cx="32" cy="36" r="2" fill="#1b8e69"/><rect x="31" y="36.4" width="2" height="5" rx="1" fill="#1b8e69"/></svg>`

// The app screenshot the landing page uses; Vite puts a hash in its file name.
const shotFile = fs.readdirSync(path.join(distDir, 'assets')).find((f) => /^landing-app-.*\.webp$/.test(f))
if (!shotFile) {
  console.error('generate-seo-pages: the landing-app screenshot is missing from dist/assets.')
  process.exit(1)
}

// Wrap each <h2> and what follows it in a two-column section.
function toSections(bodyHtml) {
  return bodyHtml
    .split(/(?=<h2>)/)
    .map((part) => {
      const end = part.indexOf('</h2>') + '</h2>'.length
      return `<section>${part.slice(0, end)}<div class="content">${part.slice(end)}</div></section>`
    })
    .join('\n')
}

/**
 * Build a full, self-contained HTML page. It deliberately does not load the
 * app: React would render the whole landing page underneath the article.
 */
function buildPage({ title, description, canonical, h1, lead, cta, shotAlt, bodyHtml, related }) {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" type="image/png" href="/favicon.png" />
    <link rel="apple-touch-icon" href="/icon-192.png" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />

    <title>${title}</title>
    <meta name="description" content="${description}" />
    <link rel="canonical" href="${canonical}" />

    <!-- Open Graph -->
    <meta property="og:type" content="website" />
    <meta property="og:url" content="${canonical}" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:image" content="https://bpad.pro/icon-512.png" />

    <!-- Twitter / X -->
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${title}" />
    <meta name="twitter:description" content="${description}" />
    <meta name="twitter:image" content="https://bpad.pro/icon-512.png" />

    <!-- Structured data -->
    <script type="application/ld+json">
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      "name": "bpad",
      "url": "https://bpad.pro/",
      "description": "A privacy-focused Markdown note-taking app with zero-knowledge encryption. Notes are encrypted in your browser — the server never reads them.",
      "applicationCategory": "ProductivityApplication",
      "operatingSystem": "Web",
      "offers": {
        "@type": "Offer",
        "price": "0",
        "priceCurrency": "USD"
      },
      "brand": {
        "@type": "Brand",
        "name": "bpad"
      }
    }
    </script>

    <script src="/src.js" defer></script>
    <style>
${css}</style>
  </head>
  <body>
    <header class="blue">
      <div class="wrap">
        <div class="top">
          <a class="brand" href="/">${mark}bpad</a>
          <a href="https://github.com/garnetstar-pro/bpad">Source code</a>
        </div>
        <div class="hero${shotAlt ? ' with-shot' : ''}">
          <div>
            <h1>${h1}</h1>
            <p>${lead ?? description}</p>
            <a class="button" href="${cta?.href ?? '/'}">${cta?.label ?? 'Open bpad'}</a>
          </div>${shotAlt ? `
          <img src="/assets/${shotFile}" width="2140" height="1485" alt="${shotAlt}" />` : ''}
        </div>
      </div>
    </header>
    <main>
      <div class="wrap">
${toSections(bodyHtml)}
      </div>
    </main>
    <nav class="related" aria-label="Related pages">
      <div class="wrap">
        <h2>Read next</h2>
        <ul>
${related.map(([href, label]) => `          <li><a href="${href}">${label}</a></li>`).join('\n')}
        </ul>
      </div>
    </nav>
    <footer>
      <div class="wrap">
        <a href="/">bpad.pro</a>
        <a href="/private-notes">Private notes</a>
        <a href="/notepad-with-password">Notepad with password</a>
        <a href="/encrypted-notes">Encryption</a>
        <a href="/markdown-notes">Markdown features</a>
        <a href="/developer-notes">For developers</a>
        <a href="/privacy">Privacy policy</a>
      </div>
    </footer>
  </body>
</html>
`
}

const pages = [
  {
    slug: 'notepad-with-password',
    title: 'Online Notepad with Password, Free and Encrypted | bpad',
    description:
      'A free online notepad protected by your password. Notes and images are encrypted in your browser, so not even we can read them. Nothing to install.',
    canonical: 'https://bpad.pro/notepad-with-password',
    h1: 'Online notepad with a password',
    lead: 'Start writing in your browser, then lock the note with a password. It is encrypted before it is sent, so we can’t read it either.',
    cta: { href: '/', label: 'Start writing' },
    shotAlt: 'bpad with a list of notes on the left and an open note with a checklist and a diagram on the right',
    bodyHtml: `<h2>The password does more than hide the page</h2>
<p>Your password is turned into a key in your browser, and that key locks and unlocks your notes. What reaches our server is already encrypted, and the password itself is never sent.</p>
<p>So a copy of our database would not reveal what you wrote. A weak password could still be guessed, so pick a long one.</p>

<h2>Start in three steps</h2>
<ol>
  <li><strong>Write.</strong> No account is needed. The text stays in your open tab until you save it.</li>
  <li><strong>Choose a username and a password.</strong> You also enter an e-mail address. You can save your first 10 notes before you verify it.</li>
  <li><strong>Save your recovery code.</strong> It is shown only once. Then log in from any computer or phone with a modern browser and your notes are there.</li>
</ol>

<h2>More than plain text</h2>
<ul>
  <li><strong>Screenshots and pictures</strong> — paste them straight into a note. They are encrypted too.</li>
  <li><strong>Lists, headings and tables</strong> — written in Markdown, or just type plain text.</li>
  <li><strong>Search and tags</strong> — find a note by any word in it.</li>
  <li><strong>Automatic lock</strong> — bpad can lock itself when you step away.</li>
  <li><strong>Backup</strong> — download everything as one file, encrypted or readable.</li>
</ul>

<h2>Good to know before you start</h2>
<h3>Is there a separate password for each note?</h3>
<p>No. One password opens your whole notepad.</p>
<h3>What if I forget the password?</h3>
<p>Use your recovery code to set a new one. If you lose both, nobody can open your notes, including us. A backup you can still open is the only other way back.</p>
<h3>Can I use it without an account?</h3>
<p>You can write one text note without it. It stays in the open tab, is not sent anywhere, and is deleted when you close or leave the page. To keep it, or to open it on another computer, save it to a free account.</p>
<h3>Is it safe on a shared computer?</h3>
<p>Tick “This isn’t my computer” when you log in, and bpad keeps your notes and username out of that browser. It can’t protect you from a computer that is infected or records what you type.</p>
<h3>Has the encryption been audited?</h3>
<p>Not by an outside firm. The <a href="https://github.com/garnetstar-pro/bpad">source code is public</a>, so anyone can check how it works.</p>`,
    related: [
      ['/encrypted-notes', 'How the encryption works, in detail'],
      ['/private-notes', 'What bpad does to keep notes private'],
    ],
  },
  {
    slug: 'private-notes',
    title: 'Private Notes That Only You Can Read | bpad',
    description:
      'bpad keeps your notes private with zero-knowledge encryption. Notes are encrypted in your browser before reaching the server. Nobody — not even us — can read them.',
    canonical: 'https://bpad.pro/private-notes',
    h1: 'Private Notes That Only You Can Read',
    bodyHtml: `<h2>Your notes are encrypted before they leave your device</h2>
<p>bpad uses zero-knowledge encryption: your notes and images are encrypted in your browser using AES-256-GCM before they reach the server. The server stores only ciphertext — neither bpad's servers nor anyone operating them can read your content.</p>

<h2>Everything you write stays private</h2>
<ul>
  <li><strong>Zero-knowledge encryption</strong> — everything is encrypted in your browser before reaching the server.</li>
  <li><strong>Biometric unlock</strong> — unlock with a fingerprint or Face ID on supported devices.</li>
  <li><strong>Configurable auto-lock</strong> — the vault locks after inactivity (1, 5, 15, 30, or 60 minutes).</li>
  <li><strong>Someone else’s computer</strong> — tick “This isn’t my computer” when you log in, and bpad keeps your notes and username out of that browser. It can’t protect you from an infected computer, or clear the browser’s history or files you download.</li>
  <li><strong>Recovery code</strong> — a one-time recovery code lets you recover access if you forget your password.</li>
  <li><strong>Encrypted backup</strong> — download all notes and images as a passphrase-protected ZIP.</li>
</ul>

<h2>Private Markdown notes, available everywhere</h2>
<p>bpad works offline and installs as a PWA on your home screen. Your notes are cached locally so you can read them without an internet connection.</p>`,
    related: [
      ['/encrypted-notes', 'Encrypted notes: how it works technically'],
      ['/markdown-notes', 'Markdown note-taking features'],
    ],
  },
  {
    slug: 'encrypted-notes',
    title: 'Zero-Knowledge Encrypted Notes | bpad',
    description:
      'bpad uses zero-knowledge encryption — Argon2id key derivation, AES-256-GCM, and HKDF. Your encryption keys never leave your browser. The server stores only ciphertext.',
    canonical: 'https://bpad.pro/encrypted-notes',
    h1: 'Zero-Knowledge Encrypted Notes',
    bodyHtml: `<h2>How zero-knowledge encryption works</h2>
<p>When you create a bpad account, your password is used to derive an encryption key using Argon2id and HKDF directly in your browser. This key never leaves your device. Your notes and images are encrypted with AES-256-GCM before being sent to the server. The server stores only the initialization vector (IV) and ciphertext — never the plaintext or the key.</p>

<h2>What the server can and cannot see</h2>
<ul>
  <li><strong>Can see:</strong> your username and e-mail address, an authentication verifier (PBKDF2-hashed, not the password), encrypted ciphertext and its size, when each note was created and last changed, which images belong to which note, and your sort and auto-lock settings.</li>
  <li><strong>Not encrypted:</strong> messages you send through the in-app feedback form, because they are written for us to read.</li>
  <li><strong>Cannot see:</strong> note content, note titles, image content, tags, or any plaintext you write.</li>
</ul>

<h2>Recovery without compromising privacy</h2>
<p>At account creation, bpad generates a one-time recovery code. If you forget your password, this code allows your browser to re-derive access to your notes and set a new password. Notes are never decrypted on the server during this process.</p>

<h2>Biometric unlock</h2>
<p>On devices with biometric support (Face ID, Touch ID), bpad uses WebAuthn PRF to unlock your vault with a fingerprint. The biometric never transmits your password — it unwraps a device-stored key that unlocks the vault locally.</p>`,
    related: [
      ['/private-notes', 'Private notes overview'],
      ['/markdown-notes', 'Markdown editor and features'],
    ],
  },
  {
    slug: 'markdown-notes',
    title: 'Markdown Notes with Images, Tags, and Search | bpad',
    description:
      'bpad is a full-featured Markdown note-taking app: write in Markdown, add images, use tags, search across all your notes, and export encrypted backups. Zero-knowledge encrypted.',
    canonical: 'https://bpad.pro/markdown-notes',
    h1: 'Markdown Notes with Images, Tags, and Full-Text Search',
    bodyHtml: `<h2>Write in Markdown</h2>
<p>bpad's editor supports the full Markdown syntax: bold, italic, headings, lists, tables, code blocks, and links. Toggle between Write and Preview mode with one click.</p>
<ul>
  <li><strong>Markdown editor</strong> — write in plain Markdown with full syntax support.</li>
  <li><strong>Rendered preview</strong> — toggle between Write and Preview with one click.</li>
  <li><strong>Auto-title from heading</strong> — the first # heading becomes the note title automatically.</li>
  <li><strong>Quick save</strong> — Ctrl+Enter (⌘+Enter on Mac) saves from anywhere in the editor.</li>
</ul>

<h2>Organise with tags and search</h2>
<ul>
  <li><strong>Tags</strong> — add short tags to any note and filter the list with one click.</li>
  <li><strong>Smart search</strong> — full-text search that ignores diacritics: type "clanek" and it finds "Článek".</li>
  <li><strong>Sort notes</strong> — sort by creation date or last modification.</li>
</ul>

<h2>Images in notes</h2>
<p>Insert images from the toolbar or paste them from the clipboard. Each image is downscaled to 1600 px WebP. Click any image to view it full-screen.</p>
<p>Images are encrypted with the same zero-knowledge key as your text. The server stores only ciphertext.</p>

<h2>Access your notes anywhere</h2>
<ul>
  <li><strong>Works offline</strong> — notes are cached locally so you can read them without internet.</li>
  <li><strong>Installable app (PWA)</strong> — install to your home screen or desktop as a standalone app.</li>
  <li><strong>Per-note URLs</strong> — every note has its own address so you can bookmark it.</li>
</ul>

<h2>Keep your notes safe</h2>
<ul>
  <li><strong>Encrypted backup</strong> — download all notes and images as a passphrase-protected ZIP.</li>
  <li><strong>Plain backup with readable files</strong> — export without encryption; notes become readable Markdown files.</li>
  <li><strong>Account-free restore</strong> — open any bpad backup without an account.</li>
  <li><strong>Idempotent import</strong> — restoring a backup is safe to run more than once; duplicates are skipped.</li>
</ul>`,
    related: [
      ['/encrypted-notes', 'How encryption works'],
      ['/developer-notes', 'Notes for developers'],
    ],
  },
  {
    slug: 'developer-notes',
    title: 'Encrypted Markdown Notes for Developers | bpad',
    description:
      'bpad is a privacy-first Markdown notebook for developers: code blocks, tables, links, per-note URLs, zero-knowledge encryption, offline support, and encrypted ZIP backups.',
    canonical: 'https://bpad.pro/developer-notes',
    h1: 'Encrypted Markdown Notes for Developers',
    bodyHtml: `<h2>Markdown with code blocks</h2>
<p>Write technical notes with fenced code blocks, inline code, tables, checklists, and links. bpad renders full GitHub-Flavoured Markdown.</p>
<ul>
  <li>Fenced code blocks</li>
  <li>Tables</li>
  <li>Checklists (<code>- [ ] task</code>)</li>
  <li>Links</li>
  <li>Blockquotes</li>
</ul>

<h2>A note for every task</h2>
<ul>
  <li><strong>Per-note URLs</strong> — every note has its own address (/notes/…); bookmark it and jump straight back.</li>
  <li><strong>Save a link in one move</strong> — type bpad.pro/ followed by any URL in the address bar to instantly create a note.</li>
  <li><strong>Tags</strong> — filter by project or topic with one click.</li>
  <li><strong>Smart search</strong> — full-text, ignores diacritics.</li>
</ul>

<h2>Private by design</h2>
<p>Your notes are encrypted with AES-256-GCM in your browser before reaching the server. Neither bpad nor its infrastructure can read your notes. The encryption key is derived locally from your password using Argon2id.</p>

<h2>Works wherever you work</h2>
<ul>
  <li><strong>Works offline</strong> — notes cached locally; read them without internet.</li>
  <li><strong>Installable app (PWA)</strong> — install as a standalone app on desktop or mobile.</li>
  <li><strong>Prompted updates</strong> — no silent installs; you choose when to update.</li>
</ul>

<h2>Export and backup</h2>
<ul>
  <li><strong>Encrypted backup</strong> — all notes and images as a passphrase-protected ZIP.</li>
  <li><strong>Plain backup</strong> — notes exported as readable Markdown files.</li>
  <li><strong>Account-free restore</strong> — open any backup without an account.</li>
</ul>`,
    related: [
      ['/encrypted-notes', 'How zero-knowledge encryption works'],
      ['/markdown-notes', 'All Markdown features'],
    ],
  },
  {
    slug: 'privacy',
    title: 'Privacy Policy | bpad',
    description:
      'What bpad stores about you, why, for how long and who else handles it. Your notes are encrypted in your browser, so we can’t read them.',
    canonical: 'https://bpad.pro/privacy',
    h1: 'Privacy policy',
    lead: 'We can’t read your notes. This page lists what we do store about you, why, and how long it stays. Last updated 23 December 2026.',
    bodyHtml: `<h2>Who runs bpad</h2>
<p>bpad is run by Jan Macháček, a private individual in the Czech Republic, who is the controller of your personal data. For anything about privacy, write to <a href="mailto:info@bpad.pro">info@bpad.pro</a>.</p>

<h2>What we can’t read</h2>
<p>Your notes, their titles and tags, and your images are encrypted in your browser before they are sent. We store them only in encrypted form. Your password and recovery code never reach us, so we can’t open your notes, and neither can anyone who gets hold of our database without them.</p>

<h2>What we store</h2>
<ul>
  <li><strong>Your account</strong> — username, e-mail address and whether you verified it, the date you signed up, and data that lets us check your password without knowing it.</li>
  <li><strong>Your encrypted notes and images</strong> — with their size, when they were created and last changed, and which image belongs to which note.</li>
  <li><strong>Your settings</strong> — how notes are sorted, when bpad locks itself, and your image limit.</li>
  <li><strong>Where you signed up from</strong> — if you came through one of our ads, a short label of that campaign. It says nothing else about you.</li>
  <li><strong>Feedback you send us</strong> — the message, your username and the date. Feedback is not encrypted, because we need to read it. We also get a copy by e-mail, with your e-mail address so that we can reply.</li>
  <li><strong>E-mails you write to us</strong> — in our mailbox.</li>
  <li><strong>Technical records</strong> — your IP address is held briefly in memory to stop too many attempts in a row. The hosting service may also record requests, including IP addresses and errors, to keep the service running and secure.</li>
</ul>

<h2>Why we store it</h2>
<ul>
  <li><strong>To provide bpad to you</strong> — your account, notes, images and settings, and the e-mail that verifies your address. The legal basis is our contract with you. Without a username and an e-mail address we can’t create an account.</li>
  <li><strong>To keep bpad secure and working</strong> — technical records. The legal basis is our legitimate interest in a safe service.</li>
  <li><strong>To answer you and improve bpad</strong> — feedback and e-mails. The legal basis is our legitimate interest in fixing problems and replying.</li>
  <li><strong>To see whether an ad was worth it</strong> — we count how many people signed up from each campaign and whether they went on to write notes, using the campaign label, the sign-up date and the dates of notes. The legal basis is our legitimate interest in knowing what works.</li>
</ul>
<p>We don’t sell your data, show ads in bpad, or make automated decisions about you.</p>

<h2>Cookies and your browser</h2>
<p>bpad sets no cookies and uses no analytics or advertising scripts.</p>
<p>The app keeps some things in your browser so that it works: your username, your settings, an encrypted copy of your notes for reading offline, unsaved drafts (also encrypted) and, if you turn it on, the encrypted data for biometric unlock. If you tick “This isn’t my computer” when you log in, your notes and username are not kept there.</p>
<p>Text you write before you have an account stays only in the open tab. It is not encrypted there, it is not sent to us, and it is deleted when you close or leave the page.</p>
<p>If a note contains an image linked from another website, your browser loads it from that website, which then sees your IP address. Images you upload to bpad are not affected.</p>

<h2>Who else handles the data</h2>
<ul>
  <li><strong>Microsoft</strong> (Azure) — runs the app, the database, the image storage and the sending of e-mails. The database and images are stored in the European Union, in Microsoft’s West Europe region.</li>
  <li><strong>Seznam.cz</strong> — runs our mailbox, so it handles e-mails you write to us and copies of feedback.</li>
  <li><strong>Cloudflare</strong> — runs the domain’s DNS and redirects visitors from www.bpad.pro, so it sees the IP address of anyone who opens that address.</li>
</ul>
<p>Microsoft and Cloudflare are US companies, so some technical data may be processed outside the European Union. Their data protection terms cover such transfers.</p>

<h2>How long we keep it</h2>
<ul>
  <li><strong>Account, notes and images</strong> — until you delete them. You can delete your account at any time on the Account page.</li>
  <li><strong>Backups</strong> — deleted data can remain in backups for up to 7 more days.</li>
  <li><strong>Feedback</strong> — up to 12 months, even if you delete your account sooner. Ask us and we will delete it earlier.</li>
  <li><strong>E-mails</strong> — up to 12 months after we finish dealing with them.</li>
  <li><strong>Technical records</strong> — up to 90 days.</li>
</ul>

<h2>Your rights</h2>
<p>You can ask us for a copy of your data, or to correct it, delete it, limit how we use it, or hand it over in a common format. You can also object to anything we do on the basis of legitimate interest, such as counting sign-ups from ads.</p>
<p>You can do two of these yourself on the Account page: download all your notes and images, and delete your account. For the rest, write to <a href="mailto:info@bpad.pro">info@bpad.pro</a>. We will reply within one month.</p>
<p>We can’t send you readable notes, because we can’t decrypt them. Only you can, by downloading a backup.</p>
<p>If you think we handle your data wrongly, you can complain to the Czech <a href="https://uoou.gov.cz/">Office for Personal Data Protection</a> or to the authority in your own EU country.</p>

<h2>Changes</h2>
<p>When this policy changes, we update this page and the date at the top. If a change affects you in an important way, we will tell you by e-mail or in the app before it applies.</p>`,
    related: [
      ['/encrypted-notes', 'How the encryption works, in detail'],
      ['/private-notes', 'What bpad does to keep notes private'],
    ],
  },
]

// -----------------------------------------------------------------------
// Homepage: inject WebSite + Organization JSON-LD into dist/index.html.
// This tells Google that bpad.pro is a known legitimate entity with a login
// form — reducing phishing false positives from Safe Browsing heuristics.
// The visible product copy lives in Landing.tsx (rendered by React).
// -----------------------------------------------------------------------
const websiteJsonLd = `<script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "name": "bpad",
    "url": "https://bpad.pro/",
    "description": "Privacy-focused Markdown note-taking with zero-knowledge encryption.",
    "potentialAction": {
      "@type": "SearchAction",
      "target": "https://bpad.pro/"
    }
  }
  </script>
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "Organization",
    "name": "bpad",
    "url": "https://bpad.pro/",
    "logo": "https://bpad.pro/icon-512.png"
  }
  </script>`

const updatedIndex = distHtml.replace('</head>', `  ${websiteJsonLd}\n  </head>`)
fs.writeFileSync(path.join(distDir, 'index.html'), updatedIndex)
console.log(`updated dist/index.html with WebSite/Organization JSON-LD`)

// -----------------------------------------------------------------------
// SEO subpages
// -----------------------------------------------------------------------
for (const page of pages) {
  const dir = path.join(distDir, page.slug)
  fs.mkdirSync(dir, { recursive: true })
  const filePath = path.join(dir, 'index.html')
  fs.writeFileSync(filePath, buildPage(page))
  console.log(`wrote ${filePath}`)
}
