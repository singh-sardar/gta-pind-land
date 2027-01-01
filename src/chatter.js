/* Chiacchiere con chiunque: scene brevi, scelte per chi parla e per il momento. Modulo puro, senza DOM.
   Ogni battuta è [traslitterato, inglese, gurmukhi]; {a|b} = giocatore uomo|donna. Le battute si alternano, comincia chi abita il pind. */

/** Chi parla: e anziano, b bibi, y giovane, g ragazza, s negoziante, v sevadar, f contadino, n Nihang Singh della chhauni. */
const GROUP = { bapu: 'e', taya: 'e', ustad: 'e', chacha: 'ef', bebe: 'b', bibi: 'b', chachi: 'b', yaar: 'y', munda: 'y', kudi: 'g', arhtiya: 's', sevadar: 'v', kisaan: 'f', nihang: 'n' };
/** Personaggi della storia: niente scene che inventano loro una famiglia. */
const KNOWN = ['bapu', 'taya', 'ustad', 'chacha', 'bebe', 'bibi'];

/** Quando una scena è possibile. Un contesto vuoto lascia solo le scene senza condizioni. */
const WHEN = {
  dawn: c => c.hour >= 4 && c.hour < 8, night: c => c.hour >= 20 || c.hour < 4,
  rain: c => /drizzle|storm/.test(c.weather), fog: c => c.weather === 'dhund', wind: c => /breeze|andhi/.test(c.weather),
  heat: c => c.season === 2 && c.hour >= 11 && c.hour < 17 && /clear|breeze/.test(c.weather),
  sowing: c => c.season === 0, winter: c => c.season === 1, harvest: c => c.season === 2,
  rich: c => c.money >= 100000, poor: c => c.money < 1000, trusted: c => c.trust >= 25, stranger: c => c.trust < 5, land: c => c.fields > 0, job: c => !!c.job,
  sewa: c => !!c.sewa, wed: c => !!c.wed, gatka: c => !!c.gatka, girl: c => !!c.girl, boy: c => c.girl === false, sath: c => c.place === 'sath',
  crowd: (c, w) => !KNOWN.includes(w.type),
  backed: c => (c.sp?.backers?.length ?? 0) >= 3 && !c.sp?.won, sarpanch: c => !!c.sp?.won, lost: c => (c.sp?.lost ?? 0) > 0 && !c.sp?.won,
};

const ALL = [];
const scene = (who, when, ...parts) => ALL.push({ who, when: when.split(' ').filter(Boolean), lines: parts.filter(p => !Array.isArray(p[0])), ends: parts.filter(p => Array.isArray(p[0])) });

/* ---- Anziani ---- */
scene('e', '', ['Saade vele na motor si na bijli. Balad halat gerde si, te assi gaaunde si.', 'In our day there was no motor and no power. The oxen turned the well, and we sang.', 'ਸਾਡੇ ਵੇਲੇ ਨਾ ਮੋਟਰ ਸੀ ਨਾ ਬਿਜਲੀ। ਬਲਦ ਹਲਟ ਗੇੜਦੇ ਸੀ, ਤੇ ਅਸੀਂ ਗਾਉਂਦੇ ਸੀ।'],
  ['Te phone?', 'And the phone?', 'ਤੇ ਫ਼ੋਨ?'], ['Phone? Kothe te charh ke awaaz maarde si. Network poora!', 'Phone? We climbed on the roof and shouted. Full signal!', 'ਫ਼ੋਨ? ਕੋਠੇ ’ਤੇ ਚੜ੍ਹ ਕੇ ਆਵਾਜ਼ ਮਾਰਦੇ ਸੀ। ਨੈੱਟਵਰਕ ਪੂਰਾ!']);
scene('e', '', ['Taash laggi ae, te ik jana ghatt ae.', 'The cards are out, and we are one player short.', 'ਤਾਸ਼ ਲੱਗੀ ਏ, ਤੇ ਇੱਕ ਜਣਾ ਘੱਟ ਏ।'],
  [['Deal me in.', 'ਮੇਰੇ ਵੀ ਪੱਤੇ ਵੰਡੋ।'], ['Shabash. Par yaad rakhin, jihda haareya, uhdi cha.', 'Good. But remember, the loser buys the tea.', 'ਸ਼ਾਬਾਸ਼। ਪਰ ਯਾਦ ਰੱਖੀਂ, ਜਿਹੜਾ ਹਾਰਿਆ, ਉਹਦੀ ਚਾਹ।']],
  [['The field is waiting for me.', 'ਖੇਤ ਉਡੀਕਦਾ ਏ ਜੀ।'], ['Jaa puttar. Khet nu udeek changi nahi lagdi, taash nu lagdi ae.', 'Go, child. A field doesn’t like to wait. Cards don’t mind.', 'ਜਾ ਪੁੱਤਰ। ਖੇਤ ਨੂੰ ਉਡੀਕ ਚੰਗੀ ਨਹੀਂ ਲੱਗਦੀ, ਤਾਸ਼ ਨੂੰ ਲੱਗਦੀ ਏ।']]);
scene('e', '', ['Keeriyan ande chukki jaandiyan ne. Meenh aauga.', 'The ants are moving their eggs. Rain is coming.', 'ਕੀੜੀਆਂ ਅੰਡੇ ਚੁੱਕੀ ਜਾਂਦੀਆਂ ਨੇ। ਮੀਂਹ ਆਊਗਾ।'],
  ['Phone te taan dhup likhi ae ji.', 'My phone says sunshine, ji.', 'ਫ਼ੋਨ ’ਤੇ ਤਾਂ ਧੁੱਪ ਲਿਖੀ ਏ ਜੀ।'], ['Phone nu keeriyan ne dasseya nahi hona.', 'The ants must have forgotten to tell your phone.', 'ਫ਼ੋਨ ਨੂੰ ਕੀੜੀਆਂ ਨੇ ਦੱਸਿਆ ਨਹੀਂ ਹੋਣਾ।']);
scene('e', '', ['Nehron paar purana khuh vekheya? Main uthe tairna sikheya si.', 'Have you seen the old khuh across the nehr? I learned to swim there.', 'ਨਹਿਰੋਂ ਪਾਰ ਪੁਰਾਣਾ ਖੂਹ ਵੇਖਿਆ? ਮੈਂ ਉੱਥੇ ਤੈਰਨਾ ਸਿੱਖਿਆ ਸੀ।'],
  ['Khuh ch? Dar nahi laggeya?', 'In a well? Weren’t you scared?', 'ਖੂਹ ’ਚ? ਡਰ ਨਹੀਂ ਲੱਗਿਆ?'], ['Laggeya si. Jadon ghar pata laggeya.', 'I was. When they found out at home.', 'ਲੱਗਿਆ ਸੀ। ਜਦੋਂ ਘਰ ਪਤਾ ਲੱਗਿਆ।']);
scene('e', '', ['Jihne eh bohar laaya si, uh ehdi chhaan ch kade nahi baitha.', 'The man who planted this bohar never got to sit in its shade.', 'ਜੀਹਨੇ ਇਹ ਬੋਹੜ ਲਾਇਆ ਸੀ, ਉਹ ਇਹਦੀ ਛਾਂ ’ਚ ਕਦੇ ਨਹੀਂ ਬੈਠਾ।'],
  ['Phir laaya kyon?', 'Then why plant it?', 'ਫਿਰ ਲਾਇਆ ਕਿਉਂ?'], ['Rukh apne layi nahi launda koi. Tere layi laaya si.', 'Nobody plants a tree for himself. He planted it for you.', 'ਰੁੱਖ ਆਪਣੇ ਲਈ ਨਹੀਂ ਲਾਉਂਦਾ ਕੋਈ। ਤੇਰੇ ਲਈ ਲਾਇਆ ਸੀ।']);
scene('e', '', ['Khabba goda dukhda ae. Doctor kehnda, umar ae.', 'My left knee hurts. The doctor says it’s age.', 'ਖੱਬਾ ਗੋਡਾ ਦੁਖਦਾ ਏ। ਡਾਕਟਰ ਕਹਿੰਦਾ, ਉਮਰ ਏ।'],
  ['Theek hi kehnda hona ji.', 'He must be right, ji.', 'ਠੀਕ ਹੀ ਕਹਿੰਦਾ ਹੋਣਾ ਜੀ।'], ['Par sajja vi ohi umar da ae, te uh taan theek ae!', 'But the right one is the same age, and it’s fine!', 'ਪਰ ਸੱਜਾ ਵੀ ਓਸੇ ਉਮਰ ਦਾ ਏ, ਤੇ ਉਹ ਤਾਂ ਠੀਕ ਏ!']);
scene('e', '', ['Meri ainak vekhi kite? Savere da labhda.', 'Have you seen my glasses? I’ve been searching since morning.', 'ਮੇਰੀ ਐਨਕ ਵੇਖੀ ਕਿਤੇ? ਸਵੇਰ ਦਾ ਲੱਭਦਾਂ।'],
  ['Ji, tuhade nakk te ae.', 'Ji, they are on your nose.', 'ਜੀ, ਤੁਹਾਡੇ ਨੱਕ ’ਤੇ ਏ।'], ['Taan hi saaf dis reha si! Sath ch na dassin.', 'No wonder I could see so well! Don’t tell the sath.', 'ਤਾਂ ਹੀ ਸਾਫ਼ ਦਿਸ ਰਿਹਾ ਸੀ! ਸੱਥ ’ਚ ਨਾ ਦੱਸੀਂ।']);
scene('ef', 'crowd', ['Bus adde ton dovein puttar tore si. Ik Canada, ik Italy.', 'I saw both my sons off from the bus adda. One to Canada, one to Italy.', 'ਬੱਸ ਅੱਡੇ ਤੋਂ ਦੋਵੇਂ ਪੁੱਤਰ ਤੋਰੇ ਸੀ। ਇੱਕ ਕੈਨੇਡਾ, ਇੱਕ ਇਟਲੀ।'],
  ['Mud ke kadon aaunge?', 'When are they coming back?', 'ਮੁੜ ਕੇ ਕਦੋਂ ਆਉਣਗੇ?'], ['Siyaal ch, kehnde ne. Main taan bench vi saaf kar aaya.', 'This winter, they say. I have already wiped the bench.', 'ਸਿਆਲ ’ਚ, ਕਹਿੰਦੇ ਨੇ। ਮੈਂ ਤਾਂ ਬੈਂਚ ਵੀ ਸਾਫ਼ ਕਰ ਆਇਆ।']);
scene('ef', 'trusted crowd', ['Sath ch teri gall hundi rehndi ae.', 'They talk about you at the sath.', 'ਸੱਥ ’ਚ ਤੇਰੀ ਗੱਲ ਹੁੰਦੀ ਰਹਿੰਦੀ ਏ।'],
  ['Changi ke maadi?', 'Good or bad?', 'ਚੰਗੀ ਕਿ ਮਾੜੀ?'], ['Changi. Te sath ch changi gall ghatt hi hundi ae, yaad rakhin.', 'Good. And good talk is rare at the sath, remember that.', 'ਚੰਗੀ। ਤੇ ਸੱਥ ’ਚ ਚੰਗੀ ਗੱਲ ਘੱਟ ਹੀ ਹੁੰਦੀ ਏ, ਯਾਦ ਰੱਖੀਂ।']);
scene('ef', 'stranger', ['Pind ch naa banauna ae taan pehlan lokan de kamm aa.', 'If you want a good name in the pind, first be useful to people.', 'ਪਿੰਡ ’ਚ ਨਾਂ ਬਣਾਉਣਾ ਏ ਤਾਂ ਪਹਿਲਾਂ ਲੋਕਾਂ ਦੇ ਕੰਮ ਆ।'],
  ['Shuru kithon karaan?', 'Where do I start?', 'ਸ਼ੁਰੂ ਕਿੱਥੋਂ ਕਰਾਂ?'], ['Langar ton. Uthe hath gille hunde ne, te dil halka.', 'With the langar. Your hands get wet there, and your heart gets light.', 'ਲੰਗਰ ਤੋਂ। ਉੱਥੇ ਹੱਥ ਗਿੱਲੇ ਹੁੰਦੇ ਨੇ, ਤੇ ਦਿਲ ਹਲਕਾ।']);
scene('ef', 'fog', ['Aj dhund inni ae ke apni khoondi nahi disdi.', 'The fog is so thick I can’t see my own walking stick.', 'ਅੱਜ ਧੁੰਦ ਇੰਨੀ ਏ ਕਿ ਆਪਣੀ ਖੂੰਡੀ ਨਹੀਂ ਦਿਸਦੀ।'],
  ['Dhyaan naal jaayo ji.', 'Go carefully, ji.', 'ਧਿਆਨ ਨਾਲ ਜਾਇਓ ਜੀ।'], ['Fikar na kar. Pairan nu raah da ainak ton vadh pata ae.', 'Don’t worry. My feet know the way better than my glasses do.', 'ਫ਼ਿਕਰ ਨਾ ਕਰ। ਪੈਰਾਂ ਨੂੰ ਰਾਹ ਦਾ ਐਨਕ ਤੋਂ ਵੱਧ ਪਤਾ ਏ।']);
scene('e', 'night', ['Hale takk {jaagda|jaagdi} ein?', 'Still awake?', 'ਹਾਲੇ ਤੱਕ {ਜਾਗਦਾ|ਜਾਗਦੀ} ਏਂ?'],
  ['Tusi vi taan jaagde o ji.', 'So are you, ji.', 'ਤੁਸੀਂ ਵੀ ਤਾਂ ਜਾਗਦੇ ਓ ਜੀ।'], ['Main taare gin reha. Kal vi adh ch hi neend aa gayi si.', 'I am counting stars. Last night I fell asleep halfway.', 'ਮੈਂ ਤਾਰੇ ਗਿਣ ਰਿਹਾਂ। ਕੱਲ੍ਹ ਵੀ ਅੱਧ ’ਚ ਹੀ ਨੀਂਦ ਆ ਗਈ ਸੀ।']);
scene('ef', 'dawn', ['Savere uthan wale nu garam roti mildi ae.', 'The early riser gets hot roti.', 'ਸਵੇਰੇ ਉੱਠਣ ਵਾਲੇ ਨੂੰ ਗਰਮ ਰੋਟੀ ਮਿਲਦੀ ਏ।'],
  ['Te der naal uthan wale nu?', 'And the late riser?', 'ਤੇ ਦੇਰ ਨਾਲ ਉੱਠਣ ਵਾਲੇ ਨੂੰ?'], ['Uhnu garam gallan.', 'He gets a warm telling-off.', 'ਉਹਨੂੰ ਗਰਮ ਗੱਲਾਂ।']);
scene('ef', 'gatka', ['Suneya tu gatka sikh leya.', 'I hear you have learned gatka.', 'ਸੁਣਿਆ ਤੂੰ ਗਤਕਾ ਸਿੱਖ ਲਿਆ।'],
  ['Hale taan shuruaat ae ji.', 'I’m only beginning, ji.', 'ਹਾਲੇ ਤਾਂ ਸ਼ੁਰੂਆਤ ਏ ਜੀ।'], ['Changa. Pair tez, te sir thanda. Kheti ch vi ehi kamm aaunda.', 'Good. Quick feet and a cool head. It helps in farming too.', 'ਚੰਗਾ। ਪੈਰ ਤੇਜ਼, ਤੇ ਸਿਰ ਠੰਢਾ। ਖੇਤੀ ’ਚ ਵੀ ਇਹੀ ਕੰਮ ਆਉਂਦਾ।']);
scene('ef', 'wed', ['Jeete de viah ch main vi ik gera laaya si.', 'I danced a round at Jeeta’s wedding too.', 'ਜੀਤੇ ਦੇ ਵਿਆਹ ’ਚ ਮੈਂ ਵੀ ਇੱਕ ਗੇੜਾ ਲਾਇਆ ਸੀ।'],
  ['Vekheya si ji! Hun gode theek ne?', 'I saw it, ji! How are the knees now?', 'ਵੇਖਿਆ ਸੀ ਜੀ! ਹੁਣ ਗੋਡੇ ਠੀਕ ਨੇ?'], ['Do din mere naal bole nahi. Par gera changa si.', 'They didn’t speak to me for two days. But it was a good round.', 'ਦੋ ਦਿਨ ਮੇਰੇ ਨਾਲ ਬੋਲੇ ਨਹੀਂ। ਪਰ ਗੇੜਾ ਚੰਗਾ ਸੀ।']);
scene('ef', 'rain', ['Rabb ne aap motor chala ditti. Bill vi nahi aauna.', 'God has switched on His own motor. And no bill will come.', 'ਰੱਬ ਨੇ ਆਪ ਮੋਟਰ ਚਲਾ ਦਿੱਤੀ। ਬਿੱਲ ਵੀ ਨਹੀਂ ਆਉਣਾ।'],
  ['Par raah ch chikkar bahut ae.', 'But the road is all mud.', 'ਪਰ ਰਾਹ ’ਚ ਚਿੱਕੜ ਬਹੁਤ ਏ।'], ['Chikkar ton kisaan nahi darda. Jutti dardi ae.', 'A farmer isn’t afraid of mud. His jutti is.', 'ਚਿੱਕੜ ਤੋਂ ਕਿਸਾਨ ਨਹੀਂ ਡਰਦਾ। ਜੁੱਤੀ ਡਰਦੀ ਏ।']);
scene('e', 'rich', ['Suneya hun paisa changa aa reha.', 'I hear the money is coming in nicely.', 'ਸੁਣਿਆ ਹੁਣ ਪੈਸਾ ਚੰਗਾ ਆ ਰਿਹਾ।'],
  ['Mehar ae ji. Pair zameen te hi ne.', 'It’s a blessing, ji. My feet are still on the ground.', 'ਮਿਹਰ ਏ ਜੀ। ਪੈਰ ਜ਼ਮੀਨ ’ਤੇ ਹੀ ਨੇ।'], ['Shabash. Kanak vi jadon bhar jaandi, sir jhuka lendi ae.', 'Well said. Wheat too, when it is full, bows its head.', 'ਸ਼ਾਬਾਸ਼। ਕਣਕ ਵੀ ਜਦੋਂ ਭਰ ਜਾਂਦੀ, ਸਿਰ ਝੁਕਾ ਲੈਂਦੀ ਏ।']);
scene('e', '', ['Main chauthi takk parheya, par hisaab moohon karda.', 'I studied up to class four, but I do sums in my head.', 'ਮੈਂ ਚੌਥੀ ਤੱਕ ਪੜ੍ਹਿਆ, ਪਰ ਹਿਸਾਬ ਮੂੰਹੋਂ ਕਰਦਾਂ।'],
  ['Achha ji? Satt athe?', 'Really, ji? Seven eights?', 'ਅੱਛਾ ਜੀ? ਸੱਤ ਅੱਠੇ?'], ['Chhapanja! Tera calculator hale jaag reha hona.', 'Fifty-six! Your calculator is still waking up.', 'ਛਪੰਜਾ! ਤੇਰਾ ਕੈਲਕੁਲੇਟਰ ਹਾਲੇ ਜਾਗ ਰਿਹਾ ਹੋਣਾ।']);
scene('e', 'sath', ['Baith. Duniya de saare masle hall kar ditte, do reh gaye.', 'Sit. We have solved all the world’s problems but two.', 'ਬੈਠ। ਦੁਨੀਆ ਦੇ ਸਾਰੇ ਮਸਲੇ ਹੱਲ ਕਰ ਦਿੱਤੇ, ਦੋ ਰਹਿ ਗਏ।'],
  ['Kihde do?', 'Which two?', 'ਕਿਹੜੇ ਦੋ?'], ['Ik mausam. Duja, aj cha kaun pilauga.', 'One is the weather. The other, who buys the tea today.', 'ਇੱਕ ਮੌਸਮ। ਦੂਜਾ, ਅੱਜ ਚਾਹ ਕੌਣ ਪਿਲਾਊਗਾ।']);

/* ---- Chachiyan te bibiyan ---- */
scene('b', '', ['Cha dhar ditti ae. Khand kinni pavaan?', 'The tea is on. How much sugar?', 'ਚਾਹ ਧਰ ਦਿੱਤੀ ਏ। ਖੰਡ ਕਿੰਨੀ ਪਾਵਾਂ?'],
  [['Two spoons, please.', 'ਦੋ ਚਮਚੇ ਜੀ।'], ['Do chamche khand, te pyaar muft.', 'Two spoons of sugar, and the affection is free.', 'ਦੋ ਚਮਚੇ ਖੰਡ, ਤੇ ਪਿਆਰ ਮੁਫ਼ਤ।']],
  [['No sugar for me.', 'ਮੈਨੂੰ ਫਿੱਕੀ ਹੀ।'], ['Pheeki? Chal, gur di dali naal rakh dindi aan. Ghar aaye nu pheeki nahi pilaundi.', 'No sugar? Then I’ll put a piece of gur beside it. Guests don’t get plain tea here.', 'ਫਿੱਕੀ? ਚੱਲ, ਗੁੜ ਦੀ ਡਲੀ ਨਾਲ ਰੱਖ ਦਿੰਦੀ ਆਂ। ਘਰ ਆਏ ਨੂੰ ਫਿੱਕੀ ਨਹੀਂ ਪਿਲਾਉਂਦੀ।']]);
scene('b', 'winter', ['Saag savere da chulhe te ae. Makki di roti naal khaayin.', 'The saag has been on the chulha since morning. Have it with makki roti.', 'ਸਾਗ ਸਵੇਰ ਦਾ ਚੁੱਲ੍ਹੇ ’ਤੇ ਏ। ਮੱਕੀ ਦੀ ਰੋਟੀ ਨਾਲ ਖਾਈਂ।'],
  ['Makkhan vi hai?', 'Is there butter too?', 'ਮੱਖਣ ਵੀ ਹੈ?'], ['Makkhan bina saag nahi, davai hundi ae.', 'Saag without butter isn’t saag, it’s medicine.', 'ਮੱਖਣ ਬਿਨਾਂ ਸਾਗ ਨਹੀਂ, ਦਵਾਈ ਹੁੰਦੀ ਏ।']);
scene('b', '', ['{Kinna maara ho gaya|Kinni maari ho gayi}! Roti nahi {khaanda|khaandi}?', 'How thin you’ve become! Aren’t you eating?', '{ਕਿੰਨਾ ਮਾੜਾ ਹੋ ਗਿਆ|ਕਿੰਨੀ ਮਾੜੀ ਹੋ ਗਈ}! ਰੋਟੀ ਨਹੀਂ {ਖਾਂਦਾ|ਖਾਂਦੀ}?'],
  ['Mera taan do kilo bhaar vadh gaya ji.', 'I’ve actually put on two kilos, ji.', 'ਮੇਰਾ ਤਾਂ ਦੋ ਕਿੱਲੋ ਭਾਰ ਵਧ ਗਿਆ ਜੀ।'], ['Takkri kharab honi. Aah parontha phar.', 'The scale must be broken. Here, take this parontha.', 'ਤੱਕੜੀ ਖ਼ਰਾਬ ਹੋਣੀ। ਆਹ ਪਰੌਂਠਾ ਫੜ।']);
scene('b', 'crowd', ['Ik rishta ae nazar ch. {Kudi|Munda} changge parivaar {di|da}, te tractor vi {chalaundi|chalaunda}.', 'I have a match in mind. A {girl|boy} from a good family, who even drives a tractor.', 'ਇੱਕ ਰਿਸ਼ਤਾ ਏ ਨਜ਼ਰ ’ਚ। {ਕੁੜੀ ਚੰਗੇ ਪਰਿਵਾਰ ਦੀ|ਮੁੰਡਾ ਚੰਗੇ ਪਰਿਵਾਰ ਦਾ}, ਤੇ ਟਰੈਕਟਰ ਵੀ {ਚਲਾਉਂਦੀ|ਚਲਾਉਂਦਾ}।'],
  [['Let me get the crop in first.', 'ਪਹਿਲਾਂ ਫ਼ਸਲ ਸਾਂਭ ਲਵਾਂ।'], ['Theek ae. Fasal te rishta, dovein pakk ke hi changge.', 'Fair enough. A crop and a match are both better ripe.', 'ਠੀਕ ਏ। ਫ਼ਸਲ ਤੇ ਰਿਸ਼ਤਾ, ਦੋਵੇਂ ਪੱਕ ਕੇ ਹੀ ਚੰਗੇ।']],
  [['Ask Bebe about that.', 'ਬੇਬੇ ਨੂੰ ਪੁੱਛੋ ਜੀ।'], ['Bebe ton taan kall hi puchh leya. Bas tu hi reh {gaya|gayi} si.', 'I asked Bebe yesterday. You were the only one left.', 'ਬੇਬੇ ਤੋਂ ਤਾਂ ਕੱਲ੍ਹ ਹੀ ਪੁੱਛ ਲਿਆ। ਬੱਸ ਤੂੰ ਹੀ ਰਹਿ {ਗਿਆ|ਗਈ} ਸੀ।']]);
scene('b', '', ['Majh russ gayi ae. Do din ton dudh nahi ditta.', 'The buffalo is sulking. No milk for two days.', 'ਮੱਝ ਰੁੱਸ ਗਈ ਏ। ਦੋ ਦਿਨ ਤੋਂ ਦੁੱਧ ਨਹੀਂ ਦਿੱਤਾ।'],
  ['Ki gall ho gayi?', 'What happened?', 'ਕੀ ਗੱਲ ਹੋ ਗਈ?'], ['Main uhde saamne guandhiyan di majh di tareef kar ditti.', 'I praised the neighbours’ buffalo in front of her.', 'ਮੈਂ ਉਹਦੇ ਸਾਹਮਣੇ ਗੁਆਂਢੀਆਂ ਦੀ ਮੱਝ ਦੀ ਤਾਰੀਫ਼ ਕਰ ਦਿੱਤੀ।']);
scene('b', 'crowd', ['Pota Canada ton puchhda: daadi, barf vekhi kade?', 'My grandson asks from Canada: Grandma, have you ever seen snow?', 'ਪੋਤਾ ਕੈਨੇਡਾ ਤੋਂ ਪੁੱਛਦਾ: ਦਾਦੀ, ਬਰਫ਼ ਵੇਖੀ ਕਦੇ?'],
  ['Te tusi ki keha?', 'And what did you say?', 'ਤੇ ਤੁਸੀਂ ਕੀ ਕਿਹਾ?'], ['Main keha roz vekhdi aan, jadon frij kholdi aan.', 'I said every day, when I open the fridge.', 'ਮੈਂ ਕਿਹਾ ਰੋਜ਼ ਵੇਖਦੀ ਆਂ, ਜਦੋਂ ਫ਼ਰਿੱਜ ਖੋਲ੍ਹਦੀ ਆਂ।']);
scene('b', '', ['Light phir chali gayi. Natak da akhirla scene si!', 'The power went again. Right at the last scene of my drama!', 'ਲਾਈਟ ਫਿਰ ਚਲੀ ਗਈ। ਨਾਟਕ ਦਾ ਅਖੀਰਲਾ ਸੀਨ ਸੀ!'],
  ['Kal dubara aa jaauga.', 'They’ll repeat it tomorrow.', 'ਕੱਲ੍ਹ ਦੁਬਾਰਾ ਆ ਜਾਊਗਾ।'], ['Kal takk main aap hi ant bana lavangi. Mera vadhiya hunda.', 'By then I’ll have made up my own ending. Mine are better.', 'ਕੱਲ੍ਹ ਤੱਕ ਮੈਂ ਆਪ ਹੀ ਅੰਤ ਬਣਾ ਲਵਾਂਗੀ। ਮੇਰਾ ਵਧੀਆ ਹੁੰਦਾ।']);
scene('b', 'wind', ['Hawa ne chunni uda ke kothe te sutt ditti.', 'The wind carried my chunni up onto the roof.', 'ਹਵਾ ਨੇ ਚੁੰਨੀ ਉਡਾ ਕੇ ਕੋਠੇ ’ਤੇ ਸੁੱਟ ਦਿੱਤੀ।'],
  ['Main laah deyaan ji?', 'Shall I get it down, ji?', 'ਮੈਂ ਲਾਹ ਦਿਆਂ ਜੀ?'], ['{Jeonda|Jeondi} reh. Te naale mirchaan vi chukk layin, sukk gayiyan hongiyan.', 'Bless you. And bring the chillies down too, they must be dry.', '{ਜਿਉਂਦਾ|ਜਿਉਂਦੀ} ਰਹਿ। ਤੇ ਨਾਲੇ ਮਿਰਚਾਂ ਵੀ ਚੁੱਕ ਲਈਂ, ਸੁੱਕ ਗਈਆਂ ਹੋਣਗੀਆਂ।']);
scene('b', '', ['Kise nu dassin na, par…', 'Don’t tell anyone, but…', 'ਕਿਸੇ ਨੂੰ ਦੱਸੀਂ ਨਾ, ਪਰ…'], ['Haan ji? Ki hoya?', 'Yes? What happened?', 'ਹਾਂ ਜੀ? ਕੀ ਹੋਇਆ?'],
  ['Main vi nahi dassna. Par gall bahut vaddi ae!', 'I’m not telling you either. But it’s very big news!', 'ਮੈਂ ਵੀ ਨਹੀਂ ਦੱਸਣਾ। ਪਰ ਗੱਲ ਬਹੁਤ ਵੱਡੀ ਏ!']);
scene('b', '', ['Eh phulkari meri naani ne kaddhi si. Do siyaal lagge.', 'My grandmother embroidered this phulkari. It took two winters.', 'ਇਹ ਫੁਲਕਾਰੀ ਮੇਰੀ ਨਾਨੀ ਨੇ ਕੱਢੀ ਸੀ। ਦੋ ਸਿਆਲ ਲੱਗੇ।'],
  ['Ik vi tanka galat nahi.', 'Not a single stitch out of place.', 'ਇੱਕ ਵੀ ਤੋਪਾ ਗ਼ਲਤ ਨਹੀਂ।'], ['Ik hai. Uthe naani hass payi si. Mainu ohi sabh ton pyaara.', 'There is one. That’s where she laughed. It’s the one I love most.', 'ਇੱਕ ਹੈ। ਉੱਥੇ ਨਾਨੀ ਹੱਸ ਪਈ ਸੀ। ਮੈਨੂੰ ਓਹੀ ਸਭ ਤੋਂ ਪਿਆਰਾ।']);
scene('b', 'dawn', ['Madhaani di awaaz suni? Dudh ridkeya ja reha.', 'Hear the churn? The butter is being made.', 'ਮਧਾਣੀ ਦੀ ਆਵਾਜ਼ ਸੁਣੀ? ਦੁੱਧ ਰਿੜਕਿਆ ਜਾ ਰਿਹਾ।'],
  ['Eh awaaz sun ke hi bhukh lagg jaandi.', 'That sound alone makes me hungry.', 'ਇਹ ਆਵਾਜ਼ ਸੁਣ ਕੇ ਹੀ ਭੁੱਖ ਲੱਗ ਜਾਂਦੀ।'], ['Taan glaas lai ke aaya kar, kann lai ke nahi.', 'Then come with a glass, not just your ears.', 'ਤਾਂ ਗਲਾਸ ਲੈ ਕੇ ਆਇਆ ਕਰ, ਕੰਨ ਲੈ ਕੇ ਨਹੀਂ।']);
scene('b', 'rain', ['Manjiyan andar karo! Mirchaan vi bhijj gayiyan!', 'Get the manjis inside! The chillies are soaked too!', 'ਮੰਜੀਆਂ ਅੰਦਰ ਕਰੋ! ਮਿਰਚਾਂ ਵੀ ਭਿੱਜ ਗਈਆਂ!'],
  ['Main madad karaan?', 'Shall I help?', 'ਮੈਂ ਮਦਦ ਕਰਾਂ?'], ['Manji tu chukk, mirchaan main. Pakore dovein khaavange.', 'You take the manji, I’ll take the chillies. Then we both get pakoras.', 'ਮੰਜੀ ਤੂੰ ਚੁੱਕ, ਮਿਰਚਾਂ ਮੈਂ। ਪਕੌੜੇ ਦੋਵੇਂ ਖਾਵਾਂਗੇ।']);
scene('b', 'heat', ['Loo vagdi ae. Nimbu paani pee ke jaayin.', 'A hot wind is blowing. Have some nimbu paani before you go.', 'ਲੂ ਵਗਦੀ ਏ। ਨਿੰਬੂ ਪਾਣੀ ਪੀ ਕੇ ਜਾਈਂ।'],
  ['Zaroor ji. Loon wala.', 'Gladly, ji. With salt.', 'ਜ਼ਰੂਰ ਜੀ। ਲੂਣ ਵਾਲਾ।'], ['Loon vi, te do gallan vi. Gallan lammiyan hongiyan, baith ja.', 'With salt, and a little chat. The chat will be long, so sit.', 'ਲੂਣ ਵੀ, ਤੇ ਦੋ ਗੱਲਾਂ ਵੀ। ਗੱਲਾਂ ਲੰਮੀਆਂ ਹੋਣਗੀਆਂ, ਬੈਠ ਜਾ।']);
scene('b', 'night crowd', ['Is vele kithe? Bebe udeekdi honi.', 'Where to at this hour? Bebe must be waiting.', 'ਇਸ ਵੇਲੇ ਕਿੱਥੇ? ਬੇਬੇ ਉਡੀਕਦੀ ਹੋਣੀ।'],
  ['Bas ghar hi ja {reha|rahi} haan.', 'I’m just heading home.', 'ਬੱਸ ਘਰ ਹੀ ਜਾ {ਰਿਹਾ|ਰਹੀ} ਹਾਂ।'], ['Kunda hauli kholin. Bebe di neend kukkad ton vi kachchi ae.', 'Open the latch softly. Bebe sleeps lighter than a rooster.', 'ਕੁੰਡਾ ਹੌਲੀ ਖੋਲ੍ਹੀਂ। ਬੇਬੇ ਦੀ ਨੀਂਦ ਕੁੱਕੜ ਤੋਂ ਵੀ ਕੱਚੀ ਏ।']);
scene('b', 'winter', ['Sweater bunn rahi aan. Kihda rang paavaan?', 'I’m knitting a sweater. Which colour shall I use?', 'ਸਵੈਟਰ ਬੁਣ ਰਹੀ ਆਂ। ਕਿਹੜਾ ਰੰਗ ਪਾਵਾਂ?'],
  [['Mustard yellow.', 'ਸਰ੍ਹੋਂ ਵਾਲਾ ਪੀਲਾ।'], ['Vah! Phir sarson de khet ch labhna aukha ho jau.', 'Lovely! Then nobody will find you in a mustard field.', 'ਵਾਹ! ਫਿਰ ਸਰ੍ਹੋਂ ਦੇ ਖੇਤ ’ਚ ਲੱਭਣਾ ਔਖਾ ਹੋ ਜਾਊ।']],
  [['Navy blue.', 'ਨੇਵੀ ਨੀਲਾ।'], ['Siyana rang ae. Mail vi nahi disdi, te daant vi nahi paindi.', 'A wise colour. It hides the dirt and saves you a scolding.', 'ਸਿਆਣਾ ਰੰਗ ਏ। ਮੈਲ ਵੀ ਨਹੀਂ ਦਿਸਦੀ, ਤੇ ਡਾਂਟ ਵੀ ਨਹੀਂ ਪੈਂਦੀ।']]);
scene('b', 'sewa', ['Suneya langar ch bhaande maanje. Dil khush ho gaya.', 'I hear you washed dishes at the langar. That made me happy.', 'ਸੁਣਿਆ ਲੰਗਰ ’ਚ ਭਾਂਡੇ ਮਾਂਜੇ। ਦਿਲ ਖ਼ੁਸ਼ ਹੋ ਗਿਆ।'],
  ['Mann nu vi changa lagda ji.', 'It does me good too, ji.', 'ਮਨ ਨੂੰ ਵੀ ਚੰਗਾ ਲੱਗਦਾ ਜੀ।'], ['Bas hun ghar de bhaandeyan nu vi pata laggna chahida.', 'Now the dishes at home should hear about it too.', 'ਬੱਸ ਹੁਣ ਘਰ ਦੇ ਭਾਂਡਿਆਂ ਨੂੰ ਵੀ ਪਤਾ ਲੱਗਣਾ ਚਾਹੀਦਾ।']);
scene('b', 'wed', ['Jeete di vohti ne do din ch saara pind apna bana leya.', 'Jeeta’s bride won over the whole pind in two days.', 'ਜੀਤੇ ਦੀ ਵਹੁਟੀ ਨੇ ਦੋ ਦਿਨ ’ਚ ਸਾਰਾ ਪਿੰਡ ਆਪਣਾ ਬਣਾ ਲਿਆ।'],
  ['Kiven?', 'How?', 'ਕਿਵੇਂ?'], ['Sabh diyan gallan suniyan, te agge kise nu nahi dassiyan.', 'She listened to everyone’s gossip and repeated none of it.', 'ਸਭ ਦੀਆਂ ਗੱਲਾਂ ਸੁਣੀਆਂ, ਤੇ ਅੱਗੇ ਕਿਸੇ ਨੂੰ ਨਹੀਂ ਦੱਸੀਆਂ।']);
scene('b', 'winter', ['Kulhari wal {gaya|gayi} taan gur lai aavin.', 'If you go by the kulhari, bring me some gur.', 'ਕੁਲ੍ਹਾੜੀ ਵੱਲ {ਗਿਆ|ਗਈ} ਤਾਂ ਗੁੜ ਲੈ ਆਵੀਂ।'],
  ['Kinna leyaavaan ji?', 'How much should I bring, ji?', 'ਕਿੰਨਾ ਲਿਆਵਾਂ ਜੀ?'], ['Do kilo. Ghar pahunchda dedh hi ae, mainu pata.', 'Two kilos. Only one and a half ever arrives, I know.', 'ਦੋ ਕਿੱਲੋ। ਘਰ ਪਹੁੰਚਦਾ ਡੇਢ ਹੀ ਏ, ਮੈਨੂੰ ਪਤਾ।']);
scene('b', 'girl', ['Dhiye, tere hathan te mitti mehndi ton vi sohni lagdi.', 'Daughter, soil looks better on your hands than mehndi.', 'ਧੀਏ, ਤੇਰੇ ਹੱਥਾਂ ’ਤੇ ਮਿੱਟੀ ਮਹਿੰਦੀ ਤੋਂ ਵੀ ਸੋਹਣੀ ਲੱਗਦੀ।'],
  ['Eh rang roz charhda ji.', 'This colour goes on every day, ji.', 'ਇਹ ਰੰਗ ਰੋਜ਼ ਚੜ੍ਹਦਾ ਜੀ।'], ['Te kade phikka nahi painda. Saade vele kudiyan nu khet da hisaab koi nahi si dassda.', 'And it never fades. In our day nobody taught girls the farm accounts.', 'ਤੇ ਕਦੇ ਫਿੱਕਾ ਨਹੀਂ ਪੈਂਦਾ। ਸਾਡੇ ਵੇਲੇ ਕੁੜੀਆਂ ਨੂੰ ਖੇਤ ਦਾ ਹਿਸਾਬ ਕੋਈ ਨਹੀਂ ਸੀ ਦੱਸਦਾ।']);
scene('b', 'harvest', ['Vaadhi de din ne. Roti khet ch bhej deyaan?', 'It’s harvest time. Shall I send food to the field?', 'ਵਾਢੀ ਦੇ ਦਿਨ ਨੇ। ਰੋਟੀ ਖੇਤ ’ਚ ਭੇਜ ਦਿਆਂ?'],
  ['Meharbani ji, par takleef na karo.', 'That’s kind, ji, but don’t go to any trouble.', 'ਮਿਹਰਬਾਨੀ ਜੀ, ਪਰ ਤਕਲੀਫ਼ ਨਾ ਕਰੋ।'], ['Takleef kaahdi? Achaar vi bhejungi. Achaar bina vaadhi nahi hundi.', 'What trouble? I’ll send achaar too. There is no harvest without achaar.', 'ਤਕਲੀਫ਼ ਕਾਹਦੀ? ਅਚਾਰ ਵੀ ਭੇਜੂੰਗੀ। ਅਚਾਰ ਬਿਨਾਂ ਵਾਢੀ ਨਹੀਂ ਹੁੰਦੀ।']);

/* ---- Munde ---- */
scene('y', '', ['{Veere|Bhaine}, sham nu kabaddi ae ground te. {Khedenga|Vekhan aavengi}?', '{Brother, there’s kabaddi at the ground this evening. Will you play?|Sister, there’s kabaddi at the ground this evening. Will you come and watch?}', '{ਵੀਰੇ|ਭੈਣੇ}, ਸ਼ਾਮ ਨੂੰ ਕਬੱਡੀ ਏ ਗਰਾਊਂਡ ’ਤੇ। {ਖੇਡੇਂਗਾ|ਵੇਖਣ ਆਵੇਂਗੀ}?'],
  [['Count me in.', 'ਮੈਂ ਪੱਕਾ {ਆਊਂਗਾ|ਆਊਂਗੀ}।'], ['Bas saah lamma rakhin, te awaaz us ton vi lammi!', 'Just keep your breath long, and your voice longer!', 'ਬੱਸ ਸਾਹ ਲੰਮਾ ਰੱਖੀਂ, ਤੇ ਆਵਾਜ਼ ਉਸ ਤੋਂ ਵੀ ਲੰਮੀ!']],
  [['I have to water the field.', 'ਖੇਤ ਨੂੰ ਪਾਣੀ ਲਾਉਣਾ ਏ।'], ['Theek ae. Jitt gaye taan awaaz khet takk aaugi.', 'All right. If we win, you’ll hear it from the field.', 'ਠੀਕ ਏ। ਜਿੱਤ ਗਏ ਤਾਂ ਆਵਾਜ਼ ਖੇਤ ਤੱਕ ਆਊਗੀ।']]);
scene('y', '', ['Mere tractor di awaaz sun. Do pind takk jaandi ae.', 'Listen to my tractor. You can hear it two villages away.', 'ਮੇਰੇ ਟਰੈਕਟਰ ਦੀ ਆਵਾਜ਼ ਸੁਣ। ਦੋ ਪਿੰਡਾਂ ਤੱਕ ਜਾਂਦੀ ਏ।'],
  ['Awaaz naal khet nahi vahida.', 'Noise doesn’t plough a field.', 'ਆਵਾਜ਼ ਨਾਲ ਖੇਤ ਨਹੀਂ ਵਾਹੀਦਾ।'], ['Par khet nu pata lagg jaanda ke kaun aaya!', 'But the field knows who has arrived!', 'ਪਰ ਖੇਤ ਨੂੰ ਪਤਾ ਲੱਗ ਜਾਂਦਾ ਕਿ ਕੌਣ ਆਇਆ!']);
scene('y', 'crowd', ['Angrezi di tayari ae. ‘Dhund’ nu ki kehnde ne?', 'I’m studying for my English test. What is ‘dhund’?', 'ਅੰਗਰੇਜ਼ੀ ਦੀ ਤਿਆਰੀ ਏ। ‘ਧੁੰਦ’ ਨੂੰ ਕੀ ਕਹਿੰਦੇ ਨੇ?'],
  ['Fog.', 'Fog.', 'ਫ਼ੌਗ।'], ['Te ‘dhund ch gawachi majh’?', 'And ‘a buffalo lost in the fog’?', 'ਤੇ ‘ਧੁੰਦ ’ਚ ਗਵਾਚੀ ਮੱਝ’?'], ['Eh paper ch nahi aauna.', 'That won’t be in the test.', 'ਇਹ ਪੇਪਰ ’ਚ ਨਹੀਂ ਆਉਣਾ।'],
  ['Phir paper banaun wala kade pind nahi aaya.', 'Then whoever wrote it has never been to a pind.', 'ਫਿਰ ਪੇਪਰ ਬਣਾਉਣ ਵਾਲਾ ਕਦੇ ਪਿੰਡ ਨਹੀਂ ਆਇਆ।']);
scene('y', '', ['Phone di battery do pratishat reh gayi.', 'My phone is at two percent.', 'ਫ਼ੋਨ ਦੀ ਬੈਟਰੀ ਦੋ ਪ੍ਰਤੀਸ਼ਤ ਰਹਿ ਗਈ।'],
  ['Te light vi gayi hoyi ae.', 'And the power is out.', 'ਤੇ ਲਾਈਟ ਵੀ ਗਈ ਹੋਈ ਏ।'], ['Matlab aj ghar deyan naal gall karni paugi. Kithon shuru karaan?', 'So today I must talk to my family. How does one begin?', 'ਮਤਲਬ ਅੱਜ ਘਰਦਿਆਂ ਨਾਲ ਗੱਲ ਕਰਨੀ ਪਊਗੀ। ਕਿੱਥੋਂ ਸ਼ੁਰੂ ਕਰਾਂ?']);
scene('y', '', ['Mainu gym di lorh nahi. Roz patthe vaddhda haan.', 'I don’t need a gym. I cut fodder every day.', 'ਮੈਨੂੰ ਜਿੰਮ ਦੀ ਲੋੜ ਨਹੀਂ। ਰੋਜ਼ ਪੱਠੇ ਵੱਢਦਾਂ।'],
  ['Phir dole bane?', 'And did you get muscles?', 'ਫਿਰ ਡੌਲੇ ਬਣੇ?'], ['Mere taan nahi, par majh bahut tagdi ho gayi.', 'Not me, but the buffalo is in great shape.', 'ਮੇਰੇ ਤਾਂ ਨਹੀਂ, ਪਰ ਮੱਝ ਬਹੁਤ ਤਕੜੀ ਹੋ ਗਈ।']);
scene('y', 'winter', ['Sarson khirh gayi ae. Meri ik photo khichh.', 'The mustard is in bloom. Take a photo of me.', 'ਸਰ੍ਹੋਂ ਖਿੜ ਗਈ ਏ। ਮੇਰੀ ਇੱਕ ਫ਼ੋਟੋ ਖਿੱਚ।'],
  ['Hass taan sahi.', 'Smile, then.', 'ਹੱਸ ਤਾਂ ਸਹੀ।'], ['Hassna nahi, dur vekhna ae. Jiven kise gehri soch ch hovaan.', 'No smiling. I must gaze far away, as if deep in thought.', 'ਹੱਸਣਾ ਨਹੀਂ, ਦੂਰ ਵੇਖਣਾ ਏ। ਜਿਵੇਂ ਕਿਸੇ ਡੂੰਘੀ ਸੋਚ ’ਚ ਹੋਵਾਂ।']);
scene('y', 'boy', ['Veere, muchh dekh. Barabar khari ae?', 'Brother, look at my moustache. Is it even?', 'ਵੀਰੇ, ਮੁੱਛ ਦੇਖ। ਬਰਾਬਰ ਖੜ੍ਹੀ ਏ?'],
  ['Khabba paasa hale sutta peya.', 'The left side is still asleep.', 'ਖੱਬਾ ਪਾਸਾ ਹਾਲੇ ਸੁੱਤਾ ਪਿਆ।'], ['Uh raat di shift te si.', 'It was on the night shift.', 'ਉਹ ਰਾਤ ਦੀ ਸ਼ਿਫ਼ਟ ’ਤੇ ਸੀ।']);
scene('y', 'rain', ['Jadon vi motorcycle dhonda haan, meenh aa jaanda.', 'Every time I wash my motorcycle, it rains.', 'ਜਦੋਂ ਵੀ ਮੋਟਰਸਾਈਕਲ ਧੋਂਦਾਂ, ਮੀਂਹ ਆ ਜਾਂਦਾ।'],
  ['Taan roz dhoya kar, kanak nu lorh ae.', 'Then wash it daily, the wheat needs it.', 'ਤਾਂ ਰੋਜ਼ ਧੋਇਆ ਕਰ, ਕਣਕ ਨੂੰ ਲੋੜ ਏ।'], ['Panchayat mainu tankhah deve, phir gall karde aan.', 'Let the panchayat put me on a salary, then we’ll talk.', 'ਪੰਚਾਇਤ ਮੈਨੂੰ ਤਨਖ਼ਾਹ ਦੇਵੇ, ਫਿਰ ਗੱਲ ਕਰਦੇ ਆਂ।']);
scene('y', 'heat boy', ['Garmi ne maar leya. Motor te nahaun chaliye?', 'This heat is too much. Shall we go bathe at the motor?', 'ਗਰਮੀ ਨੇ ਮਾਰ ਲਿਆ। ਮੋਟਰ ’ਤੇ ਨਹਾਉਣ ਚੱਲੀਏ?'],
  [['Race you there.', 'ਚੱਲ, ਵੇਖੀਏ ਕੌਣ ਪਹਿਲਾਂ।'], ['Jihda pichhe reha, uh dujeyan de kapde sukaauga!', 'Last one there hangs up everyone’s clothes!', 'ਜਿਹੜਾ ਪਿੱਛੇ ਰਿਹਾ, ਉਹ ਦੂਜਿਆਂ ਦੇ ਕੱਪੜੇ ਸੁਕਾਊਗਾ!']],
  [['Work first.', 'ਪਹਿਲਾਂ ਕੰਮ।'], ['Teri aah gall Bebe nu dassani ae. Uh meri vi bebe nu dassugi, te main fas jaaunga.', 'I’d tell your Bebe, but she’d tell mine, and then I’d have to work too.', 'ਤੇਰੀ ਆਹ ਗੱਲ ਬੇਬੇ ਨੂੰ ਦੱਸਣੀ ਏ। ਉਹ ਮੇਰੀ ਬੇਬੇ ਨੂੰ ਦੱਸੂਗੀ, ਤੇ ਮੈਂ ਫਸ ਜਾਊਂਗਾ।']]);
scene('y', '', ['Akhade da pehlwan jodidaar labhda phirda. Main aj bimaar aan.', 'The pehlwan at the akhara wants a partner. I’m ill today.', 'ਅਖਾੜੇ ਦਾ ਪਹਿਲਵਾਨ ਜੋੜੀਦਾਰ ਲੱਭਦਾ ਫਿਰਦਾ। ਮੈਂ ਅੱਜ ਬਿਮਾਰ ਆਂ।'],
  ['Kall vi taan bimaar si.', 'You were ill yesterday too.', 'ਕੱਲ੍ਹ ਵੀ ਤਾਂ ਬਿਮਾਰ ਸੀ।'], ['Jadon takk uh ethe ae, bimaari pakki ae.', 'As long as he’s around, it’s incurable.', 'ਜਦੋਂ ਤੱਕ ਉਹ ਇੱਥੇ ਏ, ਬਿਮਾਰੀ ਪੱਕੀ ਏ।']);
scene('y', 'gatka', ['Tera gatka vekheya. Mainu vi sikhna ae.', 'I saw your gatka. I want to learn too.', 'ਤੇਰਾ ਗਤਕਾ ਵੇਖਿਆ। ਮੈਨੂੰ ਵੀ ਸਿੱਖਣਾ ਏ।'],
  ['Chhauni ch ustad ji kol ja. Tadke uthna painda.', 'Go to the ustad at the chhauni. You have to get up before dawn.', 'ਛਾਉਣੀ ’ਚ ਉਸਤਾਦ ਜੀ ਕੋਲ ਜਾ। ਤੜਕੇ ਉੱਠਣਾ ਪੈਂਦਾ।'], ['Tadke? Achha… main vekh ke hi khush aan.', 'Before dawn? Ah… I’m happy just watching.', 'ਤੜਕੇ? ਅੱਛਾ… ਮੈਂ ਵੇਖ ਕੇ ਹੀ ਖ਼ੁਸ਼ ਆਂ।']);
scene('y', 'wed', ['Viah ch mera bhangra vekheya si?', 'Did you see my bhangra at the wedding?', 'ਵਿਆਹ ’ਚ ਮੇਰਾ ਭੰਗੜਾ ਵੇਖਿਆ ਸੀ?'],
  ['Vekheya. Dhol wala vi pareshaan si.', 'I did. Even the dhol player was worried.', 'ਵੇਖਿਆ। ਢੋਲ ਵਾਲਾ ਵੀ ਪਰੇਸ਼ਾਨ ਸੀ।'], ['Main taal ton agge chalda. Uh pichhe reh jaanda.', 'I dance ahead of the beat. He can’t keep up.', 'ਮੈਂ ਤਾਲ ਤੋਂ ਅੱਗੇ ਚੱਲਦਾਂ। ਉਹ ਪਿੱਛੇ ਰਹਿ ਜਾਂਦਾ।']);
scene('y', 'night', ['Raati paani laun jaana ae, te kalle dar lagda.', 'I have to water at night, and I get scared alone.', 'ਰਾਤੀਂ ਪਾਣੀ ਲਾਉਣ ਜਾਣਾ ਏ, ਤੇ ਕੱਲੇ ਨੂੰ ਡਰ ਲੱਗਦਾ।'],
  ['Kis ton? Bhootan ton?', 'Of what? Ghosts?', 'ਕਿਸ ਤੋਂ? ਭੂਤਾਂ ਤੋਂ?'], ['Nahi, Bapu ton. Je main vatt te so gaya.', 'No, of my father. If I fall asleep on the bund.', 'ਨਹੀਂ, ਬਾਪੂ ਤੋਂ। ਜੇ ਮੈਂ ਵੱਟ ’ਤੇ ਸੌਂ ਗਿਆ।']);
scene('y', '', ['Dhabe te dal makhani khaiye? Paise tu devin.', 'Dal makhani at the dhaba? You pay.', 'ਢਾਬੇ ’ਤੇ ਦਾਲ ਮੱਖਣੀ ਖਾਈਏ? ਪੈਸੇ ਤੂੰ ਦੇਵੀਂ।'],
  [['Fine, my treat.', 'ਚੱਲ, ਮੇਰੇ ਵੱਲੋਂ।'], ['Rabb tainu do khet hor deve! Te mainu do rotiyan hor.', 'May God give you two more fields! And me two more rotis.', 'ਰੱਬ ਤੈਨੂੰ ਦੋ ਖੇਤ ਹੋਰ ਦੇਵੇ! ਤੇ ਮੈਨੂੰ ਦੋ ਰੋਟੀਆਂ ਹੋਰ।']],
  [['No, you pay.', 'ਨਹੀਂ, ਪੈਸੇ ਤੂੰ ਦੇ।'], ['Vaise ghar di dal vi bahut changi hundi ae.', 'You know, the dal at home is very good too.', 'ਵੈਸੇ ਘਰ ਦੀ ਦਾਲ ਵੀ ਬਹੁਤ ਚੰਗੀ ਹੁੰਦੀ ਏ।']]);
scene('y', 'crowd', ['Canada wala cousin kehnda, uthe khet bahut vadde ne.', 'My cousin in Canada says the fields are huge there.', 'ਕੈਨੇਡਾ ਵਾਲਾ ਕਜ਼ਨ ਕਹਿੰਦਾ, ਉੱਥੇ ਖੇਤ ਬਹੁਤ ਵੱਡੇ ਨੇ।'],
  ['Te tu jaana?', 'So will you go?', 'ਤੇ ਤੂੰ ਜਾਣਾ?'], ['Uthe khet ne, par sath nahi. Shaam nu kithe baithunga?', 'They have fields but no sath. Where would I sit in the evening?', 'ਉੱਥੇ ਖੇਤ ਨੇ, ਪਰ ਸੱਥ ਨਹੀਂ। ਸ਼ਾਮ ਨੂੰ ਕਿੱਥੇ ਬੈਠੂੰਗਾ?']);
scene('ys', 'poor', ['Aj jeb halki lagdi ae.', 'Your pockets look light today.', 'ਅੱਜ ਜੇਬ ਹਲਕੀ ਲੱਗਦੀ ਏ।'],
  ['Kiven pata laggeya?', 'How can you tell?', 'ਕਿਵੇਂ ਪਤਾ ਲੱਗਿਆ?'], ['Pinniyan wal vekh ke saah bhareya. Dukaan da samaan pahuncha de, paise ban jaange.', 'You sighed at the pinnis. Deliver boxes for the shop, it pays.', 'ਪਿੰਨੀਆਂ ਵੱਲ ਵੇਖ ਕੇ ਸਾਹ ਭਰਿਆ। ਦੁਕਾਨ ਦਾ ਸਮਾਨ ਪਹੁੰਚਾ ਦੇ, ਪੈਸੇ ਬਣ ਜਾਣਗੇ।']);
scene('yg', 'job', ['Inni kaahli ch kithe?', 'Where are you rushing to?', 'ਇੰਨੀ ਕਾਹਲੀ ’ਚ ਕਿੱਥੇ?'],
  ['Samaan pahunchauna ae, vela langhda.', 'I have a delivery, and time is ticking.', 'ਸਮਾਨ ਪਹੁੰਚਾਉਣਾ ਏ, ਵੇਲਾ ਲੰਘਦਾ।'], ['Phir gallan kyon kar {reha|rahi} ein? Bhajj!', 'Then why are you chatting with me? Run!', 'ਫਿਰ ਗੱਲਾਂ ਕਿਉਂ ਕਰ {ਰਿਹਾ|ਰਹੀ} ਏਂ? ਭੱਜ!']);
scene('y', 'rich', ['Suneya hun tu vadd{a|i} zimidar ho {gaya|gayi}. Udhaar milu?', 'I hear you’re a big landowner now. Any chance of a loan?', 'ਸੁਣਿਆ ਹੁਣ ਤੂੰ {ਵੱਡਾ|ਵੱਡੀ} ਜ਼ਿਮੀਂਦਾਰ ਹੋ {ਗਿਆ|ਗਈ}। ਉਧਾਰ ਮਿਲੂ?'],
  ['Kinna chahida?', 'How much do you need?', 'ਕਿੰਨਾ ਚਾਹੀਦਾ?'], ['Ik samose jinna. Chatni main aap lai lavanga.', 'One samosa’s worth. I’ll manage the chutney myself.', 'ਇੱਕ ਸਮੋਸੇ ਜਿੰਨਾ। ਚਟਣੀ ਮੈਂ ਆਪ ਲੈ ਲਵਾਂਗਾ।']);

/* ---- Kudiyan ---- */
scene('g', '', ['Masterji ne keha, har koi ik rukh laave. Main amb laaya.', 'Masterji told each of us to plant a tree. I planted a mango.', 'ਮਾਸਟਰ ਜੀ ਨੇ ਕਿਹਾ, ਹਰ ਕੋਈ ਇੱਕ ਰੁੱਖ ਲਾਵੇ। ਮੈਂ ਅੰਬ ਲਾਇਆ।'],
  ['Amb kyon?', 'Why a mango?', 'ਅੰਬ ਕਿਉਂ?'], ['Chhaan sabh nu, te amb mainu.', 'Shade for everybody, and mangoes for me.', 'ਛਾਂ ਸਭ ਨੂੰ, ਤੇ ਅੰਬ ਮੈਨੂੰ।']);
scene('g', '', ['Bohar te peengh pauni ae. {Bhaji|Bhain ji}, rassa hai tuhade kol?', 'We want to hang a swing on the bohar. {Brother|Sister}, do you have a rope?', 'ਬੋਹੜ ’ਤੇ ਪੀਂਘ ਪਾਉਣੀ ਏ। {ਭਾਜੀ|ਭੈਣ ਜੀ}, ਰੱਸਾ ਹੈ ਤੁਹਾਡੇ ਕੋਲ?'],
  [['I’ll bring one from the haveli.', 'ਹਵੇਲੀ ਤੋਂ ਲਿਆ ਦਿਆਂਗੇ।'], ['Pakka? Taan pehla jhoota tuhada!', 'Promise? Then the first swing is yours!', 'ਪੱਕਾ? ਤਾਂ ਪਹਿਲਾ ਝੂਟਾ ਤੁਹਾਡਾ!']],
  [['Ask the elders first.', 'ਪਹਿਲਾਂ ਬਜ਼ੁਰਗਾਂ ਨੂੰ ਪੁੱਛੋ।'], ['Puchh leya. Uh taan aap jhoota lainde nu taras rahe ne.', 'We did. They’re dying for a turn themselves.', 'ਪੁੱਛ ਲਿਆ। ਉਹ ਤਾਂ ਆਪ ਝੂਟਾ ਲੈਣ ਨੂੰ ਤਰਸ ਰਹੇ ਨੇ।']]);
scene('g', '', ['Kal hisaab da paper ae. Dasso, do majhan de kinne pair?', 'Maths test tomorrow. Tell me, how many legs do two buffaloes have?', 'ਕੱਲ੍ਹ ਹਿਸਾਬ ਦਾ ਪੇਪਰ ਏ। ਦੱਸੋ, ਦੋ ਮੱਝਾਂ ਦੇ ਕਿੰਨੇ ਪੈਰ?'],
  ['Atth.', 'Eight.', 'ਅੱਠ।'], ['Te je ik chhappar ch baithi hove?', 'And if one is sitting in the chhappar?', 'ਤੇ ਜੇ ਇੱਕ ਛੱਪੜ ’ਚ ਬੈਠੀ ਹੋਵੇ?'], ['Phir vi atth.', 'Still eight.', 'ਫਿਰ ਵੀ ਅੱਠ।'], ['Shabash. Tusi pass ho.', 'Well done. You pass.', 'ਸ਼ਾਬਾਸ਼। ਤੁਸੀਂ ਪਾਸ ਹੋ।']);
scene('g', 'wind', ['Meri patang tutt ke school di chhatt te ja baithi.', 'My kite broke loose and landed on the school roof.', 'ਮੇਰੀ ਪਤੰਗ ਟੁੱਟ ਕੇ ਸਕੂਲ ਦੀ ਛੱਤ ’ਤੇ ਜਾ ਬੈਠੀ।'],
  ['Main laah deyaan?', 'Shall I fetch it?', 'ਮੈਂ ਲਾਹ ਦਿਆਂ?'], ['Rehn deyo. Uh akheer school gayi taan sahi.', 'Leave it. At least it went to school.', 'ਰਹਿਣ ਦਿਓ। ਉਹ ਅਖੀਰ ਸਕੂਲ ਗਈ ਤਾਂ ਸਹੀ।']);
scene('g', '', ['Chhappar te bagla vekheya? Ghante da ik latt te khara ae.', 'Did you see the heron at the chhappar? On one leg for an hour.', 'ਛੱਪੜ ’ਤੇ ਬਗਲਾ ਵੇਖਿਆ? ਘੰਟੇ ਦਾ ਇੱਕ ਲੱਤ ’ਤੇ ਖੜ੍ਹਾ ਏ।'],
  ['Thakda nahi?', 'Doesn’t it get tired?', 'ਥੱਕਦਾ ਨਹੀਂ?'], ['Meri behn vi inna sabar nahi rakhdi, te uhdiyan do ne.', 'My sister has less patience, and she has two legs.', 'ਮੇਰੀ ਭੈਣ ਵੀ ਇੰਨਾ ਸਬਰ ਨਹੀਂ ਰੱਖਦੀ, ਤੇ ਉਹਦੀਆਂ ਦੋ ਨੇ।']);
scene('g', '', ['Main vi tractor chalauna sikhna ae.', 'I want to learn to drive a tractor too.', 'ਮੈਂ ਵੀ ਟਰੈਕਟਰ ਚਲਾਉਣਾ ਸਿੱਖਣਾ ਏ।'],
  ['Pehlan clutch samajhna painda.', 'First you have to understand the clutch.', 'ਪਹਿਲਾਂ ਕਲੱਚ ਸਮਝਣਾ ਪੈਂਦਾ।'], ['Clutch samajh leya. Hun sirf Bapu nu samjhauna baaki ae.', 'I understand the clutch. Now only my father is left to convince.', 'ਕਲੱਚ ਸਮਝ ਲਿਆ। ਹੁਣ ਸਿਰਫ਼ ਬਾਪੂ ਨੂੰ ਸਮਝਾਉਣਾ ਬਾਕੀ ਏ।']);
scene('g', '', ['Assi kudiyan di kabaddi team bana rahiyan. Naa dasso koi.', 'We girls are starting a kabaddi team. Suggest a name.', 'ਅਸੀਂ ਕੁੜੀਆਂ ਦੀ ਕਬੱਡੀ ਟੀਮ ਬਣਾ ਰਹੀਆਂ। ਨਾਂ ਦੱਸੋ ਕੋਈ।'],
  [['The Lionesses of the Pind.', 'ਪਿੰਡ ਦੀਆਂ ਸ਼ੇਰਨੀਆਂ।'], ['Vadhiya! Munde taan naa sun ke hi harr jaange.', 'Great! The boys will lose just hearing it.', 'ਵਧੀਆ! ਮੁੰਡੇ ਤਾਂ ਨਾਂ ਸੁਣ ਕੇ ਹੀ ਹਾਰ ਜਾਣਗੇ।']],
  [['The Long Breath.', 'ਲੰਮਾ ਸਾਹ।'], ['Hmm. Gallan karan ch taan saada saah vaise hi nahi mukda.', 'Hmm. When we chat, our breath never runs out anyway.', 'ਹੂੰ। ਗੱਲਾਂ ਕਰਨ ’ਚ ਤਾਂ ਸਾਡਾ ਸਾਹ ਵੈਸੇ ਹੀ ਨਹੀਂ ਮੁੱਕਦਾ।']]);
scene('g', 'rain', ['Kaagaz di kishti banayi ae. Nehr takk jaaugi?', 'I made a paper boat. Will it reach the nehr?', 'ਕਾਗ਼ਜ਼ ਦੀ ਕਿਸ਼ਤੀ ਬਣਾਈ ਏ। ਨਹਿਰ ਤੱਕ ਜਾਊਗੀ?'],
  ['Naali de mod takk taan pakka.', 'To the bend in the drain, certainly.', 'ਨਾਲੀ ਦੇ ਮੋੜ ਤੱਕ ਤਾਂ ਪੱਕਾ।'], ['Main ehde te ‘Canada’ likh ditta. Hun rukugi nahi.', 'I’ve written ‘Canada’ on it. Now it won’t stop.', 'ਮੈਂ ਇਹਦੇ ’ਤੇ ‘ਕੈਨੇਡਾ’ ਲਿਖ ਦਿੱਤਾ। ਹੁਣ ਰੁਕੂਗੀ ਨਹੀਂ।']);
scene('g', 'fog', ['Hai! Dhund ch main tuhanu bhoot samajh leya.', 'Oh! In this fog I took you for a ghost.', 'ਹਾਏ! ਧੁੰਦ ’ਚ ਮੈਂ ਤੁਹਾਨੂੰ ਭੂਤ ਸਮਝ ਲਿਆ।'],
  ['Hun yakeen ho gaya?', 'Convinced now?', 'ਹੁਣ ਯਕੀਨ ਹੋ ਗਿਆ?'], ['Haan. Bhoot da nakk thand naal laal nahi hunda.', 'Yes. A ghost’s nose doesn’t go red with cold.', 'ਹਾਂ। ਭੂਤ ਦਾ ਨੱਕ ਠੰਢ ਨਾਲ ਲਾਲ ਨਹੀਂ ਹੁੰਦਾ।']);
scene('g', 'dawn', ['Savere dhaar kaddhdi nu majh ne poochh maar ditti.', 'I was milking this morning and the buffalo slapped me with her tail.', 'ਸਵੇਰੇ ਧਾਰ ਕੱਢਦੀ ਨੂੰ ਮੱਝ ਨੇ ਪੂਛ ਮਾਰ ਦਿੱਤੀ।'],
  ['Kasoor kihda si?', 'Whose fault was it?', 'ਕਸੂਰ ਕੀਹਦਾ ਸੀ?'], ['Majh kehndi mera. Bebe vi majh wal ho gayi.', 'The buffalo says mine. And my bebe took her side.', 'ਮੱਝ ਕਹਿੰਦੀ ਮੇਰਾ। ਬੇਬੇ ਵੀ ਮੱਝ ਵੱਲ ਹੋ ਗਈ।']);
scene('g', 'night', ['Uh vekho, sabh ton chamkila tara!', 'Look there, the brightest star!', 'ਉਹ ਵੇਖੋ, ਸਭ ਤੋਂ ਚਮਕੀਲਾ ਤਾਰਾ!'],
  ['Uh taan guandhiyan da bulb ae.', 'That’s the neighbours’ bulb.', 'ਉਹ ਤਾਂ ਗੁਆਂਢੀਆਂ ਦਾ ਬੱਲਬ ਏ।'], ['Main ohde te mannat vi mang layi si…', 'And I’d already made a wish on it…', 'ਮੈਂ ਉਹਦੇ ’ਤੇ ਮੰਨਤ ਵੀ ਮੰਗ ਲਈ ਸੀ…']);
scene('g', 'wed', ['Jaago wali raat pehli boli main paayi si.', 'On the jaago night I sang the first boli.', 'ਜਾਗੋ ਵਾਲੀ ਰਾਤ ਪਹਿਲੀ ਬੋਲੀ ਮੈਂ ਪਾਈ ਸੀ।'],
  ['Suni si! Saara pind jaag peya.', 'I heard! The whole pind woke up.', 'ਸੁਣੀ ਸੀ! ਸਾਰਾ ਪਿੰਡ ਜਾਗ ਪਿਆ।'], ['Jaago da matlab hi eh hunda. Gala hale vi baitha ae.', 'That’s what jaago means. My voice still hasn’t recovered.', 'ਜਾਗੋ ਦਾ ਮਤਲਬ ਹੀ ਇਹ ਹੁੰਦਾ। ਗਲਾ ਹਾਲੇ ਵੀ ਬੈਠਾ ਏ।']);
scene('g', 'harvest', ['Vaadhi vele school ch chhuttiyan honiyan chahidiyan.', 'There should be school holidays at harvest time.', 'ਵਾਢੀ ਵੇਲੇ ਸਕੂਲ ’ਚ ਛੁੱਟੀਆਂ ਹੋਣੀਆਂ ਚਾਹੀਦੀਆਂ।'],
  ['Khet ch hath vatavengi?', 'So you can help in the field?', 'ਖੇਤ ’ਚ ਹੱਥ ਵਟਾਵੇਂਗੀ?'], ['Trolley te baith ke mandi jaavangi. Eh vi kamm ae.', 'I’ll ride the trolley to the mandi. That’s work too.', 'ਟਰਾਲੀ ’ਤੇ ਬੈਠ ਕੇ ਮੰਡੀ ਜਾਵਾਂਗੀ। ਇਹ ਵੀ ਕੰਮ ਏ।']);
scene('g', '', ['School di library ch sattar kitaban ne. Main saariyan parh laiyan.', 'The school library has seventy books. I’ve read them all.', 'ਸਕੂਲ ਦੀ ਲਾਇਬ੍ਰੇਰੀ ’ਚ ਸੱਤਰ ਕਿਤਾਬਾਂ ਨੇ। ਮੈਂ ਸਾਰੀਆਂ ਪੜ੍ਹ ਲਈਆਂ।'],
  ['Hun ki karengi?', 'What now?', 'ਹੁਣ ਕੀ ਕਰੇਂਗੀ?'], ['Ikhattarvin aap likhungi. Tusi pehle panne te aaoge.', 'I’ll write the seventy-first. You’ll be on page one.', 'ਇਕਹੱਤਰਵੀਂ ਆਪ ਲਿਖੂੰਗੀ। ਤੁਸੀਂ ਪਹਿਲੇ ਪੰਨੇ ’ਤੇ ਆਓਗੇ।']);
scene('g', 'winter', ['Kulhari te gur chakhan gayi si. Bas thoda jeha.', 'I went to the kulhari to taste the gur. Just a little.', 'ਕੁਲ੍ਹਾੜੀ ’ਤੇ ਗੁੜ ਚੱਖਣ ਗਈ ਸੀ। ਬੱਸ ਥੋੜ੍ਹਾ ਜਿਹਾ।'],
  ['Kinna thoda?', 'How little?', 'ਕਿੰਨਾ ਥੋੜ੍ਹਾ?'], ['Inna ke hun ungliyan aapas ch chipkiyan hoyiyan ne.', 'So little that my fingers are stuck together.', 'ਇੰਨਾ ਕਿ ਹੁਣ ਉਂਗਲਾਂ ਆਪਸ ’ਚ ਚਿਪਕੀਆਂ ਹੋਈਆਂ ਨੇ।']);
scene('g', 'girl', ['Bhain ji, sabh kehnde ne tusi aap khet vaahunde o!', 'Sister, everyone says you plough the field yourself!', 'ਭੈਣ ਜੀ, ਸਭ ਕਹਿੰਦੇ ਨੇ ਤੁਸੀਂ ਆਪ ਖੇਤ ਵਾਹੁੰਦੇ ਓ!'],
  ['Zameen nahi puchhdi ke halh kaun chala reha.', 'The land doesn’t ask who is behind the plough.', 'ਜ਼ਮੀਨ ਨਹੀਂ ਪੁੱਛਦੀ ਕਿ ਹਲ਼ ਕੌਣ ਚਲਾ ਰਿਹਾ।'], ['Eh gall main apni copy de pehle safe te likhni ae.', 'I’m writing that on the first page of my notebook.', 'ਇਹ ਗੱਲ ਮੈਂ ਆਪਣੀ ਕਾਪੀ ਦੇ ਪਹਿਲੇ ਸਫ਼ੇ ’ਤੇ ਲਿਖਣੀ ਏ।']);

/* ---- Dukaandaar ---- */
scene('s', '', ['Board parho ji: aj nakad, kal udhaar.', 'Read the board, ji: cash today, credit tomorrow.', 'ਬੋਰਡ ਪੜ੍ਹੋ ਜੀ: ਅੱਜ ਨਕਦ, ਕੱਲ੍ਹ ਉਧਾਰ।'],
  ['Theek ae, main kal {aavaanga|aavaangi}.', 'Fine, I’ll come tomorrow.', 'ਠੀਕ ਏ, ਮੈਂ ਕੱਲ੍ਹ {ਆਵਾਂਗਾ|ਆਵਾਂਗੀ}।'], ['Zaroor aao. Board kal vi ehi hoyega.', 'Please do. It will be the same board tomorrow.', 'ਜ਼ਰੂਰ ਆਓ। ਬੋਰਡ ਕੱਲ੍ਹ ਵੀ ਇਹੀ ਹੋਵੇਗਾ।']);
scene('s', '', ['Is saal kanak da bhaa theek lagda ae.', 'The wheat price looks decent this year.', 'ਇਸ ਸਾਲ ਕਣਕ ਦਾ ਭਾਅ ਠੀਕ ਲੱਗਦਾ ਏ।'],
  ['Kinna ku theek?', 'How decent?', 'ਕਿੰਨਾ ਕੁ ਠੀਕ?'], ['Kisaan vi hass reha, te main vi. Ajeha saal ghatt aaunda.', 'The farmer is smiling, and so am I. Such years are rare.', 'ਕਿਸਾਨ ਵੀ ਹੱਸ ਰਿਹਾ, ਤੇ ਮੈਂ ਵੀ। ਅਜਿਹਾ ਸਾਲ ਘੱਟ ਆਉਂਦਾ।']);
scene('s', '', ['Pinni taazi ae. Khushbu aayi?', 'Fresh pinni. Can you smell it?', 'ਪਿੰਨੀ ਤਾਜ਼ੀ ਏ। ਖ਼ੁਸ਼ਬੂ ਆਈ?'],
  ['Aayi. Khushbu de vi paise laggange?', 'I can. Do you charge for the smell?', 'ਆਈ। ਖ਼ੁਸ਼ਬੂ ਦੇ ਵੀ ਪੈਸੇ ਲੱਗਣਗੇ?'], ['Khushbu muft. Par khushbu naal dhidd kiven bharoge?', 'The smell is free. But who ever filled a belly with a smell?', 'ਖ਼ੁਸ਼ਬੂ ਮੁਫ਼ਤ। ਪਰ ਖ਼ੁਸ਼ਬੂ ਨਾਲ ਢਿੱਡ ਕਿਵੇਂ ਭਰੋਗੇ?']);
scene('s', '', ['Lok kehnde ne meri takkri halki tolldi ae.', 'People say my scale weighs light.', 'ਲੋਕ ਕਹਿੰਦੇ ਨੇ ਮੇਰੀ ਤੱਕੜੀ ਹਲਕਾ ਤੋਲਦੀ ਏ।'],
  ['Te sach ki ae?', 'And what’s the truth?', 'ਤੇ ਸੱਚ ਕੀ ਏ?'], ['Takkri theek ae. Ghar jaande jaande laddoo aap ghatt jaande ne.', 'The scale is fine. The laddoos shrink on the walk home.', 'ਤੱਕੜੀ ਠੀਕ ਏ। ਘਰ ਜਾਂਦੇ ਜਾਂਦੇ ਲੱਡੂ ਆਪ ਘਟ ਜਾਂਦੇ ਨੇ।']);
scene('s', '', ['Khand vi aayi ae, te gur vi. Ki tolaan?', 'I have both sugar and gur in. Which shall I weigh?', 'ਖੰਡ ਵੀ ਆਈ ਏ, ਤੇ ਗੁੜ ਵੀ। ਕੀ ਤੋਲਾਂ?'],
  [['Gur, of course.', 'ਗੁੜ ਹੀ ਜੀ।'], ['Siyani gall. Doabe da asli sona ohi ae.', 'Wise choice. That is Doaba’s real gold.', 'ਸਿਆਣੀ ਗੱਲ। ਦੁਆਬੇ ਦਾ ਅਸਲੀ ਸੋਨਾ ਓਹੀ ਏ।']],
  [['Nothing, just looking.', 'ਕੁਝ ਨਹੀਂ, ਬੱਸ ਵੇਖਣਾ ਏ।'], ['Vekho ji, rajj ke vekho. Vekhan te hale tax nahi.', 'Look all you like, ji. There’s no tax on looking yet.', 'ਵੇਖੋ ਜੀ, ਰੱਜ ਕੇ ਵੇਖੋ। ਵੇਖਣ ’ਤੇ ਹਾਲੇ ਟੈਕਸ ਨਹੀਂ।']]);
scene('s', 'rain', ['Meenh ch gahak ghatt jaande, par gallan vadh jaandiyan.', 'Rain brings fewer customers and more conversation.', 'ਮੀਂਹ ’ਚ ਗਾਹਕ ਘਟ ਜਾਂਦੇ, ਪਰ ਗੱਲਾਂ ਵਧ ਜਾਂਦੀਆਂ।'],
  ['Main vi meenh ton bachan layi {khara|khari} haan.', 'I’m only here to stay dry myself.', 'ਮੈਂ ਵੀ ਮੀਂਹ ਤੋਂ ਬਚਣ ਲਈ {ਖੜ੍ਹਾ|ਖੜ੍ਹੀ} ਹਾਂ।'], ['Koi gall nahi. Chhatt da kiraya, ik chutkula.', 'No problem. The rent for the roof is one joke.', 'ਕੋਈ ਗੱਲ ਨਹੀਂ। ਛੱਤ ਦਾ ਕਿਰਾਇਆ, ਇੱਕ ਚੁਟਕਲਾ।']);
scene('s', 'heat', ['Is garmi ch pata sabh ton vadh ki aaunda dukaan te?', 'Know what comes into the shop most in this heat?', 'ਇਸ ਗਰਮੀ ’ਚ ਪਤਾ ਸਭ ਤੋਂ ਵੱਧ ਕੀ ਆਉਂਦਾ ਦੁਕਾਨ ’ਤੇ?'],
  ['Barf de gahak?', 'Customers for ice?', 'ਬਰਫ਼ ਦੇ ਗਾਹਕ?'], ['Nahi, pakhe heth baithan wale.', 'No, people who sit under the fan.', 'ਨਹੀਂ, ਪੱਖੇ ਹੇਠ ਬੈਠਣ ਵਾਲੇ।']);
scene('s', 'rich', ['Aj kal taan tuhadi badi charcha ae ji.', 'Everyone is talking about you these days, ji.', 'ਅੱਜ ਕੱਲ੍ਹ ਤਾਂ ਤੁਹਾਡੀ ਬੜੀ ਚਰਚਾ ਏ ਜੀ।'],
  ['Pehlan taan tusi mera naa vi bhull jaande si.', 'You used to forget my name.', 'ਪਹਿਲਾਂ ਤਾਂ ਤੁਸੀਂ ਮੇਰਾ ਨਾਂ ਵੀ ਭੁੱਲ ਜਾਂਦੇ ਸੀ।'], ['Udon meri ainak purani si.', 'My glasses were old back then.', 'ਉਦੋਂ ਮੇਰੀ ਐਨਕ ਪੁਰਾਣੀ ਸੀ।']);
scene('s', 'harvest', ['Boriyan ginde ginde neend aa jaandi ae.', 'Counting sacks puts me to sleep.', 'ਬੋਰੀਆਂ ਗਿਣਦੇ ਗਿਣਦੇ ਨੀਂਦ ਆ ਜਾਂਦੀ ਏ।'],
  ['Phir hisaab kiven rakhde o?', 'Then how do you keep count?', 'ਫਿਰ ਹਿਸਾਬ ਕਿਵੇਂ ਰੱਖਦੇ ਓ?'], ['Ghar wali rakhdi ae. Uh supne ch vi nahi bhulldi.', 'My wife does. She doesn’t miss one even in her dreams.', 'ਘਰਵਾਲੀ ਰੱਖਦੀ ਏ। ਉਹ ਸੁਪਨੇ ’ਚ ਵੀ ਨਹੀਂ ਭੁੱਲਦੀ।']);
scene('s', 'trusted', ['Tuhada khaata jadon marzi kholo ji. Bharosa ae.', 'You can open an account any time, ji. I trust you.', 'ਤੁਹਾਡਾ ਖਾਤਾ ਜਦੋਂ ਮਰਜ਼ੀ ਖੋਲ੍ਹੋ ਜੀ। ਭਰੋਸਾ ਏ।'],
  ['Te board? Aj nakad, kal udhaar?', 'And the board? Cash today, credit tomorrow?', 'ਤੇ ਬੋਰਡ? ਅੱਜ ਨਕਦ, ਕੱਲ੍ਹ ਉਧਾਰ?'], ['Tuhade layi aj hi kal ae.', 'For you, today is tomorrow.', 'ਤੁਹਾਡੇ ਲਈ ਅੱਜ ਹੀ ਕੱਲ੍ਹ ਏ।']);
scene('s', '', ['Chuhean layi billi rakhi si. Hun dovein dost ne.', 'I got a cat for the mice. Now they’re friends.', 'ਚੂਹਿਆਂ ਲਈ ਬਿੱਲੀ ਰੱਖੀ ਸੀ। ਹੁਣ ਦੋਵੇਂ ਦੋਸਤ ਨੇ।'],
  ['Te daane?', 'And the grain?', 'ਤੇ ਦਾਣੇ?'], ['Ik khaanda, duja raakhi karda ke main na vekh lavaan.', 'One eats, the other keeps watch for me.', 'ਇੱਕ ਖਾਂਦਾ, ਦੂਜਾ ਰਾਖੀ ਕਰਦਾ ਕਿ ਮੈਂ ਨਾ ਵੇਖ ਲਵਾਂ।']);
scene('s', 'night', ['Dukaan band karan hi laggeya si.', 'I was just about to close the shop.', 'ਦੁਕਾਨ ਬੰਦ ਕਰਨ ਹੀ ਲੱਗਿਆ ਸੀ।'],
  ['Koi nahi, main kal aa {jaaunga|jaaungi}.', 'Never mind, I’ll come tomorrow.', 'ਕੋਈ ਨਹੀਂ, ਮੈਂ ਕੱਲ੍ਹ ਆ {ਜਾਊਂਗਾ|ਜਾਊਂਗੀ}।'], ['Nahi nahi. Pind ch dukaan da jandra gahak vekh ke khulda ae.', 'No, no. In a pind the shop lock opens when it sees a customer.', 'ਨਹੀਂ ਨਹੀਂ। ਪਿੰਡ ’ਚ ਦੁਕਾਨ ਦਾ ਜੰਦਰਾ ਗਾਹਕ ਵੇਖ ਕੇ ਖੁੱਲ੍ਹਦਾ ਏ।']);
scene('s', '', ['Canada ton parcel aaya si. Andar ki niklya, dasso?', 'A parcel came from Canada. Guess what was inside.', 'ਕੈਨੇਡਾ ਤੋਂ ਪਾਰਸਲ ਆਇਆ ਸੀ। ਅੰਦਰ ਕੀ ਨਿਕਲਿਆ, ਦੱਸੋ?'],
  ['Chocolate?', 'Chocolate?', 'ਚਾਕਲੇਟ?'], ['Nahi ji, haldi! Uthon di dukaan ton, te utte likheya ‘Made in India’.', 'No ji, turmeric! From a shop there, marked ‘Made in India’.', 'ਨਹੀਂ ਜੀ, ਹਲਦੀ! ਉੱਥੋਂ ਦੀ ਦੁਕਾਨ ਤੋਂ, ਤੇ ਉੱਤੇ ਲਿਖਿਆ ‘ਮੇਡ ਇਨ ਇੰਡੀਆ’।']);

/* ---- Sevadar ---- */
scene('v', '', ['Langar layi aloo chhillne ne. Hath chahide ne.', 'There are potatoes to peel for the langar. We need hands.', 'ਲੰਗਰ ਲਈ ਆਲੂ ਛਿੱਲਣੇ ਨੇ। ਹੱਥ ਚਾਹੀਦੇ ਨੇ।'],
  [['I’ll come and help.', 'ਮੈਂ ਹੱਥ ਵਟਾਉਣ {ਆਵਾਂਗਾ|ਆਵਾਂਗੀ} ਜੀ।'], ['Waheguru mehar kare. Boohe sabh layi khulle ne.', 'Waheguru bless you. The doors are open to all.', 'ਵਾਹਿਗੁਰੂ ਮਿਹਰ ਕਰੇ। ਬੂਹੇ ਸਭ ਲਈ ਖੁੱਲ੍ਹੇ ਨੇ।']],
  [['Later, ji. The field is calling.', 'ਬਾਅਦ ’ਚ ਜੀ। ਖੇਤ ਸੱਦਦਾ ਏ।'], ['Koi gall nahi. Kheti vi sewa ae, langar da aata uthon hi aaunda.', 'No matter. Farming is sewa too, the langar’s flour comes from there.', 'ਕੋਈ ਗੱਲ ਨਹੀਂ। ਖੇਤੀ ਵੀ ਸੇਵਾ ਏ, ਲੰਗਰ ਦਾ ਆਟਾ ਉੱਥੋਂ ਹੀ ਆਉਂਦਾ।']]);
scene('v', '', ['Patte roz digde ne, te main roz jhaaru launda haan.', 'The leaves fall every day, and every day I sweep.', 'ਪੱਤੇ ਰੋਜ਼ ਡਿੱਗਦੇ ਨੇ, ਤੇ ਮੈਂ ਰੋਜ਼ ਝਾੜੂ ਲਾਉਂਦਾ ਹਾਂ।'],
  ['Thakde nahi?', 'Don’t you get tired?', 'ਥੱਕਦੇ ਨਹੀਂ?'], ['Vehra saaf hunda, naal mann vi. Do kamm ikko jhaaru naal.', 'The courtyard gets clean, and so does the mind. Two jobs, one broom.', 'ਵਿਹੜਾ ਸਾਫ਼ ਹੁੰਦਾ, ਨਾਲ ਮਨ ਵੀ। ਦੋ ਕੰਮ ਇੱਕੋ ਝਾੜੂ ਨਾਲ।']);
scene('v', 'sewa', ['Tuhade hathan di sewa sangat nu yaad ae.', 'The sangat remembers your sewa.', 'ਤੁਹਾਡੇ ਹੱਥਾਂ ਦੀ ਸੇਵਾ ਸੰਗਤ ਨੂੰ ਯਾਦ ਏ।'],
  ['Main taan bas thoda jeha hath vataaya ji.', 'I only helped a little, ji.', 'ਮੈਂ ਤਾਂ ਬੱਸ ਥੋੜ੍ਹਾ ਜਿਹਾ ਹੱਥ ਵਟਾਇਆ ਜੀ।'], ['Sewa takkri te nahi tolldi. Jinni ho sake, poori ae.', 'Sewa isn’t weighed on a scale. Whatever you can do is enough.', 'ਸੇਵਾ ਤੱਕੜੀ ’ਤੇ ਨਹੀਂ ਤੁਲਦੀ। ਜਿੰਨੀ ਹੋ ਸਕੇ, ਪੂਰੀ ਏ।']);
scene('v', '', ['Jora ghar di sewa mainu sabh ton changi lagdi.', 'Minding the shoes is my favourite sewa.', 'ਜੋੜਾ ਘਰ ਦੀ ਸੇਵਾ ਮੈਨੂੰ ਸਭ ਤੋਂ ਚੰਗੀ ਲੱਗਦੀ।'],
  ['Uh kyon ji?', 'Why is that, ji?', 'ਉਹ ਕਿਉਂ ਜੀ?'], ['Uthe na koi vadda na chhota. Sabh jore ikko kataar ch.', 'There nobody is big or small. All the shoes sit side by side.', 'ਉੱਥੇ ਨਾ ਕੋਈ ਵੱਡਾ ਨਾ ਛੋਟਾ। ਸਭ ਜੋੜੇ ਇੱਕੋ ਕਤਾਰ ’ਚ।']);
scene('v', 'dawn', ['Amrit vela ae. Pind hale chup ae.', 'It’s amrit vela. The pind is still silent.', 'ਅੰਮ੍ਰਿਤ ਵੇਲਾ ਏ। ਪਿੰਡ ਹਾਲੇ ਚੁੱਪ ਏ।'],
  ['Sukoon milda is vele.', 'It’s peaceful at this hour.', 'ਸਕੂਨ ਮਿਲਦਾ ਇਸ ਵੇਲੇ।'], ['Haan ji. Is vele apne mann di awaaz vi sun jaandi ae.', 'Yes. At this hour you can even hear your own heart.', 'ਹਾਂ ਜੀ। ਇਸ ਵੇਲੇ ਆਪਣੇ ਮਨ ਦੀ ਆਵਾਜ਼ ਵੀ ਸੁਣ ਜਾਂਦੀ ਏ।']);
scene('v', 'heat', ['Chhabeel laggi ae. Thanda mittha paani pee ke jaao.', 'The chhabeel is set up. Have some cool sweet water.', 'ਛਬੀਲ ਲੱਗੀ ਏ। ਠੰਢਾ ਮਿੱਠਾ ਪਾਣੀ ਪੀ ਕੇ ਜਾਓ।'],
  ['Ik glaas hor mil sakda ji?', 'May I have one more glass, ji?', 'ਇੱਕ ਗਲਾਸ ਹੋਰ ਮਿਲ ਸਕਦਾ ਜੀ?'], ['Jinni pyaas, unne glaas. Ethe ginti nahi hundi.', 'As many as your thirst. Nobody counts here.', 'ਜਿੰਨੀ ਪਿਆਸ, ਓਨੇ ਗਲਾਸ। ਇੱਥੇ ਗਿਣਤੀ ਨਹੀਂ ਹੁੰਦੀ।']);
scene('v', '', ['Kall sau janeyan di dal banayi, te do sau aa gaye.', 'Yesterday we cooked dal for a hundred, and two hundred came.', 'ਕੱਲ੍ਹ ਸੌ ਜਣਿਆਂ ਦੀ ਦਾਲ ਬਣਾਈ, ਤੇ ਦੋ ਸੌ ਆ ਗਏ।'],
  ['Phir ki keeta?', 'So what did you do?', 'ਫਿਰ ਕੀ ਕੀਤਾ?'], ['Guandh ton aata aaya, bibiyan ne rotiyan laahiyan. Sabh rajj ke gaye.', 'Flour came from next door, the women rolled rotis. Everyone left full.', 'ਗੁਆਂਢ ਤੋਂ ਆਟਾ ਆਇਆ, ਬੀਬੀਆਂ ਨੇ ਰੋਟੀਆਂ ਲਾਹੀਆਂ। ਸਭ ਰੱਜ ਕੇ ਗਏ।']);
scene('v', 'winter', ['Thand vadh gayi. Kambal ikatthe kar rahe haan, jihnu lorh hove.', 'It’s getting colder. We’re collecting blankets for whoever needs one.', 'ਠੰਢ ਵਧ ਗਈ। ਕੰਬਲ ਇਕੱਠੇ ਕਰ ਰਹੇ ਹਾਂ, ਜੀਹਨੂੰ ਲੋੜ ਹੋਵੇ।'],
  ['Saade ghar vi do vaadhu ne.', 'We have two spare ones at home.', 'ਸਾਡੇ ਘਰ ਵੀ ਦੋ ਵਾਧੂ ਨੇ।'], ['Bhala hove. Ditta hoya kambal dene wale nu vi nigh dinda.', 'Bless you. A blanket given away warms the giver too.', 'ਭਲਾ ਹੋਵੇ। ਦਿੱਤਾ ਹੋਇਆ ਕੰਬਲ ਦੇਣ ਵਾਲੇ ਨੂੰ ਵੀ ਨਿੱਘ ਦਿੰਦਾ।']);
scene('v', '', ['Kabootar roz vele sir aa jaande ne, daane layi.', 'The pigeons come for their grain right on time every day.', 'ਕਬੂਤਰ ਰੋਜ਼ ਵੇਲੇ ਸਿਰ ਆ ਜਾਂਦੇ ਨੇ, ਦਾਣੇ ਲਈ।'],
  ['Uhnan kol ghari ae?', 'Do they have a watch?', 'ਉਹਨਾਂ ਕੋਲ ਘੜੀ ਏ?'], ['Nahi, bharosa ae. Ghari ton vadh pakka.', 'No, they have trust. It’s more reliable than a watch.', 'ਨਹੀਂ, ਭਰੋਸਾ ਏ। ਘੜੀ ਤੋਂ ਵੱਧ ਪੱਕਾ।']);
scene('v', 'gatka', ['Nihang Singhan kol gatka sikh rahe o? Changi gall ae.', 'Learning gatka with the Nihang Singhs? That’s good.', 'ਨਿਹੰਗ ਸਿੰਘਾਂ ਕੋਲ ਗਤਕਾ ਸਿੱਖ ਰਹੇ ਓ? ਚੰਗੀ ਗੱਲ ਏ।'],
  ['Ustad ji kehnde, pehlan saah sambho.', 'The ustad says to master your breath first.', 'ਉਸਤਾਦ ਜੀ ਕਹਿੰਦੇ, ਪਹਿਲਾਂ ਸਾਹ ਸਾਂਭੋ।'], ['Sahi kehnde. Jihda saah tikeya, uhda gussa vi tikeya.', 'He’s right. Calm the breath and you calm the anger.', 'ਸਹੀ ਕਹਿੰਦੇ। ਜੀਹਦਾ ਸਾਹ ਟਿਕਿਆ, ਉਹਦਾ ਗੁੱਸਾ ਵੀ ਟਿਕਿਆ।']);
scene('v', 'night', ['Raat nu vi chulha poora thanda nahi karde.', 'Even at night we don’t let the chulha go fully cold.', 'ਰਾਤ ਨੂੰ ਵੀ ਚੁੱਲ੍ਹਾ ਪੂਰਾ ਠੰਢਾ ਨਹੀਂ ਕਰਦੇ।'],
  ['Is vele kaun aaunda ji?', 'Who comes at this hour, ji?', 'ਇਸ ਵੇਲੇ ਕੌਣ ਆਉਂਦਾ ਜੀ?'], ['Koi raahi. Bhukh ghari vekh ke nahi lagdi.', 'Some traveller. Hunger doesn’t look at the clock.', 'ਕੋਈ ਰਾਹੀ। ਭੁੱਖ ਘੜੀ ਵੇਖ ਕੇ ਨਹੀਂ ਲੱਗਦੀ।']);
scene('v', '', ['Hathin kamm karo, te vand ke chhako. Bas inni ku gall ae.', 'Work with your hands and share what you have. That’s about all there is to it.', 'ਹੱਥੀਂ ਕੰਮ ਕਰੋ, ਤੇ ਵੰਡ ਕੇ ਛਕੋ। ਬੱਸ ਇੰਨੀ ਕੁ ਗੱਲ ਏ।'],
  ['Sunan nu saukhi, karan nu aukhi.', 'Easy to hear, hard to do.', 'ਸੁਣਨ ਨੂੰ ਸੌਖੀ, ਕਰਨ ਨੂੰ ਔਖੀ।'], ['Ik roti ton shuru karo ji. Adhi vand deyo.', 'Start with one roti, ji. Share half of it.', 'ਇੱਕ ਰੋਟੀ ਤੋਂ ਸ਼ੁਰੂ ਕਰੋ ਜੀ। ਅੱਧੀ ਵੰਡ ਦਿਓ।']);

/* ---- Kisaan ---- */
scene('f', '', ['Nehri paani di vaari raati do vaje aayi ae.', 'My turn for the canal water is at two in the morning.', 'ਨਹਿਰੀ ਪਾਣੀ ਦੀ ਵਾਰੀ ਰਾਤੀਂ ਦੋ ਵਜੇ ਆਈ ਏ।'],
  ['Alarm laa lao ji.', 'Set an alarm, ji.', 'ਅਲਾਰਮ ਲਾ ਲਓ ਜੀ।'], ['Alarm ton vaddi cheez ae: guandhi. Uhnu meri vaari mere ton vadh yaad ae.', 'I have something better: a neighbour. He remembers my turn better than I do.', 'ਅਲਾਰਮ ਤੋਂ ਵੱਡੀ ਚੀਜ਼ ਏ: ਗੁਆਂਢੀ। ਉਹਨੂੰ ਮੇਰੀ ਵਾਰੀ ਮੇਰੇ ਤੋਂ ਵੱਧ ਯਾਦ ਏ।']);
scene('f', '', ['Meri motor do din ton khangh rahi ae.', 'My motor has been coughing for two days.', 'ਮੇਰੀ ਮੋਟਰ ਦੋ ਦਿਨ ਤੋਂ ਖੰਘ ਰਹੀ ਏ।'],
  ['Mistri nu dikhaao.', 'Show it to the mistri.', 'ਮਿਸਤਰੀ ਨੂੰ ਦਿਖਾਓ।'], ['Dikhaayi si. Hun motor theek ae, te bill vekh ke main khangh reha.', 'I did. Now the motor is fine, and the bill has me coughing.', 'ਦਿਖਾਈ ਸੀ। ਹੁਣ ਮੋਟਰ ਠੀਕ ਏ, ਤੇ ਬਿੱਲ ਵੇਖ ਕੇ ਮੈਂ ਖੰਘ ਰਿਹਾਂ।']);
scene('f', 'sowing', ['Kattak langhda ja reha. Kanak beej layi?', 'Kattak is slipping by. Is your wheat sown?', 'ਕੱਤਕ ਲੰਘਦਾ ਜਾ ਰਿਹਾ। ਕਣਕ ਬੀਜ ਲਈ?'],
  [['Not all of it yet.', 'ਹਾਲੇ ਸਾਰੀ ਨਹੀਂ।'], ['Kaahli na kar, par der vi na kar. Vattar udeekda nahi.', 'Don’t rush, but don’t delay. The soil’s moisture won’t wait.', 'ਕਾਹਲੀ ਨਾ ਕਰ, ਪਰ ਦੇਰ ਵੀ ਨਾ ਕਰ। ਵੱਤਰ ਉਡੀਕਦਾ ਨਹੀਂ।']],
  [['Yes, it’s in the ground.', 'ਹਾਂ ਜੀ, ਬੀਜ ਲਈ।'], ['Shabash. Hun kisaan da sabh ton aukha kamm: udeek.', 'Well done. Now comes a farmer’s hardest job: waiting.', 'ਸ਼ਾਬਾਸ਼। ਹੁਣ ਕਿਸਾਨ ਦਾ ਸਭ ਤੋਂ ਔਖਾ ਕੰਮ: ਉਡੀਕ।']]);
scene('f', '', ['Kanak da bhaa do kadam vadhda, te diesel da chaar.', 'Wheat goes up two steps, and diesel goes up four.', 'ਕਣਕ ਦਾ ਭਾਅ ਦੋ ਕਦਮ ਵਧਦਾ, ਤੇ ਡੀਜ਼ਲ ਦਾ ਚਾਰ।'],
  ['Phir vi har saal beejde aan.', 'And still we sow every year.', 'ਫਿਰ ਵੀ ਹਰ ਸਾਲ ਬੀਜਦੇ ਆਂ।'], ['Hor ki. Kisaan beej naal thodi umeed vi khilaarda ae.', 'What else? A farmer scatters a little hope with the seed.', 'ਹੋਰ ਕੀ। ਕਿਸਾਨ ਬੀਜ ਨਾਲ ਥੋੜ੍ਹੀ ਉਮੀਦ ਵੀ ਖਿਲਾਰਦਾ ਏ।']);
scene('f', '', ['Meri majh ne kall solan kilo dudh ditta!', 'My buffalo gave sixteen kilos of milk yesterday!', 'ਮੇਰੀ ਮੱਝ ਨੇ ਕੱਲ੍ਹ ਸੋਲ਼ਾਂ ਕਿੱਲੋ ਦੁੱਧ ਦਿੱਤਾ!'],
  ['Ki khavaunde o uhnu?', 'What do you feed her?', 'ਕੀ ਖਵਾਉਂਦੇ ਓ ਉਹਨੂੰ?'], ['Khal, patthe, te shaam nu do tappe. Tappe chhad deyaan taan russ jaandi.', 'Oilcake, fodder, and two folk songs in the evening. Skip the songs and she sulks.', 'ਖਲ਼, ਪੱਠੇ, ਤੇ ਸ਼ਾਮ ਨੂੰ ਦੋ ਟੱਪੇ। ਟੱਪੇ ਛੱਡ ਦਿਆਂ ਤਾਂ ਰੁੱਸ ਜਾਂਦੀ।']);
scene('f', 'rain winter', ['Eh kaniyan nahi, sona ae. Kanak hass rahi ae.', 'These aren’t raindrops, it’s gold. The wheat is smiling.', 'ਇਹ ਕਣੀਆਂ ਨਹੀਂ, ਸੋਨਾ ਏ। ਕਣਕ ਹੱਸ ਰਹੀ ਏ।'],
  ['Bas zyada na pai jaave.', 'As long as it doesn’t overdo it.', 'ਬੱਸ ਜ਼ਿਆਦਾ ਨਾ ਪੈ ਜਾਵੇ।'], ['Kisaan di ardas lammi hundi: pai, par naap ke, te mere khet ch pehlan.', 'A farmer’s prayer is long: rain, but in measure, and my field first.', 'ਕਿਸਾਨ ਦੀ ਅਰਦਾਸ ਲੰਮੀ ਹੁੰਦੀ: ਪੈ, ਪਰ ਨਾਪ ਕੇ, ਤੇ ਮੇਰੇ ਖੇਤ ’ਚ ਪਹਿਲਾਂ।']);
scene('f', 'rain harvest', ['Pakki kanak te meenh! Dil baith gaya.', 'Rain on ripe wheat! My heart sank.', 'ਪੱਕੀ ਕਣਕ ’ਤੇ ਮੀਂਹ! ਦਿਲ ਬੈਠ ਗਿਆ।'],
  ['Tarpaal hai? Main phara {dinda|dindi} haan.', 'Got a tarpaulin? I’ll help you spread it.', 'ਤਰਪਾਲ ਹੈ? ਮੈਂ ਫੜਾ {ਦਿੰਦਾ|ਦਿੰਦੀ} ਹਾਂ।'], ['Guandhi hove taan ajeha. Rabb sukaa vi dinda ae, chal.', 'That’s a true neighbour. Come on, God dries things too.', 'ਗੁਆਂਢੀ ਹੋਵੇ ਤਾਂ ਅਜਿਹਾ। ਰੱਬ ਸੁਕਾ ਵੀ ਦਿੰਦਾ ਏ, ਚੱਲ।']);
scene('f', '', ['Rojhan ne phir matar chakh laye.', 'The nilgai have been tasting my peas again.', 'ਰੋਝਾਂ ਨੇ ਫਿਰ ਮਟਰ ਚੱਖ ਲਏ।'],
  ['Manhe te raakhi nahi baithe?', 'Weren’t you keeping watch from the manha?', 'ਮਨ੍ਹੇ ’ਤੇ ਰਾਖੀ ਨਹੀਂ ਬੈਠੇ?'], ['Baitha si. Uthe hawa inni changi ae ke raakha pehlan sutta.', 'I was. The breeze up there is so good, the guard slept first.', 'ਬੈਠਾ ਸੀ। ਉੱਥੇ ਹਵਾ ਇੰਨੀ ਚੰਗੀ ਏ ਕਿ ਰਾਖਾ ਪਹਿਲਾਂ ਸੁੱਤਾ।']);
scene('f', 'sowing', ['Is vaari parali saari nahi, mitti ch vaah ditti.', 'This time I didn’t burn the straw, I ploughed it in.', 'ਇਸ ਵਾਰੀ ਪਰਾਲੀ ਸਾੜੀ ਨਹੀਂ, ਮਿੱਟੀ ’ਚ ਵਾਹ ਦਿੱਤੀ।'],
  ['Koi farak diseya?', 'Do you see a difference?', 'ਕੋਈ ਫ਼ਰਕ ਦਿਸਿਆ?'], ['Gandoe mud aaye ne. Te asmaan neela ae, muft ch.', 'The earthworms are back. And the sky is blue, free of charge.', 'ਗੰਡੋਏ ਮੁੜ ਆਏ ਨੇ। ਤੇ ਅਸਮਾਨ ਨੀਲਾ ਏ, ਮੁਫ਼ਤ ’ਚ।']);
scene('f', 'dawn', ['Tarel te nange pair tur ke vekheya kade?', 'Have you ever walked barefoot on the morning dew?', 'ਤਰੇਲ ’ਤੇ ਨੰਗੇ ਪੈਰ ਤੁਰ ਕੇ ਵੇਖਿਆ ਕਦੇ?'],
  ['Thand nahi lagdi?', 'Isn’t it cold?', 'ਠੰਢ ਨਹੀਂ ਲੱਗਦੀ?'], ['Laggdi ae. Par sir takk jaag jaanda banda.', 'It is. But it clears your head completely.', 'ਲੱਗਦੀ ਏ। ਪਰ ਸਿਰ ਤੱਕ ਜਾਗ ਜਾਂਦਾ ਬੰਦਾ।']);
scene('f', 'heat', ['Sikhar dupehra ae. Tahli heth do ghari baith ja.', 'It’s high noon. Sit under the tahli for a bit.', 'ਸਿਖਰ ਦੁਪਹਿਰਾ ਏ। ਟਾਹਲੀ ਹੇਠ ਦੋ ਘੜੀ ਬੈਠ ਜਾ।'],
  ['Kamm baaki ae ji.', 'There’s work left, ji.', 'ਕੰਮ ਬਾਕੀ ਏ ਜੀ।'], ['Kamm nu dhup nahi lagdi, tainu lagdi ae. Uh udeek lauga.', 'The work won’t get sunstroke, but you will. It can wait.', 'ਕੰਮ ਨੂੰ ਧੁੱਪ ਨਹੀਂ ਲੱਗਦੀ, ਤੈਨੂੰ ਲੱਗਦੀ ਏ। ਉਹ ਉਡੀਕ ਲਊਗਾ।']);
scene('f', 'night', ['Motor wali bijli raat nu hi aaundi ae.', 'The power for the motor only ever comes at night.', 'ਮੋਟਰ ਵਾਲੀ ਬਿਜਲੀ ਰਾਤ ਨੂੰ ਹੀ ਆਉਂਦੀ ਏ।'],
  ['Te tusi saari raat jaagde o?', 'So you stay up all night?', 'ਤੇ ਤੁਸੀਂ ਸਾਰੀ ਰਾਤ ਜਾਗਦੇ ਓ?'], ['Bijli te parahuna, dovein dass ke nahi aaunde.', 'Electricity and guests: neither tells you when they’re coming.', 'ਬਿਜਲੀ ਤੇ ਪ੍ਰਾਹੁਣਾ, ਦੋਵੇਂ ਦੱਸ ਕੇ ਨਹੀਂ ਆਉਂਦੇ।']);
scene('f', 'harvest', ['Kanak da rang vekh. Suraj vi eh rang ithon lainda.', 'Look at the colour of this wheat. The sun borrows it from here.', 'ਕਣਕ ਦਾ ਰੰਗ ਵੇਖ। ਸੂਰਜ ਵੀ ਇਹ ਰੰਗ ਇੱਥੋਂ ਲੈਂਦਾ।'],
  ['Mandi kadon lai ke jaana?', 'When do you take it to the mandi?', 'ਮੰਡੀ ਕਦੋਂ ਲੈ ਕੇ ਜਾਣਾ?'], ['Kal. Aj ik din hor vekh lavaan.', 'Tomorrow. Let me look at it one more day.', 'ਕੱਲ੍ਹ। ਅੱਜ ਇੱਕ ਦਿਨ ਹੋਰ ਵੇਖ ਲਵਾਂ।']);
scene('f', 'land', ['Suneya nava khet leya. Vadhaiyan!', 'I hear you bought a new field. Congratulations!', 'ਸੁਣਿਆ ਨਵਾਂ ਖੇਤ ਲਿਆ। ਵਧਾਈਆਂ!'],
  ['Waheguru di mehar ae ji.', 'By Waheguru’s grace, ji.', 'ਵਾਹਿਗੁਰੂ ਦੀ ਮਿਹਰ ਏ ਜੀ।'], ['Pehle saal zameen parakhdi ae, duje saal pachhaandi, teeje saal pyaar kardi.', 'The first year the land tests you, the second it knows you, the third it loves you.', 'ਪਹਿਲੇ ਸਾਲ ਜ਼ਮੀਨ ਪਰਖਦੀ ਏ, ਦੂਜੇ ਸਾਲ ਪਛਾਣਦੀ, ਤੀਜੇ ਸਾਲ ਪਿਆਰ ਕਰਦੀ।']);
scene('f', 'winter', ['Ganna katteya ja reha. Ik lai ja.', 'We’re cutting the cane. Take one.', 'ਗੰਨਾ ਕੱਟਿਆ ਜਾ ਰਿਹਾ। ਇੱਕ ਲੈ ਜਾ।'],
  [['I’ll chew it right here.', 'ਇੱਥੇ ਹੀ ਚੂਪਦੇ ਆਂ ਜੀ।'], ['Dandan di pareekhya ae! Jitt {gaya|gayi} taan duja vi tera.', 'It’s a test for the teeth! Win, and the second one is yours too.', 'ਦੰਦਾਂ ਦੀ ਪ੍ਰੀਖਿਆ ਏ! ਜਿੱਤ {ਗਿਆ|ਗਈ} ਤਾਂ ਦੂਜਾ ਵੀ ਤੇਰਾ।']],
  [['I’d rather have the gur.', 'ਮੈਨੂੰ ਤਾਂ ਗੁੜ ਹੀ ਚੰਗਾ।'], ['Taan kulhari te ja. Garam gur, seedha karhaahe ton.', 'Then go to the kulhari. Warm gur, straight from the pan.', 'ਤਾਂ ਕੁਲ੍ਹਾੜੀ ’ਤੇ ਜਾ। ਗਰਮ ਗੁੜ, ਸਿੱਧਾ ਕੜਾਹੇ ਤੋਂ।']]);
scene('f', '', ['Mera tractor mere ton do saal chhota ae.', 'My tractor is two years younger than me.', 'ਮੇਰਾ ਟਰੈਕਟਰ ਮੇਰੇ ਤੋਂ ਦੋ ਸਾਲ ਛੋਟਾ ਏ।'],
  ['Hun badal lao ji.', 'Time to replace it, ji.', 'ਹੁਣ ਬਦਲ ਲਓ ਜੀ।'], ['Bhra badlida nahi. Savere dhakka laa ke chal painda, mere vaang.', 'You don’t replace a brother. One push in the morning and it runs, like me.', 'ਭਰਾ ਬਦਲੀਦਾ ਨਹੀਂ। ਸਵੇਰੇ ਧੱਕਾ ਲਾ ਕੇ ਚੱਲ ਪੈਂਦਾ, ਮੇਰੇ ਵਾਂਗ।']);
scene('f', 'fog', ['Dhund kanak layi ghio ae.', 'Fog is ghee for the wheat.', 'ਧੁੰਦ ਕਣਕ ਲਈ ਘਿਓ ਏ।'],
  ['Te sarhak te jaan wale layi?', 'And for those on the road?', 'ਤੇ ਸੜਕ ’ਤੇ ਜਾਣ ਵਾਲੇ ਲਈ?'], ['Uhde layi sabak: hauli chal, batti jagaa, te ghar dass ke nikal.', 'For them it’s a lesson: go slow, lights on, and tell them at home.', 'ਉਹਦੇ ਲਈ ਸਬਕ: ਹੌਲੀ ਚੱਲ, ਬੱਤੀ ਜਗਾ, ਤੇ ਘਰ ਦੱਸ ਕੇ ਨਿਕਲ।']);
scene('f', 'stranger', ['Ik gall dassaan? Kise da tractor chahida hove taan puchh lavin.', 'A word of advice: if you need someone’s tractor, just ask.', 'ਇੱਕ ਗੱਲ ਦੱਸਾਂ? ਕਿਸੇ ਦਾ ਟਰੈਕਟਰ ਚਾਹੀਦਾ ਹੋਵੇ ਤਾਂ ਪੁੱਛ ਲਵੀਂ।'],
  ['Te je mana kar ditta?', 'And if they say no?', 'ਤੇ ਜੇ ਮਨ੍ਹਾ ਕਰ ਦਿੱਤਾ?'], ['Puchhan wale nu pind ch chaabi vi mildi, te cha vi.', 'In a pind, whoever asks gets the key, and tea as well.', 'ਪੁੱਛਣ ਵਾਲੇ ਨੂੰ ਪਿੰਡ ’ਚ ਚਾਬੀ ਵੀ ਮਿਲਦੀ, ਤੇ ਚਾਹ ਵੀ।']);
scene('f', '', ['Khet ch darna khara keeta, te kaan uhde mode te baith gaya.', 'I put up a scarecrow, and a crow sat on its shoulder.', 'ਖੇਤ ’ਚ ਡਰਨਾ ਖੜ੍ਹਾ ਕੀਤਾ, ਤੇ ਕਾਂ ਉਹਦੇ ਮੋਢੇ ’ਤੇ ਬੈਠ ਗਿਆ।'],
  ['Dareya nahi?', 'It wasn’t scared?', 'ਡਰਿਆ ਨਹੀਂ?'], ['Kapde mere purane si. Kaan nu pata ae main kuchh nahi kehnda.', 'It was wearing my old clothes. The crows know I’m harmless.', 'ਕੱਪੜੇ ਮੇਰੇ ਪੁਰਾਣੇ ਸੀ। ਕਾਂ ਨੂੰ ਪਤਾ ਏ ਮੈਂ ਕੁਝ ਨਹੀਂ ਕਹਿੰਦਾ।']);

/* ---- Chiunque ---- */
scene('ebygsvf', '', ['Hor ki haal ae?', 'So, how are things?', 'ਹੋਰ ਕੀ ਹਾਲ ਏ?'], ['Chardi kala! Tuhada?', 'In high spirits! And you?', 'ਚੜ੍ਹਦੀ ਕਲਾ! ਤੁਹਾਡਾ?'],
  ['Vadhiya. Saareyan nu puchhde rehna chahida, dil halka rehnda.', 'Good. We should all keep asking each other, it lightens the heart.', 'ਵਧੀਆ। ਸਾਰਿਆਂ ਨੂੰ ਪੁੱਛਦੇ ਰਹਿਣਾ ਚਾਹੀਦਾ, ਦਿਲ ਹਲਕਾ ਰਹਿੰਦਾ।']);
scene('ebygsvf', '', ['Nehr de pul ton suraj dubbda vekheya kade?', 'Ever watched the sun set from the nehr bridge?', 'ਨਹਿਰ ਦੇ ਪੁਲ ਤੋਂ ਸੂਰਜ ਡੁੱਬਦਾ ਵੇਖਿਆ ਕਦੇ?'], ['Hale nahi.', 'Not yet.', 'ਹਾਲੇ ਨਹੀਂ।'],
  ['Aj hi ja. Ticket koi nahi, te har roz nava khel.', 'Go today. There’s no ticket, and a new show every day.', 'ਅੱਜ ਹੀ ਜਾ। ਟਿਕਟ ਕੋਈ ਨਹੀਂ, ਤੇ ਹਰ ਰੋਜ਼ ਨਵਾਂ ਖੇਲ।']);
scene('ebygsvf', '', ['Bhatthe diyan ittaan ch pata nahi kinne gharan de supne pakke ne.', 'Who knows how many families’ dreams were baked at the bhatta.', 'ਭੱਠੇ ਦੀਆਂ ਇੱਟਾਂ ’ਚ ਪਤਾ ਨਹੀਂ ਕਿੰਨੇ ਘਰਾਂ ਦੇ ਸੁਪਨੇ ਪੱਕੇ ਨੇ।'], ['Saadi kothi vi uthon di ae.', 'Our house came from there too.', 'ਸਾਡੀ ਕੋਠੀ ਵੀ ਉੱਥੋਂ ਦੀ ਏ।'],
  ['Taan hi mazboot ae. Supne kachche hon taan kandh vi hilldi.', 'That’s why it’s solid. With half-baked dreams even a wall shakes.', 'ਤਾਂ ਹੀ ਮਜ਼ਬੂਤ ਏ। ਸੁਪਨੇ ਕੱਚੇ ਹੋਣ ਤਾਂ ਕੰਧ ਵੀ ਹਿੱਲਦੀ।']);
scene('ebygsvf', '', ['Dairy wal gaye ho? Uthe gaavan savere chaar vaje bulaundiyan ne.', 'Been to the dairy? The cows start calling at four in the morning.', 'ਡੇਅਰੀ ਵੱਲ ਗਏ ਹੋ? ਉੱਥੇ ਗਾਵਾਂ ਸਵੇਰੇ ਚਾਰ ਵਜੇ ਬੁਲਾਉਂਦੀਆਂ ਨੇ।'], ['Aitvaar nu vi?', 'On Sundays too?', 'ਐਤਵਾਰ ਨੂੰ ਵੀ?'],
  ['Gaavan nu calendar parhna nahi aaunda.', 'Cows can’t read a calendar.', 'ਗਾਵਾਂ ਨੂੰ ਕੈਲੰਡਰ ਪੜ੍ਹਨਾ ਨਹੀਂ ਆਉਂਦਾ।']);

/* ---- Nihang Singh della chhauni ---- */
scene('n', '', ['Gur Fateh! Chhauni ch jee aayan nu.', 'Gur Fateh! Welcome to the chhauni.', 'ਗੁਰ ਫ਼ਤਹਿ! ਛਾਉਣੀ ’ਚ ਜੀ ਆਇਆਂ ਨੂੰ।'],
  ['Eh kandh bahut puraani lagdi ae.', 'This wall looks very old.', 'ਇਹ ਕੰਧ ਬਹੁਤ ਪੁਰਾਣੀ ਲੱਗਦੀ ਏ।'], ['Kandh mitti di ae, par sangat di sewa naal har saal nawi ho jaandi.', 'The wall is mud, but the sangat’s sewa makes it new every year.', 'ਕੰਧ ਮਿੱਟੀ ਦੀ ਏ, ਪਰ ਸੰਗਤ ਦੀ ਸੇਵਾ ਨਾਲ ਹਰ ਸਾਲ ਨਵੀਂ ਹੋ ਜਾਂਦੀ।']);
scene('n', '', ['Ghode nu dane ton pehlan paani, fer pyaar.', 'For a horse: water before grain, then love.', 'ਘੋੜੇ ਨੂੰ ਦਾਣੇ ਤੋਂ ਪਹਿਲਾਂ ਪਾਣੀ, ਫਿਰ ਪਿਆਰ।'],
  [['Can I pat him?', 'ਕੀ ਮੈਂ ਥਾਪੀ ਦੇ {ਸਕਦਾਂ|ਸਕਦੀ ਆਂ}?'], ['Haule, gardan te. Pichhon kade na jaayin, laatt bahut pakki ae.', 'Gently, on the neck. Never from behind, his kick is very sure.', 'ਹੌਲੀ, ਗਰਦਨ ’ਤੇ। ਪਿੱਛੋਂ ਕਦੇ ਨਾ ਜਾਈਂ, ਲੱਤ ਬਹੁਤ ਪੱਕੀ ਏ।']],
  [['What is his name?', 'ਇਹਦਾ ਨਾਂ ਕੀ ਏ?'], ['Bijli. Par sirf langar wal bhajjda ae.', 'Bijli. But he only runs towards the langar.', 'ਬਿਜਲੀ। ਪਰ ਸਿਰਫ਼ ਲੰਗਰ ਵੱਲ ਭੱਜਦਾ ਏ।']]);
scene('n', 'dawn', ['Amrit vela ae. Nitnem ton baad soti, fer ghode.', 'It is amrit vela. After nitnem the soti, then the horses.', 'ਅੰਮ੍ਰਿਤ ਵੇਲਾ ਏ। ਨਿਤਨੇਮ ਤੋਂ ਬਾਅਦ ਸੋਟੀ, ਫਿਰ ਘੋੜੇ।'],
  ['Tusi roz inni savere uthde o?', 'You get up this early every day?', 'ਤੁਸੀਂ ਰੋਜ਼ ਇੰਨੀ ਸਵੇਰੇ ਉੱਠਦੇ ਓ?'], ['Roz. Kukkar vi saade ton baad uthda.', 'Every day. Even the rooster gets up after us.', 'ਰੋਜ਼। ਕੁੱਕੜ ਵੀ ਸਾਡੇ ਤੋਂ ਬਾਅਦ ਉੱਠਦਾ।']);
scene('n', 'harvest', ['Vaisakh ch Hola Mohalla lagda ae. Dooje din chhauni aayin: gatka, ghode te langar.', 'In Vaisakh we hold Hola Mohalla. Come to the chhauni every other day: gatka, horses and langar.', 'ਵਿਸਾਖ ’ਚ ਹੋਲਾ ਮਹੱਲਾ ਲੱਗਦਾ ਏ। ਦੂਜੇ ਦਿਨ ਛਾਉਣੀ ਆਈਂ: ਗਤਕਾ, ਘੋੜੇ ਤੇ ਲੰਗਰ।'],
  ['Main vi kujh kar {sakda|sakdi} haan?', 'Can I do something too?', 'ਮੈਂ ਵੀ ਕੁਝ ਕਰ {ਸਕਦਾਂ|ਸਕਦੀ ਆਂ}?'], ['Langar di sewa, te je gatka aaunda, thare ton sangat nu vikha.', 'Sewa at the langar, and if you know gatka, show it to the sangat from the thara.', 'ਲੰਗਰ ਦੀ ਸੇਵਾ, ਤੇ ਜੇ ਗਤਕਾ ਆਉਂਦਾ, ਥੜ੍ਹੇ ਤੋਂ ਸੰਗਤ ਨੂੰ ਵਿਖਾ।']);
scene('n', 'gatka', ['Ustad ji dasde si, tu roz {aaunda|aaundi} ain.', 'Ustad ji says you come every day.', 'ਉਸਤਾਦ ਜੀ ਦੱਸਦੇ ਸੀ, ਤੂੰ ਰੋਜ਼ {ਆਉਂਦਾ|ਆਉਂਦੀ} ਏਂ।'],
  ['Har vaar kujh nawa sikhaunde ne.', 'Every time they teach something new.', 'ਹਰ ਵਾਰ ਕੁਝ ਨਵਾਂ ਸਿਖਾਉਂਦੇ ਨੇ।'], ['Ehi gatka ae. Sau vaar ikko vaar, te har vaar nawa.', 'That is gatka. The same strike a hundred times, and new every time.', 'ਇਹੀ ਗਤਕਾ ਏ। ਸੌ ਵਾਰ ਇੱਕੋ ਵਾਰ, ਤੇ ਹਰ ਵਾਰ ਨਵਾਂ।']);
scene('n', 'night', ['Rehras ho gayi, hun Sohila te neend.', 'Rehras is done; now Sohila and sleep.', 'ਰਹਿਰਾਸ ਹੋ ਗਈ, ਹੁਣ ਸੋਹਿਲਾ ਤੇ ਨੀਂਦ।'],
  ['Changa ji, rabb rakha.', 'Good, ji. God keep you.', 'ਚੰਗਾ ਜੀ, ਰੱਬ ਰਾਖਾ।'], ['Chardi kala ch reh.', 'Stay in chardi kala.', 'ਚੜ੍ਹਦੀ ਕਲਾ ’ਚ ਰਹਿ।']);

/* ---- La saga: la reputazione apre battute nuove ---- */
scene('ef', 'backed', ['Sath ch kehnde ne, agli chona ch tera naa aauna chahida.', 'At the sath they say your name should be in the next election.', 'ਸੱਥ ’ਚ ਕਹਿੰਦੇ ਨੇ, ਅਗਲੀਆਂ ਚੋਣਾਂ ’ਚ ਤੇਰਾ ਨਾਂ ਆਉਣਾ ਚਾਹੀਦਾ।'],
  ['Main taan kisaan haan ji.', 'I’m just a farmer, ji.', 'ਮੈਂ ਤਾਂ ਕਿਸਾਨ ਹਾਂ ਜੀ।'], ['Tera Bapu vi kisaan si. Sarpanch vi.', 'Your Bapu was a farmer too. And sarpanch.', 'ਤੇਰਾ ਬਾਪੂ ਵੀ ਕਿਸਾਨ ਸੀ। ਸਰਪੰਚ ਵੀ।']);
scene('bgyf', 'sarpanch', ['Sat Sri Akal, sarpanch sahib! Saadi gali vi yaad rakhna.', 'Sat Sri Akal, sarpanch sahib! Remember our gali too.', 'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ, ਸਰਪੰਚ ਸਾਹਿਬ! ਸਾਡੀ ਗਲੀ ਵੀ ਯਾਦ ਰੱਖਣਾ।'],
  ['Baithak ch aayo, gall likh lavange.', 'Come to the sitting, we’ll write it down.', 'ਬੈਠਕ ’ਚ ਆਇਓ, ਗੱਲ ਲਿਖ ਲਵਾਂਗੇ।'], ['Sarpanch likhda vi ae! Eh taan navi gall ae.', 'A sarpanch who writes things down! That’s new.', 'ਸਰਪੰਚ ਲਿਖਦਾ ਵੀ ਏ! ਇਹ ਤਾਂ ਨਵੀਂ ਗੱਲ ਏ।']);
scene('ebs', 'sarpanch', ['Kursi te baith ke vi pair mitti ch ne. Changa lagda.', 'Even on the chair your feet are in the soil. That is good to see.', 'ਕੁਰਸੀ ’ਤੇ ਬੈਠ ਕੇ ਵੀ ਪੈਰ ਮਿੱਟੀ ’ਚ ਨੇ। ਚੰਗਾ ਲੱਗਦਾ।'],
  ['Bapu ji di sikhya ae.', 'That’s Bapu ji’s teaching.', 'ਬਾਪੂ ਜੀ ਦੀ ਸਿੱਖਿਆ ਏ।'], ['Sikhya vi, te Bebe diyan rotiyan vi.', 'The teaching, and Bebe’s rotis too.', 'ਸਿੱਖਿਆ ਵੀ, ਤੇ ਬੇਬੇ ਦੀਆਂ ਰੋਟੀਆਂ ਵੀ।']);
scene('efb', 'lost', ['Haar gaya taan ki hoya. Pind tainu bhulleya nahi.', 'So you lost, what of it. The pind hasn’t forgotten you.', 'ਹਾਰ ਗਿਆ ਤਾਂ ਕੀ ਹੋਇਆ। ਪਿੰਡ ਤੈਨੂੰ ਭੁੱਲਿਆ ਨਹੀਂ।'],
  ['Kamm karda rahanga ji.', 'I’ll keep working, ji.', 'ਕੰਮ ਕਰਦਾ ਰਹਾਂਗਾ ਜੀ।'], ['Ehi taan gall ae. Agli vaari vote tera.', 'That’s the thing. Next time my vote is yours.', 'ਇਹੀ ਤਾਂ ਗੱਲ ਏ। ਅਗਲੀ ਵਾਰੀ ਵੋਟ ਤੇਰੀ।']);

export const SCENES = ALL;

/* ---- Chi sono i passanti ---- */
const MEN = [['Balwinder', 'ਬਲਵਿੰਦਰ'], ['Gurmeet', 'ਗੁਰਮੀਤ'], ['Harjinder', 'ਹਰਜਿੰਦਰ'], ['Sukhdev', 'ਸੁਖਦੇਵ'], ['Mohinder', 'ਮੋਹਿੰਦਰ'], ['Jaswant', 'ਜਸਵੰਤ'], ['Paramjit', 'ਪਰਮਜੀਤ'], ['Resham', 'ਰੇਸ਼ਮ'], ['Avtar', 'ਅਵਤਾਰ'], ['Lakhvir', 'ਲਖਵੀਰ'], ['Kulwant', 'ਕੁਲਵੰਤ'], ['Tarsem', 'ਤਰਸੇਮ'], ['Satnam', 'ਸਤਨਾਮ'], ['Manpreet', 'ਮਨਪ੍ਰੀਤ'], ['Gurdial', 'ਗੁਰਦਿਆਲ'], ['Hardeep', 'ਹਰਦੀਪ'], ['Amrik', 'ਅਮਰੀਕ'], ['Joga', 'ਜੋਗਾ'], ['Navdeep', 'ਨਵਦੀਪ'], ['Surinder', 'ਸੁਰਿੰਦਰ'], ['Darshan', 'ਦਰਸ਼ਨ'], ['Ranjit', 'ਰਣਜੀਤ'], ['Karamjit', 'ਕਰਮਜੀਤ'], ['Bikram', 'ਬਿਕਰਮ']];
const WOMEN = [['Surjit', 'ਸੁਰਜੀਤ'], ['Simran', 'ਸਿਮਰਨ'], ['Rajwinder', 'ਰਾਜਵਿੰਦਰ'], ['Kiran', 'ਕਿਰਨ'], ['Balbir', 'ਬਲਬੀਰ'], ['Jasleen', 'ਜਸਲੀਨ'], ['Manjit', 'ਮਨਜੀਤ'], ['Harleen', 'ਹਰਲੀਨ'], ['Parminder', 'ਪਰਮਿੰਦਰ'], ['Navneet', 'ਨਵਨੀਤ'], ['Gurpreet', 'ਗੁਰਪ੍ਰੀਤ'], ['Amandeep', 'ਅਮਨਦੀਪ'], ['Sukhwinder', 'ਸੁਖਵਿੰਦਰ'], ['Preeti', 'ਪ੍ਰੀਤੀ'], ['Kulwinder', 'ਕੁਲਵਿੰਦਰ'], ['Rupinder', 'ਰੁਪਿੰਦਰ'], ['Charanjit', 'ਚਰਨਜੀਤ'], ['Mandeep', 'ਮਨਦੀਪ'], ['Baljit', 'ਬਲਜੀਤ'], ['Jyoti', 'ਜੋਤੀ'], ['Satwant', 'ਸਤਵੰਤ'], ['Komal', 'ਕੋਮਲ'], ['Daljit', 'ਦਲਜੀਤ'], ['Harpreet', 'ਹਰਪ੍ਰੀਤ']];
const TITLE = { chachi: ['Chachi ', 'ਚਾਚੀ '], kisaan: ['Chacha ', 'ਚਾਚਾ '], sevadar: ['Bhai ', 'ਭਾਈ '], arhtiya: ['Lala ', 'ਲਾਲਾ '] };
const TEMPERS = ['cheerful', 'calm', 'joker', 'busy'];
/** Nome e carattere fissi del passante numero `index`. */
export function persona(index, type) {
  const list = /chachi|kudi/.test(type) ? WOMEN : MEN, n = list[index * 7 % list.length], p = TITLE[type] ?? ['', ''];
  return { type, name: [p[0] + n[0], p[1] + n[1]], temper: TEMPERS[index * 3 % 4] };
}

/** Saluti d'apertura secondo il carattere: si uniscono alla prima battuta. */
const HI = {
  cheerful: ['Sat Sri Akal ji!', 'Sat Sri Akal ji!', 'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ ਜੀ!'], calm: ['Sat Sri Akal. Mil ke changa lagga.', 'Sat Sri Akal. Good to see you.', 'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ। ਮਿਲ ਕੇ ਚੰਗਾ ਲੱਗਾ।'],
  joker: ['Lao ji, Bhangal aa {gaya|gayi}!', 'Well, look, it’s Bhangal!', 'ਲਓ ਜੀ, ਭੰਗਲ ਆ {ਗਿਆ|ਗਈ}!'], busy: ['Kamm taan bahut ae, par do gallan kar laine aan.', 'I’m busy, but there’s always time for a word.', 'ਕੰਮ ਤਾਂ ਬਹੁਤ ਏ, ਪਰ ਦੋ ਗੱਲਾਂ ਕਰ ਲੈਨੇ ਆਂ।'],
};
const ME = ['You', 'ਤੂੰ'];

/** Le scene possibili adesso per questa persona, come indici di SCENES. */
export const pool = (who, ctx = {}) => ALL.flatMap((s, i) => [...GROUP[who.type] ?? 'f'].some(k => s.who.includes(k)) && s.when.every(k => WHEN[k](ctx, who)) ? [i] : []);

/** Sceglie una scena: { lines, ends? }, da passare a ui.chat. `memory` ricorda le scene già sentite e finisce nel salvataggio. */
export function chat(who, ctx = {}, memory = {}, rnd = Math.random) {
  const any = a => a[Math.floor(rnd() * a.length)], all = pool(who, ctx), seen = memory.seen = (memory.seen ?? []).filter(i => ALL[i]);
  let fresh = all.filter(i => !seen.includes(i));
  if (!fresh.length) { const last = seen.findLast(i => all.includes(i)); memory.seen = seen.filter(i => !all.includes(i)); fresh = all.filter(i => i !== last); }
  const apt = fresh.filter(i => ALL[i].when.some(k => k !== 'crowd')), i = any(apt.length && rnd() < 0.6 ? apt : fresh), s = ALL[i]; memory.seen.push(i);
  const name = who.name ?? persona(0, who.type).name, sex = x => x.replace(/\{([^|}]*)\|([^}]*)\}/g, ctx.girl ? '$2' : '$1');
  const say = (l, k) => { const [roman, en, gur] = l.map(sex); return { who: k % 2 ? ME : name, roman, en, gur }; };
  const hi = HI[who.temper], lines = s.lines.map((l, k) => say(!k && hi && rnd() < 0.4 ? l.map((x, n) => `${hi[n]} ${x}`) : l, k));
  if (!s.ends.length) return { lines };
  lines.at(-1).choices = s.ends.map(([c], k) => [c.map(sex), k]);
  return { lines, ends: s.ends.map(([, ...e]) => e.map((l, k) => say(l, k))) };
}
