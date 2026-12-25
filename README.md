# Object Permanence

A first-person puzzle story about the things that stop existing when you don't look.

**One rule:** when you close your eyes, only what you saw is still there.

| Eyes open | Eyes closed |
| --- | --- |
| ![A pink room with no door](docs/open.jpg) | ![The same room as an afterimage](docs/closed.jpg) |

The wall behind you was out of view, so you can back out through it. Whatever stood behind a pillar was never seen, so there is a hole there. Nobody remembers glass. And a mirror is only glass.

Ten short chapters, about half an hour. Somebody talks to you all the way through. It takes a while to work out who.

![The birthday room, seen in the mirror](docs/mirror.jpg)
![A bridge that only holds together from one spot](docs/photograph.jpg)

## Play

Open `index.html` in a current desktop or mobile browser. No server, build step or network connection is needed. `node build.js` packs the whole game into one file, `object-permanence.html`.

| | Keyboard and mouse | Touch | Gamepad |
| --- | --- | --- | --- |
| Walk | W A S D or arrows | left half of the screen | left stick |
| Look | mouse | right half | right stick |
| Close your eyes | hold Space or a mouse button | hold the eye (drag it to look) | A or a shoulder button |
| Hint | H | Hint | |
| Start the chapter again | R | Menu | |

Settings has a press-once mode instead of holding, and can turn off head movement. Progress is kept in the browser.

## How it works

Plain JavaScript and WebGL 2. No libraries, no image, model or sound files. The only asset is the typeface.

- `js/world.js` holds the rules. When the eyes close, the camera and every box are frozen. From then on a point on a surface is solid only if it faces the old camera, lies inside its frame, and nothing stands between them. Walking and falling test individual points, so the edge of a shadow really is an edge.
- `js/gfx.js` and `js/shaders.js` draw the same idea with the picture and depth buffer from that instant, projected back onto the world in complementary colours, as a real afterimage would be. Seen from behind, it is a hollow shell.
- Daylight is path traced into a light atlas while the chapter title is showing, and keeps refining as you play.
- The pieces in *The Photograph* are parts of a real bridge, each scaled about one eye point. From that point the picture is unchanged.
- `js/audio.js` synthesises everything. The lullaby comes from the exit, so you can find the way with your eyes closed.

## Tests

```
node test/solve.js        # solves every chapter against the rules, and checks a few ways that must not work
node test/play.js         # plays the game through in a browser (needs Playwright)
node test/shots.js out    # renders screenshots (needs Playwright)
```

## Credits

Typeface: [Averia Serif Libre](http://iotic.com/averia/) by Dan Sayers, an average of every font on one computer. SIL Open Font License, see `assets/averia-LICENSE.txt`.
