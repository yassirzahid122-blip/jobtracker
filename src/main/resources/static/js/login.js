// ==========================================
// Sign in / create account page
// ==========================================

const signInTab = document.getElementById("signInTab");
const registerTab = document.getElementById("registerTab");
const authForm = document.getElementById("authForm");
const confirmGroup = document.getElementById("confirmGroup");
const authSubmit = document.getElementById("authSubmit");
const authError = document.getElementById("authError");
const passwordInput = document.getElementById("password");

let registering = false;


// Demo mode: show the "Try the demo" button instead of sign-in / sign-up
function showSignInForm() {
    document.getElementById("authTabs").hidden = false;
    authForm.hidden = false;
}

Api.get("/api/auth/config")
    .then(config => {
        if (!config.demo) {
            showSignInForm();
            return;
        }
        document.getElementById("demoBox").hidden = false;
        document.getElementById("authTitle").textContent = "Try JobTracker";
        document.getElementById("authSubtitle").textContent = "A live demo with sample data.";

        const hours = Math.round(config.sandboxLifetimeMinutes / 60);
        document.getElementById("demoNote").textContent = config.static
            ? "The demo runs in your browser. Your sample data stays on this device and resets when you log out."
            : `Your sandbox and any changes you make are deleted after ${hours} hour${hours === 1 ? "" : "s"}.`;
    })
    .catch(showSignInForm); // config unavailable: offer the normal sign-in

document.getElementById("demoBtn").addEventListener("click", async (event) => {
    const button = event.currentTarget;
    const error = document.getElementById("demoError");
    error.textContent = "";
    button.disabled = true;
    button.textContent = "Preparing your sandbox…";

    try {
        await Api.post("/api/auth/demo-login");
        window.location.href = "./";
    } catch (e) {
        error.textContent = e.message || "Could not start the demo. Please try again.";
        button.disabled = false;
        button.textContent = "Try the demo";
    }
});


// Already signed in? Go straight to the dashboard.
Api.get("/api/auth/me")
    .then(() => { window.location.href = "./"; })
    .catch(() => { /* not signed in: stay here */ });


function setMode(isRegister) {
    registering = isRegister;

    signInTab.classList.toggle("active", !isRegister);
    registerTab.classList.toggle("active", isRegister);
    signInTab.setAttribute("aria-selected", String(!isRegister));
    registerTab.setAttribute("aria-selected", String(isRegister));

    confirmGroup.hidden = !isRegister;
    authSubmit.textContent = isRegister ? "Create account" : "Sign in";
    document.getElementById("authTitle").textContent = isRegister ? "Create your account" : "Welcome back";
    document.getElementById("authSubtitle").textContent = isRegister
        ? "Pick a username and a password of at least 8 characters."
        : "Sign in to see your applications and follow-ups.";
    passwordInput.autocomplete = isRegister ? "new-password" : "current-password";

    clearErrors();
}

signInTab.addEventListener("click", () => setMode(false));
registerTab.addEventListener("click", () => setMode(true));


function clearErrors() {
    authError.textContent = "";
    document.querySelectorAll(".field-error").forEach(e => { e.textContent = ""; });
    document.querySelectorAll(".invalid").forEach(e => e.classList.remove("invalid"));
}

function showFieldError(field, message) {
    const input = document.getElementById(field);
    const slot = document.querySelector(`[data-error-for="${field}"]`);
    if (input) {
        input.classList.add("invalid");
    }
    if (slot) {
        slot.textContent = message;
    }
}


authForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearErrors();

    const username = document.getElementById("username").value.trim();
    const password = passwordInput.value;
    const confirmPassword = document.getElementById("confirmPassword").value;

    // Quick checks before calling the server
    let valid = true;
    if (!username) {
        showFieldError("username", "Username is required");
        valid = false;
    }
    if (!password) {
        showFieldError("password", "Password is required");
        valid = false;
    }
    if (registering && password.length > 0 && password.length < 8) {
        showFieldError("password", "Password must be at least 8 characters");
        valid = false;
    }
    if (registering && password !== confirmPassword) {
        showFieldError("confirmPassword", "Passwords do not match");
        valid = false;
    }
    if (!valid) {
        return;
    }

    authSubmit.disabled = true;

    try {
        if (registering) {
            await Api.post("/api/auth/register", { username, password });
        }

        await Api.postForm("/login", { username, password });
        window.location.href = "./";

    } catch (error) {
        if (error.status === 401) {
            authError.textContent = "Wrong username or password.";
        } else if (error.errors && Object.keys(error.errors).length > 0) {
            Object.entries(error.errors).forEach(([field, message]) =>
                showFieldError(field, message));
        } else {
            authError.textContent = error.message || "Something went wrong. Please try again.";
        }
    } finally {
        authSubmit.disabled = false;
    }
});
