# MEDVORA Public Company Website

Standalone static HTML, CSS, and local SVG assets for the MEDVORA public company website provided by DWAL LLC. This is a development-stage prototype information page—not a clinical service, not HIPAA-certified, and independent from the private clinical application.

- **Pages:** `index.html` (home), `insights.html`, `visit-prep.html`, `providers.html`, `connections.html`, `resources.html`, sharing `styles.css` and `site.js`.
- **No analytics, tracking, cookies, external fonts, external images, or data-collection forms.** `site.js` only handles the mobile menu, the physician/patient toggle, resource filters and scroll animations.
- **Mobile-first responsive layout** with semantic HTML, keyboard focus support, and `prefers-reduced-motion` support.
- **Preserved logo/icon path:** `favicon.svg`.

## Optional Hosting: GitHub Pages

GitHub Pages is a free static hosting option. Publishing is not automatic; it makes the site public and must be a deliberate action by the repository owner.

1. Create a **separate public repository** for this site containing only the static files in `public-company-site/`.
2. Copy `index.html`, `styles.css`, `favicon.svg`, and this `README.md` to the repository root.
3. In the repository, go to **Settings → Pages**.
4. Under build and deployment, choose **Deploy from a branch**.
5. Select branch **main** and folder **/(root)**, then choose **Save**.
6. Wait for GitHub Pages to finish deploying the site.
7. Use `https://<OWNER>.github.io/<REPOSITORY>/` as the homepage URL.

Review all public content before enabling publication.

Official instructions: https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site
