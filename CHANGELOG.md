# Changelog

What changed in each release of Gta Pind Land. Newest first.

## Unreleased

## 0.11.1 · 2027-01-01

### Better
- Time passes more slowly: an hour of the day now lasts a minute and a half instead of one minute, so a day is about half an hour (nights still pass faster).

### Fixed
- Trees, shrubs and crops no longer look see-through and full of dots. Leaf and crop edges are now smoothed by the graphics card (alpha-to-coverage), so they are clean at the edges and solid inside. The far wheat and mustard no longer break into a band of random pixels where they meet the real plants: they blend in smoothly. When the camera goes into a canopy, whole leaves move out of the way instead of a dotted screen pattern.

## 0.11.0 · 2027-01-01

### New
- The fasal gets crushed for real: every vehicle you drive flattens the crop under its wheels (a truck or bus a wide strip, a cycle a thin line), and so does the horse you ride. Cows, buffaloes, goats and horses leave trampled paths, and running on foot leaves a light trail. Pressed stalks lie down broken; crop flattened all the way leaves bare earth with a few brown stalks, and it stays that way until the season ends, while light paths stand back up in about a game day and a half. In your own khet it costs grain. Drive or ride through someone else's and the owner calls out, and the pind trusts you a little less (once per field per day).

### Better
- Traffic drives like in Punjab: when someone ahead is stopped (a parked car, a cow, a person, a bus at its stop), the vehicles behind honk and then go round on either side, with two wheels on the verge where the road is narrow, instead of waiting in a queue. Motorcycles and scooters squeeze through gaps almost at once, faster vehicles overtake slow tractors and cycles on the long straight roads, and a vehicle with no room backs up a little and tries again. Nobody pulls out into oncoming traffic, nobody overtakes into a junction or past a queue waiting its turn, and everyone slips back into their lane after passing.

### Fixed
- No more shadow speckles on people, tree leaves and crops: people and animals cast their shadows on the ground and walls but no longer get shadows on themselves, so the dots under the arms of the kurta are gone; under a roof, a verandah or a tree they still turn darker, without the speckles. Leaves and crops skip the contact shadows, and the ambient shading on them is softer.
- No more floating street lamps. The house door bulbs hung in the air in front of the courtyard, 1.5 to 5 m from the wall: every bulb now sits on the real facade of its house. The lamps on the electric poles are fixed to the side of the pole, with the arm touching it, and there is only one lamp on the pole two lines share. The gurdwara's front lamp hangs under the porch roof, and at the wedding the light strings are tied to bamboo poles and the two side lamps of the shamiana hang from the canopy.

## 0.10.0 · 2027-01-01

### New
- Vehicle lights: at dusk every running vehicle switches on its headlights and red tail lamps by itself, and switches them off at dawn. Tractors and combines get work lamps, cycles and rickshaws a small front lamp and a red reflector, and trolleys reflectors. Whatever you drive throws a beam on the road or the field ahead. Parked vehicles with nobody in them stay dark.

### Fixed
- The brown dots floating in front of the houses were the door bulbs, dark and with nothing holding them: each now hangs from a small bracket on the wall, pale glass by day and warm at night.
- Walking over grass no longer shows a ring around you where the grass keeps changing: each tuft thins out at its own distance and the far ones grow slowly, instead of all at once.
- No more grey blocky patches and dark dots on clothes, pillars and walls in the sun (on Beautiful graphics): the contact shadows now skip faces turned away from the sun, as they were meant to. White clothes no longer glow like lamps, and the daylight is a little softer, with lighter shadows.

## 0.9.0 · 2027-01-01

### New
- The main story goes on after "The word of the sath", in seven acts: coming home (Bapu ji's tin box, his years as sarpanch, a full farming year to win back the family killa), the people's work (jobs and sewa, Bibi's pension, Chacha Nihala's debt), justice at the sath (a vatt quarrel, the canal water turn, a borrowed tractor), shaping the pind (the old khuh, benches for the school, street lamps, with money or with sewa), the campaign (the elders ask you to stand, Bebe's blessing, door to door, face to face with the rival Jinda), election day at the school with the count, a jaago and bhangra at the shamiana, and life as sarpanch.
- Choices matter: families and groups back or oppose you by how you judge, help and promise, and the vote count comes from trust, backers, doors, works built and promises. You can lose the election; then you help the winner, earn more trust and the pind calls a new election.
- As sarpanch, the panchayat sits at the sath every two days with cases to judge and a fund to spend on projects (drain, lamps, pond, school room, bus shade, library, open gym), and people send for you between sittings. This never ends.
- The progress panel shows each act of the story, and villagers talk about your reputation, your campaign, your defeat or your sarpanchi.
- A real horse: long legs, slim body and a proper head, with walk, trot and canter gaits, and a colourful Nihang saddle cloth and bridle on the chhauni horses.
- Borrow a horse from Baba Bir Singh at the chhauni stable (or take one without asking, with the usual light consequences): lead it by the reins, get on with a short mount, ride at walk, trot and canter (W steps up, S steps down; it slows in crops), with hooves and snorts, then tie it back at its stall. Falling off never knocks the dastar off.
- The Hola Mohalla riders now sit properly in the saddle and canter round the walls.
- Stroking an animal is real now: you walk to its side, face it and stroke its neck, back or head over a few strokes while E is held; it stops, turns its head, leans in and makes a content sound. Dogs may wag and sit, horses nuzzle, and shy birds step away. Backspace or walking away stops.
- When Rani the buffalo runs off she goes to a nearer field (40 to 120 m from the shed), picked at random among the crops she likes; the quest tells you which field and on which side of the pind.
- Five new vehicles built from open source CC0 models (Kenney Car Kit and a Poly Pizza motorcycle, see CREDITS.md), repainted to match the pind: Bunty's maroon sports car, fast and loud, at the Adda; Sunny's sports bike, which leans into bends; Master Gurnam's silver school van and Pinka's delivery van with stock for the Adda shops; and the white SUV that Gurdev Kaur's son bought when he came home from Canada, kept running by Rajinder outside the dhaba, good in mud. Each owner tells you about it when you ask. Each has its own handling, engine sound and horn, and drives in traffic where you can wave it down: vans are common, the sports car and bike rare.
- Gatka now has 8 levels, and each visit to the Nihang ustad teaches the next one: Fateh and stance, soti strikes, blocks and pentra, combos with a partner, phari-soti with a shield, a talwar demonstration, a friendly bout with a Singh scored on touches, and the chakar. Each lesson has its own rhythm challenge that gets faster, the ustad greets you and answers by your level and how well you played, and repeating a lesson gives a new variation. Strikes land on the partner's soti or phari with a clack and a small recoil, never on a body. The talwar unlocks at level 6.
- A proper Nihang chhauni: a mud fort wall with merlons, corner towers and a gate, a thara, a nishan sahib with a kesri flag in the wind, and a stable with horses tied at the manger and more grazing outside the wall.
- The Singhs of the chhauni have names and their own talk, and follow the clock: nitnem at dawn, gatka practice, the horses in the morning, langar at midday, rehras in the evening. During nitnem and rehras the ustad does not teach.
- Hola Mohalla at the chhauni on every other day of Vaisakh: the Singhs play gatka in pairs, two riders go round the walls on horseback, a lively crowd watches and claps, and there is a langar stall where you can do sewa. With gatka level 4 or more you can show your gatka to the sangat from the thara.
- New controls. Backspace stops what you are doing and leaves it cleanly: standing up from the manji, stopping work in the khet, raising the tractor implement, leaving the gatka lesson, the akhara bout, the dance, the bath, the dastar mirror, the wardrobe, the clothes shop or a delivery, and skipping talk in dialogues.
- Hold B (or the middle mouse button) to look behind you, on foot and in vehicles. K switches the music on or off and L plays the next song, from the phone on foot or from the vehicle stereo.
- Space in front of a low wall vaults over it, and in front of a manji, the trolley or anything up to about 1.7 m climbs on top.
- Space while steering at speed drifts cars, jeeps, autos and the tractor: the rear slides out more on dirt, with tyre noise and dust.
- The map and minimap mark the vehicle you last got off (your tractor, motorcycle or a borrowed one), so you can find it again.
- Y switches a torch on in your hand, at night or in a storm. It turns itself off at dawn.
- Starting the motor now shows the arm reaching out to press the switch before it turns on.
- Keep a borrowed vehicle for days: ask for today, until tomorrow evening, three days or a week. Longer loans need more trust and, brought back on time, earn more of it. The loan survives sleep and closing the game.
- Bought fields work like your own: sow, water, watch the fasal ripen over the days, harvest it, load the trolley and sell it to Lala ji at the mandi, paid by crop and quantity. At the haveli gate you can hire labourers, a sepi and a tractor driver for a daily wage; they work the field for you and go home politely when the money runs out. Bought fields no longer pay rent on their own.
- Kheti follows the seasons: 11 crops, each sown in its own season like in Punjab. Rabi in Kattak and Poh (wheat, mustard, berseem, potato, cauliflower, sunflower), kharif from Vaisakh (paddy, cotton, maize), with sugarcane and marigold in both. The field board greys out crops that are out of season and says when to sow them.
- Each crop has its own way: paddy needs its kiare flooded again every day, cotton is picked by hand three times, berseem grows back for three cuttings, potatoes are dug, ganna is cut with the daati and goes on the trolley as a cane load.
- Mandi rates change with the season. A board at the Dana mandi shows today's rates for grain, cane, cotton and oilseeds. Vegetables, berseem and flowers now sell at a new sabzi mandi at the Adda bazaar, which has its own board.
- Cars on the roads: a small village car, a boxy 4x4 jeep and a pickup carrying milk cans and sacks drive on the pakki sarak and the raah. Each has its own engine sound and handling, and the jeep copes better with mud and fields. Borrow them from their owners (the car at the Adda bazaar, the jeep outside the dhaba, the pickup at the Dana mandi) or wave one down on the road. Front wheels now steer when you drive a borrowed vehicle.
- Jeeta's combine harvester: at Vaisakh a combine cuts the big wheat killa where the pakki sarak meets the raah to Jeeta's dera, row after row with its reel turning, and in the harvest seasons combines drive the field roads in traffic, where you can wave one down. Ask Jeeta at his dera to borrow it. It is slow and wide and steers with its rear wheels. Park it at one of your bought fields and the wheat, mustard or paddy is cut in one hour instead of four.
- After ploughing or sowing, white bagla (cattle egrets) drop onto the fresh khet to peck for worms. They hop away when you or the tractor come close, and leave once the crop is up.
- The Gurdwara Sahib has a sarovar beside it: a marble parikrama around the pool and steps down into the water.
- Before the darbar you leave your shoes at the joda ghar by the entrance, wash your hands and feet at the tap and cover your head (the dastar already does; a woman draws her chunni over it, and there are rumals in the basket). A sevadar politely reminds you of what is missing. Your jutti wait on the rack where you can see them, and you collect them on the way out.
- More sewa at the gurdwara, never paid, only trust and a kind word: hand the sangat's shoes back at the joda ghar, roll and cook rotis at the tawa and stir the dal in the deg of the bigger langar kitchen, besides serving the pangat and washing the dishes.

### Better
- The game download is about 8 MB smaller: seven photo textures only used to bake buildings are no longer shipped.
- The Nihang chhauni is lighter to draw: the Singhs switch to their light version sooner and only cast shadows up close, small parts such as eyes and buckles no longer cast shadows, the gatka sticks are a single piece, and loose crates, matkas and plot boards are no longer drawn far away. At the stable this is about a fifth fewer draw calls (883 down to 716), close to the gurdwara looking at the same village.

### Fixed
- Borrowed vehicles and horses: getting off next to the owner no longer ends the loan; you hand it back with its own "Return it" action (or by tying the horse at its stall), so E by the owner means get on. Owners now wait a couple of metres to the side instead of where you get in. The Adda vehicles, a cycle and the combine are parked off the road. Villagers say ghoda and gaddi, cars are driven and horses ridden, the field board speaks as the Munshi ji, and crop estimates are rounded to ₹100.
- Borrowed vehicles move again when driven.
- Patting Rani is real now, like the other animals: you walk to her side and stroke her, and she lowers her head and moos. You can no longer pat her or any animal through a wall, so the horse at the chhauni's first stall mounts again.
- At the chhauni nobody stands in the courtyard neem any more: the gatka rings, the ustad's lesson spot and the Hola Mohalla pairs moved clear of it, walkers go round the trunks, and the player no longer overlaps the ustad when a lesson starts.
- No more "stars" in the daytime sky (they were dust motes seen against the sky), and the zenith is a lighter blue.
- At the gurdwara the joda ghar hint sits under the place card instead of on top of it.
- Standing on the manji under the shed roof no longer pushes the camera into your face: it moves to a lower or over-the-shoulder view.

## 0.8.0 · 2027-01-01

### New
- Borrow any vehicle: ask the owner or wave down a driver, and bring it back on time. Or take it without asking: the owner complains and the pind trusts you less. Bus, truck, tempo, scooter, cycle and rikshaw all drive differently.
- The pind is more than three times bigger: a neighbouring village (Nawan Pind) with its own gurdwara, a north basti, the Adda bazaar on the main road, six deras among the fields, two more plots to buy, 4 new places to discover.

### Better
- The first load takes about half the time (36 to 18 s on a busy Mac): the ground maps are prepared when the game is built, and shaders compile while the textures unpack.
- No more milky white haze: blue sky, dhund and overcast in grey, and a white kurta that keeps its folds in the sun.
- Realistic sound: engines that rev and change gear, a different horn for every vehicle, tyres and brakes, animals calling from where they stand, dawn chorus, wind, rain on tin roofs, water and footsteps by surface. New volumes for everything and for animals.
- Paggs look like real ones, checked against photos, for you and every NPC: Patiala Shahi with larr on both sides meeting at the front, Morni one-sided and taller, Vattan wali with soft folds.
- Riding the bullet feels real: you lean into turns and stay on the seat, hands on the handlebar.
- Short contact shadows under feet and objects on high quality.
- Textures use half the graphics memory (KTX2 compression).

### Fixed
- Polish: rounded dumalla, a woman carrying a matka on her head, painted plaster walls, a steel almirah, the camera no longer enters walls, canopies or the bus, bikes stop at poles, villagers ride in the buses.
- Smoother around the gurdwara (41 to 50 fps) and half the texture memory; no more stutter at the first rain or when a loaded trolley appears.
- Full, solid beards and hair at the nape for the player and bearded men; softer hair shading.
- Nights are no longer black: moonlight, lit windows, bulbs on houses, poles and the gurdwara. Sunset and dusk are warm with orange, rose and violet skies. The gurdwara shows its plaster in the noon sun. No navy hole when rain starts, no grainy trees in dhund, no yellow discs in storms, no slowdown when the weather changes.
- The kahi never touches your dastar. The mirror shows your reflection while you tie the dastar, and you can cancel. A new game starts at 07:30 facing Bebe, and the camera frames whoever you talk to. Parked vehicles no longer block the tractor or sit inside bushes.
- Borrowing: trust grows only after really using a vehicle, owners stand by their vehicles, a clear message when you must return one first, and your mission marker stays on screen. Buses and trucks on duty can only be asked for.
- Settings fit on smaller screens, the HUD hides under menus, the clock is readable in bright sky, and the field map shows the right step.
- People in the pind walk for real instead of sliding: women carrying things, the sevadar and the jaago procession included.
- The world no longer shows flat untextured colours while loading, and the game recovers by itself after a GPU reset.

## 0.7.0 · 2026-12-31

### Fixed
- Dust, smoke and rain no longer show dark circles or squares around them.

### Better
- Motion blur is gone for good.
- Grass and crops no longer pop in close to you when you run or drive fast.
- Much smoother: the game holds 60 fps on Apple Silicon, with no freeze when you press Play; the night wedding is lit by one central light.
- The game now draws with WebGPU (WebGL 2 where WebGPU is missing), with new ambient occlusion, reflections and bloom.
- Lighter 3D models (87 MB to 55 MB) with the same look: the game downloads and installs faster.
- Bathing at the motor: you undress to the kachhera and fold your clothes on the rim, then dry off and dress again. The dastar stays on. The woman bathes in her suit.
- People of the pind keep the same clothes colours as you walk up to them.
- The manja in your kothi no longer sticks into the wall, and you sit on its side.
- Rani's rope is in your hand and 2.5 m long: it sags when slack and pulls her along when taut.
- The game is about half the size: textures at the 1024 px the game actually uses (202 MB to 26 MB), lighter loudspeaker audio.

### New
- The sun moves across the sky by the real hour and season, with clouds, moonlight, ground fog and lightning with thunder.
- When you tie your dastar or parna the cloth is in your hands and the dastar grows wrap by wrap.
- Real cloth that moves in the wind: the Nishan Sahib, a pennant on the tractor and a washing line at home.
- Dust, clods, mud and chaff fly when you work the khet; ruts and footprints stay in the ground, mud sticks to the tractor and the rain washes it off; rings in puddles when it rains.
- Five new kinds of houses in the pind and out in the fields: kacha mud house, old Nanakshahi brick house, modern kothi, shop-house and dera. Older saves find the village rearranged.
- A farming year: plough, sow, water at night, spread urea or gobar khad by hand, harvest with the combine and sell at the mandi. It repeats every season.
- Kaddu time: pick the kaddu for Bebe's sabzi and bring one to Jeeta's house.
- Battan hints while watering: gold markers show where to dig (E), blue ones where to raise or repair (R), also on the field map.
- The field map opens by itself during field missions, on foot and on vehicles.
- Vehicles in the khet leave ruts and flatten the crop, which then gives less grain. Soft and wet soil slows them, the bike skids in mud and the tractor can get stuck: rock it forward and back to get out.
- Cows, buffaloes and goats visibly eat grass and crop; it grows back slowly.
- Realistic field soil: cracked crust, fresh clods and furrows that settle with time, sown rows, stubble and wet mud; dust and mud fly while you work.
- Field map while you farm: percent covered, rows to work back and forth with checkpoints, your trail and the way to the next row.

## 0.6.0 · 2026-12-30

### New
- A real shower at the motor: wade in the tank, splash with Q, soap with F, rinse with R. Clothes get wet and dry slowly, with live water sound.
- Water at the motor with waves, foam and spray.
- Clothes shop beside the pind shop: sweaters, jackets and a woollen loi or shawl for both characters, worn from the almirah. Cheaper in Vaisakh.
- Watering for real: water flows from the motor along the khaal into each kiara. Cut a nakka or dig a khala with the kahi (E), raise and repair the battan (R). A batt can give way and leak.

### Better
- The kahi stays in your hands while you work the khet.
- Loose clothes: kurta, chadra, suit hem and chunni sway with the wind, the walk and the ride, for you and the people of the pind.
- Faster rendering: trees, plants, walls and ground are split into clusters drawn only when in view, with smoother detail levels; plants appear from farther away.
- The horn can be heard: a held two-tone horn, higher on the bike and deeper on the tractor.
- The last dastar step is now called baaj, and you hold a baaj while you neaten the folds.

## 0.5.1 · 2026-12-28

### Better
- The installers include the gurdwara path recordings again (Japji Sahib, Rehras Sahib, Sohila).

## 0.5.0 · 2026-12-28

### New
- Traffic: vehicles drive on their own, keep left, slow down, stop for people and animals and honk. Light in the pind, busier between the fields and on the main road; busy in the morning and evening, almost nothing at night.
- Sugarcane trolleys, state buses that stop at the pind, painted trucks, tempu, auto, rikshaw, scooters, motorcycles and cycles, each with a driver and engine sound. More cane in winter, more grain trolleys at Vaisakhi.
- Folder for your own path recordings (development version).

### Better
- The trolley and the straw stack no longer stand on the road.

## 0.4.0 · 2026-12-28

### New
- Gurdwara Sahib you can walk into: parikrama, darbar hall with the sangat, langar hall. Serve langar, wash dishes, eat in the pangat; sewa is never paid.
- Gurdwara loudspeakers play Japji Sahib at dawn.
- Nihang chhauni and the learn gatka mission. After it, gatka is your skill: G takes out the soti, then the talwar; click to strike, Q to guard. Never against people or animals.
- Talk to anyone in the pind: 121 little scenes that follow hour, weather, season and progress.
- First chapter of the road to sarpanch, with the trust of the pind.
- Paid jobs: morning milk round and shop deliveries.
- Full map (M) with navigation along the roads.
- Marks above the characters a mission needs.
- Day and night cycle with clock and calendar; sleep until dawn.
- Different weather each day: morning fog, haze, clouds, rain, thunderstorms, dusty wind.
- Three save slots you can load, overwrite and delete.
- Progress page in the menu with the completion percentage.
- Separate volumes for nature, music, path, vehicles, steps and effects.

### Better
- Walk, jog and run no longer limp.
- Glass and tools are held in the hand; new movements for the kahi, sowing, reaping, lifting and jumping.
- The woman no longer wears a pagg: at the mirror she chooses her suit and sets her chunni.
- Main characters are solid: you no longer walk through them.

### Known limits
- Rehras Sahib and Kirtan Sohila are silent until there is a recording that can be shared.
- Traffic is not in the game yet.
- Not tested by hand on a Windows PC.

## 0.3.0 · 2026-12-28

- Realistic movement from motion capture: getting on and off vehicles, picking up, sitting on the manji, tying the dastar, bhangra.
- Starting, stopping and turning on foot, squatting, digging, reaping, drinking chaa.

## 0.2.0 · 2026-12-28

- Man or woman, wardrobe with classic and western clothes, new faces.
- Seven dastar styles in folded cloth.

## 0.1.0 · 2026-12-28

- First playable version: explorable pind in Doaba, farming, tractor, motorcycle, animals, weather, story up to the wedding, English and Punjabi.
