(function () {
    "use strict";

    const config = window.NOTEFLOW_AUTH_CONFIG;
    const tableUrl = new URL("/rest/v1/notes", config.projectUrl);

    function toNote(row) {
        return {
            id: row.id,
            title: row.title,
            content: row.content,
            color: row.color,
            createdAt: row.created_at,
            updatedAt: row.updated_at
        };
    }

    function assertIdentity(userId) {
        if (typeof userId !== "string" || !userId) {
            throw new Error("No s’ha pogut validar la identitat de Supabase.");
        }
    }

    async function sendRequest(url, method, accessToken, body) {
        const headers = {
            apikey: config.supabasePublicKey,
            Authorization: "Bearer " + accessToken,
            Accept: "application/json",
            Prefer: "return=representation"
        };
        const options = { method, headers };
        if (body) {
            headers["Content-Type"] = "application/json";
            options.body = JSON.stringify(body);
        }

        let response = await fetch(url, options);
        if (response.status === 401) {
            accessToken = await window.NoteflowAuth.getAccessToken(true);
            headers.Authorization = "Bearer " + accessToken;
            response = await fetch(url, options);
        }

        if (!response.ok) {
            const details = await response.json().catch(() => null);
            const message = details &&
                (details.message || details.error_description || details.error);
            throw new Error(message || `Supabase ha respost amb l’estat ${response.status}.`);
        }

        return response.json();
    }

    async function getAccessToken() {
        if (!config.supabasePublicKey) {
            throw new Error("Falta configurar la clau pública de Supabase.");
        }
        return window.NoteflowAuth.getAccessToken();
    }

    async function list(userId) {
        assertIdentity(userId);
        const url = new URL(tableUrl);
        url.searchParams.set("select", "id,title,content,color,created_at,updated_at");
        url.searchParams.set("user_id", "eq." + userId);
        url.searchParams.set("order", "created_at.desc");
        const rows = await sendRequest(url, "GET", await getAccessToken());
        return rows.map(toNote);
    }

    async function create(userId) {
        assertIdentity(userId);
        const rows = await sendRequest(
            tableUrl,
            "POST",
            await getAccessToken(),
            { title: "", content: "", color: "#5B8DEF", user_id: userId }
        );
        if (!Array.isArray(rows) || rows.length !== 1 || !rows[0].id) {
            throw new Error("Supabase no ha retornat l’identificador de la nota nova.");
        }
        return toNote(rows[0]);
    }

    async function update(note, userId) {
        assertIdentity(userId);
        const url = new URL(tableUrl);
        url.searchParams.set("id", "eq." + note.id);
        url.searchParams.set("user_id", "eq." + userId);
        const rows = await sendRequest(
            url,
            "PATCH",
            await getAccessToken(),
            { title: note.title, content: note.content, color: note.color }
        );
        if (!Array.isArray(rows) || rows.length !== 1) {
            throw new Error("La nota no s’ha pogut actualitzar; potser ja no existeix.");
        }
        return toNote(rows[0]);
    }

    async function remove(noteId, userId) {
        assertIdentity(userId);
        const url = new URL(tableUrl);
        url.searchParams.set("id", "eq." + noteId);
        url.searchParams.set("user_id", "eq." + userId);
        const rows = await sendRequest(
            url,
            "DELETE",
            await getAccessToken()
        );
        if (!Array.isArray(rows) || rows.length !== 1) {
            throw new Error("La nota no s’ha pogut eliminar; potser ja no existeix.");
        }
    }

    window.NoteflowNotesStore = { list, create, update, remove };
})();
