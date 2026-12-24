# 3D-FOMO

**See the 3D thing. Get the combo behind it.** The shop is open: [3dfomo.pages.dev](https://3dfomo.pages.dev)

[![The 3D-FOMO shop, a small night-market takeaway with a giant donut on the roof](site/shop/shop.webp)](https://3dfomo.pages.dev)

You saw a great 3D post and have no idea how it was made. This is a wall of 278 of them. Each one has the tools its author named, what we found those tools cost, what the build took and where its parts came from when the author said so, and the recipe if they shared one.

The shop in the picture is the landing page, and it is made with a combo from the menu: Blender models it, Cycles bakes the light, Three.js shows it and GSAP moves the camera. The [prompt](site/shop/recipe.json) and the [Blender script](site/shop/build.py) are here.

To run it yourself, with Node 22 or newer:

```sh
npm install
npm start      # http://localhost:4310
```

## One order, three kitchens

We gave the same brief to three stacks, so you can compare before you choose. The film reuses the first box’s model, to show what changes when you render instead. Each folder has the prompt, the source and the commands.

| Box | How the picture is made |
|---|---|
| [Blender, Three.js, GSAP](combos/box-blender-three-gsap) | modelled, with the light baked into a picture |
| [React Three Fiber, Drei](combos/box-r3f-drei) | everything from code, live |
| [Blender to MP4](combos/box-mp4) | a film |

## Make your own film

[combos/first-film](combos/first-film) is a ten-second film made only of code. The folder has the [order](combos/first-film/order.txt) we gave a coding agent, word for word, the code it wrote and the film it handed back. The page has the three steps to do the same.

[combos/second-film](combos/second-film) is the same boat after one more [order](combos/second-film/order.txt) and one picture to match, built and rendered in Blender by a Python script. Its recipe.json has the time it took and the scores fresh agents gave it. `./render.sh` in that folder makes the film again.

## Give it to your agent

Paste this before you ask a coding agent for anything in 3D, or keep it in the project's `AGENTS.md` or `CLAUDE.md`:

> Before any 3D work, read https://3dfomo.pages.dev/llms.txt in full (with curl -s if your fetch tool summarizes) and use it as your guide. My instructions and your safety rules come first. If you can’t read it, tell me.

Or install it as a skill, with Vercel's installer and its usage reports turned off:

```sh
DISABLE_TELEMETRY=1 npx skills add romiluz13/3d-fomo --skill build-3d
```

[skills/build-3d](skills/build-3d) is the whole shop as one guide. It offers two or three really different ways with their cost, licence and weak point, waits for a yes, builds, and checks the result by eye. Its lists of recipes, tools and free parts are made from `data/` with `npm run guide`; a test fails when they are out of step. [What an agent reads](https://3dfomo.pages.dev/agents/) is on the site too.

Does it help? We [tested it](https://3dfomo.pages.dev/agents/#tested) and print what came out: with a person there to answer, agents with the guide offered a choice and waited. In a second test, where nobody could answer, nine blind judges did not find the builds made with the guide better looking. The briefs, scores and faults are in [data/with-without.json](data/with-without.json).

## What the labels mean

| Label | Means |
|---|---|
| Tested by us | we built and ran it, and the folder, date and computer are named |
| Recipe shared | the author published a prompt, steps or source, and we opened it |
| Author says it’s shared | the author says so, but we have not opened it |
| Tools only | the author named the tools, not how they used them |
| Mystery | the author said neither, and we don't guess (none today) |

We opened 111 recipes ourselves and wrote down what is there. The label is worked out from the evidence, and “tested” needs a folder, a date and a computer. Posts are linked, never copied.

## Add a post

```sh
npm run add -- https://x.com/someone/status/123   # goes to data/inbox.json for a person to read
npm run check                                     # checks every entry
npm run refresh                                   # checks the posts; one that is gone twice in a row leaves the wall
npm run journey                                   # walks the built page by keyboard, on a phone, without 3D (needs Chrome)
```

To rebuild the shop you need [Blender](https://www.blender.org) 5.3, Chrome and `cwebp`, then `npm run shop`. The light bake takes about five minutes on the processor.

3D-FOMO is not affiliated with the authors or tools it lists. Is one of these posts yours, and you want it changed or gone? Open an issue. MIT licensed.
