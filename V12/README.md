# Revise

Standalone revision tracker. Tap a box = revised now. Press and hold (or tap the arrow) = open the topic page.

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
- Every 20 recorded attempts in a topic count as one revision for the heatmap.
- Pictures and pad drawings are compressed and saved in `data/revise.json`, so keep an eye on the file size if you add many.
