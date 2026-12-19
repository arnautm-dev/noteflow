/* =======================================================
BLOC DE NOTES
Script.js
======================================================= */

/* =======================================================
CONFIG
======================================================= */

const THEME_KEY = "notes-theme";
const SIDEBAR_KEY = "notes-sidebar";

/* =======================================================
ELEMENTS
======================================================= */

const notesList = document.getElementById("notesList");
const newNoteBtn = document.getElementById("newNote");

const noteTitle = document.getElementById("noteTitle");

const searchInput = document.getElementById("searchInput");

const exportBtn = document.getElementById("exportBtn");
const exportMenu = document.getElementById("exportMenu");

const colorBtn = document.getElementById("colorBtn");
const colorPicker = document.getElementById("colorPicker");

const themeBtn = document.getElementById("themeBtn");
const sidebarToggle = document.getElementById("sidebarToggle");
const mobileMenuButton = document.getElementById("mobileMenuButton");
const sidebarBackdrop = document.getElementById("sidebarBackdrop");
const contextualToolbar = document.getElementById("contextualToolbar");
const contextTextColor = document.getElementById("contextTextColor");
const contextHighlightColor = document.getElementById("contextHighlightColor");

const saveStatus = document.getElementById("saveStatus");
const retrySaveBtn = document.getElementById("retrySave");

const wordCount = document.getElementById("wordCount");
const charCount = document.getElementById("charCount");
const readingTime = document.getElementById("readingTime");

/* =======================================================
QUILL
======================================================= */

const Font = Quill.import("formats/font");
Font.whitelist = [
    "serif",
    "monospace",
    "arial",
    "georgia",
    "times-new-roman",
    "courier-new"
];
Quill.register(Font, true);

const BlockEmbed = Quill.import("blots/block/embed");

class ResourceBlot extends BlockEmbed {
    static create(value) {
        const node = super.create();
        const resource = value || {};
        const url = resource.url
            ? normalizeResourceUrl(resource.url)
            : "";
        const type = resource.type || "link";
        const fileId = resource.fileId || "";
        const fileName = resource.fileName || "";
        const title = resource.title ||
            fileName ||
            (url ? new URL(url).hostname : "Enllaç");

        node.dataset.resourceType = type;
        node.dataset.resourceTitle = title;
        if (url) node.dataset.resourceUrl = url;
        if (fileId) node.dataset.fileId = fileId;
        if (fileName) node.dataset.fileName = fileName;
        if (resource.fileType) node.dataset.fileType = resource.fileType;

        const isLink = type === "link";
        if (isLink) {
            node.classList.add("ql-resource-card--link");
        } else {
            const heading = document.createElement("div");
            heading.className = "resource-card__heading";
            const icon = document.createElement("i");
            icon.className = type === "pdf"
                ? "fa-solid fa-file-pdf"
                : type === "video"
                    ? "fa-solid fa-video"
                    : "fa-solid fa-arrow-up-right-from-square";
            icon.setAttribute("aria-hidden", "true");

            const titleElement = document.createElement(url ? "a" : "span");
            titleElement.className = "resource-card__title";
            titleElement.textContent = title;
            if (url) {
                titleElement.href = url;
                titleElement.target = "_blank";
                titleElement.rel = "noopener noreferrer";
            }
            heading.append(icon, titleElement);
            node.appendChild(heading);

            const source = document.createElement("div");
            source.className = "resource-card__source";
            source.textContent = url ? new URL(url).hostname : fileName;
            node.appendChild(source);
        }

        const preview = document.createElement("div");
        preview.className = "resource-card__preview";
        if (url) {
            if (isLink) {
                createLinkPreview(preview, url);
            } else {
                createExternalResourcePreview(preview, type, url);
            }
        } else {
            const message = document.createElement("div");
            message.className = "resource-card__message";
            message.textContent = "Carregant previsualització…";
            preview.appendChild(message);
        }
        node.appendChild(preview);
        return node;
    }

    static value(node) {
        return {
            type: node.dataset.resourceType || "link",
            url: node.dataset.resourceUrl || "",
            title: node.dataset.resourceTitle || "",
            fileId: node.dataset.fileId || "",
            fileName: node.dataset.fileName || "",
            fileType: node.dataset.fileType || ""
        };
    }
}

ResourceBlot.blotName = "resource";
ResourceBlot.tagName = "div";
ResourceBlot.className = "ql-resource-card";

class DividerBlot extends BlockEmbed {}

DividerBlot.blotName = "divider";
DividerBlot.tagName = "hr";
Quill.register(ResourceBlot);
Quill.register(DividerBlot);

const quill = new Quill("#editor", {
    theme: "snow",
    modules: {
        toolbar: "#toolbar",
        table: true
    },
    placeholder: "Escriu aquí..."
});

document.addEventListener("click", event => {
    if (!(event.target instanceof Element)) return;
    const link = event.target.closest(".resource-link-preview");
    if (!link || !quill.root.contains(link)) return;
    event.preventDefault();
    event.stopPropagation();
    window.open(link.href, "_blank", "noopener,noreferrer");
}, true);

/* =======================================================
DADES
======================================================= */

let notes = [];
let activeId = null;
let draggedNoteId = null;
let lastSelection = { index: 0, length: 0 };
let slashStart = null;
let slashEnd = null;
let slashActiveIndex = 0;
let attachmentDatabasePromise = null;
let notesReady = false;
let creatingNote = false;
const attachmentObjectUrls = new Set();
const saveTimers = new Map();
const saveOperations = new Map();
const noteRevisions = new Map();
const lastEditedAt = new Map();
const noteSaveStates = new Map();
const deletingNoteIds = new Set();
let contextualToolbarInteracting = false;
const phoneLayoutQuery = window.matchMedia("(max-width: 650px)");
const tabletLayoutQuery = window.matchMedia("(max-width: 850px)");

function updateMobileLayout() {
    document.body.classList.toggle("phone-layout", phoneLayoutQuery.matches);
}

phoneLayoutQuery.addEventListener
    ? phoneLayoutQuery.addEventListener("change", updateMobileLayout)
    : phoneLayoutQuery.addListener(updateMobileLayout);
updateMobileLayout();

/* =======================================================
FUNCIONS
======================================================= */

function setSaveStatus(message, state, noteId, retryable) {
    noteSaveStates.set(noteId || "__global__", {
        message,
        state,
        retryable: retryable !== false
    });
    if (!noteId || noteId === activeId) {
        saveStatus.textContent = message;
        retrySaveBtn.classList.toggle(
            "hidden",
            state !== "error" || retryable === false
        );
    }
}

function renderSaveStatus() {
    if (!navigator.onLine) {
        saveStatus.textContent = "Cal connexió a Internet per editar les notes";
        retrySaveBtn.classList.add("hidden");
        return;
    }
    const globalStatus = noteSaveStates.get("__global__");
    const status = globalStatus && globalStatus.state === "error"
        ? globalStatus
        : noteSaveStates.get(activeId) || globalStatus;
    saveStatus.textContent = status ? status.message : "Desat";
    retrySaveBtn.classList.toggle(
        "hidden",
        !status || status.state !== "error" || !status.retryable
    );
}

function setEditingEnabled(enabled) {
    const canEdit = enabled && notesReady && navigator.onLine;
    noteTitle.disabled = !canEdit;
    quill.enable(canEdit);
    newNoteBtn.disabled = !canEdit || creatingNote;
    colorBtn.disabled = !canEdit;
    document.querySelectorAll(".color, .note .delete").forEach(button => {
        button.disabled = !canEdit;
    });
    document.querySelectorAll(
        "#toolbar button, #toolbar select, #insertTable, #insertResource, #insertDivider, " +
        "#tableForm input, #tableForm button, #resourceForm input, #resourceForm button"
    ).forEach(button => {
        button.disabled = !canEdit;
    });
    if (!canEdit) {
        hideSlashMenu();
        ["tableDialog", "resourceDialog"].forEach(id => {
            const dialog = document.getElementById(id);
            if (dialog.open) dialog.close();
        });
    }
    retrySaveBtn.disabled = !navigator.onLine;
    renderSaveStatus();
}

function getActiveNote() {
    return notes.find(
        note => note.id === activeId
    );
}

function normalizeResourceUrl(value) {
    try {
        const url = new URL(
            /^https?:\/\//i.test(value)
                ? value
                : `https://${value}`
        );
        if (url.protocol !== "http:" && url.protocol !== "https:") {
            return "";
        }
        return url.href;
    }
    catch {
        return "";
    }
}

function getVideoEmbedUrl(value) {
    const url = new URL(value);
    const host = url.hostname.replace(/^www\./, "");

    if (host === "youtu.be") {
        return `https://www.youtube-nocookie.com/embed/${url.pathname.slice(1)}`;
    }
    if (host === "youtube.com" || host === "m.youtube.com") {
        const id = url.searchParams.get("v");
        return id
            ? `https://www.youtube-nocookie.com/embed/${id}`
            : "";
    }
    if (host === "vimeo.com") {
        const id = url.pathname.split("/").filter(Boolean)[0];
        return id ? `https://player.vimeo.com/video/${id}` : "";
    }
    return "";
}

function detectResourceType(value) {
    const url = new URL(value);
    if (/\.pdf$/i.test(url.pathname)) return "pdf";
    if (
        getVideoEmbedUrl(value) ||
        /\.(mp4|webm|ogg|mov|m4v)$/i.test(url.pathname)
    ) {
        return "video";
    }
    return "link";
}

function createLinkPreview(preview, url) {
    const parsedUrl = new URL(url);
    const card = document.createElement("a");
    card.className = "resource-link-preview";
    card.href = url;
    card.target = "_blank";
    card.rel = "noopener noreferrer";

    const thumbnail = document.createElement("div");
    thumbnail.className = "resource-link-preview__thumbnail";
    const isImage = /\.(avif|gif|jpe?g|png|svg|webp)(?:$|[?#])/i.test(url);
    const image = document.createElement("img");
    image.src = isImage
        ? url
        : new URL("/favicon.ico", parsedUrl.origin).href;
    image.alt = isImage ? "Previsualització de la imatge" : "";
    image.loading = "lazy";
    image.referrerPolicy = "no-referrer";
    if (isImage) {
        image.classList.add("resource-link-preview__image--cover");
        thumbnail.classList.add("resource-link-preview__thumbnail--cover");
    }

    const fallback = document.createElement("span");
    fallback.className = "resource-link-preview__fallback";
    fallback.textContent = parsedUrl.hostname.charAt(0).toUpperCase();
    image.addEventListener("error", () => image.replaceWith(fallback), { once: true });
    thumbnail.appendChild(image);

    const details = document.createElement("span");
    details.className = "resource-link-preview__details";
    const domain = document.createElement("strong");
    domain.textContent = parsedUrl.hostname;
    const path = document.createElement("small");
    path.textContent = parsedUrl.pathname === "/"
        ? "Obrir pàgina web"
        : parsedUrl.pathname;
    details.append(domain, path);
    card.append(thumbnail, details);
    preview.appendChild(card);
}

function createExternalResourcePreview(preview, type, url) {
    if (type === "pdf") {
        const frame = document.createElement("iframe");
        frame.className = "resource-pdf";
        frame.src = url;
        frame.title = "Previsualització del PDF";
        frame.loading = "lazy";
        frame.referrerPolicy = "no-referrer";
        preview.appendChild(frame);
        return;
    }

    const embedUrl = getVideoEmbedUrl(url);
    if (embedUrl && type === "video") {
        const frame = document.createElement("iframe");
        frame.src = embedUrl;
        frame.title = "Previsualització del vídeo";
        frame.loading = "lazy";
        frame.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture";
        frame.allowFullscreen = true;
        frame.referrerPolicy = "no-referrer";
        preview.appendChild(frame);
        return;
    }

    if (type === "video" &&
        /\.(mp4|webm|ogg|mov|m4v)(?:$|[?#])/i.test(url)) {
        const video = document.createElement("video");
        video.controls = true;
        video.preload = "metadata";
        const source = document.createElement("source");
        source.src = url;
        video.appendChild(source);
        preview.appendChild(video);
        return;
    }

    const message = document.createElement("div");
    message.className = "resource-card__message";
    message.textContent = "Obre l’enllaç per veure el vídeo.";
    preview.appendChild(message);
}

function openAttachmentDatabase() {
    if (!window.indexedDB) {
        return Promise.reject(
            new Error("Aquest navegador no admet l’emmagatzematge de fitxers locals.")
        );
    }
    if (attachmentDatabasePromise) return attachmentDatabasePromise;

    attachmentDatabasePromise = new Promise((resolve, reject) => {
        const request = indexedDB.open("noteflow55-attachments", 1);
        request.onupgradeneeded = () => {
            const database = request.result;
            if (!database.objectStoreNames.contains("attachments")) {
                database.createObjectStore("attachments", { keyPath: "id" });
            }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(
            request.error || new Error("No s’ha pogut obrir la base de fitxers.")
        );
    });
    return attachmentDatabasePromise;
}

async function loadAttachment(id) {
    const database = await openAttachmentDatabase();
    return new Promise((resolve, reject) => {
        const transaction = database.transaction("attachments", "readonly");
        const request = transaction.objectStore("attachments").get(id);
        request.onsuccess = () => resolve(request.result || null);
        request.onerror = () => reject(
            request.error || new Error("No s’ha pogut llegir el fitxer local.")
        );
    });
}

function getAttachmentIdsFromHtml(html) {
    const container = document.createElement("div");
    container.innerHTML = html;
    return Array.from(
        container.querySelectorAll(".ql-resource-card[data-file-id]"),
        card => card.dataset.fileId
    );
}

async function removeUnusedAttachments(candidateIds) {
    const referencedIds = new Set(
        notes.flatMap(note => getAttachmentIdsFromHtml(note.content))
    );
    const unusedIds = candidateIds.filter(id => !referencedIds.has(id));
    if (!unusedIds.length) return;

    const database = await openAttachmentDatabase();
    await new Promise((resolve, reject) => {
        const transaction = database.transaction("attachments", "readwrite");
        const store = transaction.objectStore("attachments");
        unusedIds.forEach(id => store.delete(id));
        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(
            transaction.error || new Error("No s’han pogut eliminar fitxers orfes.")
        );
        transaction.onabort = () => reject(
            transaction.error || new Error("S’ha interromput la neteja dels fitxers.")
        );
    });
}

function releaseAttachmentObjectUrls() {
    attachmentObjectUrls.forEach(url => URL.revokeObjectURL(url));
    attachmentObjectUrls.clear();
}

function hydrateExternalResourcePreviews() {
    quill.root.querySelectorAll(
        ".ql-resource-card[data-resource-url]:not([data-file-id])"
    ).forEach(card => {
        const preview = card.querySelector(".resource-card__preview");
        if (!preview) return;
        const type = card.dataset.resourceType || "link";
        if (type === "link") {
            card.classList.add("ql-resource-card--link");
            card.querySelector(".resource-card__heading")?.remove();
            card.querySelector(".resource-card__source")?.remove();
            if (preview.querySelector(".resource-link-preview")) return;
            preview.replaceChildren();
            createLinkPreview(preview, card.dataset.resourceUrl);
            return;
        }
        if (preview.childElementCount) return;
        createExternalResourcePreview(
            preview,
            type,
            card.dataset.resourceUrl
        );
    });
}

async function hydrateLocalResourcePreviews() {
    releaseAttachmentObjectUrls();
    const cards = quill.root.querySelectorAll(
        ".ql-resource-card[data-file-id]"
    );

    await Promise.all(Array.from(cards, async card => {
        const preview = card.querySelector(".resource-card__preview");
        try {
            const record = await loadAttachment(card.dataset.fileId);
            if (!record) {
                throw new Error("No s’ha trobat el fitxer desat.");
            }

            const url = URL.createObjectURL(record.blob);
            attachmentObjectUrls.add(url);
            preview.replaceChildren();

            if (record.type === "application/pdf" || card.dataset.resourceType === "pdf") {
                const frame = document.createElement("iframe");
                frame.className = "resource-pdf";
                frame.src = url;
                frame.title = `Previsualització de ${record.name}`;
                preview.appendChild(frame);
            } else if (record.type.startsWith("video/") || card.dataset.resourceType === "video") {
                const video = document.createElement("video");
                video.controls = true;
                video.preload = "metadata";
                video.src = url;
                preview.appendChild(video);
            }

            const downloadLink = document.createElement("a");
            downloadLink.href = url;
            downloadLink.download = record.name;
            downloadLink.textContent = `Obrir ${record.name}`;
            downloadLink.className = "resource-card__title";
            preview.appendChild(downloadLink);
        }
        catch (error) {
            preview.textContent = error instanceof Error
                ? `No s’ha pogut carregar la previsualització: ${error.message}`
                : "No s’ha pogut carregar la previsualització del fitxer.";
        }
    }));
}

/* =======================================================
CREAR NOTA
======================================================= */

async function createNote() {
    if (!notesReady || !navigator.onLine || creatingNote) return;
    creatingNote = true;
    setEditingEnabled(true);
    setSaveStatus("Creant nota...");
    try {
        const note = await window.NoteflowNotesStore.create(
            window.NoteflowAuth.getUserId()
        );
        notes.unshift(note);
        activeId = note.id;
        noteSaveStates.delete("__global__");
        render();
    }
    catch (error) {
        console.error("No s’ha pogut crear la nota:", error);
        setSaveStatus("Error en crear la nota", "error");
        saveStatus.title = error instanceof Error ? error.message : "";
    }
    finally {
        creatingNote = false;
        setEditingEnabled(true);
    }
}

/* =======================================================
ELIMINAR
======================================================= */

async function deleteNote(id) {
    if (!navigator.onLine || !notesReady || deletingNoteIds.has(id)) return;
    if (!confirm("Eliminar aquesta nota?")) return;
    const deletedNote = notes.find(note => note.id === id);
    if (!deletedNote) return;

    deletingNoteIds.add(id);
    const timer = saveTimers.get(id);
    if (timer) {
        clearTimeout(timer);
        saveTimers.delete(id);
    }
    setSaveStatus("Eliminant...", "saving", id);

    const pendingUpdate = saveOperations.get(id);
    if (pendingUpdate) {
        await pendingUpdate;
    }
    try {
        await window.NoteflowNotesStore.remove(
            id,
            window.NoteflowAuth.getUserId()
        );
        notes = notes.filter(note => note.id !== id);
        noteSaveStates.delete(id);
        noteRevisions.delete(id);
        lastEditedAt.delete(id);
        if (activeId === id) {
            activeId = notes.length ? notes[0].id : null;
        }
        const attachmentIds = getAttachmentIdsFromHtml(deletedNote.content);
        void removeUnusedAttachments(attachmentIds).catch(error => {
            saveStatus.textContent = "No s’han pogut netejar els fitxers antics";
            console.error(error);
        });
        render();
        if (notes.length === 0) await createNote();
    }
    catch (error) {
        console.error("No s’ha pogut eliminar la nota:", error);
        setSaveStatus("Error en eliminar la nota", "error", id, false);
        saveStatus.title = error instanceof Error ? error.message : "";
    }
    finally {
        deletingNoteIds.delete(id);
        setEditingEnabled(true);
    }
}

/* =======================================================
SELECCIONAR
======================================================= */

function selectNote(id) {
    activeId = id;
    render();
    if (tabletLayoutQuery.matches) {
        document.body.classList.add("sidebar-hidden");
        updateSidebarToggle();
    }
}

/* =======================================================
ACTUALITZAR
======================================================= */

function updateActiveNote() {
    if (!notesReady || !navigator.onLine) return;
    const note = getActiveNote();
    if (!note) return;
    note.title = noteTitle.value;
    note.content = getEditorContentForStorage();
    scheduleNoteSave(note);
    renderList();
}

/* =======================================================
AUTODESAT
======================================================= */

function scheduleNoteSave(note) {
    if (!note || deletingNoteIds.has(note.id)) return;
    const revision = (noteRevisions.get(note.id) || 0) + 1;
    noteRevisions.set(note.id, revision);
    lastEditedAt.set(note.id, Date.now());
    noteSaveStates.delete("__global__");
    setSaveStatus("Escrivint...", "writing", note.id);
    const previousTimer = saveTimers.get(note.id);
    if (previousTimer) clearTimeout(previousTimer);

    const delay = Math.max(0, 5000 - (Date.now() - lastEditedAt.get(note.id)));
    const timer = window.setTimeout(() => {
        saveTimers.delete(note.id);
        if (!saveOperations.has(note.id)) {
            void persistNote(note.id);
        }
    }, delay);
    saveTimers.set(note.id, timer);
}

async function persistNote(id) {
    if (!navigator.onLine || deletingNoteIds.has(id) || saveOperations.has(id)) return;
    const note = notes.find(item => item.id === id);
    if (!note) return;
    const revision = noteRevisions.get(id) || 0;
    const snapshot = {
        id: note.id,
        title: note.title,
        content: note.content,
        color: note.color
    };

    setSaveStatus("Desant...", "saving", id);
    const operation = (async () => {
        try {
            const savedNote = await window.NoteflowNotesStore.update(
                snapshot,
                window.NoteflowAuth.getUserId()
            );
            const currentNote = notes.find(item => item.id === id);
            if (currentNote) currentNote.updatedAt = savedNote.updatedAt;
            renderList();
            if ((noteRevisions.get(id) || 0) !== revision) {
                setSaveStatus("Escrivint...", "writing", id);
                scheduleRemainingSave(id);
            }
            else {
                setSaveStatus("Desat", "saved", id);
            }
        }
        catch (error) {
            console.error("No s’ha pogut desar la nota:", error);
            setSaveStatus("Error en desar", "error", id);
            if (activeId === id) {
                saveStatus.title = error instanceof Error ? error.message : "";
            }
        }
        finally {
            saveOperations.delete(id);
        }
    })();
    saveOperations.set(id, operation);
    await operation;
}

function scheduleRemainingSave(id) {
    if (deletingNoteIds.has(id) || !notes.some(note => note.id === id)) return;
    const previousTimer = saveTimers.get(id);
    if (previousTimer) clearTimeout(previousTimer);
    const remaining = Math.max(0, 5000 - (Date.now() - lastEditedAt.get(id)));
    const timer = window.setTimeout(() => {
        saveTimers.delete(id);
        if (!saveOperations.has(id)) void persistNote(id);
    }, remaining);
    saveTimers.set(id, timer);
}

/* =======================================================
COLORS
======================================================= */

function setColor(color) {
    if (!notesReady || !navigator.onLine) return;
    const note = getActiveNote();
    if (!note) return;
    note.color = color;
    scheduleNoteSave(note);
    renderList();
}

/* =======================================================
MODE FOSC
======================================================= */

function loadTheme() {
    const theme =
        localStorage.getItem(THEME_KEY);
    if (theme === "dark") {
        document.body.classList.add("dark");
    }
}

function toggleTheme() {
    document.body.classList.toggle("dark");
    const dark =
        document.body.classList.contains("dark");
    localStorage.setItem(
        THEME_KEY,
        dark ? "dark" : "light"
    );

}

/* =======================================================
PANELL LATERAL
======================================================= */

function updateSidebarToggle() {
    const hidden =
        document.body.classList.contains("sidebar-hidden");
    mobileMenuButton.setAttribute(
        "aria-expanded",
        hidden ? "false" : "true"
    );
    mobileMenuButton.setAttribute(
        "aria-label",
        hidden ? "Obrir menú de notes" : "Tancar menú de notes"
    );
    const icon = sidebarToggle.querySelector("i");
    icon.classList.toggle("fa-angles-left", !hidden);
    icon.classList.toggle("fa-angles-right", hidden);
    sidebarToggle.setAttribute(
        "aria-label",
        hidden
            ? "Mostrar panell lateral"
            : "Amagar panell lateral"
    );
    sidebarToggle.title = hidden
        ? "Mostrar panell lateral"
        : "Amagar panell lateral";
}

function toggleSidebar() {
    document.body.classList.toggle("sidebar-hidden");
    localStorage.setItem(
        SIDEBAR_KEY,
        document.body.classList.contains("sidebar-hidden")
            ? "hidden"
            : "visible"
    );
    updateSidebarToggle();
}

function hideContextualToolbar() {
    contextualToolbar.classList.add("hidden");
}

function showContextualToolbar(range) {
    if (!range || range.length <= 0) {
        hideContextualToolbar();
        return;
    }

    const nativeSelection = window.getSelection();
    if (!nativeSelection || nativeSelection.rangeCount === 0) {
        hideContextualToolbar();
        return;
    }

    const rect = nativeSelection.getRangeAt(0).getBoundingClientRect();
    if (!rect || (!rect.width && !rect.height)) {
        hideContextualToolbar();
        return;
    }

    contextualToolbar.classList.remove("hidden");
    const viewport = window.visualViewport;
    const viewportTop = viewport ? viewport.offsetTop : 0;
    const viewportLeft = viewport ? viewport.offsetLeft : 0;
    const viewportWidth = viewport ? viewport.width : window.innerWidth;
    const viewportHeight = viewport ? viewport.height : window.innerHeight;
    const toolbarWidth = contextualToolbar.offsetWidth;
    const toolbarHeight = contextualToolbar.offsetHeight;
    const margin = 8;

    let left = rect.left + (rect.width - toolbarWidth) / 2;
    left = Math.max(
        viewportLeft + margin,
        Math.min(left, viewportLeft + viewportWidth - toolbarWidth - margin)
    );

    let top = rect.top - toolbarHeight - margin;
    if (top < viewportTop + margin) {
        top = rect.bottom + margin;
    }
    top = Math.min(
        top,
        viewportTop + viewportHeight - toolbarHeight - margin
    );

    contextualToolbar.style.left = `${left}px`;
    contextualToolbar.style.top = `${top}px`;
}

function applyContextualFormat(format, value) {
    if (!lastSelection || lastSelection.length <= 0) return;
    quill.focus();
    quill.setSelection(lastSelection.index, lastSelection.length, "silent");
    if (format === "clean") {
        quill.removeFormat(lastSelection.index, lastSelection.length);
    } else if (format === "link") {
        const url = window.prompt("Enllaç:");
        if (url) quill.formatText(lastSelection.index, lastSelection.length, "link", url, "user");
    } else if (value !== undefined) {
        quill.formatText(lastSelection.index, lastSelection.length, format, value, "user");
    } else {
        const current = quill.getFormat(lastSelection);
        quill.formatText(lastSelection.index, lastSelection.length, format, !current[format], "user");
    }
    quill.setSelection(lastSelection.index, lastSelection.length, "silent");
}

function loadSidebarState() {
    if (tabletLayoutQuery.matches) {
        document.body.classList.add("sidebar-hidden");
    } else if (localStorage.getItem(SIDEBAR_KEY) === "hidden") {
        document.body.classList.add("sidebar-hidden");
    }
    updateSidebarToggle();
}

/* =======================================================
RENDER
======================================================= */

function render() {
    renderList();
    renderEditor();

}

function renderList() {
    const filter = searchInput.value.toLowerCase();
    notesList.innerHTML = "";
    notes
        .filter(note => {
            const title = note.title.toLowerCase();
            const text = stripHtml(note.content).toLowerCase();
            return (
                title.includes(filter) ||
                text.includes(filter)
            );
        })
        .forEach(note => {
            const div = document.createElement("div");
            div.className = "note";
            div.draggable = notesReady && navigator.onLine;
            div.dataset.noteId = note.id;
            if (note.id === activeId) {
                div.classList.add("active");
            }
            div.innerHTML = `
                <div
                    class="note-color"
                    style="background:${note.color};">
                </div>
                <div class="note-info">
                    <div class="note-title">
                        ${escapeHtml(
                            note.title || "Sense títol"
                        )}
                    </div>
                    <div class="note-preview">
                        ${escapeHtml(
                            stripHtml(note.content).slice(0, 80)
                        )}
                    </div>
                </div>
                <button
                    class="delete">
                    <i class="fa-solid fa-trash"></i>
                </button>
            `;
            div.onclick = () => {
                selectNote(note.id);
            };
            div.addEventListener("dragstart", e => {
                draggedNoteId = note.id;
                e.dataTransfer.setData("text/plain", note.id);
                e.dataTransfer.effectAllowed = "move";
                div.classList.add("dragging");
            });
            div.addEventListener("dragend", () => {
                draggedNoteId = null;
                div.classList.remove("dragging");
                notesList.querySelectorAll(".drag-over")
                    .forEach(item => item.classList.remove("drag-over"));
            });
            div.addEventListener("dragover", e => {
                if (!draggedNoteId || draggedNoteId === note.id) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                div.classList.add("drag-over");
            });
            div.addEventListener("dragleave", () => {
                div.classList.remove("drag-over");
            });
            div.addEventListener("drop", e => {
                e.preventDefault();
                div.classList.remove("drag-over");
                const sourceId = e.dataTransfer.getData("text/plain");
                if (!sourceId || sourceId === note.id) return;
                const insertAfter =
                    e.clientY > div.getBoundingClientRect().top + div.offsetHeight / 2;
                reorderNotes(sourceId, note.id, insertAfter);
            });
            div.querySelector(".delete")
                .onclick = (e) => {
                e.stopPropagation();
                deleteNote(note.id);
            };
            div.querySelector(".delete").disabled = !notesReady || !navigator.onLine;
            notesList.appendChild(div);
        });
}

function renderEditor() {
    const note = getActiveNote();
    if (!note) {
        releaseAttachmentObjectUrls();
        noteTitle.value = "";
        quill.setContents([]);
        updateCounters();
        renderSaveStatus();
        return;
    }
    noteTitle.value = note.title;
    if (
        quill.root.innerHTML !== note.content
    ) {
        quill.root.innerHTML =
            note.content || "";
    }
    hydrateExternalResourcePreviews();
    void hydrateLocalResourcePreviews();
    updateCounters();
    renderSaveStatus();

}

function reorderNotes(sourceId, targetId, insertAfter) {
    const visibleIds = Array.from(
        notesList.querySelectorAll(".note"),
        item => item.dataset.noteId
    );
    const sourceIndex = visibleIds.indexOf(sourceId);
    const targetIndex = visibleIds.indexOf(targetId);
    if (sourceIndex < 0 || targetIndex < 0) return;

    visibleIds.splice(sourceIndex, 1);
    const insertIndex =
        visibleIds.indexOf(targetId) + (insertAfter ? 1 : 0);
    visibleIds.splice(insertIndex, 0, sourceId);

    const visibleIdSet = new Set(visibleIds);
    const notesById = new Map(notes.map(note => [note.id, note]));
    const reorderedVisibleNotes = visibleIds.map(id => notesById.get(id));
    let visibleIndex = 0;
    notes = notes.map(note => visibleIdSet.has(note.id)
        ? reorderedVisibleNotes[visibleIndex++]
        : note
    );

    renderList();
}

/* =======================================================
UTILITATS
======================================================= */

function getEditorContentForStorage() {
    const copy = quill.root.cloneNode(true);
    copy.querySelectorAll(
        ".ql-resource-card[data-file-id] .resource-card__preview"
    ).forEach(preview => {
        preview.replaceChildren();
        const message = document.createElement("div");
        message.className = "resource-card__message";
        message.textContent = "Fitxer local";
        preview.appendChild(message);
    });
    return copy.innerHTML;
}

function stripHtml(html) {
    const div =
        document.createElement("div");
    div.innerHTML = html;
    return div.textContent || "";
}

function escapeHtml(text) {
    const div =
        document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
}

/* =======================================================
COMPTADORS
======================================================= */

function updateCounters() {
    const text =
        stripHtml(quill.root.innerHTML);
    const words =
        text.trim() === ""
            ? 0
            : text.trim().split(/\s+/).length;
    const chars =
        text.length;
    wordCount.textContent =
        words + " paraules";
    charCount.textContent =
        chars + " caràcters";
    const mins =
        Math.max(
            1,
            Math.ceil(words / 200)
        );
    readingTime.textContent =
        mins + " min lectura";

}

function getSavedSelection() {
    const current = quill.getSelection();
    if (current) lastSelection = current;
    const maxIndex = Math.max(0, quill.getLength() - 1);
    return {
        index: Math.min(lastSelection.index, maxIndex),
        length: Math.min(lastSelection.length, maxIndex - lastSelection.index)
    };
}

function restoreSavedSelection() {
    const range = getSavedSelection();
    quill.setSelection(range.index, range.length, "silent");
    return range;
}

function getBlockInsertionIndex(range) {
    const [table] = quill.getModule("table").getTable(range);
    if (!table) return range.index;
    return Math.min(
        table.offset() + table.length(),
        quill.getLength() - 1
    );
}

function openTableDialog() {
    const range = quill.getSelection();
    if (range) lastSelection = range;
    document.getElementById("tableDialog").showModal();
}

function openResourceDialog() {
    const range = quill.getSelection();
    if (range) lastSelection = range;
    const form = document.getElementById("resourceForm");
    form.reset();
    document.getElementById("resourceDialog").showModal();
    document.getElementById("resourceUrl").focus();
}

function insertTable(rows, columns) {
    const range = restoreSavedSelection();
    const tableModule = quill.getModule("table");
    const [currentTable] = tableModule.getTable(range);
    if (currentTable) {
        quill.setSelection(getBlockInsertionIndex(range), 0, "silent");
    } else if (range.length) {
        quill.deleteText(range.index, range.length, "user");
    }
    tableModule.insertTable(rows, columns);
}

function insertResource(value) {
    const range = restoreSavedSelection();
    const index = getBlockInsertionIndex(range);
    if (range.length && index === range.index) {
        quill.deleteText(range.index, range.length, "user");
    }
    quill.insertEmbed(index, "resource", value, "user");
    quill.insertText(index + 1, "\n", "user");
    quill.setSelection(index + 2, 0, "silent");
    lastSelection = { index: index + 2, length: 0 };
    void hydrateLocalResourcePreviews();
}

function insertCallout() {
    const range = restoreSavedSelection();
    const index = getBlockInsertionIndex(range);
    quill.formatLine(
        index,
        index === range.index ? Math.max(1, range.length) : 1,
        "blockquote",
        true,
        "user"
    );
}

function insertTaskList() {
    const range = restoreSavedSelection();
    quill.formatLine(
        range.index,
        Math.max(1, range.length),
        "list",
        "check",
        "user"
    );
}

function insertDivider() {
    const range = restoreSavedSelection();
    const index = getBlockInsertionIndex(range);
    if (range.length && index === range.index) {
        quill.deleteText(range.index, range.length, "user");
    }
    quill.insertEmbed(index, "divider", true, "user");
    quill.setSelection(index + 1, 0, "silent");
    lastSelection = { index: index + 1, length: 0 };
}

const slashCommands = [
    { id: "table", label: "Taula", keywords: "table", description: "Insereix una taula", action: openTableDialog },
    { id: "resource", label: "Enllaç o fitxer", keywords: "link pdf video vídeo", description: "Afegeix un enllaç, PDF o vídeo", action: openResourceDialog },
    { id: "task", label: "Llista de tasques", keywords: "task checklist", description: "Insereix una casella de selecció", action: insertTaskList },
    { id: "callout", label: "Avís destacat", keywords: "callout", description: "Ressalta un paràgraf", action: insertCallout },
    { id: "divider", label: "Separador", keywords: "divider", description: "Insereix una línia horitzontal", action: insertDivider }
];

function hideSlashMenu() {
    slashStart = null;
    slashEnd = null;
    document.getElementById("slashMenu").classList.add("hidden");
}

function updateSlashMenu() {
    if (slashStart === null) return;
    const range = quill.getSelection();
    if (!range || range.index < slashStart) {
        hideSlashMenu();
        return;
    }

    const typed = quill.getText(slashStart, range.index - slashStart);
    if (!typed.startsWith("/") || typed.includes("\n")) {
        hideSlashMenu();
        return;
    }

    slashEnd = range.index;
    const query = typed.slice(1).toLowerCase();
    const matches = slashCommands.filter(command =>
        `${command.label} ${command.keywords}`.toLowerCase().includes(query)
    );
    const menu = document.getElementById("slashMenu");
    menu.replaceChildren();

    if (!matches.length) {
        const empty = document.createElement("div");
        empty.className = "slash-command";
        empty.textContent = "Cap eina coincideix";
        menu.appendChild(empty);
    } else {
        slashActiveIndex = Math.min(slashActiveIndex, matches.length - 1);
        matches.forEach((command, index) => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "slash-command";
            button.setAttribute("role", "option");
            if (index === slashActiveIndex) button.classList.add("active");
            button.innerHTML =
                `<span>${escapeHtml(command.label)}</span>` +
                `<small>${escapeHtml(command.description)}</small>`;
            button.addEventListener("mousedown", event => event.preventDefault());
            button.addEventListener("click", () => runSlashCommand(command.id));
            menu.appendChild(button);
        });
    }

    const bounds = quill.getBounds(range.index);
    const editorRect = quill.container.getBoundingClientRect();
    menu.style.left = `${Math.max(12, Math.min(
        editorRect.left + bounds.left,
        window.innerWidth - 272
    ))}px`;
    menu.style.top = `${Math.min(
        editorRect.top + bounds.bottom + 4,
        window.innerHeight - 340
    )}px`;
    menu.classList.remove("hidden");
}

function runSlashCommand(commandId) {
    const command = slashCommands.find(item => item.id === commandId);
    if (!command || slashStart === null || slashEnd === null) return;

    const start = slashStart;
    const length = slashEnd - slashStart;
    hideSlashMenu();
    quill.setSelection(start, length, "silent");
    quill.deleteText(start, length, "user");
    quill.setSelection(start, 0, "silent");
    lastSelection = { index: start, length: 0 };
    command.action();
}

function handleEditorKeydown(event) {
    const menu = document.getElementById("slashMenu");
    if (!menu.classList.contains("hidden")) {
        const options = Array.from(menu.querySelectorAll(".slash-command[role=option]"));
        if (options.length && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
            event.preventDefault();
            slashActiveIndex = (slashActiveIndex +
                (event.key === "ArrowDown" ? 1 : -1) +
                options.length) % options.length;
            options.forEach((option, index) =>
                option.classList.toggle("active", index === slashActiveIndex)
            );
            return;
        }
        if (event.key === "Enter" && options.length) {
            event.preventDefault();
            event.stopPropagation();
            options[slashActiveIndex].click();
            return;
        }
        if (event.key === "Escape") {
            event.preventDefault();
            hideSlashMenu();
            return;
        }
    }

    if (event.key === "/" && slashStart === null) {
        const range = quill.getSelection();
        if (!range || range.length) return;
        const [line] = quill.getLine(range.index);
        const lineStart = quill.getIndex(line);
        if (quill.getText(lineStart, range.index - lineStart).trim() === "") {
            slashStart = range.index;
            slashActiveIndex = 0;
        }
    } else if (slashStart !== null && event.key === "Escape") {
        hideSlashMenu();
    }

    if (slashStart !== null) {
        window.setTimeout(updateSlashMenu, 0);
    }
}

/* =======================================================
CERCA
======================================================= */

searchInput.addEventListener(
    "input",
    renderList
);

/* =======================================================
ESDEVENIMENTS EDITOR
======================================================= */

noteTitle.addEventListener(
    "input",
    updateActiveNote
);

quill.on(
    "text-change",
    () => {
        updateCounters();
        updateActiveNote();
    }
);

quill.on("selection-change", range => {
    if (!range) {
        if (!contextualToolbarInteracting) hideContextualToolbar();
        return;
    }
    lastSelection = range;
    if (slashStart !== null) updateSlashMenu();
    if (range.length > 0 && phoneLayoutQuery.matches) {
        showContextualToolbar(range);
    } else {
        hideContextualToolbar();
    }
});

quill.root.addEventListener("keydown", handleEditorKeydown);

document.getElementById("insertTable").addEventListener(
    "click",
    openTableDialog
);
document.getElementById("insertResource").addEventListener(
    "click",
    () => openResourceDialog()
);
const insertCalloutButton = document.getElementById("insertCallout");
if (insertCalloutButton) {
    insertCalloutButton.addEventListener("click", insertCallout);
}
document.getElementById("insertDivider").addEventListener(
    "click",
    insertDivider
);

document.getElementById("tableForm").addEventListener("submit", event => {
    event.preventDefault();
    if (!notesReady || !navigator.onLine) {
        setSaveStatus("Cal connexió a Internet per editar les notes");
        return;
    }
    const rows = Number(document.getElementById("tableRows").value);
    const columns = Number(document.getElementById("tableColumns").value);
    if (!Number.isInteger(rows) || rows < 1 ||
        !Number.isInteger(columns) || columns < 1 || columns > 30) {
        alert("La taula ha de tenir entre 1 i 12 files i entre 1 i 8 columnes.");
        return;
    }

    insertTable(rows, columns);
    document.getElementById("tableDialog").close();
});

document.getElementById("resourceForm").addEventListener(
    "submit",
    event => {
        event.preventDefault();
        if (!notesReady || !navigator.onLine) {
            setSaveStatus("Cal connexió a Internet per editar les notes");
            return;
        }
        const form = event.currentTarget;
        const submitButton = form.querySelector('[type="submit"]');
        submitButton.disabled = true;

        try {
            const url = normalizeResourceUrl(
                document.getElementById("resourceUrl").value.trim()
            );
            if (!url) {
                throw new Error("Introdueix un enllaç web vàlid que comenci amb http:// o https://.");
            }

            insertResource({
                type: detectResourceType(url),
                url,
                title: new URL(url).hostname
            });
            document.getElementById("resourceDialog").close();
            form.reset();
        }
        catch (error) {
            const message = error instanceof Error
                ? error.message
                : "No s’ha pogut inserir el recurs.";
            alert(`No s’ha pogut inserir el recurs: ${message}`);
        }
        finally {
            submitButton.disabled = false;
        }
    }
);

document.querySelectorAll("[data-close-dialog]").forEach(button => {
    button.addEventListener("click", () => {
        document.getElementById(button.dataset.closeDialog).close();
    });
});

document.querySelectorAll("dialog").forEach(dialog => {
    dialog.addEventListener("click", event => {
        if (event.target === dialog) dialog.close();
    });
});

/* =======================================================
COLOR PICKER
======================================================= */

document
    .querySelectorAll(".color")
    .forEach(btn => {
        btn.onclick = () => {
            setColor(
                btn.dataset.color
            );
            colorPicker.classList.add(
                "hidden"
            );
        };
    });

colorBtn.onclick = () => {
    colorPicker.classList.toggle(
        "hidden"
    );
    exportMenu.classList.add(
        "hidden"
    );

};

/* =======================================================
MODE FOSC
======================================================= */

themeBtn.onclick =
    toggleTheme;

sidebarToggle.onclick =
    toggleSidebar;

mobileMenuButton.onclick = toggleSidebar;
sidebarBackdrop.onclick = () => {
    if (!document.body.classList.contains("sidebar-hidden")) toggleSidebar();
};

contextualToolbar.addEventListener("pointerup", () => {
    window.setTimeout(() => {
        contextualToolbarInteracting = false;
    }, 180);
});

contextualToolbar.querySelectorAll("[data-format]").forEach(button => {
    button.addEventListener("pointerdown", event => {
        contextualToolbarInteracting = true;
        event.preventDefault();
    });
    button.addEventListener("mousedown", event => event.preventDefault());
    button.addEventListener("click", event => {
        event.preventDefault();
        applyContextualFormat(button.dataset.format);
    });
});

contextTextColor.addEventListener("pointerdown", () => {
    contextualToolbarInteracting = true;
});
contextTextColor.addEventListener("input", () => {
    applyContextualFormat("color", contextTextColor.value);
});
contextTextColor.addEventListener("change", () => {
    window.setTimeout(() => {
        contextualToolbarInteracting = false;
    }, 180);
});

contextHighlightColor.addEventListener("pointerdown", () => {
    contextualToolbarInteracting = true;
});
contextHighlightColor.addEventListener("input", () => {
    applyContextualFormat("background", contextHighlightColor.value);
});
contextHighlightColor.addEventListener("change", () => {
    window.setTimeout(() => {
        contextualToolbarInteracting = false;
    }, 180);
});

window.addEventListener("resize", () => {
    if (!contextualToolbar.classList.contains("hidden")) {
        showContextualToolbar(lastSelection);
    }
});
window.addEventListener("scroll", () => {
    if (!contextualToolbar.classList.contains("hidden")) {
        showContextualToolbar(lastSelection);
    }
}, true);
if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", () => {
        if (!contextualToolbar.classList.contains("hidden")) {
            showContextualToolbar(lastSelection);
        }
    });
}

/* =======================================================
NOVA NOTA
======================================================= */

newNoteBtn.onclick = () => {
    createNote();
    if (tabletLayoutQuery.matches) {
        document.body.classList.add("sidebar-hidden");
        updateSidebarToggle();
    }
};

/* =======================================================
EXPORTACIÓ
======================================================= */

function download(filename, content, type) {
    const blob = new Blob(
        [content],
        { type: type }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
}

/* =======================
TXT
======================= */

function exportTXT() {
    const note = getActiveNote();
    if (!note) return;
    const text =
`${note.title}

${stripHtml(note.content)}`;
    download(
        (note.title || "nota") + ".txt",
        text,
        "text/plain"
    );
}

/* =======================
MARKDOWN
======================= */

function htmlToMarkdown(html) {
    let md = html;
    md = md.replace(/<h1>(.*?)<\/h1>/gi, "# $1\n\n");
    md = md.replace(/<h2>(.*?)<\/h2>/gi, "## $1\n\n");
    md = md.replace(/<h3>(.*?)<\/h3>/gi, "### $1\n\n");
    md = md.replace(/<strong>(.*?)<\/strong>/gi, "**$1**");
    md = md.replace(/<b>(.*?)<\/b>/gi, "**$1**");
    md = md.replace(/<em>(.*?)<\/em>/gi, "*$1*");
    md = md.replace(/<i>(.*?)<\/i>/gi, "*$1*");
    md = md.replace(/<u>(.*?)<\/u>/gi, "$1");
    md = md.replace(/<br\s*\/?>/gi, "\n");
    md = stripHtml(md);
    return md;
}

function exportMD() {
    const note = getActiveNote();
    if (!note) return;
    download(
        (note.title || "nota") + ".md",
        htmlToMarkdown(note.content),
        "text/markdown"
    );
}

/* =======================
HTML
======================= */

function exportHTML() {
    const note = getActiveNote();
    if (!note) return;
    const html = `<!DOCTYPE html>
        <html lang="ca">
        <head>
        <meta charset="UTF-8">
        <title>${note.title}</title>
        <style>
        body{
        font-family:Arial,sans-serif;
        padding:40px;
        line-height:1.7;
        max-width:900px;
        margin:auto;
        }
        </style>
        </head>
        <body>
        <h1>${note.title}</h1>
        ${note.content}
        </body>
        </html>`;
    download(
        (note.title || "nota") + ".html",
        html,
        "text/html"
    );
}

/* =======================
PDF
======================= */

async function exportPDF() {
    const note = getActiveNote();
    if (!note) return;
    const wrapper =
        document.createElement("div");
    wrapper.style.width = "800px";
    wrapper.style.padding = "40px";
    wrapper.style.background = "white";
    wrapper.style.position = "absolute";
    wrapper.style.left = "-99999px";
    wrapper.innerHTML =
        `<h1>${note.title}</h1>${note.content}`;
    document.body.appendChild(wrapper);
    const canvas =
        await html2canvas(wrapper);
    const img =
        canvas.toDataURL("image/png");
    const pdf =
        new jspdf.jsPDF();
    const width = 190;
    const height =
        canvas.height * width /
        canvas.width;
    pdf.addImage(
        img,
        "PNG",
        10,
        10,
        width,
        height
    );
    pdf.save(
        (note.title || "nota") + ".pdf"
    );
    wrapper.remove();
}

/* =======================================================
MENÚ EXPORTACIÓ
======================================================= */

exportBtn.onclick = () => {
    exportMenu.classList.toggle("hidden");
    colorPicker.classList.add("hidden");
};

document
.querySelectorAll("[data-export]")
.forEach(btn => {
    btn.onclick = () => {
        const type = btn.dataset.export;
        exportMenu.classList.add("hidden");
        switch(type){
            case "txt":
                exportTXT();
                break;
            case "md":
                exportMD();
                break;
            case "html":
                exportHTML();
                break;
            case "pdf":
                exportPDF();
                break;
        }
    };
});

/* =======================================================
TANCAR MENÚS
======================================================= */

document.addEventListener(
    "click",
    e => {
        const clickedExportBtn =
            exportBtn.contains(e.target);
        const clickedColorBtn =
            colorBtn.contains(e.target);
        const clickedExportMenu =
            exportMenu.contains(e.target);
        const clickedColorPicker =
            colorPicker.contains(e.target);
        const clickedSlashMenu =
            document.getElementById("slashMenu").contains(e.target);
        const clickedEditor =
            quill.root.contains(e.target);

        if (
            !clickedExportMenu &&
            !clickedExportBtn
        ) {
            exportMenu.classList.add("hidden");
        }

        if (
            !clickedColorPicker &&
            !clickedColorBtn
        ) {
            colorPicker.classList.add("hidden");
        }

        if (!clickedSlashMenu && !clickedEditor) {
            hideSlashMenu();
        }
    }
);

/* =======================================================
INICIALITZACIÓ
======================================================= */

async function loadCloudNotes() {
    if (!navigator.onLine) {
        notesReady = false;
        setSaveStatus("Cal connexió a Internet per carregar les notes", "error");
        setEditingEnabled(false);
        return;
    }

    const previousNotes = notes.slice();
    const previousActiveId = activeId;
    const wasReady = notesReady;
    notesReady = false;
    setSaveStatus("Carregant notes...", "loading");
    setEditingEnabled(false);
    try {
        const cloudNotes = await window.NoteflowNotesStore.list(
            window.NoteflowAuth.getUserId()
        );
        const dirtyIds = new Set(previousNotes
            .filter(note => {
                const status = noteSaveStates.get(note.id);
                return saveTimers.has(note.id) || saveOperations.has(note.id) ||
                    (status && (status.state === "writing" || status.state === "error"));
            })
            .map(note => note.id));
        const previousById = new Map(previousNotes.map(note => [note.id, note]));
        const cloudIds = new Set(cloudNotes.map(note => note.id));
        notes = cloudNotes.map(note => dirtyIds.has(note.id)
            ? previousById.get(note.id)
            : note
        );
        previousNotes.forEach(note => {
            if (dirtyIds.has(note.id) && !cloudIds.has(note.id)) {
                notes.push(note);
            }
        });
        for (const [id] of noteSaveStates) {
            if (id !== "__global__" && !dirtyIds.has(id)) {
                noteSaveStates.delete(id);
            }
        }
        noteSaveStates.delete("__global__");
        activeId = notes.some(note => note.id === previousActiveId)
            ? previousActiveId
            : notes.length ? notes[0].id : null;
        notesReady = true;
        render();
        setEditingEnabled(true);
        if (notes.length === 0) await createNote();
    }
    catch (error) {
        console.error("No s’han pogut carregar les notes:", error);
        notes = previousNotes;
        activeId = previousActiveId;
        notesReady = wasReady;
        render();
        setSaveStatus("Error en carregar les notes", "error");
        saveStatus.title = error instanceof Error ? error.message : "";
        setEditingEnabled(wasReady);
    }
}

function retryCurrentOperation() {
    if (!navigator.onLine) return;
    const globalStatus = noteSaveStates.get("__global__");
    if (globalStatus && globalStatus.state === "error") {
        void loadCloudNotes();
        return;
    }
    if (!notesReady || !activeId) {
        void loadCloudNotes();
        return;
    }
    const timer = saveTimers.get(activeId);
    if (timer) {
        clearTimeout(timer);
        saveTimers.delete(activeId);
    }
    void persistNote(activeId);
}

function handleOnline() {
    if (!notesReady) {
        void loadCloudNotes();
        return;
    }
    setEditingEnabled(true);
    notes.forEach(note => {
        const status = noteSaveStates.get(note.id);
        if (status && status.state === "writing" &&
            !saveTimers.has(note.id) && !saveOperations.has(note.id)) {
            scheduleRemainingSave(note.id);
        }
    });
}

function initializeNoteflowApp() {
    updateMobileLayout();
    loadTheme();
    loadSidebarState();
    setEditingEnabled(false);
    updateCounters();
    void loadCloudNotes();
}

retrySaveBtn.addEventListener("click", retryCurrentOperation);
window.addEventListener("offline", () => {
    setEditingEnabled(false);
});
window.addEventListener("online", handleOnline);
window.addEventListener("beforeunload", event => {
    const hasPendingChanges = creatingNote || deletingNoteIds.size > 0 ||
        notes.some(note => {
            const status = noteSaveStates.get(note.id);
            return saveTimers.has(note.id) || saveOperations.has(note.id) ||
                (status && (status.state === "writing" || status.state === "error"));
        });
    if (hasPendingChanges) {
        event.preventDefault();
        event.returnValue = "";
    }
});

if (window.NoteflowAuth) {
    window.NoteflowAuth.onReady(initializeNoteflowApp);
}
else {
    setSaveStatus("Cal iniciar sessió amb AuthIdenta per carregar les notes", "error");
}