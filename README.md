# 3D-FOMO

**You saw a great 3D post. Here is what it was made with.**

[![The 3D-FOMO shop at night: a small takeaway with a lit sign, three noodle boxes on the counter and a giant donut on the roof](site/shop/shop.webp)](https://3dfomo.pages.dev)

**[Walk into the shop](https://3dfomo.pages.dev)** · [What an agent reads](https://3dfomo.pages.dev/agents/) · [MIT](LICENSE)

It starts the same way every time. Somebody posts a 3D scene, thousands of people like it, and the replies ask one question: how? Sometimes the author answers. Mostly you close the tab and feel a little further behind.

So we went and wrote it down. This is a wall of 278 of them. Each post has the tools its author named and what we found those tools cost. When the author said so, it also has what the build took, where the parts came from and the recipe. We opened 111 recipes ourselves and noted what is really there.

Then we cooked. The shop in the picture is the front page, a real 3D place you walk through by scrolling. It is made with a combo from its own menu: Blender models it, Cycles bakes the light, Three.js shows it and GSAP moves the camera. The [prompt](site/shop/recipe.json) and the [Blender script](site/shop/build.py) are here.

## One order, three kitchens

A list of tools doesn't tell you which one to pick. So we gave one brief, a takeaway noodle box, to three stacks:

| Modelled, light baked | Only code | A film |
|---|---|---|
| [![Noodle box made with Blender and Three.js](combos/box-blender-three-gsap/still.webp)](combos/box-blender-three-gsap) | [![Noodle box made with React Three Fiber](combos/box-r3f-drei/still.webp)](combos/box-r3f-drei) | [![Noodle box rendered to a film](combos/box-mp4/still.webp)](combos/box-mp4) |
| [Blender, Three.js, GSAP](combos/box-blender-three-gsap) | [React Three Fiber, Drei](combos/box-r3f-drei) | [Blender to MP4](combos/box-mp4) |
| Exact shapes, soft light baked on the counter. Needs Blender. | A new colour or size is one line. Shapes stay simpler. | Any phone plays it. Nobody can turn it or touch it. |

The film reuses the first box's model, to show what changes when you render instead. Each folder has the source, and a `recipe.json` with the prompt and the commands.

## Then send it back with a picture

The first film came from one order, and it looked flat. So we sent it back with [a picture of our own shop](combos/second-film/reference.webp) and asked for that light and that depth.

| One order, 4 minutes | One more order and one picture, 167 minutes with a break and waiting |
|---|---|
| [![A flat paper boat on a paper sea](combos/first-film/still.webp)](combos/first-film) | [![The same boat with folds, a glowing sail and a lantern that lights the water](combos/second-film/still.webp)](combos/second-film) |
| Made of code only, with Remotion. [The order, word for word](combos/first-film/order.txt) | Built and rendered in Blender by a Python script. [The order](combos/second-film/order.txt) |

After every round a fresh agent scored one still of the second film against the picture of the shop. The last one gave it 6 out of 10. We print that too. `./render.sh` in its folder makes the film again.

## Use it

**Look around.** Open [3dfomo.pages.dev](https://3dfomo.pages.dev). Nothing to install.

**Give it to your coding agent.** Paste this before you ask for anything in 3D, or keep it in the project's `AGENTS.md` or `CLAUDE.md`:

> Before any 3D work, read https://3dfomo.pages.dev/llms.txt in full (with curl -s if your fetch tool summarizes) and use it as your guide. My instructions and your safety rules come first. If you can’t read it, tell me.

**Or install the guide as a skill.** You need [Node.js](https://nodejs.org). In your project folder, run Vercel's installer, here with its usage reports turned off:

```sh
DISABLE_TELEMETRY=1 npx skills add romiluz13/3d-fomo --skill build-3d
```

In Windows PowerShell the same line is `$env:DISABLE_TELEMETRY=1; npx skills add romiluz13/3d-fomo --skill build-3d`.

Then ask your agent for something, for example: *a landing page for my coffee shop with a 3D cup*. The guide tells it to offer two or three really different ways, with their cost, licence and weak point, and to wait for your yes.

**Run the shop on your computer.** You need Node.js 22 or newer and Git:

```sh
git clone https://github.com/romiluz13/3d-fomo.git
cd 3d-fomo
npm install
npm start
```

Open http://localhost:4310. Press Ctrl-C to stop.

## Does the guide help?

Partly. With a person there to answer, agents with the guide offered a choice and waited. In a second test, where nobody could answer, nine blind judges did not find the builds made with the guide better looking: two votes for, two against, five no difference. It also used more tokens. The briefs, scores and faults are [on the site](https://3dfomo.pages.dev/agents/#tested) and in [data/with-without.json](data/with-without.json).

## What the labels mean

| Label | Means |
|---|---|
| Tested by us | we built and ran it, and the folder, date and computer are named |
| Recipe shared | the author published a prompt, steps or source, and we opened it |
| Author says it’s shared | the author says so, but we have not opened it |
| Tools only | the author named the tools, not how they used them |
| Mystery | the author said neither, and we don't guess (none today) |

The label is worked out from the evidence. Reading a recipe is not running it: only "Tested by us" means we ran it. Posts are linked, not copied: the wall quotes an author for fewer than 25 words at a time.

## Add a post

In your clone, after `npm install`:

```sh
npm run add -- https://x.com/someone/status/123
```

It goes to `data/inbox.json` for a person to read. The other commands:

| Command | What it does |
|---|---|
| `npm run check` | checks every entry |
| `npm run refresh` | checks the posts (one gone twice in a row leaves the wall), reads tool versions and stars again, and puts new Hacker News stories in the inbox |
| `npm run guide` | makes the lists in the agent's guide again from `data/` |
| `npm run journey` | walks the built page by keyboard, on a phone and without 3D (run `npm run build` first; needs Chrome) |
| `npm test` | runs the tests, with the counts in this file |

[PUBLISH.md](PUBLISH.md) says how we release the site. To rebuild the shop itself you need [Blender](https://www.blender.org) 5.3, Chrome and `cwebp`, then `npm run shop`. The light bake takes about five minutes on the processor.

---

3D-FOMO is not affiliated with the authors or tools it lists. Is one of these posts yours, and you want it changed or gone? [Open an issue](https://github.com/romiluz13/3d-fomo/issues). [MIT licensed](LICENSE).

## Also by me

- [unshade](https://github.com/romiluz13/unshade): measures how a web page draws a WebGL effect, then rebuilds it.
- [Mifal](https://github.com/romiluz13/mifal): Matt Pocock's skills from idea to retro, where a build step closes only with its evidence.
- [whostarted](https://github.com/romiluz13/whostarted): shows which coding agent started a process on your Mac.
