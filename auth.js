(function () {
    "use strict";

    const CALLBACK_PATH = "/auth/callback";
    let readyCallback = null;
    let activeSession = null;
    let activeEndpoints = null;
    let refreshPromise = null;

    function isCallback() {
        return window.location.pathname === CALLBACK_PATH;
    }

    function userMessage(error) {
        const message = error instanceof Error ? error.message : "";
        if (message.includes("cancel")) return "Has cancel·lat l'autorització.";
        if (message.includes("PKCE")) return "No s'ha pogut verificar la resposta d'autentificació.";
        if (message.includes("caducat")) return "La sessió ha caducat.";
        if (message.includes("renew") || message.includes("renovar")) {
            return "No s'ha pogut renovar la sessió.";
        }
        if (message.includes("configuracio")) {
            return "L'inici de sessió encara no està configurat. Falta la configuració d'AuthIdenta.";
        }
        if (message.includes("compte")) {
            return "No s'ha pogut obtenir la informació del compte.";
        }
        if (message.includes("sessio")) {
            return "No s'ha pogut iniciar la sessió.";
        }
        return "No s'ha pogut connectar amb AuthIdenta.";
    }

    async function handleCallback() {
        NoteflowAuthUI.setLoading();
        const params = new URLSearchParams(window.location.search);

        if (!NoteflowOAuth.validateState(params.get("state"))) {
            NoteflowOAuth.clearPkceState();
            history.replaceState({}, "", CALLBACK_PATH);
            NoteflowAuthUI.showError("La verificació de seguretat ha fallat.");
            return;
        }

        if (params.has("error")) {
            NoteflowSession.clear();
            NoteflowOAuth.clearPkceState();
            const cancelled = params.get("error") === "access_denied";
            const message = cancelled
                ? "Has cancel·lat l'autorització."
                : "L'autorització no s'ha pogut completar.";
            history.replaceState({}, "", CALLBACK_PATH);
            NoteflowAuthUI.showError(message);
            return;
        }

        const code = params.get("code");
        if (!code) {
            NoteflowOAuth.clearPkceState();
            history.replaceState({}, "", CALLBACK_PATH);
            NoteflowAuthUI.showError("La resposta d'AuthIdenta no inclou un codi vàlid.");
            return;
        }

        try {
            const exchanged = await NoteflowOAuth.exchangeCode(code);
            const user = await NoteflowOAuth.getSupabaseUser(
                exchanged.result.access_token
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

    function refreshActiveSession() {
        if (refreshPromise) return refreshPromise;
        if (!activeSession || !activeSession.refreshToken) {
            NoteflowSession.clear();
            activeSession = null;
            NoteflowAuthUI.showError("La sessió ha caducat.");
            return Promise.reject(new Error("La sessió ha caducat."));
        }
        refreshPromise = (async () => {
            try {
                const result = await NoteflowOAuth.refreshSession(
                    activeSession.refreshToken
                );
                const user = await NoteflowOAuth.getSupabaseUser(result.access_token);
                if (user.id !== activeSession.user.id) {
                    throw new Error("La identitat de la sessió ha canviat.");
                }
                activeSession = NoteflowSession.save(
                    result,
                    user,
                    activeSession.refreshToken,
                    activeSession.expiresAt
                );
                NoteflowAuthUI.renderAccount(activeSession);
                NoteflowSession.scheduleRefresh(activeSession, () => {
                    refreshActiveSession().catch(() => {});
                });
                return activeSession;
            }
            catch (error) {
                NoteflowSession.clear();
                activeSession = null;
                NoteflowAuthUI.showError("No s'ha pogut renovar la sessió.");
                throw error;
            }
            finally {
                refreshPromise = null;
            }
        })();
        return refreshPromise;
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
                    throw new Error("La sessió ha caducat.");
                }
                await refreshActiveSession();
                if (!activeSession) return;
            }
            else {
                const user = await NoteflowOAuth.getSupabaseUser(
                    activeSession.accessToken
                );
                if (user.id !== activeSession.user.id) {
                    throw new Error("La identitat de la sessió ha canviat.");
                }
                activeSession.user = user;
                NoteflowSession.save({
                    access_token: activeSession.accessToken,
                    refresh_token: activeSession.refreshToken,
                    expires_in: activeSession.expiresAt
                        ? Math.max(0, Math.round((activeSession.expiresAt - Date.now()) / 1000))
                        : undefined,
                    id_token: activeSession.idToken
                }, user, activeSession.refreshToken, activeSession.expiresAt);
                NoteflowSession.scheduleRefresh(activeSession, () => {
                    refreshActiveSession().catch(() => {});
                });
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
        },
        getUserId() {
            if (!activeSession || !activeSession.user) {
                throw new Error("Cal iniciar sessió per accedir a les notes.");
            }
            return activeSession.user.id;
        },
        async getAccessToken(forceRefresh) {
            if (!activeSession) {
                throw new Error("Cal iniciar sessió per accedir a les notes.");
            }
            if (forceRefresh || NoteflowSession.isExpired(activeSession)) {
                await refreshActiveSession();
            }
            if (!activeSession) {
                throw new Error("La sessió no és vàlida. Torna a iniciar sessió.");
            }
            return activeSession.accessToken;
        }
    };

    start();
})();
