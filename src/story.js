import { ui } from './ui.js';
import { line } from './quests.js';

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
