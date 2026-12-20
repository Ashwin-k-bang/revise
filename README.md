# SSC CGL Tracker

Single-page tracker for the lead and lag measures of an SSC CGL plan: daily hours by subject, questions, Anki and error-log checks, weekly minimums with a traffic-light review, and mock scores against the 350/390 (Mains) and 170/200 (Tier 1) targets.

## Deploy on GitHub Pages
1. Create a new repo (for example `ssc-tracker`) and upload everything in this folder to the repo root.
2. Settings, Pages, Deploy from branch, `main` / root.
3. Open `https://<user>.github.io/<repo>/`.
4. On iPad: Safari, Share, Add to Home Screen.

## Sync across devices
Tap **Set up sync** (top right). Username and repo are filled in automatically on github.io. Paste a fine-grained token (only this repo, Contents: Read and write). Data is saved to `data/ssc-tracker.json` in the repo (created on the first sync), and every device shows the same data within a few seconds. Each device needs the token once, or open `https://<user>.github.io/<repo>/#token=YOUR_TOKEN` once. Without a token a device only reads.
Edits are merged record by record (a day, a mock), newest edit wins. Do not upload a `data/` folder yourself.

## Your data
A copy is also kept in the browser (localStorage), so the app works offline and syncs when back online.
Use the **Data** tab: copy the backup text to save it, or paste it on another device to restore. Do this before clearing Safari data.
Data from the claude.ai artifact version does not carry over automatically (different address): copy its backup text and restore it here.

## Files
- `index.html` the whole app
- `manifest.webmanifest`, `sw.js` home-screen install and offline use
- `icon-*.png`, `logo.svg` the tape-measure logo
