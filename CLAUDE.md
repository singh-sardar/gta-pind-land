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

- `main` only holds playable versions: run `npm test` and start the game before every push.
- Before starting work: put it under "In progress" in `ROADMAP.md` and push. When finished: move it to "Done" and push.
- Release: `npm version minor`, then `git push --follow-tags`.
