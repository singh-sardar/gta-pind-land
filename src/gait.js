/** timeScale a cui i piedi non scivolano: velocità vera / velocità della clip (m/s, anims.json), il passo cresce con l'altezza (scale). */
export const gaitScale = (v, clipSpeed, scale = 1) => clipSpeed > 0 ? v / (clipSpeed * scale) : 1;
