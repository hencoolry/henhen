# henhen

Claude Code skills for AI video editing and frontend design. Open this repo in Claude Code and the skills under `.claude/skills/` load automatically.

| Tool | Role | Skills |
|---|---|---|
| Remotion | video compositions in React | `/remotion-best-practices`, `/remotion-create`, `/remotion-markup`, `/remotion-render`, `/remotion-studio`, `/remotion-captions`, `/remotion-multimedia`, `/remotion-interactivity`, `/remotion-maps`, `/remotion-saas`, `/remotion-docs`, `/remotion-upgrade`, `/remotion-license` |
| HyperFrames | graphics: HTML rendered to video | `/hyperframes`, `/hyperframes-cli`, `/hyperframes-registry`, `/media-use` |
| FFmpeg | cuts & exports | `/ffmpeg` |
| Whisper | subtitles | `/whisper` |
| yt-dlp | downloads references | `/yt-dlp` |

## Design skills

| Tool | Role | Skills |
|---|---|---|
| Stageshow (`benjitaylor/skills`) | UI animations and bento demos | `/stageshow` |
| Dimensional Drawing (`enesozturk/dimensional-drawing`) | spec sheets of your components | `/dimensional-drawing`, `/dimensional-drawing-motion` |
| Oil UI (`oil-oil/oil-ui`) | explore design directions | `/oil-ui` |
| Emil Kowalski (`emilkowalski/skills`) | motion and UI details | `/animate`, `/choreograph`, `/gestures`, `/emil-design-eng`, `/review-animations`, `/improve-animations`, `/apple-design`, `/break-ui` and 11 more |
| Taste Skill (`Leonxlnx/taste-skill`) | art direction and real-browser checks | `/design-taste-frontend` |
| Impeccable (`pbakaus/impeccable`) | polish, kills AI slop | `/impeccable` |
| Design.how (`arla6ka/design.how`) | design systems for agents | `/design-system-boss`, `/build-design-system`, `/migrate-design-system`, `/token-mapping`, `/component-docs`, `/ui-review` |

Notes:

- `oil-ui` checks ui.oiloil.org for updates when it loads. Set `OIL_NO_UPDATE_CHECK=1` to turn that off.
- Design.how also offers visual effects and ready-made design systems that install one at a time, for example `npx skills add https://design.how/vault/warp-type`.

### Awwwards MCP

References from award-winning sites come from an MCP server, not a skill. It is already registered in `.mcp.json`, so it travels with the repo. Claude Code asks you to approve it the first time you open the project.

It offers site search, design briefs, live-site capture, motion and scroll analysis, design-token export and more. To re-add it by hand:

```bash
claude mcp add --scope project awwwards -- npx -y awwwards-mcp
```

## Physics

| Tool | Role | Skills |
|---|---|---|
| [ammo.js](https://github.com/kripken/ammo.js) | 3D physics for web apps and games: rigid bodies, collisions, raycasts, joints, cloth and rope, terrain, vehicles, character controllers | `/ammo-js` |

ammo.js ships no skill of its own, so `/ammo-js` is written and maintained in this repo. It bundles the official prebuilt builds in `.claude/skills/ammo-js/vendor/` because the npm package is years out of date, and every API it uses is checked against the library. Run `node .claude/skills/ammo-js/scripts/smoke-test.cjs` to confirm a build works.

## Craft Anything

[Craft Anything](https://github.com/storytold/craft-anything) studies a website, app or game with real inspection tools, then has a coding agent build your own version and checks it against the original. It is registered in `.mcp.json` as the `craft-anything` server, and its skill is `/craft-anything`.

- **Needs the CLI on your PATH.** `./scripts/setup-tools.sh` downloads it on Linux and checks its checksum. On macOS, install the app from the releases page, which includes the CLI.
- **Clean room by default.** It only uses what a visitor can see: screenshots, visible text, layout. Deep mode reads code and page source, for private use, and is turned on in its Settings or with `--deep`.
- **30 tools load at first.** Its other toolsets, 320 tools in all, are turned on as needed.
- **Check an install** with `craft-anything-cli doctor`.

## Setup

```bash
./scripts/setup-tools.sh
```

Installs ffmpeg, yt-dlp, faster-whisper and craft-anything-cli if missing. Remotion and HyperFrames install themselves per project through `npx` when their skills run.

## Keeping the vendored skills current

Skills from other repositories are copied in and pinned in `skills-lock.json`.

```bash
npx skills update            # refresh every vendored skill package
npx skills add heygen-com/hyperframes --skill slideshow   # add an optional HyperFrames skill
```

The `ffmpeg`, `whisper` and `yt-dlp` skills are maintained in this repo: neither project publishes an official agent skill, and the community ones are OpenClaw-specific wrappers. The Whisper skill ships a runnable transcriber at `.claude/skills/whisper/scripts/transcribe.py`.

## Typical flow

1. `/yt-dlp` pulls a reference clip into `refs/`.
2. `/whisper` transcribes it to SRT and word-level JSON.
3. `/remotion-create` or `/hyperframes` builds the composition, with captions from step 2.
4. `/ffmpeg` cuts, reframes to 9:16 and exports the deliverable.
