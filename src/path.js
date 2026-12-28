/*  Il path dagli altoparlanti del gurdwara: quale bani a che ora, e quanto si sente a una certa distanza. */
export const BANI = { japji: [4.5, 7.5, ['Japji Sahib from the gurdwara', 'ਗੁਰਦੁਆਰੇ ਤੋਂ ਜਪੁਜੀ ਸਾਹਿਬ']], rehras: [18, 19.6, ['Rehras Sahib from the gurdwara', 'ਗੁਰਦੁਆਰੇ ਤੋਂ ਰਹਿਰਾਸ ਸਾਹਿਬ']], sohila: [21, 22.5, ['Kirtan Sohila from the gurdwara', 'ਗੁਰਦੁਆਰੇ ਤੋਂ ਕੀਰਤਨ ਸੋਹਿਲਾ']] };
export const baniAt = h => Object.keys(BANI).find(k => h >= BANI[k][0] && h < BANI[k][1]) ?? null;
/** Volume (0-1) e filtro in Hz: da lontano arriva piano e senza acuti. */
export const reach = d => ({ gain: 1 / (1 + (d / 45) ** 1.6), tone: 900 + 3300 / (1 + d / 60) });
/** Prima il file personale (public/audio/local, mai pubblicato), poi quello libero del gioco. */
export const sources = k => [`audio/local/${k}.mp3`, `audio/local/${k}.ogg`, `audio/local/${k}.m4a`, ...(k === 'japji' ? ['audio/japji.ogg'] : [])];
