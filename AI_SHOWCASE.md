# AI_SHOWCASE.md — Best AI-Powered Workflow Story (draft)

**Bonus prize entry.** The official rules require a **direct public URL** to a case study, blog post, social post, short video, or a file in the public repo (they give `AI_SHOWCASE.md` as an example).

**Recommended:** once https://github.com/FernandoLizana/killsect is public, add this file at the repo root (GitHub web “Add file” is enough) and paste this URL on the Devpost form:

`https://github.com/FernandoLizana/killsect/blob/master/AI_SHOWCASE.md`

Do not submit this kit path; judges cannot see `/workspace`. A Dev.to, Medium, LinkedIn, or X post with the same text also counts.

---

# How JetBrains AI tools built a booth-ready game in one pass

Killsect is my solo submission to Category 3 (Event Mini Game) of the Cloud9 x JetBrains: Sky's The Limit Hackathon 2026. It is a pocket-sized insect artillery brawl that runs in any browser, installs as a PWA, and is meant for a stand: short matches, obvious controls, and a full loop from the menu to a score screen.

I did not treat AI as autocomplete. I treated **WebStorm**, **JetBrains Air**, and **Junie** as the workshop.

**WebStorm** was the IDE for every TypeScript, Phaser 3, and Vite change, plus the Vercel Functions that power online rooms and the leaderboard.

**JetBrains Air** lived in that same IDE. It was the place to ask “what does this lockstep path actually do?” or to review a refactor without leaving the file.

**Junie** did the heavy building. I wrote a long sequence of scoped prompts — determinism and room codes, the lockstep protocol, weapons and status, sixteen biome themes, weather, accessibility, PWA install, match modes, training range, and polish — and Junie implemented them in the repo. After each prompt I reviewed the running build: lint, typecheck, and actually playing the loop. When free-for-all forfeits or deathmatch respawn turns went wrong, the next prompt fixed that path instead of papering over it.

That workflow is why a solo entry can show:

- a complete start → play → score → rematch/menu loop,
- deterministic online play with 6-character private codes,
- keyboard, gamepad, and touch with remappable bindings,
- and a game that stays responsive because scenes and heavy biome assets are code-split.

The lesson I would pass on: AI agents are at their best on a booth game when the prompt is a single, testable slice and a human still plays the result. The demo is https://killsect.vercel.app — open it, finish a match, and you are looking at that workflow, not a slide deck about it.
