# henhen

Claude Code skills. Open this repo in Claude Code and the skills under `.claude/skills/` load automatically.

## The stop-slop set

`/stop-slop` is the entry point for everything that should not read or look AI-generated.

| Skill | Source | Covers |
|---|---|---|
| `/stop-slop` | [hardikpandya/stop-slop](https://github.com/hardikpandya/stop-slop) | Prose: filler phrases, formulaic structures, rhythm, a 50-point score |
| `/hallmark` | [Nutlope/hallmark](https://github.com/Nutlope/hallmark) | Websites, pages, components and app screens: 50 themes, a browser linter, `redesign` and `audit` verbs |

Call `/stop-slop` and it routes design work to Hallmark. Call `/hallmark` directly for a page build:

```
/hallmark a landing page for <product>
/hallmark audit ./index.html
/hallmark redesign ./src/app
```

Notes:

- Hallmark's scripts need Node 18 or later. Its browser checks (`sloplint --render`, screenshots) also need Chrome and `npm i -g puppeteer-core`; without them the static checks still run.
- The "stop-slop set" section at the end of `.claude/skills/stop-slop/SKILL.md` is a local addition. `npx skills update` replaces the file with upstream, so re-add that section after updating.
- `skills-lock.json` pins both skills to the upstream commits they came from. To reinstall: `npx skills add nutlope/hallmark --agent claude-code --copy -y` and `npx skills add hardikpandya/stop-slop --agent claude-code --copy -y`.

## Monid

[Monid](https://monid.ai) puts hundreds of paid data and AI endpoints (scraping, search, social media, enrichment, generation) behind one key and one wallet, charged per call. `/monid` is the skill that ships with its CLI (`monid skill get`), version 0.2.0.

Setup on a new machine:

```bash
npm install -g @monid-ai/cli@latest
monid setup --client claude-code
monid keys add -k <key> -l main   # key from https://app.monid.ai/access/api-keys
```

In a Claude Code cloud session, save the key as a network secret for `api.monid.ai`, then give the CLI a placeholder (`monid keys add -k monid_live_proxyinjected -l proxy`); the proxy swaps in the real key. The CLI uses Node's built-in fetch, which ignores the proxy unless you run it with `NODE_USE_ENV_PROXY=1`. Runs cost money from the Monid wallet.
