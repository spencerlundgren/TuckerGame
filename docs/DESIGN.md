# King Cobra: The Escape — first playable

The player approved a first attempt after a design interview. This is a single-player, computer-browser 3D game with procedural artwork; no external model assets are required.

## Agreed design

- King cobra, realistic/scary atmosphere, no blood or wounds. Defeated people use X-eyes.
- Angled overhead view; an on-screen button toggles behind-the-head view.
- Single-click a ground destination. Double-click mice to chase and eat them. Chases stop when the mouse leaves the screen.
- Double-click a person to target them, wait for them, and repeatedly use the selected attack in range. Movement postpones attacks. An off-screen enemy loses its target. Selecting food replaces an enemy target.
- 1: venomous bite (free), 2: spit venom (free, temporarily blinds), 3: jumping pound (two energy). On-screen attack buttons too.
- Pound jumps high, lands on and defeats an ordinary target, and knocks down nearby people temporarily.
- Playtest correction: a pound target outside jumping range is approached only until it enters range, then the cobra leaps forward to it. An already-in-range target is jumped at without first slithering closer. A ground range circle shows reach; explicit movement still postpones attacks.
- Hold Space to coil around/squeeze only the selected enemy. Keep holding to complete it. Squeeze costs two energy, with an immediate drop then gradual drain. Coiling without a target in reach costs nothing.
- Three mice refill the full energy meter. Mice continually reappear.
- Three regular levels: backyard, house, volcano. Expanded to ten times the original route length, with 18 people each (15 added per level). Human grabs have a visible wind-up; a successful grab is immediate game over.
- Double-click a pole and reach it to clear levels 1 and 2. Walking into the volcano launches the cobra to the boss.
- An automatic halfway checkpoint in every level. Retry the start if not reached, otherwise the checkpoint. A boss loss returns to the volcano checkpoint.
- Boss: giant mouse with a club on a cloud arena, ordinary food mice around its edges, solid arena boundaries. It follows slowly and only attacks with a telegraphed sideways swing.
- The cobra can take 20 boss hits. The boss has a health bar. A squeeze removes one-third of total boss health; the boss cannot hurt the cobra during a squeeze. The boss falls at one-third and two-thirds health lost. Bites and pounds damage it; spit interrupts it.

## Provisional first-attempt details

These complete the unfinished branches using the recommendations current when implementation was approved; they can be tuned after playtesting.

- A squeeze spends one energy on wrapping, then one over two seconds. At least one energy is needed to start; insufficient energy releases early. No refund. A completed boss squeeze releases the boss.
- The boss falls for three seconds at each health threshold, can be bitten/pounded while down, and cannot be squeezed until standing.
- Retries refill energy, restore the 20-hit allowance, reset boss health, and restore the checkpoint's defeated-enemy snapshot.
- Other humans can capture the cobra during a squeeze; the squeezed human cannot.
- Explorable levels, uncluttered routes, signposted objectives, a pause menu, synthesized sound, and a victory screen.
- Progress is kept for the current browser session only. No save accounts, multiplayer, or asset downloads.

## Soundtrack update

- Original procedural music begins on the Play gesture, with separate backyard, house, volcano, and boss themes.
- Music and sound effects have independent on-screen toggles. Music defaults on; effects remain opt-in.
- Pause, tab switching, and game over stop the music. Resume/retry restart the current theme; a mute choice lasts for the current session.

## Extended-level update

- Each regular escape route grows from 53 to 530 world units; the terrain length grows from 64 to 640. Collector count rises from 3 to 18 per level, distributed across the route.
- Familiar scenery/furniture repeats in ten sections at its original size. Only nearby scenery sections and actors are rendered, and repeated scenery uses instancing to keep draw calls bounded.
- The checkpoint sits at the route's true midpoint. The pole/crater moves to the new far end, and a route-progress indicator tracks the journey.
- Distant food is recycled so mice continue appearing around the player's current location. Navigation supports the entire extended map.
