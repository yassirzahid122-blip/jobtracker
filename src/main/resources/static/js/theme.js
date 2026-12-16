// ==========================================
// Light / dark theme
// Loaded in <head> so the saved theme is applied before the page paints.
// ==========================================
(function () {
    const KEY = "jobtracker-theme";
    const root = document.documentElement;

    function saved() {
        try { return localStorage.getItem(KEY); } catch (e) { return null; }
    }

    function preferred() {
        return saved() || (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    }

    function apply(theme) {
        root.dataset.theme = theme;
        document.querySelectorAll("[data-theme-toggle]").forEach(btn => {
            btn.setAttribute("aria-pressed", String(theme === "dark"));
            btn.setAttribute("aria-label", theme === "dark" ? "Switch to light mode" : "Switch to dark mode");
            btn.title = btn.getAttribute("aria-label");
        });
    }

    apply(preferred());

    document.addEventListener("DOMContentLoaded", () => {
        apply(root.dataset.theme);
        document.querySelectorAll("[data-theme-toggle]").forEach(btn => {
            btn.addEventListener("click", () => {
                const next = root.dataset.theme === "dark" ? "light" : "dark";
                try { localStorage.setItem(KEY, next); } catch (e) { /* private mode: not saved */ }
                apply(next);
            });
        });
    });

    // Follow the system setting until the user picks a theme here
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", e => {
        if (!saved()) apply(e.matches ? "dark" : "light");
    });
})();
