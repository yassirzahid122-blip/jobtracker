// ==========================================
// JobTracker dashboard
// ==========================================

const API_URL = "/api/applications";
const PAGE_SIZE = 10;

const STATUS_LABELS = {
    APPLIED: "Applied",
    INTERVIEW: "Interview",
    OFFER: "Offer",
    ACCEPTED: "Accepted",
    REJECTED: "Rejected",
    NO_RESPONSE: "No response",
    WITHDRAWN: "Withdrawn"
};

const STATUS_ORDER = Object.keys(STATUS_LABELS);

// Statuses where you are still waiting on the company
const ACTIVE_STATUSES = ["APPLIED", "INTERVIEW", "OFFER"];

const state = {
    applications: [],
    sortKey: "applicationDate",
    sortDir: "desc",
    page: 1
};

const $ = (id) => document.getElementById(id);


// ==========================================
// 1. START
// ==========================================

document.addEventListener("DOMContentLoaded", async () => {
    wireEvents();

    try {
        const me = await Api.get("/api/auth/me");
        $("currentUser").textContent = me.username;
        await loadApplications();
        showDemoBanner();
    } catch (error) {
        if (error.status !== 401) {
            Toast.error("Could not load your data. Is the server running?");
        }
    }
});


async function showDemoBanner() {
    try {
        const config = await Api.get("/api/auth/config");
        if (!config.demo) {
            return;
        }
        const hours = Math.round(config.sandboxLifetimeMinutes / 60);
        $("demoBannerText").textContent = config.static
            ? "🧪 Demo: everything here is made up and stays in your browser. Feel free to add, edit and delete; \"Log out\" resets it."
            : `🧪 Demo sandbox: everything here is made up, and it's deleted after ${hours} hour${hours === 1 ? "" : "s"}. Feel free to add, edit and delete.`;
        if (config.sourceUrl && isSafeUrl(config.sourceUrl)) {
            $("demoSourceLink").href = config.sourceUrl;
            $("demoSourceLink").hidden = false;
        }
        $("demoBanner").hidden = false;
    } catch {
        // not important: the dashboard works without the banner
    }
}


async function loadApplications() {
    state.applications = await Api.get(API_URL);
    render();
}


function render() {
    updateStatistics();
    updateFollowUpBanner();
    renderInsights();
    renderTable();
}


// ==========================================
// 2. HELPERS
// ==========================================

function isFollowUpDue(app) {
    return ACTIVE_STATUSES.includes(app.status)
        && app.followUpDate
        && app.followUpDate <= Dates.today();
}

function hasUpcomingInterview(app) {
    return app.interviewDate && new Date(app.interviewDate) >= new Date();
}

function formatPercent(part, total) {
    return total === 0 ? "0%" : `${Math.round((part / total) * 100)}%`;
}

// Only allow http(s) links, so a "javascript:" URL can never run code
function isSafeUrl(url) {
    try {
        const parsed = new URL(url);
        return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
        return false;
    }
}

/** Small helper to build elements safely (text is never parsed as HTML). */
function el(tag, { className, text, attrs } = {}, children = []) {
    const node = document.createElement(tag);
    if (className) {
        node.className = className;
    }
    if (text !== undefined && text !== null) {
        node.textContent = text;
    }
    if (attrs) {
        Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value));
    }
    children.forEach(child => node.appendChild(child));
    return node;
}

function statusBadge(status) {
    return el("span", {
        className: `status-badge status-${status.toLowerCase().replace("_", "-")}`,
        text: STATUS_LABELS[status] || status
    });
}


// ==========================================
// 3. STATISTICS + FOLLOW-UPS
// ==========================================

function updateStatistics() {
    const apps = state.applications;
    const count = (...statuses) => apps.filter(a => statuses.includes(a.status)).length;

    $("totalApplications").textContent = apps.length;
    $("interviewCount").textContent = count("INTERVIEW");
    $("offerCount").textContent = count("OFFER", "ACCEPTED");
    $("rejectedCount").textContent = count("REJECTED");
    $("followUpCount").textContent = apps.filter(isFollowUpDue).length;
}

function updateFollowUpBanner() {
    const due = state.applications.filter(isFollowUpDue);

    $("followUpBanner").hidden = due.length === 0;
    $("followUpCard").classList.toggle("has-alert", due.length > 0);

    if (due.length > 0) {
        const names = due.slice(0, 3).map(a => a.companyName).join(", ");
        const more = due.length > 3 ? ` and ${due.length - 3} more` : "";
        $("followUpText").textContent =
            `⏰ Time to follow up with ${names}${more}.`;
    }
}

function showFollowUps() {
    $("statusFilter").value = "FOLLOW_UP";
    state.page = 1;
    renderTable();
    $("applicationsSection").scrollIntoView({ behavior: "smooth" });
}


// ==========================================
// 4. INSIGHTS: STATUS BREAKDOWN, RATES, WEEKLY
// (bar-list design by Claude Code, extended)
// ==========================================

// One labeled row: name, bar, value at the bar's tip
function createBarRow(label, valueText, fraction, tooltipText) {

    const fill = el("div", { className: "bar-fill" });
    fill.style.width = `${Math.max(0, Math.min(1, fraction)) * 100}%`;

    const row = el("div", {
        className: "bar-row",
        attrs: { role: "listitem", tabindex: "0", "aria-label": tooltipText }
    }, [
        el("span", { className: "bar-label", text: label }),
        el("div", { className: "bar-track" }, [fill]),
        el("span", { className: "bar-value", text: valueText })
    ]);

    const show = () => showTooltip(row, tooltipText);
    row.addEventListener("mouseenter", show);
    row.addEventListener("focus", show);
    row.addEventListener("mouseleave", hideTooltip);
    row.addEventListener("blur", hideTooltip);

    return row;
}

function showTooltip(target, text) {
    const tooltip = $("chartTooltip");
    tooltip.textContent = text;
    tooltip.style.display = "block";

    const rect = target.getBoundingClientRect();
    const tipRect = tooltip.getBoundingClientRect();

    const left = Math.min(
        rect.left + rect.width / 2 - tipRect.width / 2,
        window.innerWidth - tipRect.width - 8
    );

    tooltip.style.left = `${Math.max(8, left)}px`;
    tooltip.style.top = `${rect.top - tipRect.height - 8}px`;
}

function hideTooltip() {
    $("chartTooltip").style.display = "none";
}

function emptyInsight() {
    return el("p", { className: "insight-empty", text: "Add applications to see insights." });
}

function weeklyCounts(weeks = 8) {
    // Monday of the current week
    const now = new Date();
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));

    const starts = [];
    for (let i = weeks - 1; i >= 0; i--) {
        const start = new Date(monday);
        start.setDate(start.getDate() - i * 7);
        starts.push(Dates.toIso(start));
    }

    const counts = starts.map(() => 0);

    state.applications.forEach(app => {
        if (!app.applicationDate) {
            return;
        }
        for (let i = starts.length - 1; i >= 0; i--) {
            if (app.applicationDate >= starts[i]) {
                if (i < starts.length - 1 || Dates.daysBetween(starts[i], app.applicationDate) < 7) {
                    counts[i]++;
                }
                break;
            }
        }
    });

    return starts.map((start, i) => ({ start, count: counts[i] }));
}

function renderInsights() {
    const apps = state.applications;
    const total = apps.length;

    hideTooltip();

    if (total === 0) {
        $("statusChart").replaceChildren(emptyInsight());
        $("ratesList").replaceChildren(emptyInsight());
        $("weeklyChart").replaceChildren(emptyInsight());
        return;
    }

    const count = (...statuses) => apps.filter(a => statuses.includes(a.status)).length;

    // Status breakdown: bars scaled to the largest status (fixed order, so bars never jump)
    const counts = Object.fromEntries(STATUS_ORDER.map(s => [s, count(s)]));
    const maxCount = Math.max(...Object.values(counts), 1);

    $("statusChart").replaceChildren(...STATUS_ORDER.map(status => createBarRow(
        STATUS_LABELS[status],
        String(counts[status]),
        counts[status] / maxCount,
        `${STATUS_LABELS[status]}: ${counts[status]} of ${total} (${formatPercent(counts[status], total)})`
    )));

    // Rates: each bar is a share of all applications
    const rates = [
        { label: "Response", part: total - count("APPLIED", "NO_RESPONSE", "WITHDRAWN") },
        { label: "Interview", part: count("INTERVIEW", "OFFER", "ACCEPTED") },
        { label: "Offer", part: count("OFFER", "ACCEPTED") }
    ];

    $("ratesList").replaceChildren(...rates.map(rate => createBarRow(
        rate.label,
        formatPercent(rate.part, total),
        rate.part / total,
        `${rate.label} rate: ${rate.part} of ${total} applications`
    )));

    // Weekly activity
    const weeks = weeklyCounts();
    const maxWeek = Math.max(...weeks.map(w => w.count), 1);

    $("weeklyChart").replaceChildren(...weeks.map(week => {
        const label = Dates.parse(week.start)
            .toLocaleDateString(undefined, { day: "numeric", month: "short" });
        return createBarRow(
            label,
            String(week.count),
            week.count / maxWeek,
            `Week of ${label}: ${week.count} application${week.count === 1 ? "" : "s"}`
        );
    }));
}


// ==========================================
// 5. TABLE: FILTER, SORT, PAGINATE
// ==========================================

function filteredApplications() {
    const term = $("searchInput").value.toLowerCase().trim();
    const filter = $("statusFilter").value;

    return state.applications.filter(app => {
        const text = [app.companyName, app.jobTitle, app.location]
            .filter(Boolean).join(" ").toLowerCase();

        const matchesSearch = text.includes(term);
        const matchesStatus =
            filter === "ALL" ||
            (filter === "FOLLOW_UP" ? isFollowUpDue(app) : app.status === filter);

        return matchesSearch && matchesStatus;
    });
}

function sortApplications(list) {
    const { sortKey, sortDir } = state;
    const direction = sortDir === "asc" ? 1 : -1;

    return [...list].sort((a, b) => {
        let x = a[sortKey];
        let y = b[sortKey];

        // empty values always go last
        if (!x && !y) return 0;
        if (!x) return 1;
        if (!y) return -1;

        if (sortKey === "status") {
            return (STATUS_ORDER.indexOf(x) - STATUS_ORDER.indexOf(y)) * direction;
        }
        return String(x).localeCompare(String(y), undefined, { sensitivity: "base" }) * direction;
    });
}

function renderTable() {
    const rows = sortApplications(filteredApplications());
    const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    state.page = Math.min(state.page, totalPages);

    const start = (state.page - 1) * PAGE_SIZE;
    const pageRows = rows.slice(start, start + PAGE_SIZE);

    const tbody = $("applicationsTable");
    tbody.replaceChildren(...pageRows.map(buildRow));

    $("emptyMessage").hidden = rows.length > 0;
    $("emptyMessage").textContent = state.applications.length === 0
        ? "No applications yet. Add your first application!"
        : "No applications match your search.";

    // pagination
    $("pagination").hidden = rows.length <= PAGE_SIZE;
    $("pageInfo").textContent =
        `Showing ${rows.length === 0 ? 0 : start + 1}–${start + pageRows.length} of ${rows.length}`;
    $("prevPageBtn").disabled = state.page <= 1;
    $("nextPageBtn").disabled = state.page >= totalPages;

    // sort arrows
    document.querySelectorAll(".sort-btn").forEach(btn => {
        const active = btn.dataset.sort === state.sortKey;
        btn.classList.toggle("sorted", active);
        btn.dataset.dir = active ? state.sortDir : "";
        btn.closest("th").setAttribute("aria-sort",
            active ? (state.sortDir === "asc" ? "ascending" : "descending") : "none");
    });
}

function buildRow(app) {
    const row = el("tr");
    if (isFollowUpDue(app)) {
        row.classList.add("needs-follow-up");
    }

    // Company (+ notes indicator)
    const company = el("td", {}, [el("strong", { text: app.companyName })]);
    if (app.notes) {
        company.appendChild(el("span", {
            className: "notes-icon",
            text: "📝",
            attrs: { title: app.notes, "aria-label": "Has notes" }
        }));
    }

    // Status (+ upcoming interview)
    const status = el("td", {}, [statusBadge(app.status)]);
    if (hasUpcomingInterview(app)) {
        status.appendChild(el("div", {
            className: "sub-text",
            text: `📅 ${Dates.formatDateTime(app.interviewDate)}`
        }));
    }

    // Follow-up
    const followUp = el("td");
    if (app.followUpDate && ACTIVE_STATUSES.includes(app.status)) {
        followUp.appendChild(el("span", { text: Dates.format(app.followUpDate) }));
        if (isFollowUpDue(app)) {
            followUp.appendChild(el("span", { className: "due-pill", text: "Due" }));
        }
    } else {
        followUp.textContent = "—";
    }

    // Job link
    const link = el("td", { className: "col-optional" });
    if (app.jobUrl && isSafeUrl(app.jobUrl)) {
        link.appendChild(el("a", {
            className: "job-link",
            text: "Open ↗",
            attrs: { href: app.jobUrl, target: "_blank", rel: "noopener noreferrer" }
        }));
    } else {
        link.textContent = "—";
    }

    // Actions
    const viewBtn = el("button", { className: "view-btn", text: "View", attrs: { type: "button" } });
    const editBtn = el("button", { className: "edit-btn", text: "Edit", attrs: { type: "button" } });
    const deleteBtn = el("button", { className: "delete-btn", text: "Delete", attrs: { type: "button" } });

    viewBtn.addEventListener("click", () => openDetails(app));
    editBtn.addEventListener("click", () => openForm(app));
    deleteBtn.addEventListener("click", () => deleteApplication(app));

    row.append(
        company,
        el("td", { text: app.jobTitle }),
        el("td", { className: "col-optional", text: app.location || "—" }),
        el("td", { text: Dates.format(app.applicationDate) }),
        status,
        followUp,
        link,
        el("td", { className: "actions" }, [viewBtn, editBtn, deleteBtn])
    );

    return row;
}


// ==========================================
// 6. MODALS
// ==========================================

function openModal(id) {
    const modal = $(id);
    modal.classList.add("open");
    const focusable = modal.querySelector("input, select, textarea, button:not([data-close])");
    if (focusable) {
        focusable.focus();
    }
}

function closeModal(id) {
    $(id).classList.remove("open");
}

function closeAllModals() {
    document.querySelectorAll(".modal.open").forEach(m => m.classList.remove("open"));
}


// ---------- Add / edit form ----------

let editingId = null;

const FORM_FIELDS = [
    "companyName", "jobTitle", "location", "status", "jobUrl",
    "applicationDate", "followUpDate", "interviewDate",
    "contactName", "contactEmail", "notes"
];

function openForm(app = null) {
    clearFormErrors();
    $("applicationForm").reset();
    editingId = app ? app.id : null;

    if (app) {
        $("modalTitle").textContent = "Edit Application";
        FORM_FIELDS.forEach(field => {
            let value = app[field] || "";
            if (field === "interviewDate" && value) {
                value = value.slice(0, 16); // "2026-12-20T10:00"
            }
            $(field).value = value;
        });
    } else {
        $("modalTitle").textContent = "Add New Application";
        $("applicationDate").value = Dates.today();
        $("followUpDate").value = Dates.addDays(Dates.today(), 7);
        $("status").value = "APPLIED";
    }

    closeModal("detailsModal");
    openModal("applicationModal");
}

function readForm() {
    const value = (id) => {
        const v = $(id).value.trim();
        return v === "" ? null : v;
    };

    return {
        companyName: $("companyName").value.trim(),
        jobTitle: $("jobTitle").value.trim(),
        location: value("location"),
        status: $("status").value,
        jobUrl: value("jobUrl"),
        applicationDate: value("applicationDate"),
        followUpDate: value("followUpDate"),
        interviewDate: value("interviewDate"),
        contactName: value("contactName"),
        contactEmail: value("contactEmail"),
        notes: value("notes")
    };
}

function clearFormErrors() {
    document.querySelectorAll("#applicationForm .field-error").forEach(e => { e.textContent = ""; });
    document.querySelectorAll("#applicationForm .invalid").forEach(e => e.classList.remove("invalid"));
}

function showFormErrors(errors) {
    Object.entries(errors).forEach(([field, message]) => {
        const input = $(field);
        const slot = document.querySelector(`[data-error-for="${field}"]`);
        if (input) {
            input.classList.add("invalid");
        }
        if (slot) {
            slot.textContent = message;
        }
    });
    const first = document.querySelector("#applicationForm .invalid");
    if (first) {
        first.focus();
    }
}

function validateForm(data) {
    const errors = {};
    if (!data.companyName) {
        errors.companyName = "Company name is required";
    }
    if (!data.jobTitle) {
        errors.jobTitle = "Job title is required";
    }
    if (data.jobUrl && !/^https?:\/\/.+/i.test(data.jobUrl)) {
        errors.jobUrl = "Job URL must start with http:// or https://";
    }
    if (data.contactEmail && !$("contactEmail").checkValidity()) {
        errors.contactEmail = "Contact email is not valid";
    }
    return errors;
}

async function saveApplication(event) {
    event.preventDefault();
    clearFormErrors();

    const data = readForm();
    const errors = validateForm(data);
    if (Object.keys(errors).length > 0) {
        showFormErrors(errors);
        return;
    }

    const saveBtn = $("saveBtn");
    saveBtn.disabled = true;

    try {
        if (editingId) {
            await Api.put(`${API_URL}/${editingId}`, data);
            Toast.success("Application updated");
        } else {
            await Api.post(API_URL, data);
            Toast.success("Application added");
        }
        closeModal("applicationModal");
        await loadApplications();

    } catch (error) {
        if (error.errors && Object.keys(error.errors).length > 0) {
            showFormErrors(error.errors);
        } else {
            Toast.error(error.message || "Could not save the application");
        }
    } finally {
        saveBtn.disabled = false;
    }
}


// ---------- Details ----------

let detailsApp = null;

async function openDetails(app) {
    detailsApp = app;

    $("detailsTitle").textContent = app.companyName;
    $("detailsSubtitle").textContent = [app.jobTitle, app.location].filter(Boolean).join(" · ");

    const rows = [
        ["Status", statusBadge(app.status)],
        ["Applied", Dates.format(app.applicationDate)],
        ["Follow up on", app.followUpDate ? Dates.format(app.followUpDate) : "—"],
        ["Interview", Dates.formatDateTime(app.interviewDate)],
        ["Contact", app.contactName || "—"],
        ["Email", app.contactEmail
            ? el("a", { text: app.contactEmail, attrs: { href: `mailto:${app.contactEmail}` } })
            : "—"],
        ["Job link", app.jobUrl && isSafeUrl(app.jobUrl)
            ? el("a", { text: "Open job posting ↗", attrs: { href: app.jobUrl, target: "_blank", rel: "noopener noreferrer" } })
            : "—"]
    ];

    $("detailsList").replaceChildren(...rows.flatMap(([label, value]) => {
        const dd = el("dd");
        if (value instanceof Node) {
            dd.appendChild(value);
        } else {
            dd.textContent = value;
        }
        return [el("dt", { text: label }), dd];
    }));

    $("detailsNotes").textContent = app.notes || "No notes yet.";
    $("detailsTimeline").replaceChildren(el("li", { className: "muted", text: "Loading…" }));

    openModal("detailsModal");

    try {
        const history = await Api.get(`${API_URL}/${app.id}/history`);
        renderTimeline(history);
    } catch (error) {
        $("detailsTimeline").replaceChildren(
            el("li", { className: "muted", text: "Could not load the timeline." }));
    }
}

function renderTimeline(history) {
    if (history.length === 0) {
        $("detailsTimeline").replaceChildren(
            el("li", { className: "muted", text: "No status changes recorded yet." }));
        return;
    }

    $("detailsTimeline").replaceChildren(...history.map(change => {
        const label = change.fromStatus
            ? `${STATUS_LABELS[change.fromStatus]} → ${STATUS_LABELS[change.toStatus]}`
            : `Added as ${STATUS_LABELS[change.toStatus]}`;

        return el("li", {}, [
            el("span", { className: `dot dot-${change.toStatus.toLowerCase().replace("_", "-")}` }),
            el("div", {}, [
                el("strong", { text: label }),
                el("div", { className: "sub-text", text: Dates.formatDateTime(change.changedAt) })
            ])
        ]);
    }));
}


// ---------- Delete with confirmation ----------

function confirmDialog(message) {
    return new Promise(resolve => {
        $("confirmMessage").textContent = message;
        openModal("confirmModal");
        $("confirmCancelBtn").focus();

        const finish = (result) => {
            closeModal("confirmModal");
            $("confirmOkBtn").removeEventListener("click", onOk);
            $("confirmCancelBtn").removeEventListener("click", onCancel);
            document.removeEventListener("keydown", onKey);
            resolve(result);
        };
        const onOk = () => finish(true);
        const onCancel = () => finish(false);
        const onKey = (e) => { if (e.key === "Escape") finish(false); };

        $("confirmOkBtn").addEventListener("click", onOk);
        $("confirmCancelBtn").addEventListener("click", onCancel);
        document.addEventListener("keydown", onKey);
    });
}

async function deleteApplication(app) {
    const confirmed = await confirmDialog(
        `This will permanently delete your application to ${app.companyName} (${app.jobTitle}).`);

    if (!confirmed) {
        return;
    }

    try {
        await Api.del(`${API_URL}/${app.id}`);
        Toast.success("Application deleted");
        await loadApplications();
    } catch (error) {
        Toast.error(error.message || "Could not delete the application");
    }
}


// ==========================================
// 7. EVENTS
// ==========================================

function wireEvents() {

    $("addApplicationBtn").addEventListener("click", () => openForm());
    $("applicationForm").addEventListener("submit", saveApplication);
    $("detailsEditBtn").addEventListener("click", () => openForm(detailsApp));

    // Default follow-up = 7 days after the application date (only when adding)
    $("applicationDate").addEventListener("change", () => {
        if (!editingId && $("applicationDate").value) {
            $("followUpDate").value = Dates.addDays($("applicationDate").value, 7);
        }
    });

    // Close buttons, clicks on the dark background, and Escape
    document.querySelectorAll("[data-close]").forEach(btn =>
        btn.addEventListener("click", () => closeModal(btn.closest(".modal").id)));

    document.querySelectorAll(".modal").forEach(modal =>
        modal.addEventListener("click", (event) => {
            if (event.target === modal && modal.id !== "confirmModal") {
                closeModal(modal.id);
            }
        }));

    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && !$("confirmModal").classList.contains("open")) {
            closeAllModals();
        }
    });

    // Search, filter, sort, paginate
    $("searchInput").addEventListener("input", () => { state.page = 1; renderTable(); });
    $("statusFilter").addEventListener("change", () => { state.page = 1; renderTable(); });

    document.querySelectorAll(".sort-btn").forEach(btn =>
        btn.addEventListener("click", () => {
            const key = btn.dataset.sort;
            if (state.sortKey === key) {
                state.sortDir = state.sortDir === "asc" ? "desc" : "asc";
            } else {
                state.sortKey = key;
                state.sortDir = key.endsWith("Date") ? "desc" : "asc";
            }
            renderTable();
        }));

    $("prevPageBtn").addEventListener("click", () => { state.page--; renderTable(); });
    $("nextPageBtn").addEventListener("click", () => { state.page++; renderTable(); });

    // Follow-up shortcuts
    $("followUpCard").addEventListener("click", showFollowUps);
    $("showFollowUpsBtn").addEventListener("click", showFollowUps);

    // Sidebar: highlight the clicked section
    document.querySelectorAll(".nav-link[data-section]").forEach(link =>
        link.addEventListener("click", () => {
            document.querySelectorAll(".nav-link").forEach(l => l.classList.remove("active"));
            link.classList.add("active");
        }));

    // Logout
    $("logoutBtn").addEventListener("click", async () => {
        try {
            await Api.postForm("/logout");
        } finally {
            window.location.href = "login.html";
        }
    });
}
