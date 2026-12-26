# LATENT

A first-person puzzle game about photographs, for the browser.

## ▶ [Play it in your browser](https://akadirsanli.github.io/object-permanence/)

**https://akadirsanli.github.io/object-permanence/** (GitHub Pages, always the latest version of `main`)

A photograph is a place and a moment, and in here you can use it as either one.

- **Put it down**, and the place in the picture appears in front of you, as solid as it was.
- **Step into it**, and you go back to when it was taken. Whatever is in your pocket comes with you, including pictures you haven't taken yet.

You are inside the last roll of a missing photographer, Ines Vale. Eight frames are left, 29 to 36. Someone in the darkroom is talking to you over the radio.

![Holding a photograph of a bridge up to a gap](docs/held.jpg)

| | |
|---|---|
| ![A passing tram in the viewfinder](docs/moment.jpg) | ![The old lens sees the same gap in 1989](docs/then.jpg) |

![A long exposure turns a climbing platform into a ramp](docs/exposure.jpg)

## How to play

The quickest way is the [GitHub Pages link](https://akadirsanli.github.io/object-permanence/). There is nothing to install; you need a browser with WebGL 2.

To run it from your own copy, download the repository and open `index.html`. `node build.js` packs the whole game into a single `latent.html`.

| | Mouse and keyboard | Gamepad |
|---|---|---|
| Walk, jump | W A S D, Space | Left stick, A |
| Keep jumping | Hold Space | Hold A |
| Crouch | Ctrl or Shift | Left stick click |
| Raise the camera | Right mouse or C | Left trigger |
| Zoom the camera | Wheel, or + and - | Bumpers |
| Shoot, put a print down | Click | Right trigger |
| Hold a print up | 1 to 5, or the wheel | Bumpers |
| Turn the camera or the print | Q, E: tap for 15°, hold to turn freely | X |
| Step into it | F | Y |
| Throw it away | X | B |
| Undo, start the part again | Z, R | B, menu |
| Old lens, negative | T, N | D-pad up, down |
| Hint | H: a nudge first, then one step at a time | View |

Browsers close a tab on Ctrl+W. The game goes full screen so that Ctrl and W are safe together in Chrome and Edge; elsewhere, crouch with Shift.

On a phone or tablet the left side of the screen walks, the right side looks, and there are buttons for the rest.

## Bunny hopping

The air follows the same rule as Counter-Strike. Jump, let go of W, hold A or D and turn the view the same way: the jump bends and you gain speed, from 5.5 up to 9.5 metres a second. Jump again as you land, or just hold Space, and you keep it. The last frame is a long run over the roofs.

## If it runs badly

Graphics are automatic: the game draws a limited number of pixels however large the screen is, does less when the card is busy, and starts lighter after a crash. Settings has Low, Medium and High, and a limit on frames a second.

## What film can hold

Lit, coloured things can be photographed, and putting a print down cuts them away to make room. The viewfinder shows them in colour, and a print held up shows exactly what will appear and where. Stone can't be photographed and nothing cuts it. A close-up makes things wider and taller than they were. Later frames add moving things, long exposures, a lens that only sees 1989, and negatives, which remove what a photograph would have added. Whatever you put down in 1989 is still there in the present, turned to stone.

## How it works

No libraries, models, images or sound files. The only assets are two typefaces.

| File | |
|---|---|
| `js/csg.js` | Convex solids: cutting, moving, sweeping |
| `js/sim.js` | The rules: walking, collision, photographs, time. Runs without a browser |
| `js/levels.js` | The eight frames and the story |
| `js/hints.js` | The hints, step by step |
| `js/shaders.js`, `js/gfx.js` | WebGL 2 renderer: wet reflections, haze, rain, neon |
| `js/audio.js` | The soundtrack and every sound, synthesised as you play |
| `js/game.js` | Input, prints, menus, story |

A photograph is the part of the world inside the camera's view, cut out with six planes and stored relative to the lens, plus the state of everything at that instant.

```
node test/solve.js     # solves every frame against the real rules
node test/play.js      # plays the page in a browser (needs Playwright)
node test/hints.js     # follows the hints to the letter
node test/hop.js       # hops as fast as possible, and must not get past a puzzle
node test/care.js      # checks that a busy graphics card gets less to do
node test/fuzz.js      # plays badly on purpose, against the rules
node test/monkey.js    # plays badly on purpose, in the page
node test/shots.js     # retakes the pictures above
```

Typefaces: [Michroma](https://github.com/googlefonts/Michroma-font) and [Barlow](https://github.com/jpt/barlow), SIL Open Font License (`assets/`).

The first version of this repository was a different game, Object Permanence. It is still in the commit history.
