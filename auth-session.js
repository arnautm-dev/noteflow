(function () {
    "use strict";

    const SESSION_KEY = "noteflow55.session";
    let refreshTimer = null;

    function save(result, user, previousRefreshToken, previousExpiresAt) {
        const expiresIn = Number(result.expires_in);
        const expiresAt = Number.isFinite(expiresIn)
            ? Date.now() + expiresIn * 1000
            : previousExpiresAt || null;
        const session = {
            accessToken: result.access_token,
            refreshToken: result.refresh_token || previousRefreshToken || null,
            expiresAt: expiresAt,
            idToken: result.id_token || null,
            user: user
        };
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
        return session;
    }

    function load() {
        try {
            const raw = sessionStorage.getItem(SESSION_KEY);
            return raw ? JSON.parse(raw) : null;
        }
        catch {
            return null;
        }
    }

    function clear() {
        if (refreshTimer) {
            window.clearTimeout(refreshTimer);
            refreshTimer = null;
        }
        sessionStorage.removeItem(SESSION_KEY);
    }

    function isExpired(session) {
        return Boolean(session && session.expiresAt &&
            Date.now() >= session.expiresAt);
    }

    function scheduleRefresh(session, callback) {
        if (refreshTimer) window.clearTimeout(refreshTimer);
        if (!session || !session.refreshToken || !session.expiresAt) return;
        const delay = Math.max(
            1000,
            session.expiresAt - Date.now() - 60000
        );
        refreshTimer = window.setTimeout(callback, delay);
    }

    window.NoteflowSession = {
        save,
        load,
        clear,
        isExpired,
        scheduleRefresh
    };
})();
