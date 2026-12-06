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
- Pictures and pad drawings are compressed and saved in `data/revise.json`, so keep an eye on the file size if you add many.

## Maths in questions
Write formulas in LaTeX between dollar signs, in the question, answer or solution text: `$\dfrac{1+\sin\theta}{\cos\theta}$` (inline) or `$$ ... $$` (own line). They are drawn automatically wherever the text appears (topic list, solve and solution pages, the dashboard, previews), and the edit and batch pages show a live preview. Search highlighting works around formulas. KaTeX loads from a CDN only when a formula is present and is kept for offline use by the service worker. Upload `math.js` together with the changed pages (`topic`, `solve`, `solution`, `edit`, `batch`, `index`, `sw.js`).

## Reorder and Notes
- Topic page: drag the ⠿ handle on a question to move it. New and batch-imported questions go to the end. (Solutions-first sorting was removed so your order is respected.)
- Each topic has a **Notes** card at the top. Tap **New handwritten note** and write with Apple Pencil: the pen draws, one finger scrolls (turn on **Finger** to draw with a finger). Notes are saved as compact vector strokes in `data/revise.json` and sync like everything else.
