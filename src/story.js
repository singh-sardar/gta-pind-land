import { ui } from './ui.js';
import { line, voice, NAMES } from './quests.js';
import { t } from './i18n.js';
import { spots, houses, PLACES } from './layout.js';
import { door } from './jobs.js';
import { ACTS, DOORS, SITTING_EVERY, GRANT, state, back, oppose, backs, apply, tally, standAt, pickCases, pickRequest, openProjects, build } from './saga.js';

/*  La storia: da contadino a sarpanch. Primo capitolo: guadagnarsi la fiducia del pind (save.trust, da 0 a 100). */
const S1 = ['The word of the sath', 'ਸੱਥ ਦੀ ਗੱਲ'];
export const story = [
  { ch: S1, title: ['Bapu’s question', 'ਬਾਪੂ ਦਾ ਸਵਾਲ'], text: ['Bapu ji has something on his mind. Sit with him under the bohar tree.', 'ਬਾਪੂ ਜੀ ਦੇ ਮਨ ’ਚ ਕੋਈ ਗੱਲ ਹੈ। ਬੋਹੜ ਹੇਠ ਉਸ ਕੋਲ ਬੈਠ।'], at: g => g.npc.bapu.pos, on: 'bapu',
    done: async g => {
      const k = await ui.say([line('bapu', 'Sarpanch sahib hun thakk gaye ne. Agle saal chona ne.', 'Our sarpanch is tired now. There are elections next year.', 'ਸਰਪੰਚ ਸਾਹਿਬ ਹੁਣ ਥੱਕ ਗਏ ਨੇ। ਅਗਲੇ ਸਾਲ ਚੋਣਾਂ ਨੇ।'), line('bapu', 'Tera dada kehnda si: pind da kamm, apna kamm.', 'Your grandfather used to say: the pind’s work is our own work.', 'ਤੇਰਾ ਦਾਦਾ ਕਹਿੰਦਾ ਸੀ: ਪਿੰਡ ਦਾ ਕੰਮ, ਆਪਣਾ ਕੰਮ।'),
        line('me', 'Tusi ki keh rahe o, Bapu ji?', 'What are you saying, Bapu ji?', 'ਤੁਸੀਂ ਕੀ ਕਹਿ ਰਹੇ ਓ, ਬਾਪੂ ਜੀ?', [['Me, sarpanch?', 1], ['I only want to help the pind.', 2]])]);
      if (k === 2) g.trust(3);
      return ui.say([line('bapu', 'Kursi mangi nahi jaandi, kamaayi jaandi ae. Pehlan lokan da dukh sun.', 'That chair is not asked for, it is earned. First listen to people’s troubles.', 'ਕੁਰਸੀ ਮੰਗੀ ਨਹੀਂ ਜਾਂਦੀ, ਕਮਾਈ ਜਾਂਦੀ ਏ। ਪਹਿਲਾਂ ਲੋਕਾਂ ਦਾ ਦੁੱਖ ਸੁਣ।'), line('bapu', 'Chacha Nihala pareshaan ae. Uhdi kanak sukk rahi ae.', 'Chacha Nihala is worried. His wheat is drying up.', 'ਚਾਚਾ ਨਿਹਾਲਾ ਪਰੇਸ਼ਾਨ ਏ। ਉਹਦੀ ਕਣਕ ਸੁੱਕ ਰਹੀ ਏ।')]);
    } },
  { ch: S1, title: ['Dry wheat', 'ਸੁੱਕੀ ਕਣਕ'], text: ['Find Chacha Nihala by his wheat, near the tubewell.', 'ਟਿਊਬਵੈੱਲ ਕੋਲ, ਕਣਕ ਦੇ ਕੰਢੇ ਚਾਚਾ ਨਿਹਾਲਾ ਨੂੰ ਮਿਲ।'], at: g => g.npc.chacha.pos, on: 'chacha',
    done: () => ui.say([line('chacha', 'Ki dassan puttar, meri motor sarh gayi. Mistri do hafte baad aauga.', 'What can I say, son, my motor burnt out. The mechanic comes in two weeks.', 'ਕੀ ਦੱਸਾਂ ਪੁੱਤਰ, ਮੇਰੀ ਮੋਟਰ ਸੜ ਗਈ। ਮਿਸਤਰੀ ਦੋ ਹਫ਼ਤੇ ਬਾਅਦ ਆਊਗਾ।'), line('me', 'Chacha, saadi motor kihdi ae? Hune chalaunda.', 'Chacha, whose motor is ours, if not yours? I’ll start it now.', 'ਚਾਚਾ, ਸਾਡੀ ਮੋਟਰ ਕੀਹਦੀ ਏ? ਹੁਣੇ ਚਲਾਉਂਦਾ।')]) },
  { ch: S1, title: ['Water for a neighbour', 'ਗੁਆਂਢੀ ਲਈ ਪਾਣੀ'], text: ['Start the Bhangal motor so the water reaches Chacha’s wheat.', 'ਭੰਗਲਾਂ ਦੀ ਮੋਟਰ ਚਲਾ, ਪਾਣੀ ਚਾਚੇ ਦੀ ਕਣਕ ਤੱਕ ਪਹੁੰਚੇ।'], at: g => g.spots.starter, on: 'starter',
    done: async g => { g.setPump(true); await ui.say([line('chacha', 'Jeonda reh! Paani nahi, jaan paa ditti.', 'Bless you! That’s not water, that’s life.', 'ਜਿਉਂਦਾ ਰਹਿ! ਪਾਣੀ ਨਹੀਂ, ਜਾਨ ਪਾ ਦਿੱਤੀ।')]); g.trust(10); } },
  { ch: S1, title: ['Bibi’s empty house', 'ਬੀਬੀ ਦਾ ਖ਼ਾਲੀ ਘਰ'], text: ['Bebe wants a word about Bibi Gurdev Kaur.', 'ਬੇਬੇ ਨੇ ਬੀਬੀ ਗੁਰਦੇਵ ਕੌਰ ਬਾਰੇ ਗੱਲ ਕਰਨੀ ਹੈ।'], at: g => g.npc.bebe.pos, on: 'bebe',
    done: () => ui.say([line('bebe', 'Gurdev Kaur da munda Canada, nooh Canada. Ghar ch kalli baithi ae.', 'Gurdev Kaur’s son is in Canada, her daughter-in-law too. She sits at home alone.', 'ਗੁਰਦੇਵ ਕੌਰ ਦਾ ਮੁੰਡਾ ਕੈਨੇਡਾ, ਨੂੰਹ ਕੈਨੇਡਾ। ਘਰ ’ਚ ਕੱਲੀ ਬੈਠੀ ਏ।'), line('bebe', 'Aah lassi de aa, te do gallan vi kar aayin.', 'Take her this lassi, and stay for a chat.', 'ਆਹ ਲੱਸੀ ਦੇ ਆ, ਤੇ ਦੋ ਗੱਲਾਂ ਵੀ ਕਰ ਆਈਂ।')]) },
  { ch: S1, title: ['Lassi and a chat', 'ਲੱਸੀ ਤੇ ਦੋ ਗੱਲਾਂ'], text: ['Carry the lassi to Bibi Gurdev Kaur on the main gali. Walk gently.', 'ਵੱਡੀ ਗਲੀ ਵਿੱਚ ਬੀਬੀ ਗੁਰਦੇਵ ਕੌਰ ਨੂੰ ਲੱਸੀ ਦੇ। ਹੌਲੀ ਤੁਰ।'], at: g => g.npc.bibi.pos, on: 'bibi', enter: g => g.carryLassi(true),
    done: async g => {
      const full = g.lassi > 0.5; g.carryLassi(false);
      await ui.say([line('bibi', 'Aa puttar, baith. Kinne din ho gaye kise da munh vekheya.', 'Come, son, sit. It has been days since I saw a face.', 'ਆ ਪੁੱਤਰ, ਬੈਠ। ਕਿੰਨੇ ਦਿਨ ਹੋ ਗਏ ਕਿਸੇ ਦਾ ਮੂੰਹ ਵੇਖਿਆਂ।'), full ? line('bibi', 'Te lassi vi bhari hoyi! Bebe nu kahin, jug jug jeeve.', 'And the glass is full too! Tell your Bebe, may she live long.', 'ਤੇ ਲੱਸੀ ਵੀ ਭਰੀ ਹੋਈ! ਬੇਬੇ ਨੂੰ ਕਹੀਂ, ਜੁਗ ਜੁਗ ਜੀਵੇ।') : line('bibi', 'Lassi raah ch pee gaya? Koi na, tu aa gaya, ehi bahut.', 'Did you drink it on the way? Never mind, you came, that is plenty.', 'ਲੱਸੀ ਰਾਹ ’ਚ ਪੀ ਗਿਆ? ਕੋਈ ਨਾ, ਤੂੰ ਆ ਗਿਆ, ਇਹੀ ਬਹੁਤ।')]);
      const k = await ui.say([line('bibi', 'Phone te munda disda taan ae, par awaaz nahi aundi.', 'I can see my boy on the phone, but there is no sound.', 'ਫ਼ੋਨ ’ਤੇ ਮੁੰਡਾ ਦਿਸਦਾ ਤਾਂ ਏ, ਪਰ ਆਵਾਜ਼ ਨਹੀਂ ਆਉਂਦੀ।', [['Turn the volume up for her.', 1], ['Promise to come every Sunday.', 2]])]);
      await ui.say([k === 1 ? line('bibi', 'Aa gayi awaaz! Tu taan engineer niklya.', 'I can hear him! You turned out to be an engineer.', 'ਆ ਗਈ ਆਵਾਜ਼! ਤੂੰ ਤਾਂ ਇੰਜੀਨੀਅਰ ਨਿਕਲਿਆ।') : line('bibi', 'Main saag bana ke rakhungi.', 'I’ll have saag ready.', 'ਮੈਂ ਸਾਗ ਬਣਾ ਕੇ ਰੱਖੂੰਗੀ।')]); g.trust(full ? 10 : 7);
    } },
  { ch: S1, title: ['The dispute', 'ਝਗੜਾ'], text: ['Voices are rising at the sath: Taya Kartar and Chacha Nihala are arguing over the canal water. Go and listen.', 'ਸੱਥ ’ਚ ਰੌਲਾ ਪਿਆ ਹੈ: ਤਾਇਆ ਕਰਤਾਰ ਤੇ ਚਾਚਾ ਨਿਹਾਲਾ ਨਹਿਰੀ ਪਾਣੀ ’ਤੇ ਲੜ ਪਏ। ਜਾ ਕੇ ਸੁਣ।'], at: g => g.npc.taya.pos, on: 'taya', enter: g => g.place('chacha', -3.2, 5.6, 3.9),
    done: async g => {
      const k = await ui.say([line('taya', 'Paani di vaari meri si! Main raati do vaje uthya!', 'It was my turn for the water! I got up at two at night!', 'ਪਾਣੀ ਦੀ ਵਾਰੀ ਮੇਰੀ ਸੀ! ਮੈਂ ਰਾਤੀਂ ਦੋ ਵਜੇ ਉੱਠਿਆ!'), line('chacha', 'Te meri kanak? Oh ki hawa peevegi?', 'And my wheat? What will it drink, air?', 'ਤੇ ਮੇਰੀ ਕਣਕ? ਉਹ ਕੀ ਹਵਾ ਪੀਵੇਗੀ?'), line('taya', 'Tu dass Bhangala, kaun sahi ae?', 'You tell us, Bhangal, who is right?', 'ਤੂੰ ਦੱਸ ਭੰਗਲਾ, ਕੌਣ ਸਹੀ ਏ?', [['Write the turns down and split the night in half.', 1], ['Taya is the elder, the turn is his.', 2], ['Chacha’s wheat is dying, he goes first.', 3]])]);
      await ui.say(k === 1 ? [line('taya', 'Adhi raat meri, adhi uhdi… Gall taan sianapp di ae.', 'Half the night mine, half his… That does make sense.', 'ਅੱਧੀ ਰਾਤ ਮੇਰੀ, ਅੱਧੀ ਉਹਦੀ… ਗੱਲ ਤਾਂ ਸਿਆਣਪ ਦੀ ਏ।'), line('chacha', 'Chal Kartar, cha pilaa hun. Gussa thukk de.', 'Come on Kartar, buy me a tea. Let it go.', 'ਚੱਲ ਕਰਤਾਰ, ਚਾਹ ਪਿਲਾ ਹੁਣ। ਗੁੱਸਾ ਥੁੱਕ ਦੇ।')]
        : k === 2 ? [line('chacha', 'Theek ae. Vadda ae, main ki bolan.', 'Fine. He is the elder, what can I say.', 'ਠੀਕ ਏ। ਵੱਡਾ ਏ, ਮੈਂ ਕੀ ਬੋਲਾਂ।'), line('taya', 'Hmm. Jitt ke vi changa nahi lagga.', 'Hmm. I won, and it still doesn’t feel good.', 'ਹੂੰ। ਜਿੱਤ ਕੇ ਵੀ ਚੰਗਾ ਨਹੀਂ ਲੱਗਾ।')]
          : [line('taya', 'Te meri neend da ki? Chal, ek vaari.', 'And my sleep? All right, just this once.', 'ਤੇ ਮੇਰੀ ਨੀਂਦ ਦਾ ਕੀ? ਚੱਲ, ਇੱਕ ਵਾਰੀ।'), line('chacha', 'Tera ehsaan nahi bhulda, Kartar.', 'I won’t forget this, Kartar.', 'ਤੇਰਾ ਅਹਿਸਾਨ ਨਹੀਂ ਭੁੱਲਦਾ, ਕਰਤਾਰ।')]);
      g.trust(k === 1 ? 15 : 6);
    } },
  { ch: S1, title: ['Shukar', 'ਸ਼ੁਕਰ'], text: ['Go to the gurdwara, give thanks and ask for the good of all.', 'ਗੁਰਦੁਆਰੇ ਜਾ, ਸ਼ੁਕਰ ਕਰ ਤੇ ਸਰਬੱਤ ਦਾ ਭਲਾ ਮੰਗ।'], at: g => g.spots.gurdwara, on: 'gurdwara', enter: g => g.place('chacha'),
    done: g => g.quiet(['Sarbat da bhala: may everyone be well. You bow, then wash dishes in the langar until evening.', 'ਸਰਬੱਤ ਦਾ ਭਲਾ। ਤੂੰ ਮੱਥਾ ਟੇਕਦਾ ਹੈਂ, ਫਿਰ ਸ਼ਾਮ ਤੱਕ ਲੰਗਰ ’ਚ ਭਾਂਡੇ ਮਾਂਜਦਾ ਹੈਂ।']) },
  { ch: S1, title: ['What the pind says', 'ਪਿੰਡ ਕੀ ਕਹਿੰਦਾ'], text: ['Go back to Bapu ji at the sath.', 'ਸੱਥ ’ਚ ਬਾਪੂ ਜੀ ਕੋਲ ਵਾਪਸ ਜਾ।'], at: g => g.npc.bapu.pos, on: 'bapu',
    done: async g => {
      g.save.story = 1;
      await ui.say([g.save.trust >= 35 ? line('bapu', 'Sath ch aj ikko naa si: Bhangal. Lok tere te bharosa karan lagg paye.', 'There was only one name at the sath today: Bhangal. People are starting to trust you.', 'ਸੱਥ ’ਚ ਅੱਜ ਇੱਕੋ ਨਾਂ ਸੀ: ਭੰਗਲ। ਲੋਕ ਤੇਰੇ ’ਤੇ ਭਰੋਸਾ ਕਰਨ ਲੱਗ ਪਏ।') : line('bapu', 'Shuruaat changi ae puttar. Bharosa kanak vaang ugda, hauli hauli.', 'A good start, son. Trust grows like wheat, slowly.', 'ਸ਼ੁਰੂਆਤ ਚੰਗੀ ਏ ਪੁੱਤਰ। ਭਰੋਸਾ ਕਣਕ ਵਾਂਗ ਉੱਗਦਾ, ਹੌਲੀ ਹੌਲੀ।'),
        line('bapu', 'Chona dur ne. Kheti sambh, te pind da khayal rakh.', 'The elections are far off. Mind your farm, and keep an eye on the pind.', 'ਚੋਣਾਂ ਦੂਰ ਨੇ। ਖੇਤੀ ਸਾਂਭ, ਤੇ ਪਿੰਡ ਦਾ ਖ਼ਿਆਲ ਰੱਖ।')]);
    } },
];

/*  The saga: seven acts from the returning son to the sarpanch, then life as sarpanch (endless sittings and requests).
    It runs while the main quest is at "Mauj karo" (quests.js); the state is in save.saga (step) and save.sp (saga.js).
    A step can set g.sjump (next saga step) and `year` (starts a new farming year first). `loop` steps don't count in the progress. */
const A = ACTS, sp = g => state(g.save), near = (g, p, r) => Math.hypot(g.player.pos.x - p.x, g.player.pos.z - p.z) < r;
const spot = id => spots.find(s => s.id === id);
const HOUSES = [...houses].sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)), DOOR_AT = [4, 11, 19, 27, 36].map(i => door(HOUSES[i]));
/** Money and trust from a choice's effect. */
const effects = (g, r) => { if (r.money) { g.save.money += r.money; g.refreshStats(); } if (r.trust) g.trust(r.trust); };
/** A choice is off when it costs more than you or the fund have. */
const afford = (g, e) => (e.money ?? 0) + g.save.money < 0 || (e.fund ?? 0) + sp(g).fund < 0;
/** Asks a case, request or door: the answer changes save.sp, money and trust. */
async function hear(g, c) {
  const k = await ui.say([voice(c.who, c.q, c.a.map(([label, e], i) => [label, i, afford(g, e)]))]), [, e, reply] = c.a[k];
  effects(g, apply(sp(g), e)); await ui.say([voice(c.who, reply)]);
}
const choose = (g, who, l, list) => ui.say([voice(who, l, list.map(([label, v, off]) => [label, v, !!off]))]);

export const saga = [
  /* ---- Act I: coming home ---- */
  { act: 0, title: ['Bapu’s tin box', 'ਬਾਪੂ ਦਾ ਟੀਨ ਦਾ ਬਕਸਾ'], text: ['Bebe has been cleaning the store room. She wants to show you something.', 'ਬੇਬੇ ਨੇ ਸਟੋਰ ਦੀ ਸਫ਼ਾਈ ਕੀਤੀ ਹੈ। ਉਹ ਤੈਨੂੰ ਕੁਝ ਵਿਖਾਉਣਾ ਚਾਹੁੰਦੀ ਹੈ।'], at: g => g.npc.bebe.pos, on: 'bebe',
    done: () => ui.say([line('bebe', 'Puttar, ath saal tu Ludhiane factory ch kadhe. Hun ghar aaya ain, taan ghar di gall vi sun.', 'Son, you spent eight years in the Ludhiana factory. Now that you are home, hear the home’s story too.', 'ਪੁੱਤਰ, ਅੱਠ ਸਾਲ ਤੂੰ ਲੁਧਿਆਣੇ ਫ਼ੈਕਟਰੀ ’ਚ ਕੱਢੇ। ਹੁਣ ਘਰ ਆਇਆ ਏਂ, ਤਾਂ ਘਰ ਦੀ ਗੱਲ ਵੀ ਸੁਣ।'),
      line('bebe', 'Eh Bapu da purana bakasa. Vich ik photo ae, te dade vale killa di fard.', 'This is Bapu’s old tin box. There is a photo inside, and the land record of your grandfather’s killa.', 'ਇਹ ਬਾਪੂ ਦਾ ਪੁਰਾਣਾ ਬਕਸਾ। ਵਿੱਚ ਇੱਕ ਫ਼ੋਟੋ ਏ, ਤੇ ਦਾਦੇ ਵਾਲੇ ਕਿੱਲੇ ਦੀ ਫ਼ਰਦ।'),
      line('me', 'Photo ch eh chitte kurte wala kaun ae? Bapu ji?!', 'Who is this in the white kurta in the photo? Bapu ji?!', 'ਫ਼ੋਟੋ ’ਚ ਇਹ ਚਿੱਟੇ ਕੁੜਤੇ ਵਾਲਾ ਕੌਣ ਏ? ਬਾਪੂ ਜੀ?!'),
      line('bebe', 'Haan. Dus saal pind da sarpanch si tera Bapu. Aap puchh lai, mainu taan sharam aundi ae uhdi tareef karde.', 'Yes. Your Bapu was sarpanch of this pind for ten years. Ask him yourself, I get shy praising him.', 'ਹਾਂ। ਦਸ ਸਾਲ ਪਿੰਡ ਦਾ ਸਰਪੰਚ ਸੀ ਤੇਰਾ ਬਾਪੂ। ਆਪ ਪੁੱਛ ਲੈ, ਮੈਨੂੰ ਤਾਂ ਸ਼ਰਮ ਆਉਂਦੀ ਏ ਉਹਦੀ ਤਾਰੀਫ਼ ਕਰਦੇ।')]) },
  { act: 0, title: ['The old photo', 'ਪੁਰਾਣੀ ਫ਼ੋਟੋ'], text: ['Show the photo to Bapu ji at the sath.', 'ਸੱਥ ’ਚ ਬਾਪੂ ਜੀ ਨੂੰ ਫ਼ੋਟੋ ਵਿਖਾ।'], at: g => g.npc.bapu.pos, on: 'bapu',
    done: async g => {
      const k = await ui.say([line('bapu', 'Oho, eh kithon labbh gayi? Unni sau athanve. Navi panchayat, nave sapne.', 'Oho, where did you find this? Nineteen ninety-eight. A new panchayat, new dreams.', 'ਓਹੋ, ਇਹ ਕਿੱਥੋਂ ਲੱਭ ਗਈ? ਉੱਨੀ ਸੌ ਅਠਾਨਵੇਂ। ਨਵੀਂ ਪੰਚਾਇਤ, ਨਵੇਂ ਸੁਪਨੇ।'),
        line('me', 'Tusi kade dasseya kyon nahi?', 'Why did you never tell me?', 'ਤੁਸੀਂ ਕਦੇ ਦੱਸਿਆ ਕਿਉਂ ਨਹੀਂ?', [[['Why did you stop being sarpanch?', 'ਤੁਸੀਂ ਸਰਪੰਚੀ ਕਿਉਂ ਛੱਡੀ?'], 1], [['And dada’s killa in the record?', 'ਤੇ ਫ਼ਰਦ ਵਾਲਾ ਦਾਦੇ ਦਾ ਕਿੱਲਾ?'], 2]])]);
      await ui.say(k === 1 ? [line('bapu', 'Kursi bhaari hon lagg payi si. Ghar nu vela nahi si dinda. Te tu shehr tur gaya.', 'The chair had started to weigh on me. I gave the home no time. And then you left for the city.', 'ਕੁਰਸੀ ਭਾਰੀ ਹੋਣ ਲੱਗ ਪਈ ਸੀ। ਘਰ ਨੂੰ ਵੇਲਾ ਨਹੀਂ ਸੀ ਦਿੰਦਾ। ਤੇ ਤੂੰ ਸ਼ਹਿਰ ਤੁਰ ਗਿਆ।')]
        : [line('bapu', 'Jadon tu gaya, mere gode jawaab de gaye. Pichhla killa theke te de ditta.', 'When you left, my knees gave up. I leased out the back killa.', 'ਜਦੋਂ ਤੂੰ ਗਿਆ, ਮੇਰੇ ਗੋਡੇ ਜਵਾਬ ਦੇ ਗਏ। ਪਿਛਲਾ ਕਿੱਲਾ ਠੇਕੇ ’ਤੇ ਦੇ ਦਿੱਤਾ।')]);
      await ui.say([line('bapu', 'Pehlan khet nu bolan la. Khet bolu, taan pind vi sunu.', 'First make the khet speak. When the khet speaks, the pind listens.', 'ਪਹਿਲਾਂ ਖੇਤ ਨੂੰ ਬੋਲਣ ਲਾ। ਖੇਤ ਬੋਲੂ, ਤਾਂ ਪਿੰਡ ਵੀ ਸੁਣੂ।')]);
    } },
  { act: 0, year: true, title: ['Revive the khet', 'ਖੇਤ ਨੂੰ ਮੁੜ ਜਗਾਓ'], text: ['Bapu wants a full year of kheti from you. Sleep on the manji by day to start a new sowing season, and take the harvest to the mandi.', 'ਬਾਪੂ ਤੈਥੋਂ ਖੇਤੀ ਦਾ ਪੂਰਾ ਸਾਲ ਚਾਹੁੰਦਾ। ਦਿਨੇ ਮੰਜੀ ’ਤੇ ਸੌਂ ਕੇ ਨਵੀਂ ਬਿਜਾਈ ਸ਼ੁਰੂ ਕਰ, ਤੇ ਫ਼ਸਲ ਮੰਡੀ ਲੈ ਜਾ।'], at: g => g.spots.bed, on: 'sleep' },
  { act: 0, title: ['The khet speaks', 'ਖੇਤ ਬੋਲ ਪਿਆ'], text: ['A whole year of kheti is done. Tell Bapu ji at the sath.', 'ਖੇਤੀ ਦਾ ਪੂਰਾ ਸਾਲ ਹੋ ਗਿਆ। ਸੱਥ ’ਚ ਬਾਪੂ ਜੀ ਨੂੰ ਦੱਸ।'], at: g => g.npc.bapu.pos, on: 'bapu',
    done: async g => {
      await ui.say([line('bapu', 'Theka mukk gaya. Pichhla killa phir Bhangalan da. Dade di rooh khush hougi.', 'The lease is over. The back killa belongs to the Bhangals again. Your grandfather’s soul will be glad.', 'ਠੇਕਾ ਮੁੱਕ ਗਿਆ। ਪਿਛਲਾ ਕਿੱਲਾ ਫਿਰ ਭੰਗਲਾਂ ਦਾ। ਦਾਦੇ ਦੀ ਰੂਹ ਖ਼ੁਸ਼ ਹੋਊਗੀ।'),
        line('bapu', 'Sath ch lok puchhde, shehr wala munda tik jauga? Main keha, vekhde raho.', 'At the sath they ask, will the city boy stay? I said, keep watching.', 'ਸੱਥ ’ਚ ਲੋਕ ਪੁੱਛਦੇ, ਸ਼ਹਿਰ ਵਾਲਾ ਮੁੰਡਾ ਟਿਕ ਜਾਊ? ਮੈਂ ਕਿਹਾ, ਵੇਖਦੇ ਰਹੋ।')]);
      g.trust(4);
    } },

  /* ---- Act II: the people's work ---- */
  { act: 1, title: ['Hands for the pind', 'ਪਿੰਡ ਲਈ ਹੱਥ'], text: ['The pind measures a person by the help they give. Do three jobs for people (milk round at dawn, shop deliveries) and one sewa at the gurdwara.', 'ਪਿੰਡ ਬੰਦੇ ਨੂੰ ਉਹਦੀ ਮਦਦ ਨਾਲ ਮਿਣਦਾ। ਲੋਕਾਂ ਦੇ ਤਿੰਨ ਕੰਮ ਕਰ (ਸਵੇਰੇ ਦੁੱਧ ਦਾ ਗੇੜਾ, ਦੁਕਾਨ ਦਾ ਸਮਾਨ) ਤੇ ਗੁਰਦੁਆਰੇ ਇੱਕ ਸੇਵਾ।'], at: () => null,
    enter: g => { const s = sp(g); s.jobs0 ??= g.save.jobsDone | 0; s.sewa0 ??= g.save.day; },
    progress: g => (Math.min(3, (g.save.jobsDone | 0) - sp(g).jobs0) + ((g.save.sewa?.day ?? -1) >= sp(g).sewa0 ? 1 : 0)) / 4, tick: g => saga[g.save.saga].progress(g) >= 1,
    done: () => ui.say([line('taya', 'Suneya savere dudh vi vandda, te langar ch bhaande vi maanjda. Shehr wala nahi, pind wala ain.', 'I hear you deliver milk at dawn and wash dishes in the langar. You’re no city boy, you’re one of us.', 'ਸੁਣਿਆ ਸਵੇਰੇ ਦੁੱਧ ਵੀ ਵੰਡਦਾ, ਤੇ ਲੰਗਰ ’ਚ ਭਾਂਡੇ ਵੀ ਮਾਂਜਦਾ। ਸ਼ਹਿਰ ਵਾਲਾ ਨਹੀਂ, ਪਿੰਡ ਵਾਲਾ ਏਂ।')]) },
  { act: 1, title: ['Bibi’s pension', 'ਬੀਬੀ ਦੀ ਪੈਨਸ਼ਨ'], text: ['Bibi Gurdev Kaur looks worried. Ask her what is wrong.', 'ਬੀਬੀ ਗੁਰਦੇਵ ਕੌਰ ਫ਼ਿਕਰ ’ਚ ਹੈ। ਪੁੱਛ ਕੀ ਗੱਲ ਏ।'], at: g => g.npc.bibi.pos, on: 'bibi',
    done: async g => {
      const k = await ui.say([line('bibi', 'Puttar, vidhva pension band ho gayi. Bank vale kehnde, kaagaz poore nahi.', 'Child, my widow’s pension has stopped. The bank says my papers are not complete.', 'ਪੁੱਤਰ, ਵਿਧਵਾ ਪੈਨਸ਼ਨ ਬੰਦ ਹੋ ਗਈ। ਬੈਂਕ ਵਾਲੇ ਕਹਿੰਦੇ, ਕਾਗ਼ਜ਼ ਪੂਰੇ ਨਹੀਂ।'),
        line('me', 'Fikar na karo, Bibi ji.', 'Don’t worry, Bibi ji.', 'ਫ਼ਿਕਰ ਨਾ ਕਰੋ, ਬੀਬੀ ਜੀ।', [[['I’ll take you to the bank in town myself', 'ਮੈਂ ਆਪ ਤੁਹਾਨੂੰ ਸ਼ਹਿਰ ਬੈਂਕ ਲੈ ਜਾਵਾਂਗਾ'], 1], [['Give me the papers, I’ll fill them in tonight', 'ਕਾਗ਼ਜ਼ ਦਿਓ, ਅੱਜ ਰਾਤ ਭਰ ਦਿਆਂਗਾ'], 2]])]);
      if (k === 1) return ui.say([line('bibi', 'Sach? Main chunni badal ke aundi aan. Bus adde te mil.', 'Really? Let me change my chunni. Meet me at the bus adda.', 'ਸੱਚ? ਮੈਂ ਚੁੰਨੀ ਬਦਲ ਕੇ ਆਉਂਦੀ ਆਂ। ਬੱਸ ਅੱਡੇ ’ਤੇ ਮਿਲ।')]);
      await ui.say([line('bibi', 'Changa puttar. Kaagaz dhyaan naal bharin, mera naa angrezi ch lamba ae.', 'Good, child. Fill them in carefully, my name is long in English.', 'ਚੰਗਾ ਪੁੱਤਰ। ਕਾਗ਼ਜ਼ ਧਿਆਨ ਨਾਲ ਭਰੀਂ, ਮੇਰਾ ਨਾਂ ਅੰਗਰੇਜ਼ੀ ’ਚ ਲੰਮਾ ਏ।')]); g.trust(2); g.sjump = g.save.saga + 2;
    } },
  { act: 1, title: ['To the bus adda', 'ਬੱਸ ਅੱਡੇ ਵੱਲ'], text: ['Meet Bibi Gurdev Kaur at the bus adda on the main road.', 'ਵੱਡੀ ਸੜਕ ’ਤੇ ਬੱਸ ਅੱਡੇ ਬੀਬੀ ਗੁਰਦੇਵ ਕੌਰ ਨੂੰ ਮਿਲ।'], at: () => spot('bus'), tick: g => near(g, spot('bus'), 7),
    done: async g => {
      await ui.fade(t(['The bus is late, as always. In town the bank clerk finds the missing stamp in ten minutes.\nOn the way back Bibi tells the whole bus about you.', 'ਬੱਸ ਹਮੇਸ਼ਾ ਵਾਂਗ ਲੇਟ। ਸ਼ਹਿਰ ਬੈਂਕ ਵਾਲਾ ਦਸ ਮਿੰਟਾਂ ’ਚ ਰਹਿੰਦੀ ਮੋਹਰ ਲੱਭ ਲੈਂਦਾ।\nਮੁੜਦਿਆਂ ਬੀਬੀ ਸਾਰੀ ਬੱਸ ਨੂੰ ਤੇਰੀਆਂ ਗੱਲਾਂ ਸੁਣਾਉਂਦੀ।']));
      await ui.say([line('bibi', 'Pension vi chaalu, te saari gali diyan bibiyan nu pata lagg gaya ke Bhangalan da munda kive da ae.', 'The pension is back, and every woman in the gali now knows what the Bhangal boy is like.', 'ਪੈਨਸ਼ਨ ਵੀ ਚਾਲੂ, ਤੇ ਸਾਰੀ ਗਲੀ ਦੀਆਂ ਬੀਬੀਆਂ ਨੂੰ ਪਤਾ ਲੱਗ ਗਿਆ ਕਿ ਭੰਗਲਾਂ ਦਾ ਮੁੰਡਾ ਕਿਵੇਂ ਦਾ ਏ।')]);
      back(sp(g), 'women'); g.trust(5);
    } },
  { act: 1, title: ['Chacha’s worry', 'ਚਾਚੇ ਦਾ ਫ਼ਿਕਰ'], text: ['Chacha Nihala has not been to the sath for days. Find him by his wheat.', 'ਚਾਚਾ ਨਿਹਾਲਾ ਕਈ ਦਿਨਾਂ ਤੋਂ ਸੱਥ ਨਹੀਂ ਆਇਆ। ਕਣਕ ਕੋਲ ਲੱਭ।'], at: g => g.npc.chacha.pos, on: 'chacha',
    done: () => ui.say([line('chacha', 'Ki dassan. Lala ji da karza vadhda hi janda. Vyaaj utte vyaaj.', 'What can I say. My debt with Lala ji keeps growing. Interest on interest.', 'ਕੀ ਦੱਸਾਂ। ਲਾਲਾ ਜੀ ਦਾ ਕਰਜ਼ਾ ਵਧਦਾ ਹੀ ਜਾਂਦਾ। ਵਿਆਜ ਉੱਤੇ ਵਿਆਜ।'),
      line('chacha', 'Sharam aundi ae puttar. Tere Bapu nu na dassin.', 'I am ashamed, child. Don’t tell your Bapu.', 'ਸ਼ਰਮ ਆਉਂਦੀ ਏ ਪੁੱਤਰ। ਤੇਰੇ ਬਾਪੂ ਨੂੰ ਨਾ ਦੱਸੀਂ।'),
      line('me', 'Main Lala ji naal gall karda haan, mandi ch.', 'I will talk to Lala ji at the mandi.', 'ਮੈਂ ਲਾਲਾ ਜੀ ਨਾਲ ਗੱਲ ਕਰਦਾ ਹਾਂ, ਮੰਡੀ ’ਚ।')]) },
  { act: 1, title: ['Talk to Lala ji', 'ਲਾਲਾ ਜੀ ਨਾਲ ਗੱਲ'], text: ['Go to the mandi and talk to Lala ji about Chacha Nihala’s debt.', 'ਮੰਡੀ ਜਾ ਕੇ ਲਾਲਾ ਜੀ ਨਾਲ ਚਾਚੇ ਨਿਹਾਲੇ ਦੇ ਕਰਜ਼ੇ ਦੀ ਗੱਲ ਕਰ।'], at: g => g.npc.arhtiya.pos, on: 'arhtiya',
    done: async g => {
      const s = sp(g), k = await choose(g, NAMES.arhtiya, ['Nihale da hisaab? Vaddi rakam ae ji. Vyaaj vi mera haq ae.', 'Nihala’s account? It’s a big sum, ji. And the interest is my right.', 'ਨਿਹਾਲੇ ਦਾ ਹਿਸਾਬ? ਵੱਡੀ ਰਕਮ ਏ ਜੀ। ਵਿਆਜ ਵੀ ਮੇਰਾ ਹੱਕ ਏ।'],
        [[['Pay ₹5,000 of it yourself', '₹5,000 ਆਪ ਭਰ ਦਿਓ'], 1, g.save.money < 5000], [['Ask for a year without interest, on your word', 'ਆਪਣੀ ਜ਼ੁਬਾਨ ’ਤੇ ਬਿਨਾਂ ਵਿਆਜ ਇੱਕ ਸਾਲ ਮੰਗੋ'], 2], [['Say Chacha will sell his tractor', 'ਕਹੋ ਚਾਚਾ ਟਰੈਕਟਰ ਵੇਚ ਦੇਊ'], 3]]);
      if (k === 1) { g.save.money -= 5000; g.refreshStats(); back(s, 'chacha'); g.trust(4); return ui.say([line('arhtiya', 'Apne paiseyan naal guandhi da karza? Aj kal eh kaun karda!', 'Paying a neighbour’s debt with your own money? Who does that these days!', 'ਆਪਣੇ ਪੈਸਿਆਂ ਨਾਲ ਗੁਆਂਢੀ ਦਾ ਕਰਜ਼ਾ? ਅੱਜ ਕੱਲ੍ਹ ਇਹ ਕੌਣ ਕਰਦਾ!'), line('chacha', 'Puttar, eh ehsaan saari umar nahi bhulda.', 'Child, I will never forget this kindness.', 'ਪੁੱਤਰ, ਇਹ ਅਹਿਸਾਨ ਸਾਰੀ ਉਮਰ ਨਹੀਂ ਭੁੱਲਦਾ।')]); }
      if (k === 2 && g.save.trust >= 30) { back(s, 'chacha'); g.trust(3); return ui.say([line('arhtiya', 'Tere Bapu di zubaan te pind chalda si. Chal, tere te vi yakeen. Ik saal, vyaaj band.', 'The pind ran on your Bapu’s word. Fine, I trust yours too. One year, no interest.', 'ਤੇਰੇ ਬਾਪੂ ਦੀ ਜ਼ੁਬਾਨ ’ਤੇ ਪਿੰਡ ਚੱਲਦਾ ਸੀ। ਚੱਲ, ਤੇਰੇ ’ਤੇ ਵੀ ਯਕੀਨ। ਇੱਕ ਸਾਲ, ਵਿਆਜ ਬੰਦ।')]); }
      if (k === 2) return ui.say([line('arhtiya', 'Zubaan? Puttar, pind ch hale tainu jaanda kaun ae? Pehlan naa bana.', 'Your word? Child, who in the pind even knows you yet? First make a name.', 'ਜ਼ੁਬਾਨ? ਪੁੱਤਰ, ਪਿੰਡ ’ਚ ਹਾਲੇ ਤੈਨੂੰ ਜਾਣਦਾ ਕੌਣ ਏ? ਪਹਿਲਾਂ ਨਾਂ ਬਣਾ।'), line('chacha', 'Koshish taan kitti puttar. Rabb bhali karu.', 'At least you tried, child. God will help.', 'ਕੋਸ਼ਿਸ਼ ਤਾਂ ਕੀਤੀ ਪੁੱਤਰ। ਰੱਬ ਭਲੀ ਕਰੂ।')]);
      oppose(s, 'chacha'); g.trust(-3);
      return ui.say([line('arhtiya', 'Tractor vech ke karza? Theek ae, main sauda kar dinda.', 'Sell the tractor to pay? Fine, I’ll arrange the deal.', 'ਟਰੈਕਟਰ ਵੇਚ ਕੇ ਕਰਜ਼ਾ? ਠੀਕ ਏ, ਮੈਂ ਸੌਦਾ ਕਰ ਦਿੰਦਾ।'), line('chacha', 'Mera tractor? Tu taan mere naal gall vi nahi kitti.', 'My tractor? You didn’t even talk to me about it.', 'ਮੇਰਾ ਟਰੈਕਟਰ? ਤੂੰ ਤਾਂ ਮੇਰੇ ਨਾਲ ਗੱਲ ਵੀ ਨਹੀਂ ਕੀਤੀ।')]);
    } },

  /* ---- Act III: justice at the sath ---- */
  { act: 2, title: ['The vatt', 'ਵੱਟ ਦਾ ਰੌਲਾ'], text: ['Taya Kartar calls you to the sath: Jagtar and Gurmeet are quarrelling over the ridge between their fields.', 'ਤਾਇਆ ਕਰਤਾਰ ਸੱਥ ’ਚ ਸੱਦਦਾ: ਜਗਤਾਰ ਤੇ ਗੁਰਮੀਤ ਖੇਤਾਂ ਵਿਚਲੀ ਵੱਟ ’ਤੇ ਲੜ ਰਹੇ ਨੇ।'], at: g => g.npc.taya.pos, on: 'taya',
    done: async g => {
      const s = sp(g), k = await ui.say([line('taya', 'Aa, tu hi faisla kar. Sath ajj tere te chhaddi ae.', 'Come, you decide. Today the sath leaves it to you.', 'ਆ, ਤੂੰ ਹੀ ਫ਼ੈਸਲਾ ਕਰ। ਸੱਥ ਅੱਜ ਤੇਰੇ ’ਤੇ ਛੱਡੀ ਏ।'),
        line('jagtar', 'Gurmeet ne vaahi karde vatt ikk foot meri taraf kar layi!', 'While ploughing, Gurmeet moved the ridge a foot onto my side!', 'ਗੁਰਮੀਤ ਨੇ ਵਾਹੀ ਕਰਦੇ ਵੱਟ ਇੱਕ ਫੁੱਟ ਮੇਰੀ ਤਰਫ਼ ਕਰ ਲਈ!'),
        line('gurmeet', 'Jhooth! Vatt ohthe hi ae jithe mere dade ne paayi si.', 'Lies! The ridge is where my grandfather made it.', 'ਝੂਠ! ਵੱਟ ਓਥੇ ਹੀ ਏ ਜਿੱਥੇ ਮੇਰੇ ਦਾਦੇ ਨੇ ਪਾਈ ਸੀ।'),
        line('me', 'Suno dovein…', 'Listen, both of you…', 'ਸੁਣੋ ਦੋਵੇਂ…', [[['Bring the patwari’s old map and measure it together', 'ਪਟਵਾਰੀ ਦਾ ਪੁਰਾਣਾ ਨਕਸ਼ਾ ਲਿਆਓ ਤੇ ਰਲ ਕੇ ਮਿਣੋ'], 1], [['Split the foot: half each', 'ਫੁੱਟ ਵੰਡ ਲਓ: ਅੱਧਾ ਅੱਧਾ'], 2], [['Jagtar is older, his word stands', 'ਜਗਤਾਰ ਵੱਡਾ ਏ, ਉਹਦੀ ਗੱਲ ਮੰਨੋ'], 3]])]);
      if (k === 1) { back(s, 'jagtar'); back(s, 'gurmeet'); g.trust(6); return ui.say([line('gurmeet', 'Nakshe ch vatt… adh foot meri taraf si. Chal, mann leya. Sach sach ae.', 'On the map the ridge… was half a foot on my side. All right, I accept it. The truth is the truth.', 'ਨਕਸ਼ੇ ’ਚ ਵੱਟ… ਅੱਧਾ ਫੁੱਟ ਮੇਰੀ ਤਰਫ਼ ਸੀ। ਚੱਲ, ਮੰਨ ਲਿਆ। ਸੱਚ ਸੱਚ ਏ।'), line('taya', 'Kaagaz naal faisla, gusse naal nahi. Bapu varga dimaag ae.', 'Settled with paper, not with anger. You have your Bapu’s head.', 'ਕਾਗ਼ਜ਼ ਨਾਲ ਫ਼ੈਸਲਾ, ਗੁੱਸੇ ਨਾਲ ਨਹੀਂ। ਬਾਪੂ ਵਰਗਾ ਦਿਮਾਗ਼ ਏ।')]); }
      if (k === 2) { g.trust(3); return ui.say([line('jagtar', 'Adha adha… theek ae, rauala mukao.', 'Half each… fine, let’s end the noise.', 'ਅੱਧਾ ਅੱਧਾ… ਠੀਕ ਏ, ਰੌਲਾ ਮੁਕਾਓ।')]); }
      back(s, 'jagtar'); oppose(s, 'gurmeet');
      return ui.say([line('gurmeet', 'Vadda hon naal sach nahi ho janda. Eh gall yaad rakhunga.', 'Being older doesn’t make it true. I’ll remember this.', 'ਵੱਡਾ ਹੋਣ ਨਾਲ ਸੱਚ ਨਹੀਂ ਹੋ ਜਾਂਦਾ। ਇਹ ਗੱਲ ਯਾਦ ਰੱਖੂੰਗਾ।')]);
    } },
  { act: 2, title: ['The water turn', 'ਪਾਣੀ ਦੀ ਵਾਰੀ'], text: ['The farmers at the tail of the canal get no water: the head farmers take long turns. Bapu ji is waiting at the sath.', 'ਨਹਿਰ ਦੀ ਟੇਲ ਵਾਲਿਆਂ ਨੂੰ ਪਾਣੀ ਨਹੀਂ ਮਿਲਦਾ: ਮੋਹਰਲੇ ਲੰਮੀਆਂ ਵਾਰੀਆਂ ਲੈਂਦੇ ਨੇ। ਬਾਪੂ ਜੀ ਸੱਥ ’ਚ ਉਡੀਕਦੇ।'], at: g => g.npc.bapu.pos, on: 'bapu',
    done: async g => {
      const s = sp(g), k = await ui.say([line('bapu', 'Tail wale kehnde, saadi kanak pyaasi marrdi. Mohrle kehnde, paani pehlan saade khet ch aunda.', 'The tail-end farmers say their wheat dies of thirst. The head farmers say the water reaches their fields first.', 'ਟੇਲ ਵਾਲੇ ਕਹਿੰਦੇ, ਸਾਡੀ ਕਣਕ ਪਿਆਸੀ ਮਰਦੀ। ਮੋਹਰਲੇ ਕਹਿੰਦੇ, ਪਾਣੀ ਪਹਿਲਾਂ ਸਾਡੇ ਖੇਤ ’ਚ ਆਉਂਦਾ।'),
        line('me', 'Ki karaan?', 'What do I do?', 'ਕੀ ਕਰਾਂ?', [[['A written vaari by land size, on the gurdwara board', 'ਜ਼ਮੀਨ ਮੁਤਾਬਕ ਲਿਖੀ ਵਾਰੀ, ਗੁਰਦੁਆਰੇ ਦੇ ਬੋਰਡ ’ਤੇ'], 1], [['Keep the old way, don’t upset anyone', 'ਪੁਰਾਣਾ ਤਰੀਕਾ ਰਹੇ, ਕਿਸੇ ਨੂੰ ਨਾ ਛੇੜੋ'], 2], [['Give our own night turn to the tail this week', 'ਇਸ ਹਫ਼ਤੇ ਸਾਡੀ ਰਾਤ ਦੀ ਵਾਰੀ ਟੇਲ ਨੂੰ ਦਿਓ'], 3]])]);
      if (k === 1) { back(s, 'tail'); oppose(s, 'head'); g.trust(5); return ui.say([line('bapu', 'Likhi gall naal jhagda mukda. Mohrle gusse ne, par sach tere naal ae.', 'What is written ends quarrels. The head farmers are angry, but the truth is with you.', 'ਲਿਖੀ ਗੱਲ ਨਾਲ ਝਗੜਾ ਮੁੱਕਦਾ। ਮੋਹਰਲੇ ਗੁੱਸੇ ਨੇ, ਪਰ ਸੱਚ ਤੇਰੇ ਨਾਲ ਏ।')]); }
      if (k === 2) { back(s, 'head'); oppose(s, 'tail'); g.trust(-2); return ui.say([line('bapu', 'Kise nu na chhedna vi ik faisla hunda, puttar. Tail wale vi vote paunde ne.', 'Not upsetting anyone is also a decision, son. The tail-end farmers vote too.', 'ਕਿਸੇ ਨੂੰ ਨਾ ਛੇੜਨਾ ਵੀ ਇੱਕ ਫ਼ੈਸਲਾ ਹੁੰਦਾ, ਪੁੱਤਰ। ਟੇਲ ਵਾਲੇ ਵੀ ਵੋਟ ਪਾਉਂਦੇ ਨੇ।')]); }
      back(s, 'tail'); g.health = Math.max(0.6, (g.health ?? 1) - 0.05); g.trust(6);
      return ui.say([line('bapu', 'Apni kanak thodi pyaasi, par pind di raji. Eh sauda ghaate da nahi.', 'Our wheat a little thirsty, but the pind content. That’s not a losing deal.', 'ਆਪਣੀ ਕਣਕ ਥੋੜ੍ਹੀ ਪਿਆਸੀ, ਪਰ ਪਿੰਡ ਦਾ ਰਾਜ਼ੀ। ਇਹ ਸੌਦਾ ਘਾਟੇ ਦਾ ਨਹੀਂ।')]);
    } },
  { act: 2, title: ['The borrowed tractor', 'ਮੰਗਿਆ ਹੋਇਆ ਟਰੈਕਟਰ'], text: ['Jeeta borrowed Chacha Nihala’s tractor and brought it back with a broken hitch. Both are shouting at the sath.', 'ਜੀਤਾ ਚਾਚੇ ਨਿਹਾਲੇ ਦਾ ਟਰੈਕਟਰ ਮੰਗ ਕੇ ਲੈ ਗਿਆ ਤੇ ਟੁੱਟੀ ਹੁੱਕ ਨਾਲ ਮੋੜਿਆ। ਦੋਵੇਂ ਸੱਥ ’ਚ ਰੌਲਾ ਪਾ ਰਹੇ।'],
    at: g => g.npc.chacha.pos, on: 'chacha', enter: g => { g.place('chacha', -3.2, 5.6, 3.9); g.place('yaar', 3.4, 5.2, -2.4); },
    done: async g => {
      const s = sp(g), k = await ui.say([line('chacha', 'Tractor mangan aaya si, haan. Hun hook tutti, tenki khaali!', 'He came to borrow the tractor, yes. Now the hitch is broken and the tank is empty!', 'ਟਰੈਕਟਰ ਮੰਗਣ ਆਇਆ ਸੀ, ਹਾਂ। ਹੁਣ ਹੁੱਕ ਟੁੱਟੀ, ਟੈਂਕੀ ਖਾਲੀ!'),
        line('yaar', 'Hook pehlan hi dheeli si, veere! Tu taan jaanda mainu.', 'The hitch was already loose, brother! You know me.', 'ਹੁੱਕ ਪਹਿਲਾਂ ਹੀ ਢਿੱਲੀ ਸੀ, ਵੀਰੇ! ਤੂੰ ਤਾਂ ਜਾਣਦਾ ਮੈਨੂੰ।'),
        line('me', 'Chup karo dovein, gall sunno.', 'Quiet, both of you, listen.', 'ਚੁੱਪ ਕਰੋ ਦੋਵੇਂ, ਗੱਲ ਸੁਣੋ।', [[['Jeeta pays the welding, and I help him fix it', 'ਜੀਤਾ ਵੈਲਡਿੰਗ ਭਰੇ, ਤੇ ਮੈਂ ਠੀਕ ਕਰਨ ’ਚ ਮਦਦ ਕਰਾਂ'], 1], [['I’ll pay the repair myself (₹2,000)', 'ਮੁਰੰਮਤ ਮੈਂ ਆਪ ਭਰਾਂਗਾ (₹2,000)'], 2, g.save.money < 2000], [['Jeeta is my friend, he’s telling the truth', 'ਜੀਤਾ ਮੇਰਾ ਯਾਰ ਏ, ਸੱਚ ਬੋਲਦਾ'], 3]].map(c => [c[0], c[1], !!c[2]]))]);
      if (k === 1) { back(s, 'chacha'); g.trust(5); await ui.say([line('yaar', 'Theek ae, theek ae. Par diesel tu paayin!', 'Fine, fine. But you buy the diesel!', 'ਠੀਕ ਏ, ਠੀਕ ਏ। ਪਰ ਡੀਜ਼ਲ ਤੂੰ ਪਾਈਂ!'), line('chacha', 'Yaar nu vi sach keha. Eh gall vaddi ae.', 'You told the truth even to your friend. That’s a big thing.', 'ਯਾਰ ਨੂੰ ਵੀ ਸੱਚ ਕਿਹਾ। ਇਹ ਗੱਲ ਵੱਡੀ ਏ।')]); }
      else if (k === 2) { g.save.money -= 2000; g.refreshStats(); back(s, 'chacha'); back(s, 'yaar'); g.trust(2); await ui.say([line('taya', 'Jeb naal jhagde mukaoge taan jeb chhoti pai jaugi, puttar.', 'If you end every quarrel with your wallet, the wallet will run short, son.', 'ਜੇਬ ਨਾਲ ਝਗੜੇ ਮੁਕਾਓਗੇ ਤਾਂ ਜੇਬ ਛੋਟੀ ਪੈ ਜਾਊਗੀ, ਪੁੱਤਰ।')]); }
      else { back(s, 'yaar'); oppose(s, 'chacha'); g.trust(-4); await ui.say([line('chacha', 'Yaari pehlan, insaaf baad ch. Pind sab vekh reha.', 'Friendship first, justice later. The pind is watching.', 'ਯਾਰੀ ਪਹਿਲਾਂ, ਇਨਸਾਫ਼ ਬਾਅਦ ’ਚ। ਪਿੰਡ ਸਭ ਵੇਖ ਰਿਹਾ।')]); }
      g.place('chacha'); g.place('yaar');
    } },

  /* ---- Act IV: shaping the pind ---- */
  { act: 3, title: ['The old khuh', 'ਪੁਰਾਣਾ ਖੂਹ'], text: ['The old khuh across the nehr is full of rubbish and its wall is falling. Go and see it.', 'ਨਹਿਰੋਂ ਪਾਰ ਪੁਰਾਣਾ ਖੂਹ ਕੂੜੇ ਨਾਲ ਭਰਿਆ ਤੇ ਕੰਧ ਡਿੱਗ ਰਹੀ। ਜਾ ਕੇ ਵੇਖ।'], at: () => spot('khuh'), tick: g => near(g, spot('khuh'), 10),
    done: async g => {
      const s = sp(g), k = await choose(g, NAMES.taya, ['Ethe main tairna sikheya si. Hun vekh, kooda hi kooda.', 'I learned to swim here. Look at it now, nothing but rubbish.', 'ਇੱਥੇ ਮੈਂ ਤੈਰਨਾ ਸਿੱਖਿਆ ਸੀ। ਹੁਣ ਵੇਖ, ਕੂੜਾ ਹੀ ਕੂੜਾ।'],
        [[['Pay the mistri to rebuild the wall (₹10,000)', 'ਕੰਧ ਲਈ ਮਿਸਤਰੀ ਨੂੰ ਪੈਸੇ ਦਿਓ (₹10,000)'], 1, g.save.money < 10000], [[`Call a sewa day with the young men${g.save.trust < 30 ? ' (needs trust 30)' : ''}`, `ਮੁੰਡਿਆਂ ਨਾਲ ਸੇਵਾ ਦਾ ਦਿਨ${g.save.trust < 30 ? ' (ਭਰੋਸਾ 30 ਚਾਹੀਦਾ)' : ''}`], 2, g.save.trust < 30], [['Leave it for now', 'ਹਾਲੇ ਰਹਿਣ ਦਿਓ'], 0]]);
      if (k === 0) { g.sjump = g.save.saga; return ui.toast(t(['The khuh waits. Come back when you can.', 'ਖੂਹ ਉਡੀਕਦਾ। ਜਦੋਂ ਹੋ ਸਕੇ ਮੁੜ ਆਈਂ।'])); }
      if (k === 1) { g.save.money -= 10000; g.refreshStats(); g.trust(3); }
      else { await ui.fade(t(['Sunday morning. Twenty young men come with kahis and baskets. Nobody is paid: it is sewa.\nBy evening the khuh shines and Taya tells swimming stories till dark.', 'ਐਤਵਾਰ ਸਵੇਰ। ਵੀਹ ਮੁੰਡੇ ਕਹੀਆਂ ਤੇ ਟੋਕਰੀਆਂ ਲੈ ਕੇ ਆਉਂਦੇ। ਕਿਸੇ ਨੂੰ ਪੈਸਾ ਨਹੀਂ: ਇਹ ਸੇਵਾ ਹੈ।\nਸ਼ਾਮ ਤੱਕ ਖੂਹ ਚਮਕ ਪੈਂਦਾ ਤੇ ਤਾਇਆ ਹਨੇਰੇ ਤੱਕ ਤੈਰਨ ਦੀਆਂ ਕਹਾਣੀਆਂ ਸੁਣਾਉਂਦਾ।'])); back(s, 'youth'); g.trust(6); }
      s.built.push('khuh'); ui.toast(t(['The old khuh is restored', 'ਪੁਰਾਣਾ ਖੂਹ ਸੰਵਰ ਗਿਆ']), 5000);
    } },
  { act: 3, title: ['Masterji’s school', 'ਮਾਸਟਰ ਜੀ ਦਾ ਸਕੂਲ'], text: ['Masterji at the village school has a problem. Walk to the school.', 'ਪਿੰਡ ਦੇ ਸਕੂਲ ਵਾਲੇ ਮਾਸਟਰ ਜੀ ਨੂੰ ਕੋਈ ਮੁਸ਼ਕਲ ਹੈ। ਸਕੂਲ ਤੱਕ ਜਾ।'], at: () => spot('school'), tick: g => near(g, spot('school'), 12),
    done: async g => {
      const s = sp(g), women = backs(s, 'women');
      await ui.say([line('masterji', 'Aa puttar! Teri aakhri desk ajj vi ethe ae, naa khuneya hoya.', 'Come, child! Your last desk is still here, with your name carved on it.', 'ਆ ਪੁੱਤਰ! ਤੇਰੀ ਆਖ਼ਰੀ ਡੈਸਕ ਅੱਜ ਵੀ ਇੱਥੇ ਏ, ਨਾਂ ਖੁਣਿਆ ਹੋਇਆ।'), line('masterji', 'Par hun adhe bache farsh te baithde. Benchan di lorh ae.', 'But now half the children sit on the floor. We need benches.', 'ਪਰ ਹੁਣ ਅੱਧੇ ਬੱਚੇ ਫ਼ਰਸ਼ ’ਤੇ ਬੈਠਦੇ। ਬੈਂਚਾਂ ਦੀ ਲੋੜ ਏ।')]);
      const k = await choose(g, NAMES.masterji, ['Kive karange?', 'How shall we do it?', 'ਕਿਵੇਂ ਕਰਾਂਗੇ?'], [[['Donate ₹8,000 for benches', 'ਬੈਂਚਾਂ ਲਈ ₹8,000 ਦਿਓ'], 1, g.save.money < 8000], [[`Ask Bibi Gurdev Kaur’s son in Canada${women ? '' : ' (help Bibi first)'}`, `ਬੀਬੀ ਗੁਰਦੇਵ ਕੌਰ ਦੇ ਕੈਨੇਡਾ ਵਾਲੇ ਪੁੱਤਰ ਨੂੰ ਪੁੱਛੋ${women ? '' : ' (ਪਹਿਲਾਂ ਬੀਬੀ ਦੀ ਮਦਦ)'}`], 2, !women], [['Build them with the carpenter as sewa', 'ਤਰਖਾਣ ਨਾਲ ਸੇਵਾ ਵਜੋਂ ਬਣਾਓ'], 3, g.save.trust < 40], [['Not now', 'ਹਾਲੇ ਨਹੀਂ'], 0]]);
      if (k === 0) return void (g.sjump = g.save.saga);
      if (k === 1) { g.save.money -= 8000; g.refreshStats(); g.trust(3); }
      if (k === 2) { await ui.say([line('bibi', 'Mera munda kehnda, pind de school layi? Bench vi, pakhe vi bhejunga!', 'My son says, for the pind’s school? He’ll send benches and fans too!', 'ਮੇਰਾ ਮੁੰਡਾ ਕਹਿੰਦਾ, ਪਿੰਡ ਦੇ ਸਕੂਲ ਲਈ? ਬੈਂਚ ਵੀ, ਪੱਖੇ ਵੀ ਭੇਜੂੰਗਾ!')]); g.trust(5); }
      if (k === 3) { await ui.fade(t(['Three evenings of sawing and sanding with the carpenter. The children paint their names on the new benches.', 'ਤਰਖਾਣ ਨਾਲ ਤਿੰਨ ਸ਼ਾਮਾਂ ਆਰੀ ਤੇ ਰੰਦਾ। ਬੱਚੇ ਨਵੇਂ ਬੈਂਚਾਂ ’ਤੇ ਆਪਣੇ ਨਾਂ ਲਿਖਦੇ।'])); back(s, 'youth'); g.trust(6); }
      back(s, 'masterji'); s.built.push('benches'); await ui.say([line('masterji', 'Shabash! Hun koi bacha farsh te nahi baithuga.', 'Well done! Now no child will sit on the floor.', 'ਸ਼ਾਬਾਸ਼! ਹੁਣ ਕੋਈ ਬੱਚਾ ਫ਼ਰਸ਼ ’ਤੇ ਨਹੀਂ ਬੈਠੂਗਾ।')]);
    } },
  { act: 3, title: ['Lights in the gali', 'ਗਲੀ ’ਚ ਚਾਨਣ'], text: ['The galis are dark at night. Talk to Bapu ji at the sath about street lamps.', 'ਰਾਤ ਨੂੰ ਗਲੀਆਂ ’ਚ ਹਨੇਰਾ। ਸੱਥ ’ਚ ਬਾਪੂ ਜੀ ਨਾਲ ਬੱਤੀਆਂ ਦੀ ਗੱਲ ਕਰ।'], at: g => g.npc.bapu.pos, on: 'bapu',
    done: async g => {
      const s = sp(g), k = await choose(g, NAMES.bapu, ['Saade vele lalteen si. Hun solar aa gaya, par paisa kaun laau?', 'In our day we had lanterns. Now there is solar, but who will pay?', 'ਸਾਡੇ ਵੇਲੇ ਲਾਲਟੈਨ ਸੀ। ਹੁਣ ਸੋਲਰ ਆ ਗਿਆ, ਪਰ ਪੈਸਾ ਕੌਣ ਲਾਊ?'],
        [[['Pay for six solar lamps yourself (₹18,000)', 'ਛੇ ਸੋਲਰ ਬੱਤੀਆਂ ਆਪ ਲਵਾਓ (₹18,000)'], 1, g.save.money < 18000], [[`A petition to the block office, signed by the pind${g.save.trust < 40 ? ' (needs trust 40)' : ''}`, `ਬਲਾਕ ਦਫ਼ਤਰ ਨੂੰ ਅਰਜ਼ੀ, ਪਿੰਡ ਦੇ ਦਸਤਖ਼ਤਾਂ ਨਾਲ${g.save.trust < 40 ? ' (ਭਰੋਸਾ 40 ਚਾਹੀਦਾ)' : ''}`], 2, g.save.trust < 40], [['Not now', 'ਹਾਲੇ ਨਹੀਂ'], 0]]);
      if (k === 0) return void (g.sjump = g.save.saga);
      if (k === 1) { g.save.money -= 18000; g.refreshStats(); g.trust(5); }
      else { await ui.fade(t(['You go door to door with the petition. Ninety signatures and thumbprints. A month later the block sends the lamps.', 'ਅਰਜ਼ੀ ਲੈ ਕੇ ਘਰ ਘਰ। ਨੱਬੇ ਦਸਤਖ਼ਤ ਤੇ ਅੰਗੂਠੇ। ਮਹੀਨੇ ਬਾਅਦ ਬਲਾਕ ਬੱਤੀਆਂ ਭੇਜ ਦਿੰਦਾ।'])); g.trust(4); }
      s.built.push('lamps'); await ui.say([line('bapu', 'Chaanan ho gaya. Hun bibiyan raati vi befikar turan.', 'There is light now. The women can walk without worry at night.', 'ਚਾਨਣ ਹੋ ਗਿਆ। ਹੁਣ ਬੀਬੀਆਂ ਰਾਤੀਂ ਵੀ ਬੇਫ਼ਿਕਰ ਤੁਰਨ।')]);
    } },

  /* ---- Act V: the campaign ---- */
  { act: 4, title: ['The elders ask', 'ਬਜ਼ੁਰਗਾਂ ਦੀ ਅਰਜ਼'], text: ['The panchayat election is coming. The elders are waiting for you at the sath.', 'ਪੰਚਾਇਤ ਦੀਆਂ ਚੋਣਾਂ ਆ ਰਹੀਆਂ। ਬਜ਼ੁਰਗ ਸੱਥ ’ਚ ਤੇਰੀ ਉਡੀਕ ਕਰਦੇ।'], at: g => g.npc.bapu.pos, on: 'bapu', progress: g => Math.min(1, g.save.trust / standAt(sp(g))),
    done: async g => {
      const need = standAt(sp(g));
      if (g.save.trust < need) { g.sjump = g.save.saga; return ui.say([line('bapu', `Hale nahi, puttar. Pind da bharosa hor chahida (${g.save.trust} / ${need}). Kamm karda reh.`, `Not yet, son. You need more of the pind’s trust (${g.save.trust} / ${need}). Keep working.`, `ਹਾਲੇ ਨਹੀਂ, ਪੁੱਤਰ। ਪਿੰਡ ਦਾ ਭਰੋਸਾ ਹੋਰ ਚਾਹੀਦਾ (${g.save.trust} / ${need})। ਕੰਮ ਕਰਦਾ ਰਹਿ।`)]); }
      const k = await ui.say([line('balwant', 'Main hun thakk gaya. Pind nu navi umar da sarpanch chahida.', 'I am tired now. The pind needs a sarpanch of a new generation.', 'ਮੈਂ ਹੁਣ ਥੱਕ ਗਿਆ। ਪਿੰਡ ਨੂੰ ਨਵੀਂ ਉਮਰ ਦਾ ਸਰਪੰਚ ਚਾਹੀਦਾ।'),
        line('taya', 'Jinda vi khada ho reha, paise wala. Par sath tera naa lendi ae.', 'Jinda is standing too, a man with money. But the sath says your name.', 'ਜਿੰਦਾ ਵੀ ਖੜ੍ਹਾ ਹੋ ਰਿਹਾ, ਪੈਸੇ ਵਾਲਾ। ਪਰ ਸੱਥ ਤੇਰਾ ਨਾਂ ਲੈਂਦੀ ਏ।'),
        line('bapu', 'Kursi mangi nahi jaandi, yaad ae? Hun pind aap de reha.', 'That chair is not asked for, remember? Now the pind itself is offering it.', 'ਕੁਰਸੀ ਮੰਗੀ ਨਹੀਂ ਜਾਂਦੀ, ਯਾਦ ਏ? ਹੁਣ ਪਿੰਡ ਆਪ ਦੇ ਰਿਹਾ।', [[['I will stand, with your blessing', 'ਤੁਹਾਡੇ ਅਸ਼ੀਰਵਾਦ ਨਾਲ ਖੜ੍ਹਾਂਗਾ'], 1], [['Not yet, give me time', 'ਹਾਲੇ ਨਹੀਂ, ਥੋੜ੍ਹਾ ਵੇਲਾ ਦਿਓ'], 2]])]);
      if (k === 2) { g.sjump = g.save.saga; return ui.say([line('bapu', 'Koi gall nahi. Jadon dil kare, sath ethe hi ae.', 'No matter. When you’re ready, the sath is right here.', 'ਕੋਈ ਗੱਲ ਨਹੀਂ। ਜਦੋਂ ਦਿਲ ਕਰੇ, ਸੱਥ ਇੱਥੇ ਹੀ ਏ।')]); }
      await ui.say([line('balwant', 'Bole So Nihal!', 'Bole So Nihal!', 'ਬੋਲੇ ਸੋ ਨਿਹਾਲ!'), line('taya', 'Sat Sri Akal! Hun kamm shuru.', 'Sat Sri Akal! Now the work begins.', 'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ! ਹੁਣ ਕੰਮ ਸ਼ੁਰੂ।')]);
    } },
  { act: 4, title: ['Bebe’s blessing', 'ਬੇਬੇ ਦੀ ਅਸੀਸ'], text: ['Go home and tell Bebe you are standing.', 'ਘਰ ਜਾ ਕੇ ਬੇਬੇ ਨੂੰ ਦੱਸ ਕਿ ਤੂੰ ਚੋਣ ਲੜ ਰਿਹਾ ਹੈਂ।'], at: g => g.npc.bebe.pos, on: 'bebe',
    done: () => ui.say([line('bebe', 'Main jaandi si. Aah lai, tere Bapu da chitta kurta. Isse ch uh pehli chona jitteya si.', 'I knew it. Here, your Bapu’s white kurta. He won his first election in it.', 'ਮੈਂ ਜਾਣਦੀ ਸੀ। ਆਹ ਲੈ, ਤੇਰੇ ਬਾਪੂ ਦਾ ਚਿੱਟਾ ਕੁੜਤਾ। ਇਸੇ ’ਚ ਉਹ ਪਹਿਲੀ ਚੋਣ ਜਿੱਤਿਆ ਸੀ।'),
      line('bebe', 'Bas ik gall: jitt ke vi ghar roti khaan aunda rahin.', 'Just one thing: even if you win, keep coming home to eat.', 'ਬੱਸ ਇੱਕ ਗੱਲ: ਜਿੱਤ ਕੇ ਵੀ ਘਰ ਰੋਟੀ ਖਾਣ ਆਉਂਦਾ ਰਹੀਂ।')]) },
  { act: 4, title: ['Ardas', 'ਅਰਦਾਸ'], text: ['Go to the gurdwara before the campaign. Ask for strength to serve, not for victory.', 'ਮੁਹਿੰਮ ਤੋਂ ਪਹਿਲਾਂ ਗੁਰਦੁਆਰੇ ਜਾ। ਜਿੱਤ ਨਹੀਂ, ਸੇਵਾ ਦਾ ਬਲ ਮੰਗ।'], at: g => g.spots.gurdwara, on: 'gurdwara',
    done: g => g.quiet(['You bow and stand for the ardas: strength to serve, and the good of all.', 'ਤੂੰ ਮੱਥਾ ਟੇਕਦਾ ਹੈਂ ਤੇ ਅਰਦਾਸ ’ਚ ਖੜ੍ਹਦਾ ਹੈਂ: ਸੇਵਾ ਦਾ ਬਲ, ਤੇ ਸਰਬੱਤ ਦਾ ਭਲਾ।']) },
  ...DOORS.map((d, n) => ({ act: 4, title: [`Door to door (${n + 1}/5)`, `ਘਰ ਘਰ (${n + 1}/5)`], text: ['Visit the households and listen to them. The marker shows the next door.', 'ਘਰਾਂ ’ਚ ਜਾ ਤੇ ਲੋਕਾਂ ਦੀ ਸੁਣ। ਨਿਸ਼ਾਨ ਅਗਲਾ ਦਰਵਾਜ਼ਾ ਵਿਖਾਉਂਦਾ।'], at: () => DOOR_AT[n], tick: g => near(g, DOOR_AT[n], 3), done: g => hear(g, d) })),
  { act: 4, title: ['Face to face', 'ਆਹਮੋ ਸਾਹਮਣੇ'], text: ['Jinda has come to the sath. The pind wants to hear you both. Talk to Taya Kartar.', 'ਜਿੰਦਾ ਸੱਥ ’ਚ ਆਇਆ ਹੈ। ਪਿੰਡ ਦੋਵਾਂ ਨੂੰ ਸੁਣਨਾ ਚਾਹੁੰਦਾ। ਤਾਏ ਕਰਤਾਰ ਨਾਲ ਗੱਲ ਕਰ।'], at: g => g.npc.taya.pos, on: 'taya',
    done: async g => {
      const s = sp(g), k = await ui.say([line('jinda', 'Sat Sri Akal ji. Munda changa ae, par kursi tajarbe di mangdi ae.', 'Sat Sri Akal ji. The boy is good, but the chair asks for experience.', 'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ ਜੀ। ਮੁੰਡਾ ਚੰਗਾ ਏ, ਪਰ ਕੁਰਸੀ ਤਜਰਬਾ ਮੰਗਦੀ ਏ।'),
        line('jinda', 'Main pind nu navi sadak, navi tanki te har ghar nu kamm devanga.', 'I will give the pind a new road, a new water tank and work for every house.', 'ਮੈਂ ਪਿੰਡ ਨੂੰ ਨਵੀਂ ਸੜਕ, ਨਵੀਂ ਟੈਂਕੀ ਤੇ ਹਰ ਘਰ ਨੂੰ ਕੰਮ ਦੇਵਾਂਗਾ।'),
        line('taya', 'Hun tu bol, Bhangal.', 'Now you speak, Bhangal.', 'ਹੁਣ ਤੂੰ ਬੋਲ, ਭੰਗਲ।', [[['A free tubewell connection for every house!', 'ਹਰ ਘਰ ਨੂੰ ਮੁਫ਼ਤ ਟਿਊਬਵੈੱਲ ਕੁਨੈਕਸ਼ਨ!'], 1], [['Only what the panchayat can do: drains, lamps, the school', 'ਸਿਰਫ਼ ਓਹੀ ਜੋ ਪੰਚਾਇਤ ਕਰ ਸਕਦੀ: ਨਾਲੀਆਂ, ਬੱਤੀਆਂ, ਸਕੂਲ'], 2], [['You know me and my Bapu. Judge us by our work', 'ਤੁਸੀਂ ਮੈਨੂੰ ਤੇ ਮੇਰੇ ਬਾਪੂ ਨੂੰ ਜਾਣਦੇ ਹੋ। ਕੰਮ ਵੇਖ ਕੇ ਪਰਖੋ'], 3]])]);
      s.promise = k === 1 ? 'tubewell' : k === 2 ? 'honest' : 'name';
      await ui.say(k === 1 ? [line('taya', 'Taaliyan taan vajjiyan… par bazurg ik dooje val vekh rahe ne.', 'There was applause… but the elders are looking at each other.', 'ਤਾੜੀਆਂ ਤਾਂ ਵੱਜੀਆਂ… ਪਰ ਬਜ਼ੁਰਗ ਇੱਕ ਦੂਜੇ ਵੱਲ ਵੇਖ ਰਹੇ ਨੇ।')]
        : k === 2 ? [line('balwant', 'Chhoti gall, sachi gall. Eh sarpanch di boli ae.', 'A small promise, an honest one. That is how a sarpanch speaks.', 'ਛੋਟੀ ਗੱਲ, ਸੱਚੀ ਗੱਲ। ਇਹ ਸਰਪੰਚ ਦੀ ਬੋਲੀ ਏ।')]
          : [line('bapu', '(Bapu ji says nothing, but he sits a little straighter.)', '(Bapu ji says nothing, but he sits a little straighter.)', '(ਬਾਪੂ ਜੀ ਕੁਝ ਨਹੀਂ ਬੋਲਦੇ, ਪਰ ਥੋੜ੍ਹਾ ਸਿੱਧੇ ਹੋ ਕੇ ਬਹਿ ਜਾਂਦੇ।)')]);
      await ui.say([line('jinda', 'Chalo, faisla pind karu. Jo vi jitte, pind jitte.', 'Well, the pind will decide. Whoever wins, let the pind win.', 'ਚੱਲੋ, ਫ਼ੈਸਲਾ ਪਿੰਡ ਕਰੂ। ਜੋ ਵੀ ਜਿੱਤੇ, ਪਿੰਡ ਜਿੱਤੇ।')]);
    } },
  { act: 4, title: ['The night before', 'ਚੋਣਾਂ ਤੋਂ ਪਹਿਲੀ ਰਾਤ'], text: ['Voting is tomorrow. Go home and sleep on the manji.', 'ਕੱਲ੍ਹ ਵੋਟਾਂ ਨੇ। ਘਰ ਜਾ ਕੇ ਮੰਜੀ ’ਤੇ ਸੌਂ ਜਾ।'], at: g => g.spots.bed, on: 'sleep', enter: g => { sp(g).eve ??= g.save.day; }, tick: g => g.save.day > sp(g).eve,
    done: async g => {
      if (g.save.day <= sp(g).eve) await ui.fade(t(['You hardly sleep. At dawn the loudspeaker of the gurdwara announces: voting at the school, from eight.', 'ਨੀਂਦ ਮਸਾਂ ਆਉਂਦੀ। ਤੜਕੇ ਗੁਰਦੁਆਰੇ ਦਾ ਸਪੀਕਰ ਬੋਲਦਾ: ਵੋਟਾਂ ਸਕੂਲ ’ਚ, ਅੱਠ ਵਜੇ ਤੋਂ।']), () => { g.save.day++; g.save.clock = 7.5; g.refreshStats(); });
      delete sp(g).eve;
    } },

  /* ---- Act VI: election day ---- */
  { act: 5, title: ['Election day', 'ਚੋਣਾਂ ਦਾ ਦਿਨ'], text: ['The whole pind queues at the school. Go and cast your vote.', 'ਸਾਰਾ ਪਿੰਡ ਸਕੂਲ ’ਚ ਕਤਾਰ ’ਚ ਹੈ। ਜਾ ਕੇ ਵੋਟ ਪਾ।'], at: () => spot('school'), tick: g => near(g, spot('school'), 12),
    done: async g => {
      const s = sp(g);
      await ui.fade(t(['The queue winds round the school yard: elders on sticks, brides in new suits, boys voting for the first time.\nInk on your finger, the ballot in the box.', 'ਸਕੂਲ ਦੇ ਵਿਹੜੇ ’ਚ ਲੰਮੀ ਕਤਾਰ: ਖੂੰਡੀਆਂ ਵਾਲੇ ਬਜ਼ੁਰਗ, ਨਵੇਂ ਸੂਟਾਂ ’ਚ ਨੂੰਹਾਂ, ਪਹਿਲੀ ਵਾਰੀ ਵੋਟ ਪਾਉਂਦੇ ਮੁੰਡੇ।\nਉਂਗਲ ’ਤੇ ਸਿਆਹੀ, ਪਰਚੀ ਡੱਬੇ ’ਚ।']), null, 2600);
      const r = tally(s, g.save.trust, Math.round(Math.random() * 6 - 3));
      await ui.fade(t([`Evening. Counting in the classroom, everyone pressed at the windows.\nBhangal ${r.you}, Jinda ${r.rival}.`, `ਸ਼ਾਮ। ਜਮਾਤ ’ਚ ਗਿਣਤੀ, ਸਾਰੇ ਬਾਰੀਆਂ ਨਾਲ ਲੱਗੇ।\nਭੰਗਲ ${r.you}, ਜਿੰਦਾ ${r.rival}।`]), () => { g.save.clock = 20.5; g.refreshStats(); }, 3000);
      s.result = [r.you, r.rival];
      if (!r.won) { s.lost++; g.sjump = saga.findIndex(x => x.lost); return ui.say([line('jinda', 'Vadhiya mukabla si, Bhangal. Tere bina main adha sarpanch haan. Saath dein?', 'It was a fine contest, Bhangal. Without you I am half a sarpanch. Will you help me?', 'ਵਧੀਆ ਮੁਕਾਬਲਾ ਸੀ, ਭੰਗਲ। ਤੇਰੇ ਬਿਨਾਂ ਮੈਂ ਅੱਧਾ ਸਰਪੰਚ ਹਾਂ। ਸਾਥ ਦੇਵੇਂਗਾ?')]); }
      s.won = 1; await ui.say([line('yaar', 'JITT GAYE! Bhangal sarpanch! Bole So Nihal!', 'WE WON! Bhangal is sarpanch! Bole So Nihal!', 'ਜਿੱਤ ਗਏ! ਭੰਗਲ ਸਰਪੰਚ! ਬੋਲੇ ਸੋ ਨਿਹਾਲ!'), line('taya', 'Sat Sri Akal! Dhol vajao, jaago kaddho!', 'Sat Sri Akal! Beat the dhol, bring out the jaago!', 'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ! ਢੋਲ ਵਜਾਓ, ਜਾਗੋ ਕੱਢੋ!'),
        line('jinda', 'Vadhaiyan, sarpanch sahib. Pind jitteya.', 'Congratulations, sarpanch sahib. The pind has won.', 'ਵਧਾਈਆਂ, ਸਰਪੰਚ ਸਾਹਿਬ। ਪਿੰਡ ਜਿੱਤਿਆ।')]);
    } },
  { act: 5, title: ['Jaago for the win', 'ਜਿੱਤ ਦੀ ਜਾਗੋ'], text: ['The women carry the lit jaago from the north gate to the shamiana. Walk with them; they wait if you fall behind.', 'ਬੀਬੀਆਂ ਜਗਦੀ ਜਾਗੋ ਉੱਤਰੀ ਦਰਵਾਜ਼ੇ ਤੋਂ ਸ਼ਾਮਿਆਨੇ ਤੱਕ ਲੈ ਕੇ ਜਾਂਦੀਆਂ। ਨਾਲ ਤੁਰ; ਪਿੱਛੇ ਰਹਿ ਗਿਆ ਤਾਂ ਉਡੀਕਣਗੀਆਂ।'],
    at: g => g.wedding.leadPos, enter: g => { couple(g, false); g.wedding.startJaago(); if (g.save.clock < 19) g.save.clock = 20.5; }, tick: g => g.wedding.arrived, progress: g => g.wedding.walked / 185,
    done: g => { g.wedding.jaago.forEach(n => { n.root.visible = false; }); g.wedding.party(true); return ui.say([line('bebe', 'Jaago aayi aa! Sarpanch di jaago!', 'The jaago is here! The sarpanch’s jaago!', 'ਜਾਗੋ ਆਈ ਆ! ਸਰਪੰਚ ਦੀ ਜਾਗੋ!')]); } },
  { act: 5, title: ['Jashan', 'ਜਸ਼ਨ'], text: ['The whole pind is at the shamiana. Dance bhangra with them.', 'ਸਾਰਾ ਪਿੰਡ ਸ਼ਾਮਿਆਨੇ ’ਚ ਹੈ। ਉਹਨਾਂ ਨਾਲ ਭੰਗੜਾ ਪਾ।'], at: g => g.wedding.spot('dance'), on: 'dance', enter: g => { couple(g, false); g.wedding.open(true); g.wedding.party(true); },
    done: async g => {
      const k = await g.dance();
      await ui.say([k > 0.6 ? line('yaar', 'Sarpanch ne vi dharti hila ditti!', 'Even the sarpanch shook the earth!', 'ਸਰਪੰਚ ਨੇ ਵੀ ਧਰਤੀ ਹਿਲਾ ਦਿੱਤੀ!') : line('yaar', 'Sarpanch sahib, faisle tusi changge karde ho, bhangra main sikha devanga.', 'Sarpanch sahib, you make good decisions. I’ll teach you bhangra.', 'ਸਰਪੰਚ ਸਾਹਿਬ, ਫ਼ੈਸਲੇ ਤੁਸੀਂ ਚੰਗੇ ਕਰਦੇ ਹੋ, ਭੰਗੜਾ ਮੈਂ ਸਿਖਾ ਦੇਵਾਂਗਾ।'),
        line('bapu', 'Puttar, ajj nach lai. Kall ton pind di chinta teri.', 'Son, dance tonight. From tomorrow the pind’s worries are yours.', 'ਪੁੱਤਰ, ਅੱਜ ਨੱਚ ਲੈ। ਕੱਲ੍ਹ ਤੋਂ ਪਿੰਡ ਦੀ ਚਿੰਤਾ ਤੇਰੀ।')]);
      await ui.fade(t(['The dhol plays until the stars fade.', 'ਤਾਰੇ ਫਿੱਕੇ ਪੈਣ ਤੱਕ ਢੋਲ ਵੱਜਦਾ ਰਿਹਾ।']), () => { g.wedding.party(false); g.wedding.open(false); couple(g, true); g.save.day++; g.save.clock = 7; g.refreshStats(); });
    } },

  /* ---- Act VII: sarpanch ---- */
  { act: 6, title: ['Shukrana', 'ਸ਼ੁਕਰਾਨਾ'], text: ['Go to the gurdwara and give thanks with the sangat.', 'ਗੁਰਦੁਆਰੇ ਜਾ ਕੇ ਸੰਗਤ ਨਾਲ ਸ਼ੁਕਰਾਨਾ ਕਰ।'], at: g => g.spots.gurdwara, on: 'gurdwara',
    done: g => g.quiet(['Shukrana ardas with the whole sangat. Then you serve langar to the pind that chose you.', 'ਸਾਰੀ ਸੰਗਤ ਨਾਲ ਸ਼ੁਕਰਾਨੇ ਦੀ ਅਰਦਾਸ। ਫਿਰ ਤੂੰ ਉਸ ਪਿੰਡ ਨੂੰ ਲੰਗਰ ਛਕਾਉਂਦਾ ਹੈਂ ਜਿਸਨੇ ਤੈਨੂੰ ਚੁਣਿਆ।']) },
  { act: 6, title: ['The register', 'ਪੰਚਾਇਤ ਦਾ ਰਜਿਸਟਰ'], text: ['The old sarpanch wants to hand you the panchayat register, at the sath with Bapu ji.', 'ਪੁਰਾਣਾ ਸਰਪੰਚ ਸੱਥ ’ਚ ਬਾਪੂ ਜੀ ਕੋਲ ਤੈਨੂੰ ਪੰਚਾਇਤ ਦਾ ਰਜਿਸਟਰ ਦੇਣਾ ਚਾਹੁੰਦਾ।'], at: g => g.npc.bapu.pos, on: 'bapu',
    done: async g => {
      const s = sp(g); s.fund = Math.max(s.fund, 20000); s.next = g.save.day + 1;
      await ui.say([line('balwant', 'Aah register, aah mohar, te aah fund: veeh hazaar. Har paisa likhin.', 'Here is the register, here the stamp, and here the fund: twenty thousand. Write down every rupee.', 'ਆਹ ਰਜਿਸਟਰ, ਆਹ ਮੋਹਰ, ਤੇ ਆਹ ਫ਼ੰਡ: ਵੀਹ ਹਜ਼ਾਰ। ਹਰ ਪੈਸਾ ਲਿਖੀਂ।'),
        line('bapu', 'Panchayat di baithak sath ch hougi, har do din baad. Lok apne dukh lai ke aunge.', 'The panchayat will sit at the sath every two days. People will bring their troubles.', 'ਪੰਚਾਇਤ ਦੀ ਬੈਠਕ ਸੱਥ ’ਚ ਹੋਊਗੀ, ਹਰ ਦੋ ਦਿਨ ਬਾਅਦ। ਲੋਕ ਆਪਣੇ ਦੁੱਖ ਲੈ ਕੇ ਆਉਣਗੇ।'),
        line('bapu', 'Te yaad rakhin: sarpanch pind da naukar hunda, maalik nahi.', 'And remember: a sarpanch is the pind’s servant, not its master.', 'ਤੇ ਯਾਦ ਰੱਖੀਂ: ਸਰਪੰਚ ਪਿੰਡ ਦਾ ਨੌਕਰ ਹੁੰਦਾ, ਮਾਲਕ ਨਹੀਂ।')]);
    } },
  { act: 6, loop: true, title: ['Someone needs the sarpanch', 'ਕਿਸੇ ਨੂੰ ਸਰਪੰਚ ਦੀ ਲੋੜ'], text: ['A villager has sent word. Go to the marked door.', 'ਕਿਸੇ ਨੇ ਸੁਨੇਹਾ ਭੇਜਿਆ। ਨਿਸ਼ਾਨ ਵਾਲੇ ਦਰਵਾਜ਼ੇ ਜਾ।'],
    enter: g => { const s = sp(g); s.reqHouse ??= Math.floor(Math.random() * HOUSES.length); }, at: g => door(HOUSES[sp(g).reqHouse ?? 0]), tick: g => near(g, door(HOUSES[sp(g).reqHouse ?? 0]), 3),
    done: async g => { await hear(g, pickRequest(sp(g))); delete sp(g).reqHouse; } },
  { act: 6, loop: true, title: ['Panchayat sitting', 'ਪੰਚਾਇਤ ਦੀ ਬੈਠਕ'], get text() { return ['The panchayat sits at the sath under the bohar. Be there when the day comes; until then the pind is yours.', 'ਪੰਚਾਇਤ ਸੱਥ ’ਚ ਬੋਹੜ ਹੇਠ ਬੈਠਦੀ ਹੈ। ਦਿਨ ਆਉਣ ’ਤੇ ਉੱਥੇ ਹੋਵੀਂ; ਉਦੋਂ ਤੱਕ ਪਿੰਡ ਤੇਰਾ ਹੈ।']; },
    at: () => PLACES.sath, progress: g => Math.min(1, 1 - (sp(g).next - g.save.day) / SITTING_EVERY), tick: g => g.save.day >= sp(g).next && g.save.clock >= 7 && g.save.clock < 20 && near(g, PLACES.sath, 9),
    done: async g => {
      const s = sp(g); s.fund += GRANT;
      await ui.say([line('balwant', `Baithak shuru. Block ton grant aayi: fund hun ₹${s.fund.toLocaleString('en-IN')}.`, `The sitting begins. A grant came from the block: the fund is now ₹${s.fund.toLocaleString('en-IN')}.`, `ਬੈਠਕ ਸ਼ੁਰੂ। ਬਲਾਕ ਤੋਂ ਗ੍ਰਾਂਟ ਆਈ: ਫ਼ੰਡ ਹੁਣ ₹${s.fund.toLocaleString('en-IN')}।`)]);
      for (const c of pickCases(s)) await hear(g, c);
      const open = openProjects(s);
      if (open.length) {
        const k = await choose(g, NAMES.balwant, [`Fund ch ₹${s.fund.toLocaleString('en-IN')} ne. Kihde kamm te laaiye?`, `There is ₹${s.fund.toLocaleString('en-IN')} in the fund. What shall we spend it on?`, `ਫ਼ੰਡ ’ਚ ₹${s.fund.toLocaleString('en-IN')} ਨੇ। ਕਿਹੜੇ ਕੰਮ ’ਤੇ ਲਾਈਏ?`],
          [...open.map(p => [[`${p.name[0]} (₹${p.cost.toLocaleString('en-IN')})`, `${p.name[1]} (₹${p.cost.toLocaleString('en-IN')})`], p.id, p.cost > s.fund]), [['Save the fund for now', 'ਹਾਲੇ ਫ਼ੰਡ ਬਚਾ ਕੇ ਰੱਖੋ'], '']]);
        if (k && build(s, k)) { g.trust(4); ui.toast(t(['Built: ', 'ਬਣ ਗਿਆ: ']) + t(open.find(p => p.id === k).name), 6000); }
      }
      s.cases++; s.next = g.save.day + SITTING_EVERY; g.sjump = saga.findIndex(x => x.loop);
      await ui.say([line('bapu', 'Baithak khatam. Cha piyo te ghar jao.', 'The sitting is over. Drink your tea and go home.', 'ਬੈਠਕ ਖ਼ਤਮ। ਚਾਹ ਪੀਓ ਤੇ ਘਰ ਜਾਓ।')]);
    } },

  /* ---- Losing is never the end: help the winner, earn more trust, and the pind asks again ---- */
  { act: 5, loop: true, lost: true, title: ['After the count', 'ਗਿਣਤੀ ਤੋਂ ਬਾਅਦ'], text: ['You lost. Bapu ji is waiting at the sath.', 'ਤੂੰ ਹਾਰ ਗਿਆ। ਬਾਪੂ ਜੀ ਸੱਥ ’ਚ ਉਡੀਕਦੇ।'], at: g => g.npc.bapu.pos, on: 'bapu',
    done: async g => {
      const k = await ui.say([line('bapu', 'Haar vi ik sabak ae, puttar. Main vi pehli vaari haareya si.', 'Losing is a lesson too, son. I lost my first time as well.', 'ਹਾਰ ਵੀ ਇੱਕ ਸਬਕ ਏ, ਪੁੱਤਰ। ਮੈਂ ਵੀ ਪਹਿਲੀ ਵਾਰੀ ਹਾਰਿਆ ਸੀ।'),
        line('bapu', 'Hun ki karega?', 'What will you do now?', 'ਹੁਣ ਕੀ ਕਰੇਂਗਾ?', [[['Help Jinda. The pind comes first', 'ਜਿੰਦੇ ਦਾ ਸਾਥ ਦਿਆਂਗਾ। ਪਿੰਡ ਪਹਿਲਾਂ'], 1], [['Go back to my khet for a while', 'ਕੁਝ ਚਿਰ ਆਪਣੇ ਖੇਤ ਮੁੜਾਂਗਾ'], 2]])]);
      if (k === 1) g.trust(5);
      await ui.say([line('bapu', k === 1 ? 'Eh gall sun ke pind hor vi tera hoyega.' : 'Khet kade dhokha nahi dinda. Te pind vekhda rehnda.', k === 1 ? 'When the pind hears that, it will be even more yours.' : 'The khet never lets you down. And the pind keeps watching.', k === 1 ? 'ਇਹ ਗੱਲ ਸੁਣ ਕੇ ਪਿੰਡ ਹੋਰ ਵੀ ਤੇਰਾ ਹੋਊਗਾ।' : 'ਖੇਤ ਕਦੇ ਧੋਖਾ ਨਹੀਂ ਦਿੰਦਾ। ਤੇ ਪਿੰਡ ਵੇਖਦਾ ਰਹਿੰਦਾ।')]);
    } },
  { act: 5, loop: true, title: ['Serve and wait', 'ਸੇਵਾ ਤੇ ਉਡੀਕ'], get text() { return ['Keep helping the pind: jobs, sewa, kheti. When the trust of the pind is high enough, there will be another election.', 'ਪਿੰਡ ਦੀ ਮਦਦ ਕਰਦਾ ਰਹਿ: ਕੰਮ, ਸੇਵਾ, ਖੇਤੀ। ਜਦੋਂ ਪਿੰਡ ਦਾ ਭਰੋਸਾ ਕਾਫ਼ੀ ਹੋਊ, ਫਿਰ ਚੋਣਾਂ ਆਉਣਗੀਆਂ।']; },
    at: () => null, progress: g => Math.min(1, g.save.trust / standAt(sp(g))), tick: g => g.save.trust >= standAt(sp(g)),
    done: async g => {
      const s = sp(g); Object.assign(s, { doors: 0, promise: null, sweets: 0 });
      await ui.say([line('taya', 'Khabar suni? Jinda Canada ja reha, nooh kol. Pind ch phir chona hongiyan!', 'Heard the news? Jinda is off to Canada, to his daughter-in-law. There will be a new election!', 'ਖ਼ਬਰ ਸੁਣੀ? ਜਿੰਦਾ ਕੈਨੇਡਾ ਜਾ ਰਿਹਾ, ਨੂੰਹ ਕੋਲ। ਪਿੰਡ ’ਚ ਫਿਰ ਚੋਣਾਂ ਹੋਣਗੀਆਂ!'), line('taya', 'Is vaari lok aap tera naa lai rahe ne.', 'This time people are saying your name on their own.', 'ਇਸ ਵਾਰੀ ਲੋਕ ਆਪ ਤੇਰਾ ਨਾਂ ਲੈ ਰਹੇ ਨੇ।')]);
      g.sjump = saga.findIndex(x => x.title[0] === 'The elders ask');
    } },
].map(s => ({ ...s, ch: A[s.act] }));

/** The couple on the wedding stage stays hidden during the victory party. */
function couple(g, v) { for (const n of g.wedding.people.slice(0, 2)) n.root.visible = v; }
