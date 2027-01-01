// Due lingue: ogni testo è una coppia [inglese, punjabi in gurmukhi]. Una stringa semplice vale per entrambe.
let lang = localStorage.getItem('pind-lang') === 'pa' ? 'pa' : 'en';
export const getLang = () => lang;
export function setLang(l) { lang = l; localStorage.setItem('pind-lang', l); document.documentElement.lang = l; applyStatic(); }
/** Personaggio scelto nel menu: 'm' o 'f'. */
export const who = localStorage.getItem('pind-who') === 'f' ? 'f' : 'm';
export const t = x => Array.isArray(x) ? x[lang === 'pa' ? 1 : 0] : x;

const STATIC = {
  'b-set': ['Settings', 'ਸੈਟਿੰਗਾਂ'], 'b-saves': ['Saved games', 'ਸੇਵ ਕੀਤੀਆਂ ਖੇਡਾਂ'], 'b-prog': ['Progress', 'ਤਰੱਕੀ'],
  't-sub': ['A farmer’s life in Punjab', 'ਪੰਜਾਬ ਦੇ ਕਿਸਾਨ ਦੀ ਜ਼ਿੰਦਗੀ'], 'b-new': ['Start over', 'ਮੁੜ ਤੋਂ ਸ਼ੁਰੂ ਕਰੋ'],
  'dlg-next': ['E or click to continue', 'ਅੱਗੇ ਜਾਣ ਲਈ E ਜਾਂ ਕਲਿੱਕ'], 'd-title': ['Tie your dastar', 'ਦਸਤਾਰ ਸਜਾਓ'], 'spill-label': ['Lassi', 'ਲੱਸੀ'],
};
const KEYS = [['W A S D', ['walk / drive', 'ਤੁਰੋ / ਚਲਾਓ']], [['Mouse', 'ਮਾਊਸ'], ['look around', 'ਆਲੇ-ਦੁਆਲੇ ਵੇਖੋ']], ['Shift', ['sprint', 'ਭੱਜੋ']], ['C', ['walk slowly / jog', 'ਹੌਲੀ / ਤੇਜ਼ ਤੁਰੋ']], ['E', ['talk / use / climb on', 'ਗੱਲ ਕਰੋ / ਵਰਤੋ / ਚੜ੍ਹੋ']], ['G', ['hitch or unhitch', 'ਸੰਦ ਜੋੜੋ ਜਾਂ ਲਾਹੋ']], ['F', ['pick up / put down · on tractor: lower or raise the implement', 'ਚੁੱਕੋ / ਰੱਖੋ · ਟਰੈਕਟਰ ’ਤੇ: ਸੰਦ ਹੇਠਾਂ ਜਾਂ ਉੱਪਰ']], ['V', ['first or third person', 'ਪਹਿਲਾ ਜਾਂ ਤੀਜਾ ਵਿਅਕਤੀ ਦ੍ਰਿਸ਼']], [['Space', 'ਸਪੇਸ'], ['jump, climb up, vault a wall / brake; steer too to drift', 'ਛਾਲ, ਉੱਪਰ ਚੜ੍ਹੋ, ਕੰਧ ਟੱਪੋ / ਬ੍ਰੇਕ; ਨਾਲ ਮੋੜੋ ਤਾਂ ਡਰਿਫ਼ਟ']], ['P', ['phone: music, weather', 'ਫ਼ੋਨ: ਗਾਣੇ, ਮੌਸਮ']], ['M', ['map and navigator', 'ਨਕਸ਼ਾ ਤੇ ਰਾਹ']], ['N', ['vehicle stereo', 'ਗੱਡੀ ਦਾ ਡੈੱਕ']], ['K', ['music on or off', 'ਗਾਣਾ ਚਾਲੂ ਜਾਂ ਬੰਦ']], ['L', ['next song', 'ਅਗਲਾ ਗਾਣਾ']], [['B / middle button', 'B / ਵਿਚਕਾਰਲਾ ਬਟਨ'], ['hold to look behind', 'ਪਿੱਛੇ ਵੇਖਣ ਲਈ ਦੱਬੀ ਰੱਖੋ']], ['Y', ['torch, at night', 'ਟਾਰਚ, ਰਾਤ ਨੂੰ']], ['Backspace', ['stop what you are doing', 'ਜੋ ਕਰ ਰਹੇ ਹੋ ਰੋਕੋ']], [['Click', 'ਕਲਿੱਕ'], ['strike / throw', 'ਮਾਰੋ / ਸੁੱਟੋ']], ['Q', ['block', 'ਬਚਾਅ']], ['R', ['in the khet: raise a batt with the kahi', 'ਖੇਤ ਵਿੱਚ: ਕਹੀ ਨਾਲ ਵੱਟ ਪਾਓ']], ['X', ['squat', 'ਪੈਰਾਂ ਭਾਰ ਬੈਠੋ']], ['J', ['places journal', 'ਥਾਂਵਾਂ ਦੀ ਡਾਇਰੀ']], ['T', ['change the weather', 'ਮੌਸਮ ਬਦਲੋ']], ['H', ['horn', 'ਹਾਰਨ']], ['Esc', ['pause', 'ਰੋਕੋ']]];
export function applyStatic() {
  for (const id in STATIC) document.getElementById(id).textContent = t(STATIC[id]);
  document.getElementById('keys').replaceChildren(...KEYS.flatMap(([k, v]) => { const a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = t(k); b.textContent = t(v); return [a, b]; }));
  for (const b of document.querySelectorAll('[data-who]')) { b.setAttribute('aria-pressed', b.dataset.who === who); b.textContent = t(b.dataset.who === 'f' ? ['Woman', 'ਔਰਤ'] : ['Man', 'ਮਰਦ']); }
  for (const b of document.querySelectorAll('[data-lang]')) b.setAttribute('aria-pressed', b.dataset.lang === lang);
}
