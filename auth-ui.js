(function () {
    "use strict";

    let loginButton = null;
    let retryButton = null;

    function setLoading() {
        document.getElementById("authScreen").classList.remove("hidden");
        document.getElementById("authLoading").classList.remove("hidden");
        document.getElementById("authLogin").classList.add("hidden");
        document.getElementById("authError").classList.add("hidden");
    }

    function showLogin() {
        document.getElementById("authScreen").classList.remove("hidden");
        document.getElementById("authLoading").classList.add("hidden");
        document.getElementById("authLogin").classList.remove("hidden");
        document.getElementById("authError").classList.add("hidden");
    }

    function showError(message) {
        document.getElementById("authScreen").classList.remove("hidden");
        document.getElementById("authLoading").classList.add("hidden");
        document.getElementById("authLogin").classList.remove("hidden");
        document.getElementById("authError").textContent = message;
        document.getElementById("authError").classList.remove("hidden");
        document.getElementById("authRetryButton").classList.remove("hidden");
    }

    function showApp() {
        document.getElementById("authScreen").classList.add("hidden");
        document.getElementById("app").hidden = false;
    }

    function getDisplayName(user) {
        if (!user) return "";
        const metadata = user.user_metadata || {};
        const email = typeof user.email === "string"
            ? user.email.trim().toLowerCase()
            : "";
        const candidates = [
            metadata.full_name,
            metadata.name,
            user.name,
            user.full_name,
            [user.given_name, user.family_name].filter(Boolean).join(" ")
        ];

        for (const candidate of candidates) {
            if (typeof candidate !== "string") continue;
            const name = candidate.trim();
            if (name && name.toLowerCase() !== email) return name;
        }
        return "";
    }

    function renderAccount(session) {
        document.getElementById("accountName").textContent =
            getDisplayName(session.user) || "Nom no disponible";
        document.getElementById("accountEmail").textContent =
            session.user.email || "Correu no disponible";
        document.getElementById("accountVerified").textContent =
            session.user.email_verified === true
                ? "Correu verificat"
                : session.user.email_verified === false
                    ? "Correu no verificat"
                    : "Verificacio no disponible";
        document.getElementById("accountStatus").textContent =
            NoteflowSession.isExpired(session)
                ? "Caducada"
                : "Activa";
    }

    function bind(onLogin, onLogout) {
        loginButton = document.getElementById("authLoginButton");
        retryButton = document.getElementById("authRetryButton");
        loginButton.addEventListener("click", onLogin);
        retryButton.addEventListener("click", onLogin);

        document.getElementById("accountBtn").addEventListener("click", () => {
            document.getElementById("accountDialog").showModal();
        });
        document.querySelectorAll("[data-close-account]").forEach(button => {
            button.addEventListener("click", () => {
                document.getElementById("accountDialog").close();
            });
        });
        document.getElementById("logoutButton").addEventListener("click", () => {
            if (window.confirm("Vols tancar la sessio?")) {
                onLogout();
            }
        });
    }

    window.NoteflowAuthUI = {
        setLoading,
        showLogin,
        showError,
        showApp,
        renderAccount,
        bind
    };
})();
