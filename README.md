# Language God Mode

Speak a world into existence.

A standalone WebXR sandbox for language learning. Search free 3D models, pick one
from a thumbnail grid, and place it anywhere on the surfaces of a low-poly world.
Every object gets an English name and a label in the language you are learning —
word, romanization, example sentence, translation, and speech. Resize, rotate,
and move the object freely. Save the world and reload it later.

The code is the engine. A world is just `palaces/<name>.json`, so new content is
data, not a new app.

> This is a new, independent project. It recycles ideas from the earlier VR
> experiments in this workspace but shares no code, state, or git history with
> them.

## Play on GitHub Pages / Quest

**<https://evannelson64-cell.github.io/language-god-mode/>**

The `docs/` folder is a static build: Sketchfab is the main search provider
and is called directly from the browser (search needs no token), palaces save
to `localStorage`, and the bundled Poly Haven index is the fallback if
Sketchfab is unreachable. Without an API backend, speech uses the browser's
built-in recognizer when available. That gives Quest the HTTPS secure context
WebXR requires — open the page in Quest Browser and press **Enter VR**.

To download and place Sketchfab models, create a Sketchfab API token at
<https://sketchfab.com/settings/password>, open the app's **Sources & setup**
menu, and paste it into **Connect Sketchfab for this tab**. The tab-only token
stays in page memory, is sent only to Sketchfab, and is cleared on page
reload — reconnect it after reloading to restore saved Sketchfab objects
(they show as stand-ins until then). Sketchfab results are downloadable
CC0/CC-BY/CC-BY-SA models; a token with download access is required to fetch
them. Never put the token in the Pages URL or commit it to source.

The Node API backend is now optional on Pages: deploy it only for cloud voice
transcription, then open Pages with `?api=https://your-api-host`. For Render,
create a Blueprint from this repository; it reads `render.yaml`. Enter your
Groq key as the `ASR_API_KEY` secret in Render, and optionally
`SKETCHFAB_TOKEN` for persistent server-side downloads. The blueprint
restricts browser CORS to the Pages origin and limits transcription requests.
CORS is not authentication, so the endpoint remains publicly callable; monitor
provider usage and quota. Render's free service may sleep when idle, and its
filesystem isn't durable, so saved palaces on the remote API may not survive
restarts.

Open **Sources & setup** and choose **Check connection** to verify the API
health endpoint. The Sketchfab tab-token form also checks that the token can
search before reporting a successful connection.

Rebuild after changing `public/`:

```bash
npm run build:pages   # regenerates docs/
git add docs && git commit -m "Rebuild Pages" && git push
```

GitHub Pages serves `main` → `/docs`. Without an API URL, the Pages client
searches and downloads Sketchfab directly and falls back to Poly Haven.
With the optional API URL, it uses the Node server for transcription and
enabled providers instead.

## Quick start


```bash
cd language-god-mode
npm install          # already done if node_modules/ exists
npm start            # http://localhost:8090
```

Open <http://localhost:8090> and:

1. Pick a world from the strip at the top: **Kitchen**, **Bedroom**,
   **Bathroom**, **Mansion**, or **Zoo**.
2. Type `apple` and press Enter.
3. Pick a thumbnail. A translucent ghost of the model follows your pointer.
4. Move over a surface — counter, island, bed, floor, picnic table — and click to
   place it. The object gets English + Hindi labels (`Food Apple 01` / `सेब`).
5. Select it to open the transform bar: **Move**, **Rotate**, **Scale**, or
   **Delete**. Scale and turn nudges are one click away.
6. Press **Save**. The palace lives in `palaces/demo.json` with its room and the
   exact transform of every object.
7. Reload — the world rebuilds from the JSON.

For a headset on the same network, open the LAN URL printed at startup:

```text
headset: http://10.0.0.x:8090
```

VR needs a secure context. `localhost` works; a plain LAN IP usually does not,
so use a tunnel such as `cloudflared` or `ngrok` if the **Enter VR** button does
not appear.

## The loop

| Step | What happens |
| --- | --- |
| **Room** | Five procedural low-poly worlds load instantly from primitives. Floors, counters, beds, rugs, tables, and other marked meshes are placement surfaces. |
| **Search** | `/api/search` asks every enabled provider in parallel and interleaves the results. |
| **Pick** | `/api/asset` downloads the model into `assets/cache/` (once) and returns a same-origin URL. The renderer never contacts the internet. |
| **Place** | A ghost model follows the pointer. Click (or pull the VR trigger) on any surface to place it; Esc cancels. |
| **Label** | Each object gets a bilingual billboard. A starter dictionary provides Hindi; an optional cloud LLM fills in nouns it does not know. |
| **Transform** | Select an object, then move, rotate, or scale it. Items stay where you put them in 3D, on furniture or on the floor. |
| **Save** | The palace JSON stores the room, asset URL, license, English name, vocabulary, and transform. |

## Controls

**Desktop**

| Input | Action |
| --- | --- |
| Click a result card | Load a ghost model |
| Move pointer, then click | Place the ghost on a surface |
| Click an object | Select it |
| `1` / `2` / `3` | Move / Rotate / Scale gizmo |
| `Alt` + wheel | Scale the selection |
| `Delete` / `Backspace` | Delete the selection |
| `Esc` | Cancel placement, close results, or deselect |
| `[` / `]` | Previous / next room |
| `U` / `S` / `R` | Undo / save / recentre |
| Hold `Space` | Talk |

**Quest / WebXR**

| Input | Action |
| --- | --- |
| Point + trigger on a surface | Place the ghost |
| Trigger on an object | Select it |
| Trigger on a label | Hear the word |
| Left stick | Walk around the room |
| Hold `Y` | Rise |
| Hold `X` | Lower |
| Right stick in Move mode | Move the selected object across the floor |
| Right `A` / `B` in Move mode | Lower / raise the selected object |
| Right stick in Rotate mode | Turn left/right and tilt forward/back |
| Right stick up/down in Scale mode | Shrink/grow the selected object |
| Grip squeeze on an object | Grab and carry it |
| Grip squeeze with both hands | Move hands apart/together to scale; their midpoint moves the object |
| Trigger on the voice button or empty space | Hold to talk; release to transcribe and search |
| `Recentre` | Reset the room to its starting position |

One small push-to-talk button appears when VR starts; the text input and search
keyboard are not shown in the headset. Hold the trigger while pointing at that
button or empty space, then release to search. The mic stays available below
search results; starting a new utterance clears the previous result cards, and
the newest phrase replaces the old query. Select an object to reveal the
in-world Move / Rotate / Scale toolbar. A configured HTTPS API enables cloud
speech-to-text on Quest; without it, browser-native recognition works only where
the browser provides `SpeechRecognition`.

## Voice

Hold the mic button (or Space; in Quest, aim at the in-world mic button and
hold the trigger) and speak:

- `apple` → opens the picker with results, so you choose.
- `put an apple on the counter` → searches, resolves the best free model, and
  places it directly.
- `go to the zoo`, `open the kitchen` → switch worlds.
- `make it bigger`, `make it smaller`, `turn left`, `rotate it` → transform the
  current selection.
- `delete it`, `undo`, `save`, `clear`, `recenter` → structural commands.

Speech-to-text is cloud-first and optional:

| Setup | Behavior |
| --- | --- |
| `ASR_API_KEY` + `ASR_BASE_URL` (Groq, OpenAI, …) | Fast cloud transcription. Groq's `whisper-large-v3-turbo` is a good default. |
| No key, Chrome / Edge | The browser's built-in speech engine. |
| No key, Quest Browser | If `SpeechRecognition` is unavailable, configure the HTTPS API backend. |
| `ASR_ALLOW_LOCAL=1` | Local Whisper CLI as a fallback. Off by default because it is slow on most machines. |

The intent parser is also cloud-optional. Without an LLM key, a rule parser
handles the commands above and a starter Hindi dictionary supplies vocabulary.
With `LLM_BASE_URL` + `LLM_API_KEY`, multi-object commands and unknown nouns get
richer labels. The search-and-place UI never needs the LLM.

Copy `.env.example` to `.env` and fill in only what you want.

## Sources and licenses

| Source | License | Key | Notes |
| --- | --- | --- | --- |
| **Poly Haven** | CC0 | none | ~350 models with a public API. Great for props, food, furniture. Models are capped at 90k triangles in the index. |
| **Sketchfab** | CC0 / CC-BY / CC-BY-SA | token to download | Huge catalog. Search is keyless and filtered to downloadable, permissive-license models. Create a free API token in Sketchfab settings to fetch them. Some models still refuse download; the UI reports it. |
| **My library** | your files | none | Drop `.glb`/`.gltf` into `assets/library/`. Optional same-name `.png` thumbnail. |
| **TurboSquid** | varies | — | No public API, and many "free" items forbid redistribution. Not wired in on purpose; download manually, check the license, and put the file in `assets/library/`. |

Every card shows its license and links to the original page. On the Node server,
asset files are cached under `assets/cache/` (gitignored) and thumbnails can be
proxied through `/api/thumb`; the static Pages build loads CC0 thumbnails and
models directly from Poly Haven over HTTPS.

## Palace format

```json
{
  "version": 2,
  "id": "demo",
  "name": "Hindi Starter Palace",
  "language": "hi",
  "room": "kitchen",
  "objects": [
    {
      "query": "Food Apple 01",
      "room": "kitchen",
      "asset": {
        "url": "/assets/cache/polyhaven/food_apple_01/food_apple_01_1k.gltf",
        "name": "Food Apple 01",
        "license": "CC0",
        "author": "Oliver Harries",
        "provider": "polyhaven",
        "providerLabel": "Poly Haven",
        "kind": "food",
        "key": "polyhaven:food_apple_01",
        "page": "https://polyhaven.com/a/food_apple_01"
      },
      "vocab": {
        "word": "सेब",
        "roman": "seb",
        "sentence": "मुझे एक सेब चाहिए।",
        "gloss": "I want an apple."
      },
      "transform": {
        "position": [0, 0.925, 0.1],
        "rotation": [0, 0.785, 0],
        "scale": 1.21
      }
    }
  ]
}
```

Each object stores its room, so one palace can hold objects across several
worlds. Use `?palace=my-world` to open another palace file and `?lang=es` to
switch the target language once a dictionary for it exists.

## Languages

Hindi ships with a starter dictionary and Devanagari labels. To add a language:

1. Add an entry to `LANGUAGES` in `server/vocab.js` (name, script, greeting).
2. Add a dictionary, or rely on the cloud LLM.
3. Add the TTS locale to `TTS_LANG` in `public/src/main.js`.

The engine, palace format, assets, rooms, and labels are language-agnostic. The
English name is always shown above the target-language word.

## Architecture

```text
server/
  index.js              HTTP, static files, JSON APIs, thumbnail proxy, palace persistence
  asr.js                cloud ASR -> browser fallback -> local Whisper (opt-in)
  intent.js             rule parser + optional cloud LLM + vocabulary
  vocab.js              language registry and starter dictionary
  providers/
    polyhaven.js        CC0 catalog, download, cache
    sketchfab.js        free-license search + GLB download
    library.js          files dropped into assets/library/
    index.js            federated search, round-robin results, asset resolution
public/
  src/rooms.js          five procedural low-poly worlds and their placement surfaces
  src/world.js          Three.js scene, free surface placement, transforms, bilingual labels, WebXR
  src/ui.js             search grid, room tabs, transform bar, bilingual info card, settings
  src/voice.js          mic capture, browser/cloud ASR, TTS
  src/api.js            server API client with automatic static fallback
  src/backend-static.js browser-only search, asset rewriting, localStorage palaces
  src/shared/           Hindi vocabulary, rule parser, and search scoring used by both builds
  src/main.js           app flow: room -> search -> pick -> place -> transform -> save
  vendor/               pinned Three.js + addons (no runtime CDN)
palaces/                the content: one JSON file per world
assets/cache/           downloaded models and proxied thumbnails (gitignored)
assets/library/         your drop-in models
```

### HTTP API

| Endpoint | Purpose |
| --- | --- |
| `GET /api/config` | languages, provider status, ASR/LLM mode |
| `GET /api/search?q=apple` | federated search |
| `GET /api/asset?key=polyhaven:food_apple_01&q=apple&language=hi` | download + cache + vocab |
| `GET /api/label?q=lamp&language=hi` | vocabulary only |
| `GET /api/thumb?url=...` | allowlisted, cached thumbnail proxy |
| `POST /api/command` | spoken sentence → validated ops |
| `POST /api/asr` | audio clip → text (501 when no cloud/local ASR) |
| `GET/POST /api/palace/<id>` | load/save palace JSON |

## Quest notes

- The 3D scene, controller rays, trigger placement, squeeze grabbing, and
  thumbstick controls work in the Quest Browser.
- **Left stick walks** the player around the palace; **right stick** controls the
  selected Move / Rotate / Scale tool. In Move mode, right A/B adjusts height.
- Squeeze either controller's grip to move the selected object; squeeze both
  grips and move your hands apart/together to scale it.
- Only a single push-to-talk button appears in VR. Hold the trigger while
  speaking and release to search; no in-world keyboard/search panel is shown.
- The room aligns itself to your headset pose when the session starts. Use
  **Recentre** (or say `recenter`) if the runtime reported an identity pose
  before tracking settled.
- Quest 2 budget: models are capped at 90k triangles in search, textures are 1k
  for Poly Haven, and the renderer avoids shadows.

## Tests

```bash
npm test
```

Covers catalog scoring/aliases/triangle caps and the rule-based intent parser,
including room switching, scale, rotate, and delete operations. Browser checks
were run against `http://localhost:8090` (room switch → search → pick → place on
a counter → scale/rotate → save → reload → delete).

## Roadmap

- Multi-select and duplicate objects.
- Drag-to-move directly in VR without squeezing.
- Embedding-based semantic search (“something to eat” → apple) over the cached
  catalog.
- Spaced-repetition walk mode: hide labels, recall in each room, reveal and speak.
- Import/export a palace as a shareable bundle.
- More sources with real APIs (Smithsonian Open Access, NASA 3D, Wikimedia) and
  a local ingestion script.

## Notes

- The server binds `0.0.0.0` for headset access and sets permissive CORS for the
  same LAN. It is a local development tool, not an internet-facing service.
- Cloud keys stay on the server; the browser never sees them.
- No local model is required. The only local fallback is Whisper, and it is
  disabled unless you opt in.
