# Releasing the site

The site is static files on Cloudflare Pages. It needs no server and no keys.

1. `npm ci`, then `npm run refresh`: a post that is gone twice in a row leaves the wall, and then the counts in README.md need the new number (`npm test` tells you). Read the prices again if weeks have passed.
2. If the posts changed: `npm run build && npm run photo`, so the loading picture shows the same numbers as the shop (`npm test` tells you when it does not). Then `npm test && npm run check`. `npm run journey` must end with "every visitor got through".
3. Build with the live address, so link previews find the picture: `SITE_URL=https://3dfomo.pages.dev npm run build`. The build must say "3 boxes on the counter".
4. Upload the `site/dist` folder: in the Cloudflare dashboard with Direct Upload, or with `npx wrangler pages deploy site/dist --project-name 3dfomo --branch main`.
5. `AT=https://3dfomo.pages.dev npm run journey` walks the live address and must end the same way. Then open it on a real phone and a laptop.

Two things Cloudflare Pages did not do when we read its docs on 24 December 2026, and what the site does about them:

- It does not compress 3D models, so the build packs the shop's own model and the page unpacks it.
- It answers a request for a piece of a file with the whole file, and Safari asks for films in pieces. So the page fetches a film whole before it plays. `npm start` answers the same way.
