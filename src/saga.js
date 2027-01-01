/*  The long story, from kisaan to sarpanch, and life as sarpanch. Pure module (no DOM): the state in save.sp, the vote count,
    the panchayat cases, the people's requests and the pind projects. The dialogue steps live in story.js.
    Every line is [romanised, English, Gurmukhi]; every choice is [[English, Punjabi], effect, reply line]. */

export const ACTS = [
  ['Act I: coming home', 'ਪਹਿਲਾ ਅੰਕ: ਘਰ ਵਾਪਸੀ'],
  ['Act II: the people’s work', 'ਦੂਜਾ ਅੰਕ: ਲੋਕਾਂ ਦੇ ਕੰਮ'],
  ['Act III: justice at the sath', 'ਤੀਜਾ ਅੰਕ: ਸੱਥ ਦਾ ਫ਼ੈਸਲਾ'],
  ['Act IV: shaping the pind', 'ਚੌਥਾ ਅੰਕ: ਪਿੰਡ ਸੰਵਾਰੋ'],
  ['Act V: the campaign', 'ਪੰਜਵਾਂ ਅੰਕ: ਚੋਣ ਮੁਹਿੰਮ'],
  ['Act VI: election day', 'ਛੇਵਾਂ ਅੰਕ: ਚੋਣਾਂ ਦਾ ਦਿਨ'],
  ['Act VII: sarpanch', 'ਸੱਤਵਾਂ ਅੰਕ: ਸਰਪੰਚੀ'],
];

// shortcut: 100 voters stand for the whole pind; enough for a readable count, upgrade if households get real sizes.
export const VOTERS = 100;
export const GRANT = 15000, SITTING_EVERY = 2;

/** State of the story, kept in save.sp. */
export const fresh = () => ({ backers: [], against: [], doors: 0, built: [], lost: 0, promise: null, sweets: 0, won: 0, fund: 0, next: 0, cases: 0, seen: [], high: 0 });
export const state = save => { const sp = save.sp ??= {}; for (const [k, v] of Object.entries(fresh())) sp[k] ??= v; return sp; };

/** A family or group now backs you (and no longer opposes you). */
export function back(sp, id) { sp.against = sp.against.filter(k => k !== id); if (!sp.backers.includes(id)) sp.backers.push(id); }
/** A family or group now opposes you. */
export function oppose(sp, id) { sp.backers = sp.backers.filter(k => k !== id); if (!sp.against.includes(id)) sp.against.push(id); }
export const backs = (sp, id) => !!sp?.backers?.includes(id);

/** The count: trust, who backs you, the doors you knocked, what you built, a second try, the promise you made. `swing` = luck of the day. */
export function tally(sp, trust, swing = 0) {
  const s = { ...fresh(), ...sp };
  const v = 15 + (+trust || 0) * 0.25 + 4 * s.backers.length - 5 * s.against.length + s.doors + 1.5 * s.built.length + 4 * s.lost
    + (s.promise === 'tubewell' ? 6 : s.promise === 'honest' ? 2 : 0) + 2 * s.sweets + swing;
  const you = Math.max(0, Math.min(VOTERS, Math.round(v)));
  return { you, rival: VOTERS - you, won: you > VOTERS / 2 };
}

/** Trust needed before the elders ask you to stand: higher after every defeat. */
export const standAt = sp => Math.min(95, 45 + 10 * (sp?.lost ?? 0));

/** Projects the panchayat can fund. Act IV can already build `lamps`. */
export const PROJECTS = [
  { id: 'lamps', cost: 18000, name: ['Solar street lamps in the galis', 'ਗਲੀਆਂ ’ਚ ਸੋਲਰ ਬੱਤੀਆਂ'] },
  { id: 'drain', cost: 30000, name: ['A covered drain for the main gali', 'ਵੱਡੀ ਗਲੀ ਲਈ ਢਕੀ ਨਾਲੀ'] },
  { id: 'pond', cost: 25000, name: ['Cleaning the chhappar', 'ਛੱਪੜ ਦੀ ਸਫ਼ਾਈ'] },
  { id: 'room', cost: 45000, name: ['A new room for the school', 'ਸਕੂਲ ਲਈ ਨਵਾਂ ਕਮਰਾ'] },
  { id: 'shade', cost: 12000, name: ['A shade and bench at the bus adda', 'ਬੱਸ ਅੱਡੇ ’ਤੇ ਛਾਂ ਤੇ ਬੈਂਚ'] },
  { id: 'library', cost: 20000, name: ['A small library in the panchayat ghar', 'ਪੰਚਾਇਤ ਘਰ ’ਚ ਛੋਟੀ ਲਾਇਬ੍ਰੇਰੀ'] },
  { id: 'gym', cost: 35000, name: ['An open gym by the kabaddi ground', 'ਕਬੱਡੀ ਮੈਦਾਨ ਕੋਲ ਖੁੱਲ੍ਹਾ ਜਿੰਮ'] },
];
export const openProjects = sp => PROJECTS.filter(p => !sp.built.includes(p.id));
/** Builds a project with the panchayat fund: false if the fund is short or it is already built. */
export function build(sp, id) {
  const p = PROJECTS.find(q => q.id === id); if (!p || sp.built.includes(id) || sp.fund < p.cost) return false;
  sp.fund -= p.cost; sp.built.push(id); return true;
}

/* Effect of a choice: { trust, money, fund, back, oppose }. apply() changes sp and returns what the game must change: trust and money. */
export function apply(sp, e = {}) {
  if (e.fund) sp.fund = Math.max(0, sp.fund + e.fund);
  if (e.back) back(sp, e.back); if (e.oppose) oppose(sp, e.oppose);
  if (e.doors) sp.doors += e.doors; if (e.sweets) sp.sweets += e.sweets;
  return { trust: e.trust ?? 0, money: e.money ?? 0 };
}

/** Panchayat cases. `q` = who asks and what; each answer: [label, effect, reply]. */
export const CASES = [
  { id: 'bull', who: ['Gurmeet', 'ਗੁਰਮੀਤ'], q: ['Sarpanch sahib, ik awara saand roz meri kanak kha janda.', 'Sarpanch sahib, a stray bull eats my wheat every night.', 'ਸਰਪੰਚ ਸਾਹਿਬ, ਇੱਕ ਆਵਾਰਾ ਸਾਂਢ ਰੋਜ਼ ਮੇਰੀ ਕਣਕ ਖਾ ਜਾਂਦਾ।'],
    a: [[['Fund a fence and call the gaushala (₹6,000 from the fund)', 'ਵਾੜ ਲਈ ਫ਼ੰਡ ਤੇ ਗਊਸ਼ਾਲਾ ਨੂੰ ਫ਼ੋਨ (ਫ਼ੰਡ ’ਚੋਂ ₹6,000)'], { fund: -6000, trust: 4 }, ['Saand vi bachya, kanak vi. Vadhiya faisla.', 'The bull is safe and so is the wheat. A good decision.', 'ਸਾਂਢ ਵੀ ਬਚਿਆ, ਕਣਕ ਵੀ। ਵਧੀਆ ਫ਼ੈਸਲਾ।']],
      [['Young men take turns guarding at night', 'ਮੁੰਡੇ ਵਾਰੀ ਨਾਲ ਰਾਤ ਨੂੰ ਰਾਖੀ ਕਰਨ'], { trust: 2 }, ['Theek ae, manhe te baithange. Cha tusi bhejeyo.', 'All right, we will sit on the manha. You send the tea.', 'ਠੀਕ ਏ, ਮਨ੍ਹੇ ’ਤੇ ਬੈਠਾਂਗੇ। ਚਾਹ ਤੁਸੀਂ ਭੇਜਿਓ।']]] },
  { id: 'dj', who: ['Bibi Surjit Kaur', 'ਬੀਬੀ ਸੁਰਜੀਤ ਕੌਰ'], q: ['Guandhiyan de viah ch DJ raati do vaje takk vajda reha. Bacheyan de paper ne!', 'The DJ at the neighbours’ wedding played till two at night. The children have exams!', 'ਗੁਆਂਢੀਆਂ ਦੇ ਵਿਆਹ ’ਚ ਡੀਜੇ ਰਾਤੀਂ ਦੋ ਵਜੇ ਤੱਕ ਵੱਜਦਾ ਰਿਹਾ। ਬੱਚਿਆਂ ਦੇ ਪੇਪਰ ਨੇ!'],
    a: [[['A rule for all: music off at ten in exam weeks', 'ਸਭ ਲਈ ਨਿਯਮ: ਪੇਪਰਾਂ ਦੇ ਦਿਨਾਂ ’ਚ ਦਸ ਵਜੇ ਸੰਗੀਤ ਬੰਦ'], { trust: 5 }, ['Viah vi hon, parhai vi. Changa niyam ae.', 'Weddings and studies both. A good rule.', 'ਵਿਆਹ ਵੀ ਹੋਣ, ਪੜ੍ਹਾਈ ਵੀ। ਚੰਗਾ ਨਿਯਮ ਏ।']],
      [['It’s a wedding, let them be', 'ਵਿਆਹ ਏ, ਰਹਿਣ ਦਿਓ'], { trust: -2 }, ['Haan ji, viah taan hunda. Par bacheyan da ki?', 'Yes, a wedding is a wedding. But what about the children?', 'ਹਾਂ ਜੀ, ਵਿਆਹ ਤਾਂ ਹੁੰਦਾ। ਪਰ ਬੱਚਿਆਂ ਦਾ ਕੀ?']]] },
  { id: 'tree', who: ['Jagtar', 'ਜਗਤਾਰ'], q: ['Saanjhi vatt te tahli da rukh. Tahniyan meri chhat te digdiyan, par rukh uhda ae.', 'A tahli tree on the shared ridge. Its branches fall on my roof, but the tree is his.', 'ਸਾਂਝੀ ਵੱਟ ’ਤੇ ਟਾਹਲੀ ਦਾ ਰੁੱਖ। ਟਾਹਣੀਆਂ ਮੇਰੀ ਛੱਤ ’ਤੇ ਡਿੱਗਦੀਆਂ, ਪਰ ਰੁੱਖ ਉਹਦਾ ਏ।'],
    a: [[['Prune the branches together, keep the tree', 'ਰਲ ਕੇ ਟਾਹਣੀਆਂ ਛਾਂਗੋ, ਰੁੱਖ ਰਹੇ'], { trust: 5 }, ['Rukh vi bachya, chhat vi. Chal, aithvaar nu chhaang lainge.', 'The tree stays and the roof too. We’ll prune it on Sunday.', 'ਰੁੱਖ ਵੀ ਬਚਿਆ, ਛੱਤ ਵੀ। ਚੱਲ, ਐਤਵਾਰ ਨੂੰ ਛਾਂਗ ਲਵਾਂਗੇ।']],
      [['Cut it down', 'ਵੱਢ ਦਿਓ'], { trust: -3 }, ['Rukh vadh ditta? Bapu tera kehnda si, rukh pind di chhaan ne.', 'Cut the tree? Your Bapu used to say trees are the pind’s shade.', 'ਰੁੱਖ ਵੱਢ ਦਿੱਤਾ? ਬਾਪੂ ਤੇਰਾ ਕਹਿੰਦਾ ਸੀ, ਰੁੱਖ ਪਿੰਡ ਦੀ ਛਾਂ ਨੇ।']]] },
  { id: 'wall', who: ['Masterji', 'ਮਾਸਟਰ ਜੀ'], q: ['Kise ne phirni te navi kandh kadh layi. Bus nu mudan di thaan nahi rahi.', 'Someone built a new wall onto the phirni. The bus has no room to turn.', 'ਕਿਸੇ ਨੇ ਫਿਰਨੀ ’ਤੇ ਨਵੀਂ ਕੰਧ ਕੱਢ ਲਈ। ਬੱਸ ਨੂੰ ਮੁੜਨ ਦੀ ਥਾਂ ਨਹੀਂ ਰਹੀ।'],
    a: [[['Talk to the owner kindly; the pind helps move it back', 'ਮਾਲਕ ਨਾਲ ਪਿਆਰ ਨਾਲ ਗੱਲ; ਪਿੰਡ ਕੰਧ ਪਿੱਛੇ ਕਰਨ ’ਚ ਮਦਦ ਕਰੇ'], { trust: 5 }, ['Uh man gaya! Kehnda, sarpanch ne izzat naal keha.', 'He agreed! He says the sarpanch asked with respect.', 'ਉਹ ਮੰਨ ਗਿਆ! ਕਹਿੰਦਾ, ਸਰਪੰਚ ਨੇ ਇੱਜ਼ਤ ਨਾਲ ਕਿਹਾ।']],
      [['Leave it, it’s only a metre', 'ਰਹਿਣ ਦਿਓ, ਮੀਟਰ ਹੀ ਤਾਂ ਏ'], { trust: -3 }, ['Aj ik meter, kal do. Phirni saareyan di ae.', 'One metre today, two tomorrow. The phirni belongs to everyone.', 'ਅੱਜ ਇੱਕ ਮੀਟਰ, ਕੱਲ੍ਹ ਦੋ। ਫਿਰਨੀ ਸਾਰਿਆਂ ਦੀ ਏ।']]] },
  { id: 'handpump', who: ['Chachi Mohinder', 'ਚਾਚੀ ਮਹਿੰਦਰ'], q: ['Dharamshala kol da nalka tutt gaya. Bibiyan nu door ton paani lyauna painda.', 'The handpump by the dharamshala is broken. The women must fetch water from far.', 'ਧਰਮਸ਼ਾਲਾ ਕੋਲ ਦਾ ਨਲਕਾ ਟੁੱਟ ਗਿਆ। ਬੀਬੀਆਂ ਨੂੰ ਦੂਰੋਂ ਪਾਣੀ ਲਿਆਉਣਾ ਪੈਂਦਾ।'],
    a: [[['Fix it today from the fund (₹3,000)', 'ਅੱਜ ਹੀ ਫ਼ੰਡ ’ਚੋਂ ਠੀਕ ਕਰਾਓ (₹3,000)'], { fund: -3000, trust: 5 }, ['Shaam takk paani aa gaya! Jeonda reh.', 'Water by evening! Bless you.', 'ਸ਼ਾਮ ਤੱਕ ਪਾਣੀ ਆ ਗਿਆ! ਜਿਉਂਦਾ ਰਹਿ।']],
      [['Fix it yourself with your own hands', 'ਆਪਣੇ ਹੱਥੀਂ ਆਪ ਠੀਕ ਕਰੋ'], { trust: 6 }, ['Sarpanch aap washer badal reha! Eh pind ne pehli vaari vekheya.', 'The sarpanch changing the washer himself! The pind has never seen that.', 'ਸਰਪੰਚ ਆਪ ਵਾਸ਼ਰ ਬਦਲ ਰਿਹਾ! ਇਹ ਪਿੰਡ ਨੇ ਪਹਿਲੀ ਵਾਰੀ ਵੇਖਿਆ।']]] },
  { id: 'cricket', who: ['Taya Kartar', 'ਤਾਇਆ ਕਰਤਾਰ'], q: ['Munde gali ch cricket khed ke meri baari da sheesha tod gaye!', 'The boys playing cricket in the gali broke my window!', 'ਮੁੰਡੇ ਗਲੀ ’ਚ ਕ੍ਰਿਕਟ ਖੇਡ ਕੇ ਮੇਰੀ ਬਾਰੀ ਦਾ ਸ਼ੀਸ਼ਾ ਤੋੜ ਗਏ!'],
    a: [[['The boys pay from their pocket money and play at the ground', 'ਮੁੰਡੇ ਜੇਬ ਖ਼ਰਚ ’ਚੋਂ ਭਰਨ ਤੇ ਮੈਦਾਨ ’ਚ ਖੇਡਣ'], { trust: 4 }, ['Munde aap aaye maafi mangan. Chal, galti bacheyan di hi hundi.', 'The boys came themselves to say sorry. Well, children make mistakes.', 'ਮੁੰਡੇ ਆਪ ਆਏ ਮਾਫ਼ੀ ਮੰਗਣ। ਚੱਲ, ਗ਼ਲਤੀ ਬੱਚਿਆਂ ਦੀ ਹੀ ਹੁੰਦੀ।']],
      [['Pay for the glass yourself (₹800)', 'ਸ਼ੀਸ਼ਾ ਆਪ ਭਰ ਦਿਓ (₹800)'], { money: -800, trust: 2 }, ['Tere ton kyon? Chal, par agli vaari munde aap bharan.', 'Why you? Fine, but next time the boys pay themselves.', 'ਤੇਰੇ ਤੋਂ ਕਿਉਂ? ਚੱਲ, ਪਰ ਅਗਲੀ ਵਾਰੀ ਮੁੰਡੇ ਆਪ ਭਰਨ।']]] },
  { id: 'shagun', who: ['Bhola', 'ਭੋਲਾ'], q: ['Meri dhee da viah ae. Sarkari shagun scheme da form kithe bharna?', 'My daughter is getting married. Where do I fill in the government shagun scheme form?', 'ਮੇਰੀ ਧੀ ਦਾ ਵਿਆਹ ਏ। ਸਰਕਾਰੀ ਸ਼ਗਨ ਸਕੀਮ ਦਾ ਫ਼ਾਰਮ ਕਿੱਥੇ ਭਰਨਾ?'],
    a: [[['Fill it in together and stamp it now', 'ਰਲ ਕੇ ਭਰੋ ਤੇ ਹੁਣੇ ਮੋਹਰ ਲਾਓ'], { trust: 5 }, ['Mohar vi lagg gayi, duaavan vi. Viah te zaroor aayo.', 'The stamp is on, and the blessings too. Do come to the wedding.', 'ਮੋਹਰ ਵੀ ਲੱਗ ਗਈ, ਦੁਆਵਾਂ ਵੀ। ਵਿਆਹ ’ਤੇ ਜ਼ਰੂਰ ਆਇਓ।']],
      [['Come back next sitting', 'ਅਗਲੀ ਬੈਠਕ ’ਚ ਆਇਓ'], { trust: -2 }, ['Agli baithak takk taan doli tur jaani.', 'By the next sitting the doli will have left.', 'ਅਗਲੀ ਬੈਠਕ ਤੱਕ ਤਾਂ ਡੋਲੀ ਤੁਰ ਜਾਣੀ।']]] },
  { id: 'stubble', who: ['Masterji', 'ਮਾਸਟਰ ਜੀ'], q: ['Parali de dhuen naal bacheyan nu khaansi. Kujh karo ji.', 'The stubble smoke makes the children cough. Please do something.', 'ਪਰਾਲੀ ਦੇ ਧੂੰਏਂ ਨਾਲ ਬੱਚਿਆਂ ਨੂੰ ਖਾਂਸੀ। ਕੁਝ ਕਰੋ ਜੀ।'],
    a: [[['Rent a happy seeder for the pind from the fund (₹8,000)', 'ਫ਼ੰਡ ’ਚੋਂ ਪਿੰਡ ਲਈ ਹੈਪੀ ਸੀਡਰ ਕਿਰਾਏ ’ਤੇ (₹8,000)'], { fund: -8000, trust: 6 }, ['Is saal asmaan saaf! Kisaan vi khush, bache vi.', 'A clear sky this year! The farmers are happy, and the children too.', 'ਇਸ ਸਾਲ ਅਸਮਾਨ ਸਾਫ਼! ਕਿਸਾਨ ਵੀ ਖ਼ੁਸ਼, ਬੱਚੇ ਵੀ।']],
      [['Ask the farmers kindly to wait for the wind', 'ਕਿਸਾਨਾਂ ਨੂੰ ਪਿਆਰ ਨਾਲ ਹਵਾ ਦੀ ਉਡੀਕ ਕਰਨ ਲਈ ਕਹੋ'], { trust: 1 }, ['Gall taan theek ae, par hawa kise di nahi sunadi.', 'Fair enough, but the wind listens to nobody.', 'ਗੱਲ ਤਾਂ ਠੀਕ ਏ, ਪਰ ਹਵਾ ਕਿਸੇ ਦੀ ਨਹੀਂ ਸੁਣਦੀ।']]] },
  { id: 'dogs', who: ['Bibi Gurdev Kaur', 'ਬੀਬੀ ਗੁਰਦੇਵ ਕੌਰ'], q: ['Gali de kutte raati bhaunkde ne, te ik ne kall mera dupatta paad ditta.', 'The street dogs bark all night, and one tore my dupatta yesterday.', 'ਗਲੀ ਦੇ ਕੁੱਤੇ ਰਾਤੀਂ ਭੌਂਕਦੇ ਨੇ, ਤੇ ਇੱਕ ਨੇ ਕੱਲ੍ਹ ਮੇਰਾ ਦੁਪੱਟਾ ਪਾੜ ਦਿੱਤਾ।'],
    a: [[['Call the vet for their shots and a feeding spot (₹4,000)', 'ਟੀਕਿਆਂ ਲਈ ਡੰਗਰ ਡਾਕਟਰ ਤੇ ਖਾਣ ਦੀ ਥਾਂ (₹4,000)'], { fund: -4000, trust: 4 }, ['Hun uh shaant ne. Rotiyan vi ik thaan paundiyan.', 'They are calm now. The rotis go to one spot too.', 'ਹੁਣ ਉਹ ਸ਼ਾਂਤ ਨੇ। ਰੋਟੀਆਂ ਵੀ ਇੱਕ ਥਾਂ ਪੈਂਦੀਆਂ।']],
      [['Tell her to carry a stick', 'ਕਹੋ ਸੋਟੀ ਨਾਲ ਰੱਖੇ'], { trust: -2 }, ['Is umar ch sotti? Chal, tere Bapu ton puchhdi aan.', 'A stick at my age? I’ll go and ask your Bapu instead.', 'ਇਸ ਉਮਰ ’ਚ ਸੋਟੀ? ਚੱਲ, ਤੇਰੇ ਬਾਪੂ ਤੋਂ ਪੁੱਛਦੀ ਆਂ।']]] },
];
/** Shown once when you won with the empty promise. */
export const PROMISE_CASE = { id: 'promise', who: ['Gurmeet', 'ਗੁਰਮੀਤ'], q: ['Sarpanch ji, har ghar nu muft tubewell connection da vaada si. Kithe ae?', 'Sarpanch ji, you promised a free tubewell connection for every house. Where is it?', 'ਸਰਪੰਚ ਜੀ, ਹਰ ਘਰ ਨੂੰ ਮੁਫ਼ਤ ਟਿਊਬਵੈੱਲ ਕੁਨੈਕਸ਼ਨ ਦਾ ਵਾਅਦਾ ਸੀ। ਕਿੱਥੇ ਏ?'],
  a: [[['Admit it was too big a promise, and say sorry', 'ਮੰਨੋ ਕਿ ਵਾਅਦਾ ਵੱਡਾ ਸੀ, ਤੇ ਮਾਫ਼ੀ ਮੰਗੋ'], { trust: -3 }, ['Sach bolya, eh vi ghatt nahi. Par agli vaari soch ke bolin.', 'You told the truth, that counts too. But next time think before you speak.', 'ਸੱਚ ਬੋਲਿਆ, ਇਹ ਵੀ ਘੱਟ ਨਹੀਂ। ਪਰ ਅਗਲੀ ਵਾਰੀ ਸੋਚ ਕੇ ਬੋਲੀਂ।']],
    [['Say the government stopped it', 'ਕਹੋ ਸਰਕਾਰ ਨੇ ਰੋਕ ਦਿੱਤਾ'], { trust: -8 }, ['Har vaari sarkar! Pind sab samajhda ae, sarpanch ji.', 'Always the government! The pind understands everything, sarpanch ji.', 'ਹਰ ਵਾਰੀ ਸਰਕਾਰ! ਪਿੰਡ ਸਭ ਸਮਝਦਾ ਏ, ਸਰਪੰਚ ਜੀ।']]] };

/** Two cases for a sitting: the empty promise first if it is owed, then cases not heard in the last sittings. */
export function pickCases(sp, rnd = Math.random, n = 2) {
  const out = [];
  if (sp.promise === 'tubewell' && !sp.asked) { out.push(PROMISE_CASE); sp.asked = 1; }
  const unheard = CASES.filter(c => !sp.seen.includes(c.id)), left = [...(unheard.length >= n ? unheard : CASES)];
  while (out.length < n && left.length) out.push(left.splice(Math.floor(rnd() * left.length), 1)[0]);
  sp.seen = [...sp.seen, ...out.map(c => c.id)].slice(-4);
  return out;
}

/** People's requests between sittings: someone at a door needs the sarpanch. */
export const REQUESTS = [
  { id: 'pension', who: ['Bebe Karam Kaur', 'ਬੇਬੇ ਕਰਮ ਕੌਰ'], q: ['Puttar, budhapa pension tinn mahine ton nahi aayi.', 'Child, my old-age pension hasn’t come for three months.', 'ਪੁੱਤਰ, ਬੁਢਾਪਾ ਪੈਨਸ਼ਨ ਤਿੰਨ ਮਹੀਨੇ ਤੋਂ ਨਹੀਂ ਆਈ।'],
    a: [[['Go with her to the bank tomorrow', 'ਕੱਲ੍ਹ ਉਹਦੇ ਨਾਲ ਬੈਂਕ ਜਾਓ'], { trust: 5 }, ['Bank vale ne aap chaa pilaai. Sarpanch naal aayi si na!', 'The bank man gave me tea himself. I came with the sarpanch, after all!', 'ਬੈਂਕ ਵਾਲੇ ਨੇ ਆਪ ਚਾਹ ਪਿਆਈ। ਸਰਪੰਚ ਨਾਲ ਆਈ ਸੀ ਨਾ!']],
      [['Write a letter to the block office', 'ਬਲਾਕ ਦਫ਼ਤਰ ਨੂੰ ਚਿੱਠੀ ਲਿਖੋ'], { trust: 2 }, ['Chithi? Chal, udeek lavangi. Udeek di taan aadat ae.', 'A letter? All right, I’ll wait. I’m used to waiting.', 'ਚਿੱਠੀ? ਚੱਲ, ਉਡੀਕ ਲਵਾਂਗੀ। ਉਡੀਕ ਦੀ ਤਾਂ ਆਦਤ ਏ।']]] },
  { id: 'lamp', who: ['Jaspal', 'ਜਸਪਾਲ'], q: ['Saadi gali di batti phir gul ae. Raati bache darde ne.', 'The lamp in our gali is out again. The children are scared at night.', 'ਸਾਡੀ ਗਲੀ ਦੀ ਬੱਤੀ ਫਿਰ ਗੁੱਲ ਏ। ਰਾਤੀਂ ਬੱਚੇ ਡਰਦੇ ਨੇ।'],
    a: [[['Buy a new bulb yourself (₹300)', 'ਆਪ ਨਵਾਂ ਬਲਬ ਲਿਆਓ (₹300)'], { money: -300, trust: 4 }, ['Chaanan ho gaya! Bache hun gali ch khedde ne.', 'Light again! The children play in the gali now.', 'ਚਾਨਣ ਹੋ ਗਿਆ! ਬੱਚੇ ਹੁਣ ਗਲੀ ’ਚ ਖੇਡਦੇ ਨੇ।']],
      [['Put it on the list for the next sitting', 'ਅਗਲੀ ਬੈਠਕ ਦੀ ਸੂਚੀ ’ਚ ਪਾਓ'], { trust: 1 }, ['Theek ae ji, list ch hi sahi.', 'Fine ji, the list it is then.', 'ਠੀਕ ਏ ਜੀ, ਲਿਸਟ ’ਚ ਹੀ ਸਹੀ।']]] },
  { id: 'letter', who: ['Bibi Gurdev Kaur', 'ਬੀਬੀ ਗੁਰਦੇਵ ਕੌਰ'], q: ['Canada ton chithi aayi, angrezi ch. Parh ke dass, ki likheya.', 'A letter came from Canada, in English. Read it to me, what does it say?', 'ਕੈਨੇਡਾ ਤੋਂ ਚਿੱਠੀ ਆਈ, ਅੰਗਰੇਜ਼ੀ ’ਚ। ਪੜ੍ਹ ਕੇ ਦੱਸ, ਕੀ ਲਿਖਿਆ।'],
    a: [[['Read it slowly and write the answer with her', 'ਹੌਲੀ ਹੌਲੀ ਪੜ੍ਹੋ ਤੇ ਉਹਦੇ ਨਾਲ ਜਵਾਬ ਲਿਖੋ'], { trust: 4 }, ['Pota pass ho gaya! Te tu mera jawaab vi likh ditta. Jeonda reh.', 'My grandson passed! And you wrote my answer too. Bless you.', 'ਪੋਤਾ ਪਾਸ ਹੋ ਗਿਆ! ਤੇ ਤੂੰ ਮੇਰਾ ਜਵਾਬ ਵੀ ਲਿਖ ਦਿੱਤਾ। ਜਿਉਂਦਾ ਰਹਿ।']],
      [['Read it quickly, you are busy', 'ਛੇਤੀ ਪੜ੍ਹੋ, ਕੰਮ ਬਹੁਤ ਏ'], { trust: 1 }, ['Achha, pass ho gaya. Chal, tu ja, kamm kar.', 'Oh, he passed. Go on then, go to your work.', 'ਅੱਛਾ, ਪਾਸ ਹੋ ਗਿਆ। ਚੱਲ, ਤੂੰ ਜਾ, ਕੰਮ ਕਰ।']]] },
  { id: 'buffalo', who: ['Gurnam', 'ਗੁਰਨਾਮ'], q: ['Meri majh bimaar ae. Dangar doctor shehron nahi aaunda.', 'My buffalo is ill. The vet won’t come out from town.', 'ਮੇਰੀ ਮੱਝ ਬਿਮਾਰ ਏ। ਡੰਗਰ ਡਾਕਟਰ ਸ਼ਹਿਰੋਂ ਨਹੀਂ ਆਉਂਦਾ।'],
    a: [[['Phone the vet as sarpanch and pay his trip (₹500)', 'ਸਰਪੰਚ ਬਣ ਕੇ ਡਾਕਟਰ ਨੂੰ ਫ਼ੋਨ ਕਰੋ ਤੇ ਕਿਰਾਇਆ ਦਿਓ (₹500)'], { money: -500, trust: 5 }, ['Doctor aa gaya, majh uth khadi hoyi! Pehla dudh tere ghar.', 'The vet came and the buffalo is on her feet! The first milk goes to your house.', 'ਡਾਕਟਰ ਆ ਗਿਆ, ਮੱਝ ਉੱਠ ਖੜ੍ਹੀ ਹੋਈ! ਪਹਿਲਾ ਦੁੱਧ ਤੇਰੇ ਘਰ।']],
      [['Send him to Bebe for a home remedy', 'ਘਰੇਲੂ ਨੁਸਖ਼ੇ ਲਈ ਬੇਬੇ ਕੋਲ ਭੇਜੋ'], { trust: 2 }, ['Bebe ne ajwain te gur ditta. Thodi theek ae.', 'Bebe gave ajwain and gur. She is a little better.', 'ਬੇਬੇ ਨੇ ਅਜਵਾਇਣ ਤੇ ਗੁੜ ਦਿੱਤਾ। ਥੋੜ੍ਹੀ ਠੀਕ ਏ।']]] },
  { id: 'study', who: ['Simran', 'ਸਿਮਰਨ'], q: ['Main college jaana chaundi aan, par bus savere chhe vaje jaandi.', 'I want to go to college, but the bus leaves at six in the morning.', 'ਮੈਂ ਕਾਲਜ ਜਾਣਾ ਚਾਹੁੰਦੀ ਆਂ, ਪਰ ਬੱਸ ਸਵੇਰੇ ਛੇ ਵਜੇ ਜਾਂਦੀ।'],
    a: [[['Ask the bus depot for a later stop, with the panchayat’s letter', 'ਪੰਚਾਇਤ ਦੀ ਚਿੱਠੀ ਨਾਲ ਡਿਪੋ ਤੋਂ ਦੇਰ ਵਾਲਾ ਗੇੜਾ ਮੰਗੋ'], { trust: 6 }, ['Hun ath vaje vi bus rukdi! Pind diyan saariyan kudiyan parhangiyan.', 'Now the bus stops at eight too! All the girls of the pind will study.', 'ਹੁਣ ਅੱਠ ਵਜੇ ਵੀ ਬੱਸ ਰੁਕਦੀ! ਪਿੰਡ ਦੀਆਂ ਸਾਰੀਆਂ ਕੁੜੀਆਂ ਪੜ੍ਹਨਗੀਆਂ।']],
      [['Tell her the six o’clock bus builds character', 'ਕਹੋ ਛੇ ਵਜੇ ਦੀ ਬੱਸ ਨਾਲ ਹੌਸਲਾ ਬਣਦਾ'], { trust: -1 }, ['Hausla taan hai ji. Neend nahi.', 'I have the courage, ji. It’s the sleep I don’t have.', 'ਹੌਸਲਾ ਤਾਂ ਹੈ ਜੀ। ਨੀਂਦ ਨਹੀਂ।']]] },
];
export const pickRequest = (sp, rnd = Math.random) => { const left = REQUESTS.filter(r => r.id !== sp.lastReq); const r = left[Math.floor(rnd() * left.length)]; sp.lastReq = r.id; return r; };

/** Campaign visits: five doors, each with its own worry. The answer moves the count (doors) and sometimes a family. */
export const DOORS = [
  { who: ['Chachi Mohinder', 'ਚਾਚੀ ਮਹਿੰਦਰ'], q: ['Vote taan de devangi. Par gali ch paani khada rehnda, us da ki?', 'I’ll give you my vote. But the water stands in our gali, what about that?', 'ਵੋਟ ਤਾਂ ਦੇ ਦੇਵਾਂਗੀ। ਪਰ ਗਲੀ ’ਚ ਪਾਣੀ ਖੜ੍ਹਾ ਰਹਿੰਦਾ, ਉਸ ਦਾ ਕੀ?'],
    a: [[['A covered drain, first thing', 'ਸਭ ਤੋਂ ਪਹਿਲਾਂ ਢਕੀ ਨਾਲੀ'], { doors: 2 }, ['Changa. Yaad rakhangi.', 'Good. I will remember that.', 'ਚੰਗਾ। ਯਾਦ ਰੱਖਾਂਗੀ।']], [['Everything will be fine, don’t worry', 'ਸਭ ਠੀਕ ਹੋ ਜਾਊ, ਫ਼ਿਕਰ ਨਾ ਕਰੋ'], { doors: 0 }, ['Eh taan har koi kehnda.', 'That’s what everyone says.', 'ਇਹ ਤਾਂ ਹਰ ਕੋਈ ਕਹਿੰਦਾ।']]] },
  { who: ['Gurnam', 'ਗੁਰਨਾਮ'], q: ['Jinda kehnda ae tu shehr da banda ae, pind nu ki jaane.', 'Jinda says you’re a city man, what do you know of the pind.', 'ਜਿੰਦਾ ਕਹਿੰਦਾ ਏ ਤੂੰ ਸ਼ਹਿਰ ਦਾ ਬੰਦਾ ਏਂ, ਪਿੰਡ ਨੂੰ ਕੀ ਜਾਣੇ।'],
    a: [[['Show him your hands: mud from the khet', 'ਹੱਥ ਵਿਖਾਓ: ਖੇਤ ਦੀ ਮਿੱਟੀ'], { doors: 2 }, ['Haha! Mitti naal bhareyan hath. Theek ae, manneya.', 'Haha! Hands full of soil. All right, I believe you.', 'ਹਾਹਾ! ਮਿੱਟੀ ਨਾਲ ਭਰੇ ਹੱਥ। ਠੀਕ ਏ, ਮੰਨਿਆ।']], [['Say Jinda is worse', 'ਕਹੋ ਜਿੰਦਾ ਹੋਰ ਮਾੜਾ ਏ'], { doors: -1 }, ['Dujeyan nu maada kehna sokha hunda, puttar.', 'Calling others bad is easy, son.', 'ਦੂਜਿਆਂ ਨੂੰ ਮਾੜਾ ਕਹਿਣਾ ਸੌਖਾ ਹੁੰਦਾ, ਪੁੱਤਰ।']]] },
  { who: ['Simran', 'ਸਿਮਰਨ'], q: ['Kudiyan layi ki karoge? Pind ch library vi nahi.', 'What will you do for the girls? There isn’t even a library in the pind.', 'ਕੁੜੀਆਂ ਲਈ ਕੀ ਕਰੋਗੇ? ਪਿੰਡ ’ਚ ਲਾਇਬ੍ਰੇਰੀ ਵੀ ਨਹੀਂ।'],
    a: [[['A library in the panchayat ghar, with you choosing the books', 'ਪੰਚਾਇਤ ਘਰ ’ਚ ਲਾਇਬ੍ਰੇਰੀ, ਕਿਤਾਬਾਂ ਤੁਸੀਂ ਚੁਣੋ'], { doors: 2, back: 'youth' }, ['Sach? Main list bana ke rakhdi aan!', 'Really? I’ll make a list right now!', 'ਸੱਚ? ਮੈਂ ਲਿਸਟ ਬਣਾ ਕੇ ਰੱਖਦੀ ਆਂ!']], [['Girls should help at home first', 'ਕੁੜੀਆਂ ਪਹਿਲਾਂ ਘਰ ਦਾ ਕੰਮ ਵੇਖਣ'], { doors: -2, oppose: 'youth' }, ['Achha ji. Saari gali nu dass devangi.', 'I see, ji. I’ll tell the whole gali.', 'ਅੱਛਾ ਜੀ। ਸਾਰੀ ਗਲੀ ਨੂੰ ਦੱਸ ਦੇਵਾਂਗੀ।']]] },
  { who: ['Baba Sohan Singh', 'ਬਾਬਾ ਸੋਹਣ ਸਿੰਘ'], q: ['Tera Bapu sarpanch si, imaandar bandaa. Tu vi ohi jeha ain?', 'Your Bapu was sarpanch, an honest man. Are you the same?', 'ਤੇਰਾ ਬਾਪੂ ਸਰਪੰਚ ਸੀ, ਇਮਾਨਦਾਰ ਬੰਦਾ। ਤੂੰ ਵੀ ਓਹੀ ਜਿਹਾ ਏਂ?'],
    a: [[['I’m trying to be, Babaji. Watch me and judge', 'ਕੋਸ਼ਿਸ਼ ਕਰਦਾ ਹਾਂ, ਬਾਬਾ ਜੀ। ਵੇਖ ਕੇ ਪਰਖਿਓ'], { doors: 2, back: 'elders' }, ['Nimrata vi Bapu wali ae. Vote tera.', 'You have your Bapu’s humility too. My vote is yours.', 'ਨਿਮਰਤਾ ਵੀ ਬਾਪੂ ਵਾਲੀ ਏ। ਵੋਟ ਤੇਰੀ।']], [['Better than him!', 'ਉਸ ਤੋਂ ਵੀ ਵਧੀਆ!'], { doors: 0 }, ['Haha, dekhange. Bapu sunega taan hasega.', 'Haha, we’ll see. Your Bapu will laugh when he hears that.', 'ਹਾਹਾ, ਵੇਖਾਂਗੇ। ਬਾਪੂ ਸੁਣੇਗਾ ਤਾਂ ਹੱਸੇਗਾ।']]] },
  { who: ['Jaspal', 'ਜਸਪਾਲ'], q: ['Jinde de bande sharbat te mithai vand rahe ne. Tu ki vandega?', 'Jinda’s people are handing out sharbat and sweets. What will you hand out?', 'ਜਿੰਦੇ ਦੇ ਬੰਦੇ ਸ਼ਰਬਤ ਤੇ ਮਿਠਾਈ ਵੰਡ ਰਹੇ ਨੇ। ਤੂੰ ਕੀ ਵੰਡੇਂਗਾ?'],
    a: [[['Nothing. Votes are not bought', 'ਕੁਝ ਨਹੀਂ। ਵੋਟਾਂ ਖ਼ਰੀਦੀਆਂ ਨਹੀਂ ਜਾਂਦੀਆਂ'], { doors: 2, back: 'elders' }, ['Sidhi gall. Eh gall pasand aayi.', 'Straight talk. I like that.', 'ਸਿੱਧੀ ਗੱਲ। ਇਹ ਗੱਲ ਪਸੰਦ ਆਈ।']], [['Boxes of laddoo for every house (₹3,000)', 'ਹਰ ਘਰ ਲਈ ਲੱਡੂਆਂ ਦਾ ਡੱਬਾ (₹3,000)'], { money: -3000, sweets: 1, oppose: 'elders' }, ['Laddoo taan mithe ne. Par bazurg kehnde, eh vi Jinde wali gall.', 'The laddoo are sweet. But the elders say it’s the same as Jinda.', 'ਲੱਡੂ ਤਾਂ ਮਿੱਠੇ ਨੇ। ਪਰ ਬਜ਼ੁਰਗ ਕਹਿੰਦੇ, ਇਹ ਵੀ ਜਿੰਦੇ ਵਾਲੀ ਗੱਲ।']]] },
];
