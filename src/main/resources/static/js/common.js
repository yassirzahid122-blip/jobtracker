// ==========================================
// Shared helpers: API calls, toasts, dates
// Used by both index.html and login.html
// ==========================================

class ApiError extends Error {
    constructor(status, message, errors = {}) {
        super(message);
        this.status = status;
        this.errors = errors;
    }
}

const Api = (() => {

    let csrf = null;

    async function getCsrf(forceRefresh = false) {
        if (!csrf || forceRefresh) {
            const response = await fetch("/api/auth/csrf", {
                credentials: "same-origin"
            });
            csrf = await response.json();
        }
        return csrf;
    }

    function onLoginPage() {
        return window.location.pathname.endsWith("/login.html");
    }

    async function send(method, url, { json, form } = {}, retried = false) {

        const options = {
            method,
            credentials: "same-origin",
            headers: { Accept: "application/json" }
        };

        // Spring Security needs a CSRF token on anything that changes data
        if (method !== "GET") {
            const token = await getCsrf();
            options.headers[token.headerName] = token.token;
        }

        if (json !== undefined) {
            options.headers["Content-Type"] = "application/json";
            options.body = JSON.stringify(json);
        } else if (form !== undefined) {
            options.body = new URLSearchParams(form);
        }

        const response = await fetch(url, options);

        // Token expired (e.g. after a server restart): get a new one and retry once
        if (response.status === 403 && method !== "GET" && !retried) {
            await getCsrf(true);
            return send(method, url, { json, form }, true);
        }

        if (response.status === 401 && !onLoginPage() && url !== "/login") {
            window.location.href = "/login.html";
            throw new ApiError(401, "Please sign in");
        }

        if (!response.ok) {
            let data = null;
            try {
                data = await response.json();
            } catch (ignored) {
                // body was not JSON
            }
            throw new ApiError(
                response.status,
                (data && data.message) || "Request failed",
                (data && data.errors) || {}
            );
        }

        if (response.status === 204) {
            return null;
        }

        const type = response.headers.get("content-type") || "";
        return type.includes("application/json") ? response.json() : response.text();
    }

    return {
        get: (url) => send("GET", url),
        post: (url, body) => send("POST", url, { json: body }),
        put: (url, body) => send("PUT", url, { json: body }),
        del: (url) => send("DELETE", url),
        postForm: (url, data = {}) => send("POST", url, { form: data }),
        refreshCsrf: () => getCsrf(true)
    };
})();


// ==========================================
// Toast notifications
// ==========================================

const Toast = (() => {

    function container() {
        let box = document.getElementById("toastContainer");
        if (!box) {
            box = document.createElement("div");
            box.id = "toastContainer";
            box.className = "toast-container";
            box.setAttribute("aria-live", "polite");
            document.body.appendChild(box);
        }
        return box;
    }

    function show(message, type = "success") {
        const toast = document.createElement("div");
        toast.className = `toast toast-${type}`;
        toast.textContent = message;

        container().appendChild(toast);

        // trigger the slide-in animation
        requestAnimationFrame(() => toast.classList.add("visible"));

        setTimeout(() => {
            toast.classList.remove("visible");
            setTimeout(() => toast.remove(), 300);
        }, type === "error" ? 5000 : 3000);
    }

    return {
        success: (message) => show(message, "success"),
        error: (message) => show(message, "error"),
        info: (message) => show(message, "info")
    };
})();


// ==========================================
// Dates (all as "YYYY-MM-DD" strings, in local time)
// ==========================================

const Dates = {

    toIso(date) {
        const y = date.getFullYear();
        const m = String(date.getMonth() + 1).padStart(2, "0");
        const d = String(date.getDate()).padStart(2, "0");
        return `${y}-${m}-${d}`;
    },

    today() {
        return Dates.toIso(new Date());
    },

    addDays(isoDate, days) {
        const date = Dates.parse(isoDate);
        date.setDate(date.getDate() + days);
        return Dates.toIso(date);
    },

    parse(isoDate) {
        const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
        return new Date(y, m - 1, d);
    },

    format(isoDate) {
        if (!isoDate) {
            return "—";
        }
        return Dates.parse(isoDate).toLocaleDateString(undefined, {
            day: "numeric",
            month: "short",
            year: "numeric"
        });
    },

    formatDateTime(isoDateTime) {
        if (!isoDateTime) {
            return "—";
        }
        return new Date(isoDateTime).toLocaleString(undefined, {
            day: "numeric",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit"
        });
    },

    daysBetween(fromIso, toIso) {
        const ms = Dates.parse(toIso) - Dates.parse(fromIso);
        return Math.round(ms / 86400000);
    }
};
