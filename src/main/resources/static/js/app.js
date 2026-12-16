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
    page: 1,
    rangeDays: 90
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
        $("userAvatar").textContent = me.username.replace(/[^a-z0-9]/gi, "").slice(0, 2) || "?";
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
            ? "You're in the demo. The applications are made up and saved only in this browser. Log out to start over."
            : `You're in a demo sandbox. The applications are made up, and everything is deleted after ${hours} hour${hours === 1 ? "" : "s"}.`;
        if (config.sourceUrl && isSafeUrl(config.sourceUrl)) {
            $("demoSourceLink").href = config.sourceUrl;
            $("demoSourceLink").hidden = false;
            $("sidebarSourceLink").href = config.sourceUrl;
            $("sidebarSourceLink").hidden = false;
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
    updateFollowUps();
    renderActivity();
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

/** An icon from the sprite in index.html */
function icon(name, className = "icon") {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", className);
    svg.setAttribute("aria-hidden", "true");
    const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    use.setAttribute("href", `#i-${name}`);
    svg.appendChild(use);
    return svg;
}

function statusBadge(status) {
    return el("span", {
        className: `badge status-badge status-${status.toLowerCase().replace("_", "-")}`,
        text: STATUS_LABELS[status] || status
    });
}

const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;


// ==========================================
// 3. KPI CARDS + FOLLOW-UPS
// ==========================================

function updateStatistics() {
    const apps = state.applications;
    const total = apps.length;
    const count = (...statuses) => apps.filter(a => statuses.includes(a.status)).length;
    const weekAgo = Dates.addDays(Dates.today(), -6);

    // Total applications
    const thisWeek = apps.filter(a => a.applicationDate && a.applicationDate >= weekAgo).length;
    const companies = new Set(apps.map(a => a.companyName.trim().toLowerCase())).size;
    $("totalApplications").textContent = total;
    $("weekBadgeText").textContent = `+${thisWeek} this week`;
    $("activeText").textContent = `${apps.filter(a => ACTIVE_STATUSES.includes(a.status)).length} still in progress`;
    $("companiesText").textContent = `Across ${plural(companies, "company", "companies")}`;

    // Response rate
    const responded = total - count("APPLIED", "NO_RESPONSE", "WITHDRAWN");
    $("responseRate").textContent = formatPercent(responded, total);
    $("responseBadge").textContent = `${responded} of ${total}`;
    $("responseText").textContent = responded === 0
        ? "No replies yet"
        : `Heard back from ${plural(responded, "company", "companies")}`;
    $("ratesText").textContent =
        `Interview ${formatPercent(count("INTERVIEW", "OFFER", "ACCEPTED"), total)}, offer ${formatPercent(count("OFFER", "ACCEPTED"), total)}`;

    // Interviews
    const offers = count("OFFER", "ACCEPTED");
    $("interviewCount").textContent = count("INTERVIEW");
    $("offerBadge").textContent = plural(offers, "offer");
    const next = apps.filter(hasUpcomingInterview)
        .sort((a, b) => a.interviewDate.localeCompare(b.interviewDate))[0];
    $("nextInterviewTitle").textContent = next ? `Next: ${next.companyName}` : "No interview scheduled";
    $("nextInterviewText").textContent = next
        ? Dates.formatDateTime(next.interviewDate)
        : "Add the date when you get one";
}

function updateFollowUps() {
    const due = state.applications.filter(isFollowUpDue);

    $("followUpCount").textContent = due.length;
    $("followUpCard").classList.toggle("has-alert", due.length > 0);
    $("followUpNavCount").textContent = due.length;
    $("followUpNavCount").hidden = due.length === 0;

    const badge = $("followUpBadge");
    badge.className = due.length > 0 ? "badge badge-warning" : "badge";
    badge.textContent = due.length > 0 ? "Overdue" : "Up to date";

    if (due.length > 0) {
        const names = due.slice(0, 3).map(a => a.companyName).join(", ");
        const more = due.length > 3 ? ` and ${due.length - 3} more` : "";
        $("followUpTitle").textContent = "Time to follow up";
        $("followUpText").textContent = names + more;
    } else {
        $("followUpTitle").textContent = "Nothing to chase";
        $("followUpText").textContent = "Reminders show up here when a follow-up date passes";
    }
}

function showFollowUps() {
    $("statusFilter").value = "FOLLOW_UP";
    state.page = 1;
    renderTable();
    $("applicationsSection").scrollIntoView({ behavior: "smooth" });
}


// ==========================================
// 4. ACTIVITY CHART: running total of applications sent
// ==========================================

const RANGE_LABELS = { 90: "the last 3 months", 30: "the last 30 days", 7: "the last 7 days" };

function activitySeries(days) {
    const today = Dates.today();
    const dates = state.applications.map(a => a.applicationDate).filter(Boolean).sort();
    const points = [];
    for (let offset = -days; offset <= 0; offset++) {
        const day = Dates.addDays(today, offset);
        let total = 0;
        while (total < dates.length && dates[total] <= day) {
            total++;
        }
        const added = dates.filter(d => d === day).length;
        points.push({ day, total, added });
    }
    return points;
}

function renderActivity() {
    const days = state.rangeDays;
    const box = $("activityChart");
    const points = activitySeries(days);
    const sentInRange = points.reduce((sum, p) => sum + p.added, 0);

    $("activityText").textContent =
        `${plural(sentInRange, "application")} sent in ${RANGE_LABELS[days]}, shown as a running total`;

    document.querySelectorAll("[data-range]").forEach(btn =>
        btn.setAttribute("aria-pressed", String(Number(btn.dataset.range) === days)));

    if (state.applications.length === 0) {
        box.replaceChildren(el("div", { className: "chart-empty", text: "Your activity shows up here once you add an application." }));
        return;
    }

    const W = 1000;
    const H = 250;
    const top = 12;
    const max = Math.max(...points.map(p => p.total), 1);
    const niceMax = Math.max(4, Math.ceil(max / 4) * 4);
    const x = (i) => (i / (points.length - 1)) * W;
    const y = (v) => H - (v / niceMax) * (H - top);

    const line = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)} ${y(p.total).toFixed(1)}`).join("");
    const area = `${line}L${W} ${H}L0 ${H}Z`;
    const grid = [0.25, 0.5, 0.75, 1].map(f => `M0 ${y(niceMax * f).toFixed(1)}H${W}`).join("");

    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("class", "area-chart");
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.setAttribute("preserveAspectRatio", "none");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label",
        `Running total of applications over ${RANGE_LABELS[days]}: from ${points[0].total} to ${points[points.length - 1].total}`);
    svg.innerHTML = `
        <defs>
            <linearGradient id="areaFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" style="stop-color: var(--primary)" stop-opacity="0.3"/>
                <stop offset="100%" style="stop-color: var(--primary)" stop-opacity="0.02"/>
            </linearGradient>
        </defs>
        <path class="grid-line" d="${grid}" vector-effect="non-scaling-stroke"/>
        <path class="area" d="${area}"/>
        <path class="line" d="${line}"/>`;

    // x axis: 5 evenly spaced dates
    const fmt = (iso) => Dates.parse(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
    const ticks = [0, 0.25, 0.5, 0.75, 1].map(f => points[Math.round(f * (points.length - 1))].day);
    const axis = el("div", { className: "chart-axis", attrs: { "aria-hidden": "true" } },
        ticks.map(t => el("span", { text: fmt(t) })));

    // hover: crosshair, point and tooltip
    const cursor = el("div", { className: "chart-cursor", attrs: { hidden: "" } });
    const dot = el("div", { className: "chart-point", attrs: { hidden: "" } });
    const tip = el("div", { className: "chart-tip", attrs: { hidden: "" } });

    const hide = () => [cursor, dot, tip].forEach(n => { n.hidden = true; });
    svg.addEventListener("pointerleave", hide);
    svg.addEventListener("pointermove", (event) => {
        const rect = svg.getBoundingClientRect();
        const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
        const i = Math.round(ratio * (points.length - 1));
        const p = points[i];
        const left = (i / (points.length - 1)) * rect.width;
        const topPx = (y(p.total) / H) * rect.height;

        cursor.style.left = `${left}px`;
        dot.style.left = `${left}px`;
        dot.style.top = `${topPx}px`;

        tip.replaceChildren(
            el("strong", { text: Dates.parse(p.day).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }) }),
            el("div", { className: "row" }, [el("span", { className: "legend-swatch" }), el("span", { text: "Total sent" }), el("b", { text: String(p.total) })]),
            el("div", { className: "row" }, [el("span", { className: "legend-swatch", attrs: { style: "background: #d4d4d4" } }), el("span", { text: "Sent that day" }), el("b", { text: String(p.added) })])
        );
        [cursor, dot, tip].forEach(n => { n.hidden = false; });
        const tipWidth = tip.offsetWidth;
        tip.style.left = `${left + 12 + tipWidth > rect.width ? left - 12 - tipWidth : left + 12}px`;
    });

    box.replaceChildren(svg, cursor, dot, tip, axis);
}


// ==========================================
// 5. INSIGHTS: STATUS BREAKDOWN, CONVERSION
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
    return el("p", { className: "insight-empty", text: "Add applications to see this." });
}

function renderInsights() {
    const apps = state.applications;
    const total = apps.length;

    hideTooltip();

    if (total === 0) {
        $("statusChart").replaceChildren(emptyInsight());
        $("ratesList").replaceChildren(emptyInsight());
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

    // Conversion: each bar is a share of all applications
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
}


// ==========================================
// 6. TABLE: FILTER, SORT, PAGINATE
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

    const empty = $("emptyMessage");
    empty.hidden = rows.length > 0;
    if (rows.length === 0) {
        const none = state.applications.length === 0;
        empty.replaceChildren(
            el("strong", { text: none ? "No applications yet" : "No matches" }),
            el("span", { text: none
                ? "Add the first job you applied to, and JobTracker will remind you when to follow up."
                : "Try another search or status." })
        );
    }

    // pagination
    $("pageInfo").textContent = rows.length === 0
        ? "0 applications"
        : `Showing ${start + 1}–${start + pageRows.length} of ${plural(rows.length, "application")}`;
    $("pageNumber").textContent = `Page ${state.page} of ${totalPages}`;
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

    // Company + job title (+ notes indicator)
    const name = el("strong", { text: app.companyName });
    if (app.notes) {
        const notes = icon("note", "icon notes-icon");
        notes.setAttribute("aria-hidden", "false");
        notes.setAttribute("role", "img");
        notes.setAttribute("aria-label", "Has notes");
        notes.appendChild(document.createElementNS("http://www.w3.org/2000/svg", "title")).textContent = app.notes;
        name.appendChild(notes);
    }
    const company = el("td", {}, [el("div", { className: "cell-company" }, [
        name,
        el("span", { className: "sub-text", text: app.jobTitle })
    ])]);

    // Status (+ upcoming interview)
    const statusStack = el("div", { className: "cell-stack" }, [statusBadge(app.status)]);
    if (hasUpcomingInterview(app)) {
        const when = new Date(app.interviewDate).toLocaleString(undefined,
            { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
        statusStack.appendChild(el("span", {
            className: "sub-text cell-inline",
            attrs: { "aria-label": `Interview ${when}` }
        }, [icon("calendar", "icon icon-sm"), el("span", { text: when })]));
    }
    const status = el("td", {}, [statusStack]);

    // Follow-up
    const followUp = el("td", { className: "num" });
    if (app.followUpDate && ACTIVE_STATUSES.includes(app.status)) {
        if (isFollowUpDue(app)) {
            followUp.appendChild(el("span", { className: "cell-inline" }, [
                el("span", { className: "due-text", text: Dates.format(app.followUpDate) }),
                el("span", { className: "badge badge-warning", text: "Due" })
            ]));
        } else {
            followUp.textContent = Dates.format(app.followUpDate);
        }
    } else {
        followUp.appendChild(el("span", { className: "muted-text", text: "—" }));
    }

    // Job posting link
    const link = el("td", { className: "col-optional" });
    if (app.jobUrl && isSafeUrl(app.jobUrl)) {
        const a = el("a", {
            className: "job-link",
            text: "Open",
            attrs: { href: app.jobUrl, target: "_blank", rel: "noopener noreferrer",
                     "aria-label": `Open the job posting for ${app.companyName} (new tab)` }
        });
        a.appendChild(icon("external"));
        link.appendChild(a);
    } else {
        link.appendChild(el("span", { className: "muted-text", text: "—" }));
    }

    // Actions
    const action = (name, label, className, handler) => {
        const btn = el("button", {
            className: `btn btn-ghost btn-icon ${className}`,
            attrs: { type: "button", "aria-label": `${label} ${app.companyName}`, title: label }
        }, [icon(name)]);
        btn.addEventListener("click", handler);
        return btn;
    };

    row.append(
        company,
        status,
        el("td", { className: "num", text: Dates.format(app.applicationDate) }),
        followUp,
        el("td", { className: "col-optional", text: app.location || "—" }),
        link,
        el("td", { className: "actions" }, [
            action("eye", "View", "view-btn", () => openDetails(app)),
            action("pencil", "Edit", "edit-btn", () => openForm(app)),
            action("trash", "Delete", "delete-btn", () => deleteApplication(app))
        ])
    );

    return row;
}


// ==========================================
// 7. MODALS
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
        $("modalTitle").textContent = "Edit application";
        $("modalSubtitle").textContent = `${app.companyName}, ${app.jobTitle}`;
        $("saveBtn").textContent = "Save changes";
        FORM_FIELDS.forEach(field => {
            let value = app[field] || "";
            if (field === "interviewDate" && value) {
                value = value.slice(0, 16); // "2026-12-20T10:00"
            }
            $(field).value = value;
        });
    } else {
        $("modalTitle").textContent = "Add application";
        $("modalSubtitle").textContent = "Company and job title are required. The follow-up date is set a week out.";
        $("saveBtn").textContent = "Add application";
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
            Toast.success("Changes saved");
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
    $("detailsSubtitle").textContent = app.location ? `${app.jobTitle}, ${app.location}` : app.jobTitle;

    const rows = [
        ["Status", statusBadge(app.status)],
        ["Applied", Dates.format(app.applicationDate)],
        ["Follow up on", app.followUpDate ? Dates.format(app.followUpDate) : "—"],
        ["Interview", app.interviewDate ? Dates.formatDateTime(app.interviewDate) : "—"],
        ["Contact", app.contactName || "—"],
        ["Email", app.contactEmail
            ? el("a", { text: app.contactEmail, attrs: { href: `mailto:${app.contactEmail}` } })
            : "—"],
        ["Job link", app.jobUrl && isSafeUrl(app.jobUrl)
            ? el("a", { text: "Open job posting", attrs: { href: app.jobUrl, target: "_blank", rel: "noopener noreferrer" } })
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

    $("detailsNotes").textContent = app.notes || "No notes yet. Use Edit application to add some.";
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
        `Your application to ${app.companyName} (${app.jobTitle}) and its status history will be removed. This can't be undone.`);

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
// 8. EVENTS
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
    $("followUpNav").addEventListener("click", showFollowUps);

    // Chart time range
    document.querySelectorAll("[data-range]").forEach(btn =>
        btn.addEventListener("click", () => {
            state.rangeDays = Number(btn.dataset.range);
            renderActivity();
        }));

    // Sidebar toggle
    $("sidebarToggle").addEventListener("click", () => {
        const collapsed = $("app").classList.toggle("sidebar-collapsed");
        $("sidebarToggle").setAttribute("aria-expanded", String(!collapsed));
    });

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
