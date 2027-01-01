# Gta Pind Land · ਪਿੰਡ

A 3D game in third or first person: the life of a Sikh farmer, a Bhangal, in a pind of Doaba, Punjab. Languages: English and Punjabi.

**The goal is to live a peaceful life:** explore the pind and Punjab, do kheti bari, complete missions. No weapons.

![Ripe wheat at sunset](docs/img/raccolto.jpg)

| | |
|---|---|
| ![Tractor in the wheat](docs/img/trattore.jpg) Kheti by tractor | ![The sath under the bohar](docs/img/sath.jpg) The sath under the bohar |
| ![The bridge over the nehr](docs/img/nehr.jpg) The nehr bridge | ![The village pond](docs/img/chhappar.jpg) The chhappar |
| ![A peacock fans its tail in the fog](docs/img/pavone.jpg) A peacock in the winter fog | ![The gurdwara](docs/img/gurdwara.jpg) Gurdwara Sahib |
| ![The akhara](docs/img/akhara.jpg) The akhara | ![The old khuh](docs/img/khuh.jpg) The old khuh |
| ![A combine harvester cutting ripe wheat](docs/img/combine.jpg) The combine at harvest | ![A jeep parked at the highway dhaba](docs/img/jeep.jpg) A jeep at the dhaba |
| ![A car in a village lane](docs/img/car.jpg) Cars and neighbours in the lanes | ![The sarovar beside the gurdwara](docs/img/sarovar.jpg) The gurdwara sarovar |
| ![Sangat sitting in pangat in the langar hall](docs/img/langar.jpg) Pangat in the langar | ![A phari-soti gatka lesson with a Nihang Singh](docs/img/gatka.jpg) A phari-soti gatka lesson |
| ![Horses in the stable of the Nihang chhauni](docs/img/chhauni.jpg) Horses at the Nihang chhauni | ![Lit windows and street lamps at night](docs/img/night.jpg) The pind at night |

What is there and what is coming: [ROADMAP.md](ROADMAP.md). What changed in each version: [CHANGELOG.md](CHANGELOG.md).

## Play

Download the latest version from [Releases](https://github.com/singh-sardar/gta-pind-land/releases/latest).

| Computer | File |
|---|---|
| Mac with Apple Silicon (M1 or later) | `GtaPindLand-…-mac-arm64.dmg` |
| Mac with Intel | `GtaPindLand-…-mac-x64.dmg` |
| Windows 10 and 11 | `GtaPindLand-…-win-x64.exe` |

The app is not signed with a paid certificate, so the system warns you the first time:

- **Mac:** open the `.dmg` and drag Gta Pind Land to Applications. Open it once, close the warning, then go to System Settings → Privacy & Security → **Open Anyway**.
- **Windows:** run the `.exe`. If SmartScreen appears: More info → **Run anyway**.

Choose a man or a woman in the main menu. Change clothes at the steel almirah next to the mirror at home.

If the game stutters: Settings → Graphics → Smooth.

### Controls

| Key | Action | Key | Action |
|---|---|---|---|
| WASD | walk, drive | Mouse | look around |
| Shift | run | C | walk slowly |
| E | talk, use, climb on; hold in the field to work | F | pick up, put down; on the tractor, raise or lower the implement |
| Click | strike, throw | Q | block |
| X | squat | Space | jump, climb up, vault a low wall; brake, and drift while steering |
| V | first or third person | G | hitch the implement; on foot, soti and talwar once learned |
| P | phone | M | map and navigator |
| N | vehicle music | J | places discovered |
| H | horn | Esc | pause and settings |
| T | change the weather | Backspace | stop what you are doing |
| K | music on or off | L | next song |
| B or middle button | hold to look behind | Y | torch, at night |

## Development version

You need [Node.js](https://nodejs.org) 22.12 or later.

```bash
git clone https://github.com/singh-sardar/gta-pind-land.git
cd gta-pind-land
npm install
npm run dev
```

Then open http://localhost:5180.

| Command | What it does |
|---|---|
| `npm test` | checks the field, the harvest and collisions |
| `npm run desktop` | tries the desktop app |
| `npm run app` | builds the installer for your system in `release/` |

### Publish a release

```bash
npm run ship -- "What changed"   # tests, build, commit, push
npm run release                    # changelog, tag, push
```

First write the changes under `## Unreleased` in `CHANGELOG.md`. The tag starts GitHub Actions, which builds the Mac and Windows installers and publishes the release.

### Folders

| Where | What |
|---|---|
| `src/main.js` | game loop, camera, movement, interactions |
| `src/quests.js`, `farm.js`, `estate.js`, `wedding.js` | missions, field, house and land, wedding |
| `src/layout.js`, `ground.js`, `vegetation.js`, `village.js`, `weather.js` | pind layout, terrain, plants, buildings, weather |
| `src/physics.js`, `things.js` | collisions, breakable objects, damage |
| `src/actors.js`, `people.js`, `herd.js`, `spar.js` | characters, villagers, animals, akhara |
| `src/tractor.js`, `bike.js`, `explore.js` | tractor, motorcycle, places |
| `src/post.js`, `settings.js`, `ui.js`, `i18n.js`, `audio.js` | graphics, settings, interface, languages, sound |
| `desktop/` | app window for Mac and Windows |
| `tools/blender/` | Blender scripts that build the models in `public/models` |
| `docs/` | research on Punjab and rules for the models |

## Your own path recordings (dev version only)

The gurdwara loudspeakers play Japji Sahib at dawn. To use recordings you own or have the right to use, put them in `public/audio/local/` as `japji`, `rehras` or `sohila` (`.mp3`, `.ogg` or `.m4a`). Git ignores that folder. Rehras Sahib and Kirtan Sohila stay silent until a file is there. Do not share a build made with that folder unless you hold the rights.

## Credits

- Textures and skies: [Poly Haven](https://polyhaven.com), CC0.
- Bodies: MakeHuman and MPFB, CC0.
- Japji Sahib recitation: [JapjiSahib.ogg](https://commons.wikimedia.org/wiki/File:JapjiSahib.ogg) by Hari Singh, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/), unmodified file, filtered live in the game.
- Animations: Quaternius Universal Animation Library 1 and 2, CC0.
- The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217. Details in [LICENSES.txt](assets-src/anims/LICENSES.txt).
- Vehicle models: Kenney Car Kit and a motorcycle by AliceCassie, CC0. Details in [CREDITS.md](CREDITS.md).
- Engine: [three.js](https://threejs.org), MIT.
