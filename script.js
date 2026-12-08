/* =======================================================
BLOC DE NOTES
Script.js
======================================================= */

/* =======================================================
CONFIG
======================================================= */

const STORAGE_KEY = "notes-v2";
const THEME_KEY = "notes-theme";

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

const saveStatus = document.getElementById("saveStatus");

const wordCount = document.getElementById("wordCount");
const charCount = document.getElementById("charCount");
const readingTime = document.getElementById("readingTime");

/* =======================================================
QUILL
======================================================= */

const quill = new Quill("#editor", {
    theme: "snow",
    modules: {
        toolbar: "#toolbar"
    },
    placeholder: "Escriu aquí..."
});

/* =======================================================
DADES
======================================================= */

let notes = loadNotes();
let activeId = null;
let saveTimeout = null;
let draggedNoteId = null;

/* =======================================================
FUNCIONS
======================================================= */

function uid() {
    return (
        Date.now().toString(36) +
        Math.random().toString(36).slice(2, 7)
    );

}

function loadNotes() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        return raw ? JSON.parse(raw) : [];
    }
    catch {
        return [];
    }
}

function saveNotes() {
    localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(notes)
    );
}

function getActiveNote() {
    return notes.find(
        note => note.id === activeId
    );
}

/* =======================================================
CREAR NOTA
======================================================= */

function createNote() {
    const note = {
        id: uid(),
        title: "",
        content: "",
        color: "#5B8DEF",
        createdAt: Date.now(),
        updatedAt: Date.now()
    };
    notes.unshift(note);
    activeId = note.id;
    saveNotes();
    render();

}

/* =======================================================
ELIMINAR
======================================================= */

function deleteNote(id) {
    if (!confirm("Eliminar aquesta nota?")) {
        return;
    }
    notes = notes.filter(
        note => note.id !== id
    );
    if (activeId === id) {
        activeId = notes.length
            ? notes[0].id
            : null;
    }

    saveNotes();
    render();

}

/* =======================================================
SELECCIONAR
======================================================= */

function selectNote(id) {
    activeId = id;
    render();

}

/* =======================================================
ACTUALITZAR
======================================================= */

function updateActiveNote() {
    const note = getActiveNote();
    if (!note) return;
    note.title = noteTitle.value;
    note.content = quill.root.innerHTML;
    note.updatedAt = Date.now();
    autoSave();

}

/* =======================================================
AUTODESAT
======================================================= */

function autoSave() {
    clearTimeout(saveTimeout);
    saveStatus.textContent = "Escrivint...";
    saveTimeout = setTimeout(() => {
        saveNotes();
        renderList();
        saveStatus.textContent = "Desat";
    }, 500);
}

/* =======================================================
COLORS
======================================================= */

function setColor(color) {
    const note = getActiveNote();
    if (!note) return;
    note.color = color;
    saveNotes();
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
            div.draggable = true;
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
            notesList.appendChild(div);
        });
}

function renderEditor() {
    const note = getActiveNote();
    if (!note) {
        noteTitle.value = "";
        quill.setContents([]);
        updateCounters();
        return;
    }
    noteTitle.value = note.title;
    if (
        quill.root.innerHTML !== note.content
    ) {
        quill.root.innerHTML =
            note.content || "";
    }
    updateCounters();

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

    saveNotes();
    renderList();
}

/* =======================================================
UTILITATS
======================================================= */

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

/* =======================================================
NOVA NOTA
======================================================= */

newNoteBtn.onclick =
    createNote;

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
    }
);

/* =======================================================
INICIALITZACIÓ
======================================================= */

loadTheme();

if(notes.length === 0){
    createNote();
}else{
    activeId = notes[0].id;
    render();
}

updateCounters();