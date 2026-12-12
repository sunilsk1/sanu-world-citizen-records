# National Census 2027 · Sanu World

A fictional citizen-registration demo designed for GitHub Pages. Do not enter real personal information.

## Files

- `index.html` — page structure and registration form
- `styles.css` — styling and responsive layout
- `app.js` — registration, Supabase database access, profile display, QR generation, and downloadable ID cards
- `config.js` — this site's Supabase project URL and public publishable key
- `supabase-schema.sql` — database table and row-level access policies
- `assets/mickey-steamboat-willie.jpg` — 1928 Mickey Mouse image (public domain in the U.S.; sourced from Wikimedia Commons)

## Shared records and QR profiles

The site uses Supabase so records can be saved from one device and viewed from another. GitHub Pages serves the site but cannot write submitted records into the repository. Each QR code contains the public page URL and a record ID; scanning it loads the saved profile from Supabase. All registration fields are public to anyone who can reach the site/API or has the QR link. Uploaded photos remain in the browser that uploaded them and are not shared.

Each record includes **Download ID** and **Edit record** actions. The edit form updates the existing database row, preserving its citizen ID, registration date, and QR link. It saves a PNG card containing the citizen's first and last name, date of birth, registration date, available photo, and a QR code that opens the full text profile. Photos are kept locally, so the photo appears on the card only in the browser where it was uploaded; scanned profiles on other devices show the available text details.

To configure Supabase:

1. Create a Supabase project.
2. In the Supabase SQL Editor, run `supabase-schema.sql`.
3. `config.js` is configured for the Sanu World Supabase project. If you fork this site, replace `supabaseUrl` and `supabaseAnonKey` with your own project's API URL and publishable/anon key.
4. Publish the site files and `assets/` folder to GitHub Pages.

The Supabase anon/publishable key is intended for browser use only when row-level security is enabled. The supplied policies allow anyone to read, insert, and edit every record; they do not allow deletes. This open demo can be spammed or changed by anyone, and is not suitable for real personal information. Never put a Supabase service-role key or GitHub token in `config.js`.

To enable public editing on an existing Supabase project, run the updated `supabase-schema.sql` again in the Supabase SQL Editor. Editing will fail until the update policy and grant are applied.

## Publish with GitHub Pages

1. Create a new GitHub repository (for example, `doll-census`).
2. Upload the site files and the `assets/` folder to the repository root.
3. Open **Settings → Pages**.
4. Under **Build and deployment**, choose **Deploy from a branch**.
5. Select your branch (usually `main`) and folder `/ (root)`, then save.
6. Wait for GitHub Pages to publish the site. Your site URL will look like `https://YOUR-USERNAME.github.io/doll-census/`.

## Notes

- The QR-code library is loaded from Cloudflare's CDN, so QR generation requires an internet connection.
- Supabase and the QR-code library are loaded from CDNs, so the page needs an internet connection.
- Photos are limited to 2 MB and remain in the browser where they were uploaded.
- This is a pretend-play project. Use fictional citizen details rather than real personal information.
