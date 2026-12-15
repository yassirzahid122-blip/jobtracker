// ==========================================
// Static demo (GitHub Pages): an in-browser stand-in for the REST API.
//
// Only active when js/static-mode.js sets window.JOBTRACKER_STATIC (the Pages
// build does that). In the real Spring Boot app this file does nothing.
//
// It mirrors the backend: same endpoints, validation messages, follow-up
// default, status history and sorting. Data lives in this browser's
// localStorage and is wiped on "Log out".
// ==========================================

(() => {
    const config = window.JOBTRACKER_STATIC;
    if (!config) {
        return;
    }

    const STORE_KEY = "jobtracker-static-demo-v1";
    const ACTIVE = ["APPLIED", "INTERVIEW", "OFFER"];
    const STATUSES = ["APPLIED", "INTERVIEW", "OFFER", "ACCEPTED", "REJECTED", "NO_RESPONSE", "WITHDRAWN"];
    const FOLLOW_UP_DAYS = 7;

    // ---------- storage ----------

    const load = () => {
        try {
            return JSON.parse(localStorage.getItem(STORE_KEY));
        } catch {
            return null;
        }
    };
    const save = (store) => localStorage.setItem(STORE_KEY, JSON.stringify(store));
    const clear = () => localStorage.removeItem(STORE_KEY);
    const copy = (value) => JSON.parse(JSON.stringify(value));

    const nowDateTime = () => {
        const d = new Date();
        const time = [d.getHours(), d.getMinutes(), d.getSeconds()]
            .map(n => String(n).padStart(2, "0")).join(":");
        return `${Dates.toIso(d)}T${time}`;
    };

    // ---------- the same rules as ApplicationRequest + JobApplicationService ----------

    function validate(body) {
        const errors = {};
        const text = (v) => (typeof v === "string" ? v : "");
        const check = (field, ok, message) => {
            if (!ok && !errors[field]) {
                errors[field] = message;
            }
        };

        check("companyName", text(body.companyName).trim() !== "", "Company name is required");
        check("companyName", text(body.companyName).length <= 255, "Company name must be at most 255 characters");
        check("jobTitle", text(body.jobTitle).trim() !== "", "Job title is required");
        check("jobTitle", text(body.jobTitle).length <= 255, "Job title must be at most 255 characters");
        check("location", text(body.location).length <= 255, "Location must be at most 255 characters");
        check("jobUrl", text(body.jobUrl).length <= 2048, "Job URL must be at most 2048 characters");
        check("jobUrl", !body.jobUrl || /^https?:\/\/\S+$/i.test(body.jobUrl), "Job URL must start with http:// or https://");
        check("status", STATUSES.includes(body.status), "Status is required");
        check("notes", text(body.notes).length <= 1000, "Notes must be at most 1000 characters");
        check("contactName", text(body.contactName).length <= 100, "Contact name must be at most 100 characters");
        check("contactEmail", !body.contactEmail || /^[^\s@]+@[^\s@]+$/.test(body.contactEmail), "Contact email is not valid");
        check("contactEmail", text(body.contactEmail).length <= 150, "Contact email must be at most 150 characters");

        if (Object.keys(errors).length > 0) {
            throw new ApiError(400, "Please fix the highlighted fields.", errors);
        }
    }

    const blankToNull = (v) => (v === null || v === undefined || String(v).trim() === "" ? null : String(v).trim());

    function copyFields(body, target) {
        target.companyName = body.companyName.trim();
        target.jobTitle = body.jobTitle.trim();
        target.location = blankToNull(body.location);
        target.jobUrl = blankToNull(body.jobUrl);
        target.applicationDate = blankToNull(body.applicationDate) || Dates.today();
        target.status = body.status;
        target.notes = blankToNull(body.notes);
        target.followUpDate = blankToNull(body.followUpDate);
        target.interviewDate = blankToNull(body.interviewDate);
        target.contactName = blankToNull(body.contactName);
        target.contactEmail = blankToNull(body.contactEmail);
    }

    function create(store, body) {
        validate(body);
        const app = { id: store.nextId++ };
        copyFields(body, app);
        if (!app.followUpDate && ACTIVE.includes(app.status)) {
            app.followUpDate = Dates.addDays(app.applicationDate, FOLLOW_UP_DAYS);
        }
        app.createdAt = app.updatedAt = nowDateTime();
        store.apps.push(app);
        store.history.push({ applicationId: app.id, fromStatus: null, toStatus: app.status, changedAt: app.createdAt });
        return app;
    }

    function update(store, app, body) {
        validate(body);
        const oldStatus = app.status;
        copyFields(body, app);
        app.updatedAt = nowDateTime();
        if (oldStatus !== app.status) {
            store.history.push({ applicationId: app.id, fromStatus: oldStatus, toStatus: app.status, changedAt: app.updatedAt });
        }
        return app;
    }

    // ---------- sample data: same as DemoService on the server ----------

    function newSandbox() {
        const today = Dates.today();
        const day = (offset) => Dates.addDays(today, offset);
        const url = (slug) => `https://example.com/jobs/${slug}`;
        const store = {
            username: "demo-" + Math.random().toString(16).slice(2, 8),
            nextId: 1,
            apps: [],
            history: []
        };

        const add = (company, title, location, slug, applied, status, followUp = null, notes = null) =>
            create(store, {
                companyName: company, jobTitle: title, location, jobUrl: slug ? url(slug) : null,
                applicationDate: applied, status, followUpDate: followUp, notes
            });

        add("Medina Digital", "IT Analyst", "Marrakech", "it-analyst", day(-45), "NO_RESPONSE");
        add("Orbit Analytics", "Data Engineer", "Casablanca", "data-engineer", day(-30), "REJECTED");
        add("Harbor Fintech", "Software Engineer", "Casablanca", "software-engineer", day(-12), "APPLIED", day(-5));
        add("Atlas Cloud", "Backend Engineer", "Rabat", "backend-engineer", day(-9), "OFFER", null,
            "Offer received, answer within a week");
        add("Cedar Systems", "Full Stack Developer", "Remote", "full-stack", day(-4), "APPLIED");
        add("Bluepeak Software", "Java Developer", null, null, today, "APPLIED");

        const northwind = {
            companyName: "Northwind Labs", jobTitle: "Junior Developer", location: "Casablanca",
            jobUrl: url("junior-developer"), applicationDate: day(-20), status: "APPLIED",
            notes: "Technical interview went well", followUpDate: day(-3),
            contactName: "Alex Martin", contactEmail: "alex.martin@example.com"
        };
        const created = create(store, northwind);
        update(store, created, { ...northwind, status: "INTERVIEW", interviewDate: `${day(2)}T10:00` });

        store.signedIn = true;
        return store;
    }

    // ---------- routing (same URLs as the Spring controllers) ----------

    const requireUser = () => {
        const store = load();
        if (!store || !store.signedIn) {
            throw new ApiError(401, "Please sign in");
        }
        return store;
    };

    const sorted = (apps) => [...apps].sort((a, b) =>
        (b.applicationDate || "").localeCompare(a.applicationDate || "") || b.id - a.id);

    function findOwned(store, idText) {
        if (!/^\d+$/.test(idText)) {
            throw new ApiError(400, "Invalid value for 'id'.");
        }
        const app = store.apps.find(a => a.id === Number(idText));
        if (!app) {
            throw new ApiError(404, "Application not found");
        }
        return app;
    }

    function route(method, url, body) {
        const path = url.split("?")[0];

        if (path === "/api/auth/csrf") {
            return { headerName: "X-CSRF-TOKEN", token: "static-demo" };
        }
        if (path === "/api/auth/config") {
            return {
                demo: true, registration: false, static: true,
                sandboxLifetimeMinutes: 0, sourceUrl: config.sourceUrl || ""
            };
        }
        if (path === "/api/auth/me") {
            return { username: requireUser().username };
        }
        if (path === "/api/auth/demo-login" && method === "POST") {
            const store = newSandbox();
            save(store);
            return { username: store.username };
        }
        if (path === "/api/auth/register") {
            throw new ApiError(403, "Sign-up is turned off in the demo. Use \"Try the demo\" instead.");
        }
        if (path === "/login") {
            throw new ApiError(401, "Wrong username or password");
        }
        if (path === "/logout") {
            clear();
            return null;
        }

        const match = path.match(/^\/api\/applications(?:\/([^/]+))?(\/history)?$/);
        if (match) {
            const store = requireUser();
            const [, id, history] = match;
            let result;

            if (!id && method === "GET") {
                result = sorted(store.apps);
            } else if (!id && method === "POST") {
                result = create(store, body || {});
            } else if (id && history && method === "GET") {
                const app = findOwned(store, id);
                result = store.history
                    .filter(h => h.applicationId === app.id)
                    .map(({ fromStatus, toStatus, changedAt }) => ({ fromStatus, toStatus, changedAt }));
            } else if (id && !history && method === "GET") {
                result = findOwned(store, id);
            } else if (id && !history && method === "PUT") {
                result = update(store, findOwned(store, id), body || {});
            } else if (id && !history && method === "DELETE") {
                const app = findOwned(store, id);
                store.apps = store.apps.filter(a => a !== app);
                store.history = store.history.filter(h => h.applicationId !== app.id);
                result = null;
            } else {
                throw new ApiError(405, "Method not allowed");
            }

            save(store);
            return copy(result);
        }

        throw new ApiError(404, "Not found");
    }

    // Same behaviour as the real Api client: async, and a 401 outside the
    // sign-in page sends you to the sign-in page.
    async function send(method, url, body) {
        await new Promise(resolve => setTimeout(resolve, 60)); // feels like a network call
        try {
            return route(method, url, body);
        } catch (error) {
            if (error.status === 401 && !window.location.pathname.endsWith("/login.html") && url !== "/login") {
                window.location.href = "login.html";
            }
            throw error;
        }
    }

    Object.assign(Api, {
        get: (url) => send("GET", url),
        post: (url, body) => send("POST", url, body),
        put: (url, body) => send("PUT", url, body),
        del: (url) => send("DELETE", url),
        postForm: (url, data) => send("POST", url, data),
        refreshCsrf: () => send("GET", "/api/auth/csrf")
    });

    // ---------- things a static site can't do with plain links ----------

    const csvCell = (value) => {
        if (value === null || value === undefined) {
            return "";
        }
        let text = String(value);
        if (text && "=+-@".includes(text[0])) {
            text = "'" + text; // neutralise spreadsheet formulas, like the server
        }
        return `"${text.replaceAll("\"", "\"\"")}"`;
    };

    function downloadCsv() {
        const store = requireUser();
        const header = "Company,Job Title,Location,Application Date,Status,Follow-up Date,"
            + "Interview Date,Contact Name,Contact Email,Job URL,Notes";
        const rows = sorted(store.apps).map(a => [
            a.companyName, a.jobTitle, a.location, a.applicationDate, a.status, a.followUpDate,
            a.interviewDate, a.contactName, a.contactEmail, a.jobUrl, a.notes
        ].map(csvCell).join(","));

        const blob = new Blob(["﻿" + [header, ...rows].join("\n") + "\n"], { type: "text/csv;charset=utf-8" });
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = "job-applications.csv";
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    }

    document.addEventListener("click", (event) => {
        if (event.target.closest('a[href="/api/applications/export"]')) {
            event.preventDefault();
            downloadCsv();
        }
    });

    document.addEventListener("DOMContentLoaded", () => {
        // There is no server, so no Swagger UI: point to the source code instead
        document.querySelectorAll('a[href="/swagger-ui.html"]').forEach(link => {
            if (config.sourceUrl) {
                link.href = config.sourceUrl;
                link.textContent = "Source code ↗";
            } else {
                link.remove();
            }
        });
    });
})();
