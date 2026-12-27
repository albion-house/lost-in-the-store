# Baby animation experiment

A 3D study of the baby for Find the Baby, for [issue 11 · Experiment: animate the baby in 3D](https://github.com/albion-house/lost-in-the-store/issues/11). It asks one question: is watching and chasing this baby fun?

The live prototype is a private Claude artifact: <https://claude.ai/artifact/4AdR3cR72qXdSwoWYwDHzV>.

## Run it locally

```sh
cd experiments/baby-animation
python3 -m http.server 8811 --bind 127.0.0.1
```

Open <http://127.0.0.1:8811/>. The page loads three.js from jsDelivr, so it needs a network connection.

For a still frame of one clip, add a query: `?clip=hug&t=1.7&cam=front`. `clip` is a clip name, `t` is seconds into it, `cam` is `front`, `side`, `back`, `top` or `far`, and `dist` sets the camera distance in metres. The controls are hidden in a still frame.

## What is in it

- `baby.js` exports `createBaby(THREE, { bounds, onState })`, which returns `{ group, update(dt), play(name), setWander(on), setChased(on), lookTarget }`. One unit is one metre, y is up, the baby's origin is on the floor and it faces +z. The baby stands 0.72 m tall.
- Clips for `play()`: `crawl`, `sit`, `stand`, `hug`, `giggle`, `startle`, `escape`.
- `setViewer(position)` takes the camera's position vector, so an eye that has turned past the head's edge is hidden.
- `lookTarget` is a world position. The baby looks at it in the hug, flees from it in the startled scoot, and steers away from it in the escape while `setChased(true)`.
- With `createBaby(THREE, { driven: true })` the game owns the baby's position and heading: `update(dt)` never writes `group.position` or `group.rotation.y`, and there are no bounds and no wander. Each frame the game moves the group, then calls `walk(speed, dt)` with the ground speed in metres per second, negative when backing up. The baby crawls at that pace, sits after half a second at rest, and still takes `play('hug')`, `play('giggle')`, `play('stand')` and `play('startle')`. Hands keep pace with the floor up to about 1.2 m/s; above that the cadence is capped at 5.5 cycles a second and the hands slide a little. The crawl is 0.50 m high at the tip of the hair curl.
- `index.html` is the stage: a play rug, lights, four camera views, a button per clip, and a hold-to-chase control that walks the parent's camera at the baby.

## How the baby is built

The body is a skeleton of 17 bones under a few smooth skinned shapes: one torso, a diaper, one tube per arm ending in a mitten, one tube per leg, and a plain round head. The crawl is a gait driven by distance travelled, with the hands placed by two-bone inverse kinematics and the thighs aimed at knees planted on the floor, so the limbs keep pace with the body at any speed. The other clips are keyed poses with eased timing and procedural wobble on top. A change of clip blends from the pose on screen. A spring squashes and stretches the body on landings, and a second spring makes the curl of hair follow through.

Imported files and their licenses are in [ASSETS.md](ASSETS.md).
