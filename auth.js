(function () {
    "use strict";

    const CALLBACK_PATH = "/auth/callback";
    let readyCallback = null;
    let activeSession = null;
    let activeEndpoints = null;

    function isCallback() {
        return window.location.pathname === CALLBACK_PATH;
    }

    function userMessage(error) {
        const message = error instanceof Error ? error.message : "";
        if (message.includes("cancel")) return "Has cancel·lat l'autoritzacio.";
        if (message.includes("PKCE")) return "No s'ha pogut verificar la resposta d'autentificacio.";
        if (message.includes("caducat")) return "La sessio ha caducat.";
        if (message.includes("renew") || message.includes("renovar")) {
            return "No s'ha pogut renovar la sessio.";
        }
        if (message.includes("configuracio")) {
            return "L'inici de sessio encara no esta configurat. Falta la configuracio d'AuthIdenta.";
        }
        if (message.includes("compte")) {
            return "No s'ha pogut obtenir la informacio del compte.";
        }
        if (message.includes("sessio")) {
            return "No s'ha pogut iniciar la sessio.";
        }
        return "No s'ha pogut connectar amb AuthIdenta.";
    }

    async function handleCallback() {
        NoteflowAuthUI.setLoading();
        const params = new URLSearchParams(window.location.search);

        if (!NoteflowOAuth.validateState(params.get("state"))) {
            NoteflowOAuth.clearPkceState();
            history.replaceState({}, "", CALLBACK_PATH);
            NoteflowAuthUI.showError("La verificacio de seguretat ha fallat.");
            return;
        }

        if (params.has("error")) {
            NoteflowSession.clear();
            NoteflowOAuth.clearPkceState();
            const cancelled = params.get("error") === "access_denied";
            const message = cancelled
                ? "Has cancel·lat l'autoritzacio."
                : "L'autoritzacio no s'ha pogut completar.";
            history.replaceState({}, "", CALLBACK_PATH);
            NoteflowAuthUI.showError(message);
            return;
        }

        const code = params.get("code");
        if (!code) {
            NoteflowOAuth.clearPkceState();
            history.replaceState({}, "", CALLBACK_PATH);
            NoteflowAuthUI.showError("La resposta d'AuthIdenta no inclou un codi valid.");
            return;
        }

        try {
            const exchanged = await NoteflowOAuth.exchangeCode(code);
            const user = await NoteflowOAuth.getUserInfo(
                exchanged.result.access_token,
                exchanged.endpoints
            );
            activeSession = NoteflowSession.save(exchanged.result, user);
            activeEndpoints = exchanged.endpoints;
            NoteflowOAuth.clearPkceState();
            history.replaceState({}, "", "/");
            window.location.replace("/");
        }
        catch (error) {
            NoteflowOAuth.clearPkceState();
            history.replaceState({}, "", CALLBACK_PATH);
            NoteflowAuthUI.showError(userMessage(error));
        }
    }

    async function refreshActiveSession() {
        if (!activeSession || !activeSession.refreshToken) return;
        try {
            const result = await NoteflowOAuth.refreshSession(
                activeSession.refreshToken
            );
            if (!activeSession.refreshToken && result.refresh_token) {
                activeSession.refreshToken = result.refresh_token;
            }
            activeSession = NoteflowSession.save(
                result,
                activeSession.user,
                activeSession.refreshToken,
                activeSession.expiresAt
            );
            NoteflowAuthUI.renderAccount(activeSession);
            NoteflowSession.scheduleRefresh(activeSession, refreshActiveSession);
        }
        catch {
            NoteflowSession.clear();
            activeSession = null;
            NoteflowAuthUI.showError("No s'ha pogut renovar la sessio.");
        }
    }

    async function start() {
        NoteflowAuthUI.bind(
            async () => {
                try {
                    await NoteflowOAuth.beginAuthorization();
                }
                catch (error) {
                    NoteflowAuthUI.showError(userMessage(error));
                }
            },
            async () => {
                const session = activeSession;
                const endpoints = activeEndpoints;
                NoteflowSession.clear();
                NoteflowOAuth.clearPkceState();
                activeSession = null;
                activeEndpoints = null;

                if (endpoints) {
                    await NoteflowOAuth.logout(endpoints, session);
                }
                else {
                    window.location.replace("/");
                }
            }
        );

        if (isCallback()) {
            await handleCallback();
            return;
        }

        NoteflowAuthUI.setLoading();
        activeSession = NoteflowSession.load();
        if (!activeSession) {
            NoteflowAuthUI.showLogin();
            return;
        }

        try {
            activeEndpoints = await NoteflowOAuth.resolveEndpoints();
            if (NoteflowSession.isExpired(activeSession)) {
                if (!activeSession.refreshToken) {
                    throw new Error("La sessio ha caducat.");
                }
                await refreshActiveSession();
                if (!activeSession) return;
            }
            else {
                const user = await NoteflowOAuth.getUserInfo(
                    activeSession.accessToken,
                    activeEndpoints
                );
                activeSession.user = user;
                NoteflowSession.save({
                    access_token: activeSession.accessToken,
                    refresh_token: activeSession.refreshToken,
                    expires_in: activeSession.expiresAt
                        ? Math.max(0, Math.round((activeSession.expiresAt - Date.now()) / 1000))
                        : undefined,
                    id_token: activeSession.idToken
                }, user, activeSession.refreshToken, activeSession.expiresAt);
                NoteflowSession.scheduleRefresh(activeSession, refreshActiveSession);
            }
            NoteflowAuthUI.renderAccount(activeSession);
            NoteflowAuthUI.showApp();
            if (readyCallback) readyCallback();
        }
        catch (error) {
            NoteflowSession.clear();
            activeSession = null;
            NoteflowAuthUI.showError(userMessage(error));
        }
    }

    window.NoteflowAuth = {
        onReady(callback) {
            if (typeof callback === "function") readyCallback = callback;
        }
    };

    start();
})();
