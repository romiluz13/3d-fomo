import { homeOf } from '../lib/guide.mjs';

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const web = (u) => (/^https?:\/\//.test(u || '') ? esc(u) : '');
const link = (u, text) => (web(u) ? `<a href="${web(u)}" rel="noopener">${esc(text)}</a>` : esc(text));
export const size = (bytes) => (bytes >= 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.round(bytes / 1e3)} kB`);
const month = (news) => new Date(news.map((n) => n.date).sort().at(-1)).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const day = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export const priceOf = (t) => ({ yes: 'free', limits: 'free, with limits', no: 'paid' })[t.free] || 'price not found';

export function topTools(wall) {
  const n = new Map();
  for (const e of wall) for (const t of e.tools) n.set(t.name, (n.get(t.name) || 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1]).map(([name, c]) => [name, `${c} ${c === 1 ? 'order' : 'orders'}`]);
}

const KINDS = { video: 'Video', website: 'Website', game: 'Game', product: 'Product', image: 'Image', other: 'Other' };
const STAMPS = { shared: 'Recipe shared by the author', claimed: 'Author says it’s shared', tools: 'Tools named, no recipe', mystery: 'Still a mystery', tested: 'Tested by us' };
const RANK = { tested: 0, shared: 1, claimed: 2, tools: 3, mystery: 4 };

const said = (name, s) => (s ? `<div class="took"><p><b>${name}</b> ${esc(s.said)}</p><p>${link(s.link, `“${s.quote}”`)}</p></div>` : '');

const freeUse = (t, name) => (t.free_use ? `${name} ${esc(t.free_use.said)}. ${link(t.free_use.link, 'The maker’s rule')}.` : '');

// Only where we have seen Unshade measure the page, so nobody is sent to a run that finds nothing.
function measureIt(e) {
  if (!(e.measured && e.demo && e.label === 'tools')) return '';
  // Single quotes keep ? & $ and ` as they are in zsh, bash and PowerShell. PowerShell reads curly quotes as quotes too, so the address holds none.
  const address = `'${new URL(e.demo).href.replaceAll("'", '%27')}'`;
  const command = `npx unshade look ${address}`;
  return `<div class="measure"><p><b>Measure the page yourself:</b></p><p class="command"><code>npx unshade look <span>${esc(address)}</span></code><button class="plain" data-copy="${esc(command)}">Copy the command</button></p><p>${link('https://github.com/romiluz13/unshade', 'Unshade')} shows what the page tells the graphics card, not the author’s recipe. It needs Node 22.12+ and Google Chrome.</p></div>`;
}

function ticket(e, freeParts) {
  const free = e.tools.length > 0 && !e.also?.length && e.tools.every((t) => t.free === 'yes');
  const id = e.url.match(/status\/(\d+)/)?.[1];
  const find = [e.title, e.author, ...e.tools.map((t) => t.name), ...(e.also || [])].join(' ').toLowerCase();
  return `<article class="ticket" data-id="${esc(id || '')}" data-find="${esc(find)}" data-kind="${esc(e.result)}"${e.byCode ? ' data-code="1"' : ''} data-label="${e.label}"${free ? ' data-free="1"' : ''}${e.easy ? ' data-easy="1"' : ''} data-tools="${esc(e.tools.map((t) => t.id).join(' '))}"${e.label === 'mystery' ? ' hidden' : ''}>
${e.ran ? `<figure><img src="ran/${esc(id)}.webp" alt="${esc(e.title)}, running on our computer" loading="lazy" width="960" height="720"><figcaption>We ran the author’s code on ${day(e.ran.date)} and took this picture. ${link(e.ran.code, e.ran.credit)}</figcaption></figure>` : ''}
${id && !e.ran ? `<button class="look" data-post="${id}" aria-label="Watch here: ${esc(e.title)}">Watch here</button>` : ''}
<header><span>${e.byCode ? 'Video made with code' : KINDS[e.result] || 'Other'}</span><time datetime="${esc(e.date)}">${day(e.date)}</time></header>
<h3>${esc(e.title).replace(/(\d) (s|h|min|MB|GB)\b/g, '$1&nbsp;$2')}</h3>
<p class="by">${link(e.url, `@${e.author} on X`)}</p>
${e.tools.length ? `<dl class="bill">${e.tools.map((t) => `<div><dt>${link(t.url, t.name)}</dt><i></i><dd>${priceOf(t)}</dd></div>`).join('')}</dl>` : ''}
${e.tools.filter((t) => t.free_use).map((t) => `<p class="also">${freeUse(t, t.free_use?.always ? `${esc(t.name)}:` : `${esc(t.name)} free plan:`)}${t.free_use.instead && freeParts ? ' Or use <a href="#parts">free parts</a>.' : ''}</p>`).join('')}
${web(e.tools_link) && !e.tools_link.includes(id) ? `<p class="also">${link(e.tools_link, 'More from the author on the tools')}</p>` : ''}
${e.also?.length ? `<p class="also">Also used: ${esc(e.also.join(', '))}</p>` : ''}
${said('What it took', e.took)}
${said('Where the parts came from', e.parts)}
${e.recipe?.opened ? `<p class="seen">We opened it on ${day(e.recipe.opened)}. ${esc(e.recipe.note)}</p>` : e.recipe ? `<blockquote>${esc(e.recipe.quote)}</blockquote><p class="seen">We have not opened it yet.</p>` : ''}
${e.easy ? `<div class="took"><p><b>To try it</b> ${esc(e.easy.how)}</p><p>${link(e.easy.link, 'The author’s own steps')}</p></div>` : ''}
${e.label === 'shared' && web(e.recipe?.link) ? `<a class="stamp shared" href="${web(e.recipe.link)}" rel="noopener">Open the author’s recipe</a>` : `<p class="stamp ${e.label}">${STAMPS[e.label]}</p>`}${/^https:\/\/(x|twitter)\.com\//.test(e.recipe?.link) ? '<p class="seen">Paste its words to your agent. It probably can’t open a link to X.</p>' : ''}
<div class="row">${id && e.ran ? `<button class="plain" data-post="${id}">Watch here</button>` : ''}${e.recipe && e.label !== 'shared' ? link(e.recipe.link, 'Open the recipe') : ''}${e.demo ? link(e.demo, 'Try it live') : ''}${id ? `<button class="plain" data-share="${id}">Copy link</button>` : ''}</div>
${measureIt(e)}</article>`;
}

const dish = (c, tools) => `<li class="dish">
<div class="plate"><img src="combos/${esc(c.id)}/closed.webp" alt="${esc(c.name)}: a closed takeaway noodle box" loading="lazy" width="600" height="600">
<a class="button" href="combos/${esc(c.id)}/${c.live ? 'dist/#open' : 'box.mp4'}" data-serve="${c.live ? 'live' : 'film'}">${c.live ? 'Open the box' : 'Play the film'}</a></div>
<h3>${esc(c.name)}</h3>
<p>${esc(c.good_at)}</p>
<p>${esc(c.bad_at)}</p>
<dl class="bill"><div><dt>Tools</dt><i></i><dd>${esc(c.stack.map((id) => tools.find((t) => t.id === id)?.name || id).join(', '))}</dd></div>
<div><dt>Download</dt><i></i><dd>${size(c.total)}</dd></div>
<div><dt>Tested by us</dt><i></i><dd>${day(c.date)}, ${esc(c.machine)}</dd></div></dl>
<div class="row"><button class="plain" data-copy="${esc(c.prompt)}">Copy the prompt</button></div>
</li>`;

const again = (a) => `<section class="again">
<div>
<h2>Then send it back with a picture</h2>
<p class="lead">The first film came out flat. So a fresh agent, the same model, got a picture whose light we like, a still of the flat film, and one more order. It built the boat again in Blender, out of paper, still only from code.</p>
<p class="order">${esc(a.order)}</p>
<p><button class="button" data-copy="${esc(a.order)}">Copy the order</button></p>
<p>Save any picture whose light you love as <code>reference.webp</code> and a still of your film as <code>first.webp</code>. You need <a href="https://www.blender.org/download/" rel="noopener">Blender</a>, which is free, and patience: of the ${a.minutes} minutes this took, our Mac drew frames for ${Math.round(a.render_minutes)}.</p>
<p>Before the last round we asked for a few changes: no fish, a brighter boat, deeper in the water, more contrast. After ${a.rounds} rounds a fresh agent gave it ${a.score} out of 10 against that picture. You are the better judge: say what still looks fake, and send it back again.</p>
<p>Want to post it? Ask for the first and the last film side by side in one MP4.</p>
<dl class="bill"><div><dt>Made by</dt><i></i><dd>${esc(a.made_by)}</dd></div>
<div><dt>Code now</dt><i></i><dd>${a.lines} lines</dd></div>
<div><dt>Tested by us</dt><i></i><dd>${day(a.date)}</dd></div></dl>
</div>
<div class="sum">
<figure><img src="combos/first-film/still.webp" alt="The first film: a flat paper boat on flat waves" loading="lazy" width="900" height="900"><figcaption>First film</figcaption></figure>
<figure><img src="shop.webp" alt="Our night-market shop, lit warm from inside" loading="lazy" width="1980" height="900"><figcaption>One picture</figcaption></figure>
<div class="plate"><img src="combos/second-film/still.webp" alt="${esc(a.name)}: a frame of the film" loading="lazy" width="900" height="900">
<a class="button" href="combos/second-film/film.mp4" data-serve="film">Play the second film</a></div>
</div>
</section>
`;

const cook = (f, films, easy) => `<section class="cook" id="cook">
<div class="plate"><img src="combos/first-film/still.webp" alt="${esc(f.name)}: a frame of the film" loading="lazy" width="900" height="900">
<a class="button" href="combos/first-film/film.mp4" data-serve="film">Play the film</a></div>
<div>
<h2>Now cook one yourself</h2>
<p class="lead">This film is only code. We gave a coding agent the order below, word for word, and ${f.minutes} minutes later it handed back an MP4. You need a coding agent: ours was Claude Code, which comes with Claude Pro at $20 a month.</p>
<ol class="steps">
<li><h3>Start a film project</h3><p>In your terminal, with Node.js 22.20 or newer.</p><p class="type"><code>${words(f.steps[0])}</code><button class="plain" data-copy="${esc(f.steps[0])}">Copy</button></p></li>
<li><h3>Teach your agent to make films</h3><p>These skills come from the makers of Remotion.</p><p class="type"><code>${words(f.steps[1])}</code><button class="plain" data-copy="${esc(f.steps[1])}">Copy</button></p></li>
<li><h3>Open your agent in that folder and paste the order</h3><p class="order">${esc(f.order)}</p><p><button class="button" data-copy="${esc(f.order)}">Copy the order</button></p></li>
</ol>
<p>If you ask for sound, play the film and say what is wrong with it: your agent probably never heard it.</p>
<p>Then change the boat to a train, a whale or your dog, and order again.${films ? ` <a href="?kind=code#wall">See ${films} videos other people made with code</a>.` : ''}${easy ? ` <a href="?easy=1#wall">Try one of ${easy} posts that are easy to start</a>.` : ''}</p>
<dl class="bill"><div><dt>Made by</dt><i></i><dd>${esc(f.made_by)}</dd></div>
<div><dt>Code it wrote</dt><i></i><dd>${f.lines} lines</dd></div>
<div><dt>Tested by us</dt><i></i><dd>${day(f.date)}</dd></div></dl>
<p class="small">Remotion is free for one person and for companies of up to three, and on a Mac it needs macOS 15 or newer. Read the <a href="https://www.remotion.dev/docs/license" rel="noopener">Remotion licence</a> before you use it at work.</p>
</div>
</section>
${f.again ? again(f.again) : ''}

`;

const price = (t, n) => `<li><p class="line"><span>${link(t.url || t.source, t.name)}</span><i></i><span>${n ? `${n} ${n === 1 ? 'order' : 'orders'}` : 'our combos'}</span></p>${t.cost ? `<p class="cost">${esc(t.cost)}</p>` : ''}${t.free_use ? `<p>${freeUse(t, t.free_use?.always ? 'Its rule:' : 'On the free plan:')}</p>` : ''}${t.needs ? `<p>Needs: ${esc(t.needs)}</p>` : ''}</li>`;
const PRICES = [['yes', 'Free'], ['limits', 'Free, with limits'], ['no', 'Paid'], [undefined, 'Price not found']];
const FIRST = 6;
const priceBoards = (tools, used) => PRICES.map(([free, title]) => {
  const all = tools.filter((t) => (['yes', 'limits', 'no'].includes(t.free) ? t.free : undefined) === free).map((t) => price(t, used.get(t.id)));
  if (!all.length) return '';
  const rest = all.slice(FIRST);
  return `<div class="sign ${free || 'unknown'}"><h3>${title}</h3><ul>${all.slice(0, FIRST).join('\n')}</ul>${rest.length ? `<details><summary><span class="shut">Show ${rest.length} more</span><span class="opened">Show fewer</span></summary><ul>${rest.join('\n')}</ul></details>` : ''}</div>`;
}).join('\n');

// A command may wrap between its words, never inside one.
const words = (command) => command.split(' ').map((w) => `<span>${esc(w)}</span>`).join(' ');

// What the menu boards inside the shop say.
export function boards(wall) {
  const count = (label) => wall.filter((e) => e.label === label).length;
  const mystery = count('mystery');
  return { top: topTools(wall), labels: [['Recipe shared', count('shared')], ['Says it is', count('claimed')], ['Tools only', count('tools')], ...(mystery ? [['Mystery', mystery]] : []), ['Total', wall.length]].map(([a, b]) => [a, String(b)]) };
}

export const example = `<div class="slip"><p>You ask</p>
<h3>A landing page for my coffee shop, with a 3D cup.</h3>
<p>Your agent offers</p>
<dl><div><dt>Blender, baked light, Three.js</dt><dd>Looks the richest. Needs Blender installed.</dd></div>
<div><dt>React Three Fiber</dt><dd>Only code, and the easiest to change later.</dd></div>
<div><dt>A short looping film</dt><dd>Works on any phone, but can’t be turned.</dd></div></dl>
<p><b>Which one should I build?</b></p></div>`;

export function page({ wall, tools, combos, shop, brief, ask, repo, site, film, freeParts, news }) {
  const issue = web(repo) ? `<a href="${web(repo)}/issues">Open an issue</a>` : 'Open an issue';
  const home = site ? homeOf(site) : '';
  const count = (l) => wall.filter((e) => e.label === l).length;
  const orders = [...wall].sort((a, b) => !!b.ran - !!a.ran || RANK[a.label] - RANK[b.label] || !!b.recipe?.opened - !!a.recipe?.opened || b.likes - a.likes);
  const ran = wall.filter((e) => e.ran).length;
  const films = wall.filter((e) => e.byCode).length;
  const easy = wall.filter((e) => e.easy).length;
  const used = new Map();
  for (const e of wall) for (const t of e.tools) used.set(t.id, (used.get(t.id) || 0) + 1);
  const known = tools.filter((t) => used.has(t.id) || combos.some((c) => c.stack.includes(t.id))).sort((a, b) => (used.get(b.id) || 0) - (used.get(a.id) || 0));
  const choices = tools.filter((t) => used.has(t.id)).sort((a, b) => used.get(b.id) - used.get(a.id));
  const facts = { pageSize: size(shop.total), ...boards(wall) };

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>3D-FOMO: see the 3D thing, get the combo behind it</title>
<meta name="description" content="${wall.length} posts of 3D and films made with code, with the tools each author named, what we found those tools cost, and the recipe when they shared one.">
<meta property="og:title" content="3D-FOMO">
<meta property="og:description" content="See the 3D thing. Get the combo behind it.">
<meta property="og:image" content="${home}share.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">${home ? `\n<meta property="og:url" content="${home}">\n<link rel="canonical" href="${home}">` : ''}
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#230b2b">
<link rel="icon" href="icon.svg">
<link rel="preload" as="font" type="font/woff2" href="fonts/bowlby-one.woff2" crossorigin>
<link rel="stylesheet" href="style.css">
<noscript><style>.filters, .more, .count, .knobs, [data-copy], [data-share], [data-post], .note { display: none !important; }</style></noscript>
</head>
<body>
<a class="skip" href="#wall">Skip to the wall of orders</a>
<nav class="sides" aria-label="Who this is for"><a href="./" aria-current="page">People</a><a href="agents/">Agents</a></nav>
<main>
<section class="street" aria-label="The shop">
<div class="stage"><picture><source media="(max-width: 860px) and (min-height: 501px), (max-width: 860px) and (orientation: portrait)" srcset="shop-tall.webp"><img src="shop.webp" alt="A small night-market takeaway with a striped awning, a giant pink donut on the roof and a waving lucky cat on the counter" fetchpriority="high"></picture><canvas role="img" aria-label="The shop in 3D: a small night-market takeaway with a striped awning, a giant pink donut on the roof and a waving lucky cat"></canvas><div class="knobs" hidden><div class="kinds" role="radiogroup" aria-labelledby="wear"><b id="wear">Not a video. See it in</b>${[['paint', 'Paint'], ['clay', 'Clay'], ['wires', 'Wires']].map(([k, name], i) => `<label><input type="radio" name="wear" value="${k}"${i ? '' : ' checked'}><span>${name}</span></label>`).join('')}</div><button class="hold" aria-pressed="false">Pause motion</button></div><p class="enter" aria-hidden="true">Scroll to walk in</p></div>
<div class="act"><div class="spot"><div class="say">
<h1>See the 3D thing. Get the combo behind it.</h1>
<p>You saw it on X and have no idea how they made it. Here are ${wall.length} of those posts, with the tools their authors named, the prices we found, and ${count('shared')} recipes we opened.</p>
<div class="row"><a class="button" href="#orders" data-show>See the ${wall.length} posts</a>${film ? '<a href="#cook">Make your own film from code</a>' : films ? `<a href="?kind=code#wall">See ${films} videos made with code</a>` : '<a href="#kitchens">Taste our combos</a>'}</div>
<p class="note">Posts load from X, which can see that visit.</p>
</div></div></div>
<div class="act card"><div class="spot"><div class="say">
<h2>This shop is Combo No. 1</h2>
<p>We cooked this one ourselves, to see what the combo takes. A Python script models the shop in Blender, Cycles works out the light once and saves it as a picture, Three.js shows it, and GSAP walks you in as you scroll.</p>
<dl class="bill"><div><dt>Everything you downloaded</dt><i></i><dd>${facts.pageSize}</dd></div><div><dt>Live lights</dt><i></i><dd>none</dd></div></dl>
<div class="row"><button class="button" data-copy="${esc(shop.prompt)}">Copy the prompt</button></div>
</div></div></div>
<div class="act card right"><div class="spot"><div class="say">
<h2>Three boxes, one order</h2>
<p>The same brief went to three kitchens: a modelled scene, a scene made only of code, and a film. Two you can touch and one plays on anything. Open them all before you choose.</p>
<div class="row"><a class="button" href="#kitchens">Open the boxes</a></div>
</div></div></div>
<div class="act card"><div class="spot"><div class="say">
<h2>And yes, the donut</h2>
<p>Many people who learn Blender make one first. Yours can be next: the orders below say which tools you need, and what we could find out about their price.</p>
</div></div></div>
</section>

<section class="kitchens" id="kitchens">
<h2>One order, three kitchens</h2>
<p class="lead">Every combo here was built and run by us on one laptop. The sizes are measured. Each prompt describes its kitchen’s build in detail, and the film starts from the first box’s model.</p>
<p class="order">${esc(brief)}</p>
<ul class="menu">${combos.map((c) => dish(c, tools)).join('\n')}</ul>
</section>

${film ? cook(film, films, easy) : ''}<section class="wall" id="wall">
<h2>The wall of orders</h2>
<p class="lead">Tools, “What it took” and “Where the parts came from” are what the author said, in the post or on their own page. If they shared no recipe, we say so.</p>
<details class="how"><summary>What we checked ourselves</summary><p>We don’t guess what an author used. Where a card offers to measure a page, we ran that on it once, and it is not the author’s list. We opened the first ${count('shared')} recipes and wrote down what is there. ${ran ? `We ran the code of ${ran} of them ourselves, and those have our own picture.` : 'We have not run them.'} ${count('claimed')} more authors say they shared one, and we have not opened those yet. The free-plan rules come from the tool makers’ own pages, read on 24 December 2026.</p></details>
<form class="filters" aria-label="Filter the orders">
<p class="show"><label class="button"><input type="checkbox" name="posts" autocomplete="off">Show the posts on the wall</label> <span>They load from X as you scroll, so X can see that visit.</span></p>
<label class="find"><span>Find the post you saw</span><input type="search" name="q" placeholder="Paste its X link, or type a word" autocomplete="off"></label>
<fieldset class="kinds"><legend class="skip">What was made</legend>
<label><input type="radio" name="kind" value="" checked><span>Everything</span></label>
${[['video', 'Videos'], ...(films ? [['code', 'Videos made with code']] : []), ['website', 'Websites'], ['game', 'Games']].map(([k, name]) => `<label><input type="radio" name="kind" value="${k}"><span>${name}</span></label>`).join('\n')}
</fieldset>
<div class="sort"><select name="tool" aria-label="Made with"><option value="">Made with anything</option>${choices.map((t) => `<option value="${esc(t.id)}">${esc(t.name)} (${used.get(t.id)})</option>`).join('')}</select>
<label class="tick"><input type="checkbox" name="shared">Recipe shared</label>
<label class="tick"><input type="checkbox" name="free">All tools free</label>
${easy ? '<label class="tick"><input type="checkbox" name="easy">Easy to try</label>' : ''}
${count('mystery') ? '<label class="tick"><input type="checkbox" name="mystery">Mysteries too</label>' : ''}</div>
</form>
<p class="count" role="status"></p>
<p class="none" hidden>${issue} with its link, and a person will look at it. <button class="plain" type="button">Show every order</button></p>
<div class="orders" id="orders">
${orders.map((e) => ticket(e, freeParts)).join('\n')}
</div>
<p class="more"><button class="button">Show more orders</button></p>
</section>

<section class="agent">
<div><h2>Let your agent take the order</h2>
<p class="lead">Everything in this shop is also one guide for coding agents. It offers two or three really different ways to make what you want, says what each needs and costs, waits for your yes, then builds and checks it.</p>
<div class="row"><button class="button" data-copy="${esc(ask)}">Copy the line for your agent</button><a href="agents/">See the page for agents</a></div></div>
${example}
</section>

<section class="pantry">
<h2>What the tools cost</h2>
<p class="lead">Read on 24 December 2026, on the maker’s own page where we could, and each exception says so. Prices are in US dollars unless marked. They move, so open the link before you pay for anything.</p>
<div class="signs">
${news?.length ? `<div class="sign unknown parts" id="new"><h3>New in ${month(news)}</h3><ul>${[...news].sort((a, b) => b.date.localeCompare(a.date)).map((n) => `<li><p class="line"><span>${link(n.link, n.name)}</span><i></i><span>${day(n.date).replace(/ \d{4}$/, '')}</span></p><p>${esc(n.job[0].toUpperCase() + n.job.slice(1))}: ${esc(n.said)}.</p></li>`).join('\n')}</ul></div>` : ''}
${priceBoards(known, used)}
${freeParts ? `<div class="sign yes parts" id="parts"><h3>Free parts, also for paid work</h3><ul>${freeParts.map((p) => `<li><p class="line"><span>${link(p.link, p.name)}</span><i></i><span>${esc(p.job)}</span></p><p>${esc(p.said)}.</p></li>`).join('\n')}</ul></div>` : ''}
</div>
</section>
</main>
<footer>
<p>3D-FOMO is not affiliated with X, with any author on the wall, or with any tool. Posts stay on X: “Watch here”, “Show the posts” and “See the ${wall.length} posts” load them from X inside this page, and X can see that visit.</p>
<p>Something wrong, or yours and you want it off the wall? ${issue} and it goes. The code is MIT licensed, and here are the <a href="licenses.txt">licences of the fonts and code we used</a>.</p>
</footer>
<dialog aria-label="Post on X"><div class="bar"><a rel="noopener">Open on X</a><button class="plain">Close</button></div><p class="lost" role="status"></p><iframe title="Post on X"></iframe></dialog>
<script type="application/json" id="facts">${JSON.stringify(facts).replace(/</g, '\\u003c')}</script>
<script type="module" src="main.js"></script>
</body>
</html>
`;
}
