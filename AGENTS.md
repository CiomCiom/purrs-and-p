<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- Feeding rules (phases, timings, drop zone) live as pure functions in `src/lib/feeding.ts`, tested in `src/test/feeding.test.ts`; components only call them. Why: the timing rules must be checkable without a browser.
- Phases are derived from timestamps (`phaseAt`), never from counters or chained timers. Why: hidden tabs, rotation and repeat clicks must not stretch or restart the purr.
- No runtime assets from outside the bundle: art is inline SVG, sound is synthesised in `src/lib/purr-audio.ts`, fonts are system stacks. Why: the game must run with no server or external dependency.
- Scene styling is plain CSS under the "Quiet Kitchen" section of `src/styles.css`, with poses switched by `data-*` attributes on `.qk-root` and colours from tokens. Why: reduced-motion and pose changes stay in one place.
- Unlock Web Audio with a silent source during completed user gestures and keep the idle context running silently; stop voices, not the context. Why: mobile touch activation and asynchronous suspend/resume races must not block delayed purring.
- Any finished gesture (tap, release, key) asks the purr player to unlock, a purr the browser blocked starts late for its remaining time unless it was stopped, and the audio session is set to "playback". Why: iPhone does not always treat the end of a drag as permission for sound, and its silent switch mutes Web Audio otherwise.
- Keep clear purr energy above 500 Hz and a limiter before the output. Why: phone speakers reproduce almost nothing lower, so a bass-only purr is inaudible there.
- On iPhone/iPad the purr plays first as a pre-rendered WAV through one media element unlocked by a silent clip during a gesture; elsewhere that element is only the fallback when Web Audio is not running. Why: in-app browsers (LinkedIn) and the silent switch can keep Web Audio quiet while media elements still play.
