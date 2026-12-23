# Cell city

**One of your skin cells is a walled town. Cut its power.**

Live: https://amogh-code.github.io/cell-city/

Built by Amogh Sai Krishnan. More at [All my cool projects](https://amogh-code.github.io/).

![The town](shots/town.jpg)

Seven short lessons you play with your hands, then a free town to run and faults to find. The buildings are the real organelles. Flip the signs between town names and real names, or look at the same town the way a fluorescence microscope would. Press **Watch** and it runs itself.

## Run it

Any static server will do: `npx http-server .` There is no build step and no AI inside.

## Files

- `js/engine.js` the town's bookkeeping: published models of power, salt, clock, heat, p53 and the cell cycle
- `js/town.js` the town, built from code; `js/stage.js` the close-ups; `js/render.js` flat colour, one shadow, ink lines
- `js/main.js` lessons, camera and controls
- `sources.html` every source, and what is not true
- `npm test` checks the engine against published numbers

three.js (MIT) and Darker Grotesque (OFL) are included with their licences.

## The start page

`index.html` is the start page: what this is, how to use it, then Start. The project itself is `play.html` beside it. The start page is written by [`start/make.mjs`](https://github.com/amogh-code/amogh-code.github.io/tree/main/start) in the home page repo, so change it there. Links with a `?` or `#` skip straight to `play.html`.
