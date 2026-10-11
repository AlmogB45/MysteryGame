# CONTENT PIPELINE

How to author content. All content is YAML under `content/`, validated by Zod schemas in `src/content/schemas.ts` (`npm run validate`).

## 1. Name tokens (never hardcode the family)

The protagonist, his wife and children are named by the player. Every string that mentions them uses tokens resolved at runtime by `render()` in `src/content/template.ts`.

| Token | Meaning | Example output |
|---|---|---|
| `{protagonist}` | his given name | Edmund |
| `{surname}` | family surname | Halloran |
| `{maiden}` | wife's maiden surname | Vey |
| `{spouse}` | wife's given name | Margit |
| `{child1}` `{child2}` `{child3}` | children, eldest first | Ada |
| `{eldest}` | alias of `{child1}` | |
| `{children}` | all children as a list | Ada, Tomas and Lise |
| `{children.count}` | number word | two |
| `{X.pos}` | possessive of any name token | Margit's / Agnes' |
| `{X.he}` `{X.him}` `{X.his}` `{X.He}` `{X.His}` | pronouns (children by sex; spouse she; protagonist he) | she / her / her |
| `{X.kin}` | son / daughter (children), wife / husband | daughter |
| `{X.age}` | age in 388 | 17 |
| `{X.born}` | birth year | 371 |
| `{X.upper}` | name in capitals (for carved/printed headers) | MARGIT |
| `{?cond}…{:}…{/}` | conditional; `cond` is `children>1`, `children==3`, `child2`, `flag:name`, `!flag:name` | |
| `{children\|one\|many}` | plural by child count | child / children |

Per-save world details are `{@…}` vars available everywhere (`src/sim/world/worldvars.ts`): `{@amberHint}`, `{@amberCode}`, `{@oskePanel}`, `{@oskeRow}`, `{@oskePanelWord}`, `{@oskeRowWord}`, `{@crimsonCode}`, `{@crimsonSpoken}`, `{@familyPanel}`. Never write the Amber/Crimson codes or the Wall panels literally.

Rules: unknown tokens fail validation. Every authored string is test-rendered with the longest and shortest names in the lists and with 1, 2 and 3 children (`tests/unit/template-coverage.test.ts`).

## 2. Content folders

| Folder | Contents |
|---|---|
| `content/names/` | name lists for the Family Portrait screen and the population |
| `content/districts/` | districts: prefix, postal range, dialect, economy, streets |
| `content/strings/` | UI string table (`en.yaml`) |
| `content/acts/` | per-act day scripts (`act1.yaml` …) — the StoryDirector reads these |
| `content/cases/` | authored story cases |
| `content/documents/` | document type definitions (forms, revisions, field layouts) |
| `content/rules/` | rule clauses and memos |
| `content/feed/` | authored Murmur posts + procedural grammars |
| `content/events/` | random daily events (`events.yaml`, `more_events.yaml`) |
| `content/characters/` | characters, portraits, dialogue lines |
| `content/maps/` | map editions (district polygons, roads, rail) |
| `content/archives/` | catalogue cards and fiche |
| `content/assertions/` | deduction chapters and assertions |
| `content/songs/` | Garden folk songs |
| `content/letters/` | the wife's letters (pre-Quieting), scripted mail, and ordinary post (`pool: true`, drawn on days without scripted mail) |
| `content/dialogue/personalities.yaml` | petitioner personalities: greetings, answers when questioned (by discrepancy kind), reactions, tip/bribe odds; `coinLines` |
| `content/world/` | posters, wireless lines, front pages (+ `stories`), `newsStories` filler, `surprises.yaml` (small random happenings) |
| `content/tutorials/` | the Clerk's Handbook pages; entries with `steps` also run as coach marks |
| `content/prologue/` | the prologue's dialogues (played in order by `src/scenes/Prologue.ts`) and the per-save child traits |
| `content/endings/` | reunion and epilogue variants |
| `content/story/` | the inner life and the living world: `thoughts`, `journal` + `journalNotes`, `memories` (+ their dialogues), `dreams`, `letterParts`, `arcs` (world events), `streetLines` (rhymes, talk, graffiti, neighbours, colleagues), `broadcasts`, and the arc posters |

Detailed schemas for each file are documented inline at the top of each YAML file and in `src/content/schemas.ts`.

## 3. Story cases since Playtest Round 2

An authored case whose answer is CONTESTED must say what a correct slip contains (`correction:` on the case):

```yaml
correction:
  field: d2-pen-form.recordedAs     # <paper id>.<field>; paper ids use dashes, never dots
  also: []                           # other entries that are equally wrong
  truth: KM 3318-2049                # the true value (null when no value fixes it)
  sources: [d2-pen-booklet, ledger:penhallow]   # case papers, ledger:<citizen>, note:<entity>, rule:<id>, calendar, face, notice
  text: The ledger number's digits are swapped.
```

The validator checks that `field` and every source name a paper in the case (or one of the special sources). `npm run audit:progression` writes `docs/PROGRESSION.md` and fails a test if any required correction has fewer than two independent routes to its proof.

Document types added for multi-step chains: `undertaker_slip`, `marriage_notice`, `pension_slip`, `ferry_log`, and the office field on `provision_card`. Margin thoughts for a story case live in `content/story/thoughts.yaml` (`when: case`, `case: <id>`); story papers can be in a known hand (`hand:`), which the notebook offers as a thread end.
