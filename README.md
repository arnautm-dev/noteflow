# Noteflow55

Noteflow55 is a modern note-taking web application built with HTML, CSS, and JavaScript. It provides a clean, fast, and fully local experience without requiring an account or a server.

All notes are automatically stored in the browser using `localStorage`, allowing them to remain available between sessions.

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
* Offline note editing and local attachment storage.
* Local storage support.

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
├── README.md
```

## Storage

Notes are stored locally in your browser using `localStorage`. Previously inserted
local PDF and video attachments remain stored in IndexedDB. New links are classified
as web pages, PDFs, or supported videos based on their URL.

Note and attachment data is not uploaded to an app server. URL previews load from
the external providers linked in a note and require an internet connection.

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
* Cross-device synchronization.
* End-to-end encryption.
* Project import and export.
* Advanced keyboard shortcuts.
* Templates.
* Calendar integration.
* Drag-and-drop note organization.
* Note resizing.
* Cloud backup support.

## License

<a href="https://noteflow55.netlify.app">Noteflow55</a> © 2026 by <a href="https://arnautm-dev.netlify.app">Arnau TM-</a> is licensed under <a href="https://creativecommons.org/licenses/by/4.0/">Creative Commons Attribution 4.0 International</a><img src="https://mirrors.creativecommons.org/presskit/icons/cc.svg" alt="" style="max-width: 1em;max-height:1em;margin-left: .2em;"><img src="https://mirrors.creativecommons.org/presskit/icons/by.svg" alt="" style="max-width: 1em;max-height:1em;margin-left: .2em;">
