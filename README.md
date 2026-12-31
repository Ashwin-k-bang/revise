# Revise

Standalone revision tracker. Tap a box (or press and hold) = open the topic page.

## Deploy
1. Create a new GitHub repo (e.g. `revise`), upload everything in this folder to the repo root.
2. Settings -> Pages -> Deploy from branch -> `main` / root.
3. Open `https://<user>.github.io/<repo>/`.
4. On each device, tap **Set up sync** once, or open `https://<user>.github.io/<repo>/#token=YOUR_TOKEN` once.
   Token: fine-grained, **only this repo**, Permissions -> Contents: Read and write.

Data is saved to `data/revise.json` in this repo (created automatically on first sync). Do not upload a `data/` folder.
This app has its own sync settings and does not use the Daylog repo or token.

## Study mode
- Dashboard: same as before. The arrow on a box opens the topic page.
- Topic page: add questions (text, optional picture, options A-D, correct answer, explanation). The topic's total question count is set from your list.
- Tap a question to solve it. Press and hold it to open it with the writing pad. Start/stop the stopwatch, then record or discard the attempt.
- Completion: each practiced question is worth 1 on the day, fading 1/30 per day to 0 after 30 days (best practice counts). Adding a solution logs a practice with time Nil, worth 0.6. Completion = sum of strengths / total questions. Every practice is kept in a log (topic page and each question's edit page).
- Pictures and pad drawings are compressed and saved in the `data/` folder.

## Maths in questions
Write formulas in LaTeX between dollar signs, in the question, answer or solution text: `$\dfrac{1+\sin\theta}{\cos\theta}$` (inline) or `$$ ... $$` (own line). They are drawn automatically wherever the text appears (topic list, solve and solution pages, the dashboard, previews), and the edit and batch pages show a live preview. Search highlighting works around formulas. KaTeX loads from a CDN only when a formula is present and is kept for offline use by the service worker. Upload `math.js` together with the changed pages (`topic`, `solve`, `solution`, `edit`, `batch`, `index`, `sw.js`).

## Reorder and Notes
- Topic page: drag the ⠿ handle on a question to move it. New and batch-imported questions go to the end. (Solutions-first sorting was removed so your order is respected.)
- Each topic has a **Notes** card at the top. Tap **New handwritten note** and write with Apple Pencil: the pen draws, one finger scrolls (turn on **Finger** to draw with a finger). Notes are saved as compact vector strokes in `data/revise.json` and sync like everything else.

## Fast sync
- `data/revise.json` holds the small text records. Pictures, handwriting and note strokes are stored in `data/ink-0.json`, `data/ink-1.json`, ..., so an edit uploads only the files that changed (about 1 MB for a normal edit instead of the whole database) and other devices download only those files.
- Each device checks for changes every 2.5 s with one tiny cached request (answered "304 not modified" when nothing changed), so edits show up on your other devices in about 2 to 3 seconds. Local changes are pushed 0.35 s after you stop editing.
- The first sync after updating converts your existing single file automatically. Update every device (reload the app once) so none of them keeps writing the old format.

## 3 MB file limit
- No file written by the app is larger than 2.9 MB (2,900,000 bytes).
- When the `ink` files are full, a new one is started (`ink-8.json`, `ink-9.json`, ...). The text records continue in `revise-1.json`, `revise-2.json`, ...
- A single record too large for one file is cut into `big-...txt` pieces.
- **Export** always downloads one single file, whatever its size (the 3 MB limit applies only to files synced to the repo). Older backups that came in parts can still be imported by selecting all parts together.
- Existing oversized files are split on the first sync from a device with a token. Reload the app on every device so none keeps running the old code.
