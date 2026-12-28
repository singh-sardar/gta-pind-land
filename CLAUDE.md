# Gta Pind Land

## Design constraint

The goal is to live a peaceful life: explore the pind and Punjab, do kheti bari, complete missions. Every new feature must serve this.

- No weapons, killing or violence as a goal. The akhara bout stays a friendly sport.
- Vehicles can be borrowed or taken without permission, with light consequences: complaints and reputation, never violence.
- Respect for the Sikh faith: the dastar never touches the ground, sewa is never paid, Guru Granth Sahib is not depicted.
- No faces of real people, no brand logos.
- Music only from the phone, vehicles and the wedding. Nature sounds come first.
- Game languages: English and Punjabi. Markdown files are in English.

## Workflow

- After every finished goal or feature: run short tests of that feature only, then push to `main`. Full checks (`npm test`, starting the game) come before a release.
- Work in macro sessions: development always goes to subagents in parallel sessions; the main session only plans, assigns, merges, tests and pushes. Each subagent owns its own files, and only the main session uses git.
- `main` only holds playable versions: the game must start before every push.
- Before starting work: put it under "In progress" in `ROADMAP.md` and push. When finished: move it to "Done" and push.
- Use the scripts, not manual steps: `npm run ship -- "message"` (tests, build, commit, push) and `npm run release` (changelog, tag, push).
- With every feature, add a line under `## Unreleased` in `CHANGELOG.md`; the release script turns it into the release notes.
