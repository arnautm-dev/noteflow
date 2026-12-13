window.NOTEFLOW_AUTH_CONFIG = {
    clientId: "905118b6-fbc3-4e86-a752-d88191020f42",
    redirectUri: "https://noteflow55.netlify.app/auth/callback",
    scopes: ["openid", "profile", "email"],

    // Pendent de configuracio: obteniu l'adreca del projecte/AuthIdenta
    // (per exemple, https://<project-ref>.supabase.co).
    projectUrl: "https://bohirhfeokubxnqwxqee.supabase.co",
    discoveryUrl: "https://bohirhfeokubxnqwxqee.supabase.co/auth/v1/.well-known/openid-configuration",

    // Si el proveidor no publica discovery, configureu aquests endpoints
    // amb les adreces reals proporcionades per AuthIdenta.
    authorizationEndpoint: "",
    tokenEndpoint: "",
    userinfoEndpoint: "",
    endSessionEndpoint: "",
    revocationEndpoint: "",
    jwksUri: ""
};
