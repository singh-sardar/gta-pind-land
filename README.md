# Gta Pind Land · ਪਿੰਡ

Gioco 3D in terza o prima persona: la vita di un contadino Sikh, un Bhangal, in un pind del Doaba, in Punjab. Lingue: inglese e punjabi.

**L'obiettivo è vivere una vita pacifica:** esplorare il pind e il Punjab, fare kheti bari, completare missioni. Niente armi, niente crimini.

![Il grano maturo al tramonto](docs/img/raccolto.jpg)

| | |
|---|---|
| ![Trattore nel grano](docs/img/trattore.jpg) Kheti col trattore | ![La sath sotto il bohar](docs/img/sath.jpg) La sath sotto il bohar |
| ![Il ponte sul nehr](docs/img/nehr.jpg) Il ponte sul nehr | ![Lo stagno del villaggio](docs/img/chhappar.jpg) Il chhappar |
| ![Un pavone fa la ruota nella nebbia](docs/img/pavone.jpg) Un pavone nella nebbia di Poh | ![Il gurdwara](docs/img/gurdwara.jpg) Il gurdwara sahib |
| ![L'akhara](docs/img/akhara.jpg) L'akhara | ![Il vecchio khuh](docs/img/khuh.jpg) Il vecchio khuh |

Cosa c'è e cosa arriva: [ROADMAP.md](ROADMAP.md).

## Giocare

Scarica l'ultima versione dalla pagina [Releases](https://github.com/singh-sardar/gta-pind-land/releases/latest).

| Computer | File |
|---|---|
| Mac Apple Silicon (M1 e successivi) | `GtaPindLand-…-mac-arm64.dmg` |
| Mac Intel | `GtaPindLand-…-mac-x64.dmg` |
| Windows 10 e 11 | `GtaPindLand-…-win-x64.exe` |

L'app non è firmata con un certificato a pagamento, quindi al primo avvio il sistema avvisa:

- **Mac:** apri il `.dmg` e trascina Gta Pind Land in Applicazioni. Aprilo una volta, chiudi l'avviso, poi vai in Impostazioni di Sistema → Privacy e sicurezza → **Apri comunque**.
- **Windows:** avvia l'`.exe`. Se compare SmartScreen: Ulteriori informazioni → **Esegui comunque**.

Se il gioco scatta: Settings → Graphics → Smooth.

### Comandi

| Tasto | Azione | Tasto | Azione |
|---|---|---|---|
| WASD | cammina, guida | Mouse | guarda |
| Shift | corri | C | passo lento |
| E | parla, usa, sali; tieni premuto nel campo per lavorare | F | raccogli, posa; sul trattore alza e abbassa l'attrezzo |
| Clic | colpisci, lancia | Q | para |
| X | accovacciati | Spazio | salta, frena |
| V | prima o terza persona | G | aggancia l'attrezzo |
| P | telefono | M | musica sul mezzo |
| H | clacson | J | luoghi scoperti |
| T | cambia meteo | Esc | pausa e impostazioni |

## Versione di sviluppo

Serve [Node.js](https://nodejs.org) 22.12 o successivo.

```bash
git clone https://github.com/singh-sardar/gta-pind-land.git
cd gta-pind-land
npm install
npm run dev
```

Poi apri http://localhost:5180.

| Comando | Cosa fa |
|---|---|
| `npm test` | controlla campo, raccolto e collisioni |
| `npm run desktop` | prova l'app desktop |
| `npm run app` | crea l'installer per il tuo sistema in `release/` |

### Pubblicare una release

```bash
npm version minor
git push --follow-tags
```

Il tag avvia GitHub Actions, che crea gli installer per Mac e Windows e pubblica la release.

### Cartelle

| Dove | Cosa |
|---|---|
| `src/main.js` | ciclo di gioco, telecamera, movimento, interazioni |
| `src/quests.js`, `farm.js`, `estate.js`, `wedding.js` | missioni, campo, casa e terreni, matrimonio |
| `src/layout.js`, `ground.js`, `vegetation.js`, `village.js`, `weather.js` | pianta del pind, terreno, piante, edifici, meteo |
| `src/physics.js`, `things.js` | collisioni, oggetti che si rompono, danni |
| `src/actors.js`, `people.js`, `herd.js`, `spar.js` | personaggi, abitanti, animali, akhara |
| `src/tractor.js`, `bike.js`, `explore.js` | trattore, moto, luoghi |
| `src/post.js`, `settings.js`, `ui.js`, `i18n.js`, `audio.js` | grafica, impostazioni, interfaccia, lingue, suoni |
| `desktop/` | finestra dell'app per Mac e Windows |
| `tools/blender/` | script Blender che generano i modelli in `public/models` |
| `docs/` | ricerca sul Punjab e regole per i modelli |

## Crediti

- Texture e cieli: [Poly Haven](https://polyhaven.com), CC0.
- Corpi: MakeHuman e MPFB, CC0.
- Animazioni: Quaternius Universal Animation Library 1 e 2, CC0.
- The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217. Dettagli in [LICENSES.txt](assets-src/anims/LICENSES.txt).
- Motore: [three.js](https://threejs.org), MIT.
