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


// Already signed in? Go straight to the dashboard.
Api.get("/api/auth/me")
    .then(() => { window.location.href = "/"; })
    .catch(() => { /* not signed in: stay here */ });


function setMode(isRegister) {
    registering = isRegister;

    signInTab.classList.toggle("active", !isRegister);
    registerTab.classList.toggle("active", isRegister);
    signInTab.setAttribute("aria-selected", String(!isRegister));
    registerTab.setAttribute("aria-selected", String(isRegister));

    confirmGroup.hidden = !isRegister;
    authSubmit.textContent = isRegister ? "Create account" : "Sign in";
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
        window.location.href = "/";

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
