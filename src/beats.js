/*  Regole della gatka, senza grafica: passi, colpi a tempo e voto. */
export const STEPS = [[0.9, 1.6], [0, 2.6], [-0.9, 1.6], [0, 0.6], [0.9, 1.6], [-0.9, 1.6], [0, 2.6], [0, 1.2]];
const G = 'guard', S = 'strike';
export const DRILL = [S, S, S, S, S, S], DISPLAY = [S, G, S, G, G, S, S, G, S, G, G, S], WINDOW = 0.3;
/** left = secondi al battito. null = aspetta ancora, true = giusto, false = sbagliato o in ritardo. Un tasto premuto troppo presto non conta. */
export function judge(kind, press, left) { if (left < -WINDOW) return false; if (!press || left > WINDOW * 2) return null; return press === kind && Math.abs(left) <= WINDOW; }
export const score = (good, of) => ({ pass: good >= of * 0.6, perfect: good === of });

/*  La scala delle lezioni. save.gatka = livelli superati; ogni visita all'ustad insegna il livello successivo,
    oppure ripete l'ultimo con una variante (ordine dei colpi, pentra a specchio, tempo un po' più stretto). */
const rng = s => () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
const shuffle = (a, r) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
/** kit: cosa si tiene in mano. partner: 'ustad' o 'singh' (il colpo finisce sulla sua soti o phari), null = da solo. */
export const LEVELS = [
  { name: ['Fateh and stance', 'ਫ਼ਤਹਿ ਤੇ ਪੈਂਤੜਾ'], kit: 'soti', partner: null, steps: 4, beats: [G, G, G, G], gap: 2,
    text: ['Stand like a Singh: blue ring, raise the soti to guard (Q) and hold still.', 'ਸਿੰਘ ਵਾਂਗ ਖੜ੍ਹ: ਨੀਲਾ ਘੇਰਾ, ਸੋਟੀ ਚੁੱਕ ਕੇ ਰੋਕ (Q) ਤੇ ਟਿਕਿਆ ਰਹਿ।'],
    intro: ['Pehlan Fateh, fer pair. Sidha khaloh, saah saukha.', 'First the Fateh, then the feet. Stand straight, breathe easy.', 'ਪਹਿਲਾਂ ਫ਼ਤਹਿ, ਫਿਰ ਪੈਰ। ਸਿੱਧਾ ਖਲੋ, ਸਾਹ ਸੌਖਾ।'] },
  { name: ['Soti strikes', 'ਸੋਟੀ ਦੇ ਵਾਰ'], kit: 'soti', partner: 'ustad', beats: [S, S, S, S, S, S, S], gap: 1.7,
    text: ['When the gold ring meets the white one, strike (click or E) on the ustad’s soti.', 'ਜਦੋਂ ਸੁਨਹਿਰੀ ਘੇਰਾ ਚਿੱਟੇ ਨਾਲ ਮਿਲੇ, ਉਸਤਾਦ ਦੀ ਸੋਟੀ ’ਤੇ ਵਾਰ (ਕਲਿੱਕ ਜਾਂ E)।'],
    intro: ['Hun soti. Vaar meri soti te, kade sareer te nahi.', 'Now the soti. Strike my stick, never the body.', 'ਹੁਣ ਸੋਟੀ। ਵਾਰ ਮੇਰੀ ਸੋਟੀ ’ਤੇ, ਕਦੇ ਸਰੀਰ ’ਤੇ ਨਹੀਂ।'] },
  { name: ['Blocks and pentra', 'ਰੋਕ ਤੇ ਪੈਂਤਰਾ'], kit: 'soti', partner: 'ustad', steps: 8, beats: [G, G, S, G, G, S, G, G], gap: 1.55,
    text: ['Walk the pentra, then guard (Q) my strikes on blue and answer on gold.', 'ਪੈਂਤਰਾ ਤੁਰ, ਫਿਰ ਨੀਲੇ ’ਤੇ ਮੇਰੇ ਵਾਰ ਰੋਕ (Q) ਤੇ ਸੁਨਹਿਰੀ ’ਤੇ ਜਵਾਬ ਦੇ।'],
    intro: ['Pair chalde rehan, soti aape aa jaandi ae. Aj rokna sikhange.', 'Keep the feet moving and the stick follows. Today we learn to guard.', 'ਪੈਰ ਚੱਲਦੇ ਰਹਿਣ, ਸੋਟੀ ਆਪੇ ਆ ਜਾਂਦੀ ਏ। ਅੱਜ ਰੋਕਣਾ ਸਿੱਖਾਂਗੇ।'] },
  { name: ['Combos with a partner', 'ਜੋੜੀ ਨਾਲ ਵਾਰ'], kit: 'soti', partner: 'ustad', beats: [S, G, S, G, G, S, S, G, S, G, G, S], gap: 1.35,
    text: ['A real exchange: gold strike (click or E), blue guard (Q). Keep to the dhol.', 'ਅਸਲੀ ਲੈਣ-ਦੇਣ: ਸੁਨਹਿਰੀ ਵਾਰ (ਕਲਿੱਕ ਜਾਂ E), ਨੀਲਾ ਰੋਕ (Q)। ਢੋਲ ਨਾਲ ਚੱਲ।'],
    intro: ['Hun gall-baat. Main puchhanga, tu javab devin.', 'Now a conversation. I ask, you answer.', 'ਹੁਣ ਗੱਲ-ਬਾਤ। ਮੈਂ ਪੁੱਛਾਂਗਾ, ਤੂੰ ਜਵਾਬ ਦੇਵੀਂ।'] },
  { name: ['Phari-soti', 'ਫਰੀ-ਸੋਟੀ'], kit: 'phari', partner: 'ustad', beats: [G, S, G, G, S, G, S, S, G, S, G, G], gap: 1.25,
    text: ['Shield in the left hand: take my strikes on the phari (Q), strike on gold.', 'ਖੱਬੇ ਹੱਥ ਫਰੀ: ਮੇਰੇ ਵਾਰ ਫਰੀ ’ਤੇ ਲੈ (Q), ਸੁਨਹਿਰੀ ’ਤੇ ਵਾਰ।'],
    intro: ['Aah phari fad. Dhaal tera dost ae, us te bharosa rakh.', 'Take this phari. The shield is your friend, trust it.', 'ਆਹ ਫਰੀ ਫੜ। ਢਾਲ ਤੇਰੀ ਦੋਸਤ ਏ, ਉਸ ’ਤੇ ਭਰੋਸਾ ਰੱਖ।'] },
  { name: ['Shastar demonstration', 'ਸ਼ਸਤਰ ਦਾ ਜੌਹਰ'], kit: 'talwar', partner: null, steps: 6, beats: [S, S, G, S, S, G, S, S, S, G], gap: 1.2,
    text: ['Walk the pentra, then cut the air on gold and turn the blade to guard on blue. Nobody stands in front of a shastar.', 'ਪੈਂਤਰਾ ਤੁਰ, ਫਿਰ ਸੁਨਹਿਰੀ ’ਤੇ ਹਵਾ ’ਚ ਵਾਰ ਤੇ ਨੀਲੇ ’ਤੇ ਰੋਕ। ਸ਼ਸਤਰ ਅੱਗੇ ਕੋਈ ਨਹੀਂ ਖੜ੍ਹਦਾ।'],
    intro: ['Shastar nu pehlan matha tek. Eh sirf jauhar layi ae, kise te nahi.', 'Bow to the shastar first. It is only for display, never against anyone.', 'ਸ਼ਸਤਰ ਨੂੰ ਪਹਿਲਾਂ ਮੱਥਾ ਟੇਕ। ਇਹ ਸਿਰਫ਼ ਜੌਹਰ ਲਈ ਏ, ਕਿਸੇ ’ਤੇ ਨਹੀਂ।'] },
  { name: ['Friendly bout', 'ਦੋਸਤਾਨਾ ਮੁਕਾਬਲਾ'], kit: 'phari', partner: 'singh', beats: [S, G, S, S, G, G, S, G, S, S, G, S, G, S], gap: 1.15, spar: true,
    text: ['A bout with a Singh, scored on touches: your strike on his phari is yours, a strike you fail to guard is his.', 'ਸਿੰਘ ਨਾਲ ਮੁਕਾਬਲਾ, ਛੋਹ ’ਤੇ ਅੰਕ: ਉਹਦੀ ਫਰੀ ’ਤੇ ਤੇਰਾ ਵਾਰ ਤੇਰਾ, ਜਿਹੜਾ ਵਾਰ ਨਾ ਰੁਕਿਆ ਉਹਦਾ।'],
    intro: ['Aj Singh naal khed. Jitt-haar nahi, haase naal.', 'Today you play a Singh. Not winning or losing, with a smile.', 'ਅੱਜ ਸਿੰਘ ਨਾਲ ਖੇਡ। ਜਿੱਤ-ਹਾਰ ਨਹੀਂ, ਹਾਸੇ ਨਾਲ।'] },
  { name: ['The chakar', 'ਚੱਕਰ'], kit: 'chakar', partner: null, beats: [S, S, S, S, S, S, S, S, S, S, S, S], gap: 1,
    text: ['Keep the chakar turning: give it a push on every gold ring (click or E).', 'ਚੱਕਰ ਘੁੰਮਦਾ ਰੱਖ: ਹਰ ਸੁਨਹਿਰੀ ਘੇਰੇ ’ਤੇ ਧੱਕਾ ਦੇ (ਕਲਿੱਕ ਜਾਂ E)।'],
    intro: ['Chakar saah wangu ae: ruk gaya taan diggeya.', 'The chakar is like breath: if it stops, it falls.', 'ਚੱਕਰ ਸਾਹ ਵਾਂਗੂ ਏ: ਰੁਕ ਗਿਆ ਤਾਂ ਡਿੱਗਿਆ।'] },
];
/** La lezione per chi ha superato `level` livelli, alla ripetizione `rep`. Oltre l'ultimo livello l'ustad sceglie fra gli ultimi, più veloci. */
export function lesson(level, rep = 0) {
  const top = level >= LEVELS.length, i = top ? LEVELS.length - 1 - (rep % 5) : level, L = LEVELS[i], r = rng(i * 97 + rep * 31 + 7), m = rep % 2 ? -1 : 1;
  const gap = Math.max(0.85, L.gap - 0.03 * Math.min(rep, 5) - (top ? 0.1 : 0)), beats = rep ? shuffle(L.beats, r) : L.beats, phases = [];
  if (L.steps) phases.push({ steps: STEPS.slice(0, L.steps).map(([x, z]) => [x * m, z]) });
  phases.push({ beats, gap, kit: L.kit, partner: L.partner, spar: !!L.spar });
  return { index: i, level: i + 1, name: L.name, text: L.text, intro: L.intro, kit: L.kit, partner: L.partner, phases, master: top, repeat: rep > 0 || top };
}
/** Come reagisce l'ustad: [traslitterato, inglese, gurmukhi] secondo il livello e il voto. */
export function verdict(level, s, fresh) {
  if (!s.pass) return level < 3 ? ['Koi gall nahi. Saah lai, te fer aa.', 'No matter. Take a breath, and come again.', 'ਕੋਈ ਗੱਲ ਨਹੀਂ। ਸਾਹ ਲੈ, ਤੇ ਫਿਰ ਆ।'] : ['Pair kaahle pai gaye. Kal fer, sehaj naal.', 'Your feet got hasty. Again tomorrow, with calm.', 'ਪੈਰ ਕਾਹਲੇ ਪੈ ਗਏ। ਕੱਲ੍ਹ ਫਿਰ, ਸਹਿਜ ਨਾਲ।'];
  if (s.perfect) return level >= 6 ? ['Wah! Hun tu sangat agge khed sakda ain.', 'Wah! Now you can play in front of the sangat.', 'ਵਾਹ! ਹੁਣ ਤੂੰ ਸੰਗਤ ਅੱਗੇ ਖੇਡ ਸਕਦਾ ਏਂ।'] : ['Wah! Soti te saah ikk ho gaye.', 'Wah! Your stick and your breath became one.', 'ਵਾਹ! ਸੋਟੀ ਤੇ ਸਾਹ ਇੱਕ ਹੋ ਗਏ।'];
  return fresh ? ['Shabaash! Agli vaar agla sabak.', 'Well done! Next time, the next lesson.', 'ਸ਼ਾਬਾਸ਼! ਅਗਲੀ ਵਾਰ ਅਗਲਾ ਸਬਕ।'] : ['Changa. Dohraun naal hi hath pakka hunda.', 'Good. Only repeating makes the hand sure.', 'ਚੰਗਾ। ਦੁਹਰਾਉਣ ਨਾਲ ਹੀ ਹੱਥ ਪੱਕਾ ਹੁੰਦਾ।'];
}
/** Il saluto dell'ustad cambia con quanto hai già imparato. */
export function greeting(level) {
  if (!level) return ['Waheguru Ji Ka Khalsa, Waheguru Ji Ki Fateh! Gatka sikhna ae? Gatka gusse layi nahi, sehaj layi ae.', 'Waheguru Ji Ka Khalsa, Waheguru Ji Ki Fateh! You want to learn gatka? Gatka is not for anger, it is for calm.', 'ਵਾਹਿਗੁਰੂ ਜੀ ਕਾ ਖ਼ਾਲਸਾ, ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫ਼ਤਹਿ! ਗਤਕਾ ਸਿੱਖਣਾ ਏ? ਗਤਕਾ ਗੁੱਸੇ ਲਈ ਨਹੀਂ, ਸਹਿਜ ਲਈ ਏ।'];
  if (level < 3) return ['Fateh! Aa gaya fer? Pair yaad ne?', 'Fateh! Back again? Do your feet remember?', 'ਫ਼ਤਹਿ! ਆ ਗਿਆ ਫਿਰ? ਪੈਰ ਯਾਦ ਨੇ?'];
  if (level < 6) return ['Fateh ji! Hath hun pakke ho rahe ne.', 'Fateh ji! Your hands are getting sure.', 'ਫ਼ਤਹਿ ਜੀ! ਹੱਥ ਹੁਣ ਪੱਕੇ ਹੋ ਰਹੇ ਨੇ।'];
  if (level < LEVELS.length) return ['Fateh! Chhauni ch sab teri gall karde ne.', 'Fateh! The whole chhauni talks about you.', 'ਫ਼ਤਹਿ! ਛਾਉਣੀ ’ਚ ਸਭ ਤੇਰੀ ਗੱਲ ਕਰਦੇ ਨੇ।'];
  return ['Fateh, ustad ji! Hun main tere ton sikhanga.', 'Fateh, ustad ji! Now I shall learn from you.', 'ਫ਼ਤਹਿ, ਉਸਤਾਦ ਜੀ! ਹੁਣ ਮੈਂ ਤੇਰੇ ਤੋਂ ਸਿੱਖਾਂਗਾ।'];
}

/*  La giornata della chhauni. */
/** Giorno di festa: in Vaisakh (season 2), i giorni pari, di giorno. */
export const holaDay = (season, day) => season === 2 && day % 2 === 0;
/** Che cosa fanno i Singh a quell'ora. */
export function slot(hour, hola = false) {
  if (hola && hour >= 8 && hour < 18) return 'hola';
  return hour >= 4 && hour < 6.5 ? 'nitnem' : hour < 9 ? (hour < 4 ? 'night' : 'practice') : hour < 12.5 ? 'horses' : hour < 14 ? 'langar' : hour < 18 ? 'day' : hour < 19.5 ? 'rehras' : 'night';
}

