(function () {
    "use strict";

    const config = window.NOTEFLOW_AUTH_CONFIG;
    const PKCE_KEY = "noteflow55.oauth.pkce";
    const STATE_KEY = "noteflow55.oauth.state";

    function normalizeProjectUrl(value) {
        return (value || "").trim().replace(/\/+$/, "");
    }

    function bytesToBase64Url(bytes) {
        let binary = "";
        bytes.forEach(byte => {
            binary += String.fromCharCode(byte);
        });
        return btoa(binary)
            .replace(/\+/g, "-")
            .replace(/\//g, "_")
            .replace(/=+$/, "");
    }

    function generateRandomString(byteLength) {
        const bytes = new Uint8Array(byteLength);
        crypto.getRandomValues(bytes);
        return bytesToBase64Url(bytes);
    }

    async function generateCodeChallenge(verifier) {
        const digest = await crypto.subtle.digest(
            "SHA-256",
            new TextEncoder().encode(verifier)
        );
        return bytesToBase64Url(new Uint8Array(digest));
    }

    async function resolveEndpoints() {
        let endpoints = {
            authorizationEndpoint: config.authorizationEndpoint,
            tokenEndpoint: config.tokenEndpoint,
            userinfoEndpoint: config.userinfoEndpoint,
            endSessionEndpoint: config.endSessionEndpoint,
            revocationEndpoint: config.revocationEndpoint,
            jwksUri: config.jwksUri
        };

        const projectUrl = normalizeProjectUrl(config.projectUrl);
        const discoveryUrl = config.discoveryUrl || (projectUrl
            ? projectUrl + "/auth/v1/.well-known/openid-configuration"
            : "");

        if (discoveryUrl) {
            const response = await fetch(discoveryUrl, {
                method: "GET",
                headers: { "Accept": "application/json" }
            });
            if (!response.ok) {
                throw new Error("No s'ha pogut obtenir la configuració d'AuthIdenta.");
            }
            const discovery = await response.json();
            endpoints = {
                authorizationEndpoint: discovery.authorization_endpoint || endpoints.authorizationEndpoint,
                tokenEndpoint: discovery.token_endpoint || endpoints.tokenEndpoint,
                userinfoEndpoint: discovery.userinfo_endpoint || endpoints.userinfoEndpoint,
                endSessionEndpoint: discovery.end_session_endpoint || endpoints.endSessionEndpoint,
                revocationEndpoint: discovery.revocation_endpoint || endpoints.revocationEndpoint,
                jwksUri: discovery.jwks_uri || endpoints.jwksUri
            };
        }
        else if (projectUrl) {
            endpoints.authorizationEndpoint = endpoints.authorizationEndpoint ||
                projectUrl + "/auth/v1/oauth/authorize";
            endpoints.tokenEndpoint = endpoints.tokenEndpoint ||
                projectUrl + "/auth/v1/oauth/token";
            endpoints.jwksUri = endpoints.jwksUri ||
                projectUrl + "/auth/v1/.well-known/jwks.json";
        }

        if (!endpoints.authorizationEndpoint || !endpoints.tokenEndpoint) {
            throw new Error("La configuració d'AuthIdenta encara no està disponible.");
        }
        return endpoints;
    }

    async function beginAuthorization() {
        const endpoints = await resolveEndpoints();
        const verifier = generateRandomString(32);
        const state = generateRandomString(32);
        const challenge = await generateCodeChallenge(verifier);

        sessionStorage.setItem(PKCE_KEY, verifier);
        sessionStorage.setItem(STATE_KEY, state);

        const url = new URL(endpoints.authorizationEndpoint);
        url.search = new URLSearchParams({
            response_type: "code",
            client_id: config.clientId,
            redirect_uri: config.redirectUri,
            scope: config.scopes.join(" "),
            state: state,
            code_challenge: challenge,
            code_challenge_method: "S256"
        }).toString();
        window.location.assign(url.toString());
    }

    async function exchangeCode(code) {
        const endpoints = await resolveEndpoints();
        const verifier = sessionStorage.getItem(PKCE_KEY);
        if (!verifier) {
            throw new Error("La verificació PKCE no està disponible.");
        }

        const response = await fetch(endpoints.tokenEndpoint, {
            method: "POST",
            headers: {
                "Content-Type": "application/x-www-form-urlencoded",
                "Accept": "application/json"
            },
            body: new URLSearchParams({
                grant_type: "authorization_code",
                code: code,
                client_id: config.clientId,
                redirect_uri: config.redirectUri,
                code_verifier: verifier
            })
        });

        const result = await response.json().catch(() => null);
        if (!response.ok || !result || typeof result.access_token !== "string") {
            throw new Error("No s'ha pogut obtenir la sessió d'AuthIdenta.");
        }
        return { result: result, endpoints: endpoints };
    }

    async function refreshSession(refreshToken) {
        const endpoints = await resolveEndpoints();
        const response = await fetch(endpoints.tokenEndpoint, {
            method: "POST",
            headers: {
                "Content-Type": "application/x-www-form-urlencoded",
                "Accept": "application/json"
            },
            body: new URLSearchParams({
                grant_type: "refresh_token",
                refresh_token: refreshToken,
                client_id: config.clientId
            })
        });
        const result = await response.json().catch(() => null);
        if (!response.ok || !result || typeof result.access_token !== "string") {
            throw new Error("No s'ha pogut renovar la sessió.");
        }
        return result;
    }

    async function getUserInfo(accessToken, endpoints) {
        if (!endpoints.userinfoEndpoint) {
            throw new Error("No s'ha configurat l'UserInfo d'AuthIdenta.");
        }
        const response = await fetch(endpoints.userinfoEndpoint, {
            method: "GET",
            headers: {
                "Authorization": "Bearer " + accessToken,
                "Accept": "application/json"
            }
        });
        const user = await response.json().catch(() => null);
        if (!response.ok || !user || typeof user.sub !== "string") {
            throw new Error("No s'ha pogut obtenir la informació del compte.");
        }
        return user;
    }

    async function getSupabaseUser(accessToken) {
        if (!config.projectUrl || !config.supabasePublicKey) {
            throw new Error("Falta configurar la connexió pública de Supabase.");
        }
        const userUrl = new URL("/auth/v1/user", config.projectUrl);
        const response = await fetch(userUrl, {
            method: "GET",
            headers: {
                apikey: config.supabasePublicKey,
                Authorization: "Bearer " + accessToken,
                Accept: "application/json"
            }
        });
        const user = await response.json().catch(() => null);
        if (!response.ok || !user ||
            typeof user.id !== "string" ||
            !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(user.id)) {
            throw new Error("La sessió d’AuthIdenta no és vàlida per a Supabase.");
        }
        return user;
    }

    async function logout(endpoints, session) {
        NoteflowSession.clear();
        clearPkceState();

        if (
            endpoints &&
            endpoints.revocationEndpoint &&
            session &&
            session.accessToken
        ) {
            try {
                const response = await fetch(endpoints.revocationEndpoint, {
                    method: "POST",
                    headers: { "Content-Type": "application/x-www-form-urlencoded" },
                    body: new URLSearchParams({
                        token: session.refreshToken || session.accessToken,
                        client_id: config.clientId
                    })
                });
                if (!response.ok) {
                    console.warn("AuthIdenta no ha pogut revocar la sessió; la sessió local s'ha tancat.");
                }
            }
            catch {
                console.warn("No s'ha pogut contactar amb AuthIdenta per revocar la sessió; la sessio local s'ha tancat.");
            }
        }
        if (endpoints && endpoints.endSessionEndpoint) {
            const url = new URL(endpoints.endSessionEndpoint);
            url.searchParams.set("post_logout_redirect_uri", window.location.origin + "/");
            url.searchParams.set("client_id", config.clientId);
            window.location.assign(url.toString());
            return;
        }
        window.location.replace("/");
    }

    function validateState(receivedState) {
        const storedState = sessionStorage.getItem(STATE_KEY);
        return Boolean(storedState) &&
            typeof receivedState === "string" &&
            receivedState === storedState;
    }

    function clearPkceState() {
        sessionStorage.removeItem(PKCE_KEY);
        sessionStorage.removeItem(STATE_KEY);
    }

    window.NoteflowOAuth = {
        beginAuthorization,
        exchangeCode,
        refreshSession,
        getUserInfo,
        getSupabaseUser,
        logout,
        resolveEndpoints,
        validateState,
        clearPkceState
    };
})();
