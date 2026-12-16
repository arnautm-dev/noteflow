# Noteflow55

Noteflow55 is a note-taking web application built with HTML, CSS, and JavaScript. Notes are stored individually in Supabase and are available after signing in with AuthIdenta.

## Features

* Create, edit, and delete notes.
* Automatic saving.
* Search notes.
* Favorite notes.
* Rich text editor powered by Quill.
* Headings and subheadings.
* Bold, italic, underline, and strikethrough formatting.
* Text colors and highlights.
* Bullet and numbered lists.
* Checklists, callouts, and dividers.
* Tables.
* Font family selection.
* Slash-command menu for inserting editor blocks.
* Link cards with automatic PDF/video detection from URLs.
* Previously inserted local PDF and video attachments.
* Code blocks.
* Blockquotes.
* Image insertion.
* Custom note colors.
* Export notes as PDF.
* Export notes as TXT.
* Export notes as Markdown.
* Export notes as HTML.
* Word counter.
* Character counter.
* Estimated reading time.
* Light and dark themes.
* Cloud note storage with per-user Row Level Security.
* Five-second autosave and online-only note editing.
* Local PDF and video attachment storage.

## Technologies

* HTML5
* CSS3
* JavaScript (ES6)
* Quill.js
* jsPDF
* html2canvas
* Font Awesome
* Google Fonts (Montserrat)

## Project Structure

```text
noteflow/
│
├── index.html
├── style.css
├── script.js
├── notes-store.js
└── supabase/
    └── notes.sql
```

## Authentication

Noteflow55 is prepared for OAuth 2.1 Authorization Code Flow with PKCE and
AuthIdenta. The public client ID and Supabase publishable key are configured in
`auth-config.js`. The OAuth token is validated against the same Supabase project's
`/auth/v1/user` endpoint and is sent as the bearer token for database requests.

`projectUrl` and `discoveryUrl` in `auth-config.js` must point to the Supabase
project used by AuthIdenta. OAuth discovery supplies the authorization and token
endpoints; the requested `offline_access` scope is used for session refresh.

The configured production callback is
`https://noteflow55.netlify.app/auth/callback`. Register it exactly in
AuthIdenta and configure the public client with `token_endpoint_auth_method`
set to `none`.

The application stores the OAuth session in `sessionStorage`, not in
`localStorage`. This preserves the session through reloads in the current tab,
but not across tab/window restarts. Only the Supabase publishable key belongs in
frontend configuration; never put the `service_role` key or an OAuth client
secret in this static application.

## Storage

Notes are stored as separate rows in `public.notes`; run `supabase/notes.sql` in
the Supabase SQL Editor before deploying. Row Level Security limits each account
to its own rows. Existing notes in `localStorage` are not imported or loaded.
Previously inserted local PDF and video attachments remain stored in IndexedDB.
New links are classified as web pages, PDFs, or supported videos based on their URL.

Note text is sent directly to Supabase. URL previews load from the external
providers linked in a note and require an internet connection.

## Browser Compatibility

NoteFlow55 is compatible with modern web browsers, including:

* Google Chrome
* Microsoft Edge
* Mozilla Firefox
* Safari
* Brave
* Opera

## Roadmap

Planned features for future releases include:

* Folders.
* Tags.
* Version history.
* End-to-end encryption.
* Project import and export.
* Advanced keyboard shortcuts.
* Templates.
* Calendar integration.
* Drag-and-drop note organization.
* Note resizing.

## License

<a href="https://noteflow55.netlify.app">Noteflow55</a> © 2026 by <a href="https://arnautm-dev.netlify.app">Arnau TM-</a> is licensed under <a href="https://creativecommons.org/licenses/by/4.0/">Creative Commons Attribution 4.0 International</a><img src="https://mirrors.creativecommons.org/presskit/icons/cc.svg" alt="" style="max-width: 1em;max-height:1em;margin-left: .2em;"><img src="https://mirrors.creativecommons.org/presskit/icons/by.svg" alt="" style="max-width: 1em;max-height:1em;margin-left: .2em;">
