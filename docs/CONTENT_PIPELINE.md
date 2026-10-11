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
| `content/events/` | random daily events |
| `content/characters/` | characters, portraits, dialogue lines |
| `content/maps/` | map editions (district polygons, roads, rail) |
| `content/archives/` | catalogue cards and fiche |
| `content/assertions/` | deduction chapters and assertions |
| `content/songs/` | Garden folk songs |
| `content/letters/` | the wife's letters (pre-Quieting) and later mail |
| `content/endings/` | reunion and epilogue variants |

Detailed schemas for each file are documented inline at the top of each YAML file and in `src/content/schemas.ts`.
