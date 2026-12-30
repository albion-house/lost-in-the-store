# Parent animation experiment

One page that shows only the parent from Find the Baby, in 3D, to answer one question: is this parent fun to watch and to be?

The parent stands 1.78 m tall on a round lit stage. Nine animations play in a story loop and each has a button: walk, worried walk, run, look around, call out, peek, double-take, open arms and hug. Three cameras show the parent from an orbit view, from the baby's floor-level view 35 cm up, and from 10 m away as on a TV. The W, A, S and D keys steer the parent; Shift hurries, Space runs, and 1 to 6 play the acting clips.

## Run it

Serve this folder over HTTP and open it in a browser. It loads three.js and two fonts from public CDNs.

```sh
python3 -m http.server 8712 --bind 127.0.0.1
```

Then open <http://127.0.0.1:8712/>.

## Use the parent in another scene

[parent.js](parent.js) exports `createParent(THREE)`. Units are metres, y is up, the origin is between the feet on y = 0, and the parent faces +z. Every mesh casts and receives shadows.

```js
import { createParent } from './parent.js';
const parent = createParent(THREE);
scene.add(parent.group);
parent.move(0, 1.3);        // wanted ground velocity in m/s; the gait follows the speed
parent.play('call');        // look, call, peek, doubletake, crouch, hug
parent.update(dt);          // once per frame
```

The baby in the hug and the clothes rack in the peek are stand-ins that belong to this page. `parent.hideFloorBaby = true` hides the stand-in baby until it is picked up.

## How it is built

The body is a skeleton of groups with rounded meshes on each bone. Feet and hands are placed by two-bone inverse kinematics, so feet stay planted and hands reach a named point such as the brow or the mouth. Each clip is a function of time that returns the channels it changes; the rig blends clips by weight over about 0.3 s. The stride clock follows ground speed, which keeps feet from sliding. The bun, hair strands, shoulder bag and its toy swing on springs driven by the body's acceleration.

[ASSETS.md](ASSETS.md) lists what the page loads from outside.
