# Gta Pind Land · Roadmap

Updated with every push. `main` only holds playable versions.

**Constraint:** this is a game about living a peaceful life, exploring the pind and Punjab, doing kheti bari and missions. Every new feature must serve this.

## In progress

- [ ] Gurdwara Sahib and Nihangs: sarovar, bigger langar, joda ghar, horses, chhauni, Hola Mohalla, sewa missions; gatka lessons that change with your level
- [ ] Controls: cancel an activity, look behind, music buttons, climb and vault, drifting, markers for your vehicles, a torch at night, pressing buttons with the arm
- [ ] New game screenshots in the README

## To do

- [ ] Load faster still: pre-transcode textures at build time (about 14 s of CPU), fewer distinct materials to cut the 10–12 s shader build
- [ ] Overall realism: interaction with things, objects, vehicles, movement and activities
- [ ] Bodies have weight and volume, not a skeleton under empty skin
- [ ] Realistic clothes and cloth everywhere in the game
- [ ] Weather: more realistic
- [ ] Back to 60 fps in the pind core, mandi and at dusk (10–15 fps lower since the night lights, windows and bus passengers); no shader compile when picking a dastar style; the E that closes a dialogue must not reopen the mirror

### Next, after the release

### Priority

### Main story: become the sarpanch
- [ ] A backstory for the main character and a full story mode, told through gameplay
- [ ] Main goal: earn the trust of the pind, stand in the panchayat election and become its sarpanch
- [ ] Reputation also opens new dialogue and votes
- [ ] Long chain of story missions, from farmer to candidate to sarpanch: help families, settle disputes at the sath, improve the pind
- [ ] Many more dialogues and interactions with every NPC, with choices that matter

### Missions and dialogue
- [ ] More ways to earn: day work in the fields, tractor work for neighbours, mandi trips
- [ ] Jaikara: call "Bole So Nihal" and the crowd answers "Sat Sri Akal", at gatherings and in missions
- [ ] Shiromani Akali Dal mission: a peaceful gathering with the jaikara, flags, langar and sewa; no real politicians shown
- [ ] Kisan morcha mission: tractor trolley convoy, langar on the road, nights at the camp, peaceful protest
- [ ] Famous Punjabi memes recreated as funny scenes with NPCs around the pind, without real people's faces
- [ ] Many more missions and much more dialogue, in the style of the existing ones
- [ ] Pooni mission: stretch and fold the pagg cloth with a partner
- [ ] Chaa time: make tea and drink it together
- [ ] Lunch with typical food: makki di roti, sarson da saag, lassi, gur, achar
- [ ] Missions at the places: dairy, gur, dhaba, school
- [ ] Playable kabaddi

### Gurdwara Sahib, Nihangs and gatka
- [ ] Gurdwara Sahib: sarovar, bigger kitchen, shoes visibly left at the joda ghar
- [ ] More Nihang life: horses, a proper chhauni building, dialogue with each Singh and daily routines
- [ ] Hola Mohalla style gathering: gatka displays, horse riding, langar and sewa
- [ ] Sewa missions at the gurdwara: joda ghar, cooking langar; never paid

### Day and night, the rhythm of the pind
- [ ] The pind lives by the clock: milking and tea at dawn, school and fields by day, sath in the afternoon, cattle coming home, rehras and dinner in the evening, manjas on the roof in summer
- [ ] Missions tied to the time of day

### Traffic and vehicles
- [ ] Races with tractors and trolleys
- [ ] Races with race cars
- [ ] Passengers on buses, tempu and rikshaw, and rides you can take
- [ ] Borrow a vehicle by talking to villagers, and give it back
- [ ] Bullet style motorcycle
- [ ] Old Punjabi bicycle to ride

### World
- [ ] Better watering movement, pedals that turn on the cycle
- [ ] Manja in the house, courtyards and at the motor: sit and sleep
- [ ] Repair damaged walls and vehicles
- [ ] Garage for tractor modifications: paint, lights, horn, music system, tyres, seat, decorations, engine tuning
- [ ] Your kothi: extend it, customise it and improve it, room by room (colours, gate, furniture, garden, chaubara)
- [ ] Nanke da pind (mother's village): a second village to visit, unlocked after a special mission to go to the nanke
- [ ] More of Punjab to explore beyond the nehr

### Fixes from playing
- [ ] Trees and plants load only when you are already near: load them earlier
- [ ] Got stuck between vehicles, walls and people: push people aside gently; they step away and complain

### Controls
- [ ] A button to stop an activity and leave it, like cancelling
- [ ] Look behind you
- [ ] Buttons to start and stop the music
- [ ] Climb steps, jump over walls, climb on top of things
- [ ] Drifting with vehicles
- [ ] Map markers to find your own vehicles again
- [ ] A torch to carry and switch on at night
- [ ] Pressing a button in the world plays the action: the arm reaches out and presses

### Pagg and dastar
- [ ] All colours for the dastar, with a colour picker

### Exploring
- [ ] Every special place is interactive
- [ ] Your kothi can be explored inside
- [ ] Random houses, places and shops (hattian) around the pind can be explored inside

### Kheti and the khet

### Physics and collisions
- [ ] Vehicles get damaged and can break down when they crash into things
- [ ] Every object follows real gravity
- [ ] Every object has its own collision: you bump into walls, big trees stop you, grass and small things get flattened, things on the edge fall when hit (ask a game dev expert agent for techniques and tools: rigid bodies, collision layers, physics engine)
- [ ] Vehicles and people: people jump aside or fall and get up, complain, and your reputation drops; animals dodge at the last moment; nobody is ever hurt

### Realism, with a game dev expert agent
Each item: ask a game dev expert agent which techniques and tools to use (Blender included), in technical terms, then follow its advice.
- [ ] Free memory from what the game no longer needs, so it stays smooth

### Sound
- [ ] Spoken voices for the people, not just written text
- [ ] Lots of free Punjabi songs and kirtan, on the phone and in vehicles

### People and life
- [ ] Life never repeats in a cycle: days differ from each other
- [ ] Dialogue and missions from the same person change at random
- [ ] Names for the main characters, and cutscenes made from gameplay
- [ ] NPCs live their own small lives with small activities: they do not always stand in one place
- [ ] Some NPCs give you extra missions
- [ ] Earn money with many different activities
- [ ] Before the gurdwara you must take off your shoes, wash your hands and cover your head
- [ ] Jaggo mission with men, women and children singing and dancing, walking naturally, music, and boliyan you can sing: a lively crowd, not a still scene
- [ ] Gatka progress: keep learning new moves and new shastar; more realistic clashes and impact during learning

### Polish
- [ ] Bhangra and gidha with more steps
- [ ] Punjabi dialogue written for the woman character
- [ ] Punjabi text and Sikh details reviewed by a native speaker
- [ ] Full test on a Windows PC

## Done

- [x] New vehicles: village car, 4x4 jeep, pickup and combine harvester (Jeeta's, at the dera; cuts a bought plot in 1 h); all in traffic with drivers you can wave down, parked with owners, each with its own engine
- [x] Seasonal kheti: 11 crops each farmed its own way (paddy flooding, cotton pickings, berseem cuttings), Dana and sabzi mandis with seasonal rates, egrets on the freshly worked khet
- [x] Faster first load, 36 to 18 s: ground masks painted at build time, shader compile overlaps texture transcoding, load phases measured (shader disk cache was already on, only about 2 s)
- [x] Bought fields work like your own: sow, water, ripen over days, harvest, trolley to the mandi; hire labourers, a sepi and a tractor driver for daily wages
- [x] Borrow vehicles for days: today, until tomorrow, 3 days or a week; longer loans need more trust and earn more (+2 to +6); parked loans survive closing the game
- [x] Release fixes from the critic review, re-checked by the critic: kahi through the dastar, player beard, dark night and sunset, gurdwara fps, borrowing feedback, mirror, weather glitches, first minute
- [x] Critic polish: dumalla, matka-carrying woman, plaster, steel almirah, camera collision with vehicles and canopy fade, bike vs poles, bus passengers
- [x] Gurdwara fps and memory: pond reflection only up close, shadow-only village meshes, ground masks created once (texture memory 1059 to 387 MB), wet cloth and trolley loads compiled before Play
- [x] Beards and nape: solid beard shells for the player and bearded NPCs, hair painted under every pagg and patka, hair shading without sky shine
- [x] Borrow any vehicle (ask the owner, answer by trust, bring it back on time) or take it without asking (complaint, trust drops, apology on return); every traffic vehicle drivable with its own handling; traffic riders stay seated in turns
- [x] Whites and haze toned down: sky brightness, bloom on the sky, light shafts, ambient and fog colours; white kurta keeps its folds in sun (clipped whites 1.7% to 0.3%)
- [x] Paggs checked against photos for the player and every NPC: Patiala Shahi with larr on both sides meeting in a V, Morni one-sided, Vattan wali with soft folds; NPC paggs built from the same code as the player's
- [x] Bigger pind (3.4x): Nawan Pind, north basti, Adda bazaar, six deras, 133 houses, 269 fields, two new plots, longer roads and canal
- [x] NPCs walk for real: walk cycles matched to speed (women and carriers too), turns on the spot, ground following, slower elderly; no more sliding
- [x] Flat colours fix: loading waits for every texture; WebGL format guard; recovery after a GPU reset
- [x] Realistic sound (synthesized): engines with RPM and gears, a different horn per vehicle, tyres, brakes, doppler; animals where they stand; dawn chorus, wind, rain on tin roofs, water, footsteps by surface
- [x] Morni, Patiala Shahi and Vattan wali paggs remade: larr on one side, plain on the other; Morni taller and more pointed
- [x] Bullet riding: the rider stays on the seat at any lean, realistic lean and braking pitch, hands on the grips, head kept level
- [x] Contact shadows under feet, hands and objects on the high quality setting
- [x] KTX2 textures: texture memory on the GPU halved (1271 to 593 MB); unused HDRI skies removed
- [x] Fixes: motion blur removed completely; no more dark discs and squares around dust, smoke and rain; grass and crops no longer pop in near the camera when running or driving fast
- [x] The sun follows its real path by hour and season, with a physical sky, clouds that follow the weather, moonlight at night and low fog in dhund and andhi; rain stays out under roofs and trees
- [x] Lightning: visible bolts with a flash of light from their direction, thunder delayed by distance; never near people or animals
- [x] Tying the dastar or parna: the cloth is between your hands and the dastar grows wrap by wrap; it never goes below the shoulders
- [x] Clothes: soft sheen on cotton and wool, kurta flaps swing apart; Nishan Sahib, a tractor pennant and a washing line in real cloth; a real body when bathing
- [x] Field work looks real: dust plumes, clods, mud and chaff particles, wheel ruts and footprints pressed into the ground, raised furrows near the camera, mud building up on the tractor and bike, rain rings in puddles
- [x] Five new kinds of houses (kacha mud house with chhappar, old Nanakshahi brick house with jharokha, modern kothi with football water tank, shop-house, dera with dalaan) and seven new textures; 37 houses in the pind
- [x] WebGPU performance: GPU compute culling for trees and crops, real shader warm-up (no freeze at Play), lighter post and shadows; 60 fps in the start view on Apple Silicon
- [x] Renderer on WebGPU with WebGL 2 fallback; shaders in TSL; three.js post pipeline (GTAO, reflections, bloom), WaterMesh pond and node particles
- [x] Lighter models: GLB files compressed with gltf-transform (lossless meshopt, WebP textures), 87 MB to 55 MB; Blender exports compress automatically
- [x] Bathing at the motor: the man undresses to his kachhera and folds his clothes on the rim, dries off and dresses again; the dastar stays on; the woman bathes in her suit
- [x] NPC clothes keep the same colours up close and far away
- [x] The manja in your kothi stands along the wall, and you sit on its side, feet on the ground
- [x] Rani's rope is held in your right hand, 2.5 m long, sagging when slack and pulling when taut
- [x] A farming year: plough, sow, water at night, spread urea or gobar khad, harvest with the combine, sell at the mandi; repeats every season
- [x] Kaddu time: pick the kaddu for Bebe and bring one to Jeeta's house
- [x] The field map opens by itself during field missions, on foot, tractor or bike
- [x] Battan hints while watering: gold markers where to dig (E), blue where to raise or repair (R), also on the field map
- [x] Vehicles in a khet leave ruts and flatten the crop (less grain there); soft and wet soil slows them, the bike skids in mud, the tractor can get stuck (fasna) and rock its way out
- [x] Grazing animals visibly eat grass and crop, which grows back over a day and a half
- [x] Realistic field soil: cracked crust, fresh clods and furrows that settle, sown rows, stubble, wet mud in the furrows; dust and mud when you work
- [x] Field map while you farm: the field grid, percent covered, rows worked back and forth with checkpoints, your trail and the way to the next row
- [x] Water at the motor with waves, foam and spray; the jet breaks on your body
- [x] A real shower at the motor: wade, splash, soap and rinse; clothes get wet and dry slowly; live water sound
- [x] Clothes shop beside the pind shop: sweater, jacket, woollen loi, cardigan and shawl for the man and the woman, worn from the almirah, cheaper in Vaisakh
- [x] Watering for real: water flows from the motor along the khaal into the kiara; cut nakka and dig khala with the kahi (E), raise and repair battan (R); a batt can break and leak
- [x] The kahi stays in your hands while you work the khet, no more popping in and out
- [x] Loose clothes: kurta, chadra, suit hem and chunni move with the wind, the walk and the ride, and stay out of the legs, for the player and the pind
- [x] Meshlet pipeline, first step on WebGL: trees, plants, walls and ground split into clusters drawn only when in view, smoother detail levels, plants visible from farther away (28–57% fewer triangles)
- [x] The dastar step is called baaj, and you hold a baaj while you use it
- [x] Vehicle horn you can hear: held two-tone, higher on the bike, deeper on the tractor
- [x] Path recordings at the gurdwara loudspeakers: Japji Sahib, Rehras Sahib and Kirtan Sohila
- [x] Day and night cycle: clock and day counter, amrit vela, sunrise, midday, evening and starry night, all saved; sleep on the manji until dawn
- [x] Traffic engine: vehicles that drive on their own, with right of way, queues, bus stops, lighter or heavier by road, hour and season
- [x] Sugarcane trolleys, state style buses, painted trucks, tempu, auto, rikshaw, scooters, motorcycles, cycles
- [x] Talk to anyone in the pind: 121 little scenes that follow hour, weather, season and progress, without repeats
- [x] Weather that changes from day to day: morning fog, haze, clouds, rain, thunderstorms, dusty wind
- [x] Saves you can overwrite and delete, with a confirmation
- [x] Progress page in the menu, with the completion percentage
- [x] Walk, jog and run without the limp: left and right steps are now equal
- [x] Marks above the characters a mission needs
- [x] The woman no longer wears a pagg: at the mirror she chooses the suit and sets her chunni
- [x] Gurdwara Sahib you can walk into: parikrama, darbar hall with the sangat, langar hall; serve langar, wash dishes, eat in the pangat; sewa is never paid
- [x] Separate volumes in the settings: nature, music, path, vehicles, steps and effects
- [x] Gatka as a skill: after the lessons, G takes out the soti, then the talwar; click to strike, Q to guard, never against people or animals
- [x] Main characters are solid: you no longer walk through them
- [x] Gurdwara loudspeakers: Japji Sahib at dawn (free recording), softer with distance, own volume setting
- [x] Nihang chhauni north-west of the gurdwara: eight Singhs in bana and dumalla, two always training
- [x] Mission "Learn gatka": footwork, soti drill to the beat, friendly display with the ustad; can be replayed
- [x] Paid jobs you can repeat: morning milk round (4 doors) and shop deliveries, with a timer, tips and the destination on the map
- [x] Trousers never show through the kurta or suit; tractor mirrors moved out of the driver's way; seeds fly when sowing
- [x] Two-hand lifting, jump landing, kahi stroke, sowing while walking, a sheaf in hand when reaping, straighter idle, Sat Sri Akal
- [x] Glass, kahi and daati held in the palm with closed fingers; steadier kahi stroke
- [x] M opens the full map; vehicle music moved to N
- [x] Navigator: pick a place, a point or the mission and follow the route along the roads, also on the minimap
- [x] Three save slots plus the automatic save, loaded from the menu
- [x] Trust of the pind, earned by helping people
- [x] First chapter of the sarpanch story: Chacha's dry wheat, Bibi's lassi, the water dispute at the sath
- [x] Explorable Doaba pind with 16 places to discover
- [x] Story in 29 steps: dastar, motor, sowing, harvest, mandi, Rani, tractors, wedding
- [x] Farming by hand (kahi, daati) and by tractor; land to buy, a Bhangal house that grows
- [x] Third and first person, 75 animations, squatting, sitting, greetings, akhara bout
- [x] Tractor and motorcycle, collisions, breakable objects, walls that collapse
- [x] Living animals: buffaloes, cows, dogs, goats, peacocks, egrets, parrots
- [x] Weather that affects crops, volumetric light, reflections, cascaded shadows
- [x] Nature sounds; music only from the phone, vehicles and the wedding
- [x] English and Punjabi, settings, loading screen
- [x] Realistic movement, second round: starting, stopping and turning on foot, squatting, digging with the kahi from a real recording, reaping with the daati, drinking chaa at home and at the shop
- [x] Realistic movement, first round, mostly from motion capture: getting on and off the tractor and motorcycle, picking up and putting down objects, sitting on the manji, tying the dastar with both hands, five bhangra steps
- [x] New dastars in folded cloth, seven styles: Patiala Shahi, Morni, Vattan, Amritsari, dumalla, parna, patka
- [x] Choice of character, man or woman
- [x] Steel almirah at home to change clothes and colours: kurta pajama, waistcoat, kurta chadra, shirt and jeans; Punjabi suit and phulkari
- [x] New faces and skin for every villager
- [x] Installable app for Mac and Windows
