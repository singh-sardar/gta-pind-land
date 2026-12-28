# Contratto asset (Blender → gioco three.js)

- Script Python in `tools/blender/<nome>.py`, eseguibili con
  `/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P tools/blender/<nome>.py`. Rigenerano il GLB da zero.
- Output `public/models/<nome>.glb` (glTF binario, senza Draco/meshopt). Il .blend non serve.
- Unità metri. In glTF: Y in alto, **fronte = +Z** (in Blender il fronte guarda −Y). Origine a terra, al centro, transform applicate.
- Un file può contenere più oggetti: ogni oggetto di primo livello ha il nome indicato nella richiesta ed è centrato sull'origine.
- **Pochi draw call**: unisci le mesh per materiale; un oggetto = 1 mesh con pochi materiali, salvo parti mobili.
- **Materiali**: per le superfici fotografiche NON incorporare immagini. Nome materiale `tex_<cartella in public/textures>` con
  suffisso facoltativo `__<variante>`; UV in metri (1 unità UV = 1 metro). Il gioco assegna diff/nor/arm con la giusta scala.
  Il Base Color del materiale è la tinta (bianco = nessuna). Per vedere l'anteprima caricare le texture nel nodo, poi scollegarle prima dell'export.
- Materiali semplici (vernice, metallo, gomma): Principled con colore/metallic/roughness, nome libero.
- Texture proprie (es. foglie, pelle) incorporate nel GLB, max 1024 px (viso 2048), alpha in modalità MASK.
- Ombreggiatura: smusso (bevel) sugli spigoli vivi, smooth shading con normali corrette, niente cubi nudi.
- Controllo obbligatorio: render di anteprima (EEVEE, ≤ 900 px) da 2-3 angoli in scratchpad, guardarli e correggere finché credibili.
- Niente marchi, loghi o nomi commerciali.
- Rispettare la cultura: dastar e gurdwara resi con cura.
