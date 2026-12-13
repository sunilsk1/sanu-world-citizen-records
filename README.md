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

The site uses Supabase so records can be saved from one device and viewed from another. GitHub Pages serves the site but cannot write submitted records into the repository. Each QR code contains the public page URL and a record ID; scanning it loads the saved profile from Supabase. All registration fields and uploaded photos are public to anyone who can reach the site/API or has the QR link.

Each record includes **Download ID** and **Edit record** actions. The edit form updates the existing database row, preserving its citizen ID, registration date, and QR link. Registration includes an optional pets field, which is saved and shown in the full profile. It saves a PNG card containing the citizen's first and last name, date of birth, registration date, available photo, and a QR code that opens the full profile, including a shared photo when one is uploaded. Older photos saved only in a browser can be migrated by editing and saving that record from the browser where the photo is stored.

To configure Supabase:

1. Create a Supabase project.
2. In the Supabase SQL Editor, run `supabase-schema.sql`.
3. `config.js` is configured for the Sanu World Supabase project. If you fork this site, replace `supabaseUrl` and `supabaseAnonKey` with your own project's API URL and publishable/anon key.
4. Publish the site files and `assets/` folder to GitHub Pages.

The Supabase anon/publishable key is intended for browser use only when row-level security is enabled. The supplied policies allow anyone to read, insert, edit, and delete photos for every record; they do not allow deleting records. Photos in the public storage bucket can be viewed by anyone with access to the site or photo URL. This open demo can be spammed or changed by anyone, and is not suitable for real personal information. Never put a Supabase service-role key or GitHub token in `config.js`.

To enable public editing and shared photos on an existing Supabase project, run the updated `supabase-schema.sql` again in the Supabase SQL Editor. Editing and photo uploads will fail until the policies and public storage bucket are applied.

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
- Photos are limited to 2 MB and stored in public Supabase Storage so QR profiles can show them on other devices.
- This is a pretend-play project. Use fictional citizen details rather than real personal information.
