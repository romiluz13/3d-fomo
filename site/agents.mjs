import { askFor } from '../lib/guide.mjs';
import { esc, example, size } from './page.mjs';

const inline = (s) => esc(s)
  .replace(/`([^`]+)`/g, '<code>$1</code>')
  .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
  .replace(/\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g, '<a href="$2" rel="noopener">$1</a>');
const cells = (row, tag) => `<tr>${row.split('|').slice(1, -1).map((c) => `<${tag}>${inline(c.trim())}</${tag}>`).join('')}</tr>`;

// Only the marks our own guide uses: headings, lists, tables, paragraphs.
const markup = (text) => text.trim().split(/\n{2,}/).map((block) => {
  const lines = block.split('\n');
  const items = (mark) => lines.map((l) => `<li>${inline(l.replace(mark, ''))}</li>`).join('');
  if (/^#+ /.test(block)) return block.startsWith('# ') ? '' : `<h3>${inline(block.replace(/^#+ /, ''))}</h3>`;
  if (lines.every((l) => l.startsWith('- '))) return `<ul>${items(/^- /)}</ul>`;
  if (lines.every((l) => /^\d+\. /.test(l))) return `<ol>${items(/^\d+\. /)}</ol>`;
  if (lines.every((l) => l.startsWith('|'))) return `<div class="wide" tabindex="0" role="group" aria-label="Table"><table><thead>${cells(lines[0], 'th')}</thead><tbody>${lines.slice(2).map((l) => cells(l, 'td')).join('')}</tbody></table></div>`;
  return `<p>${inline(lines.join(' '))}</p>`;
}).join('\n');

const copy = (text, name) => `<div class="give"><code>${esc(text)}</code><button class="button" data-copy="${esc(text)}">${name}</button></div>`;

const PAIRS = { lamp: 'A page that sells a lamp', drone: 'A small drone game', greenhouse: 'A film of a greenhouse' };
const SIDES = [['with', 'With the guide'], ['without', 'Without it']];
const WORDS = ['no judge', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const word = (n) => WORDS[n] ?? String(n);
const Word = (n) => word(n)[0].toUpperCase() + word(n).slice(1);

function results(t) {
  const votes = (s) => t.judges.filter((j) => j.better === s).length;
  const mean = (side, what) => (t.judges.reduce((n, j) => n + j[side][what], 0) / t.judges.length).toFixed(1);
  const row = (name, value) => `<tr><th scope="row">${name}</th>${SIDES.map(([s]) => `<td>${value(s)}</td>`).join('')}</tr>`;
  const group = (name) => `</tbody><tbody><tr class="group"><th scope="rowgroup" colspan="3">${name}</th></tr>`;
  return `<section class="trial" id="tested">
<h2>What changes when your agent has it</h2>
<p class="lead">You get to choose before anything is built. Each request below went to a new agent with an empty folder, and it was told that the person was there to answer. We did not try the bicycle without the guide.</p>
<div class="asked">${[...new Set(t.asked.map((a) => a.request))].map((q) => `<div><h3>${esc(q)}</h3>${t.asked.filter((a) => a.request === q).map((a) => `<div class="${a.guide ? 'guided' : 'alone'}"><p><b>${a.guide ? 'With the guide' : 'Without it'}</b></p><p>${esc(a.did)}</p><blockquote>“${esc(a.quote)}”</blockquote></div>`).join('')}</div>`).join('\n')}</div>
<h2>Does it look better? Not in our test.</h2>
<p class="lead">${esc(t.made_by)} built three things twice: once with this guide, once without. This time nobody could answer its questions, and it had to stop after 45 minutes. ${Word(t.judges.length)} other agents of the same model judged pictures of the results, and did not know which was which. ${Word(votes('with'))} chose the build with the guide, ${word(votes('without'))} the build without, and ${word(votes('no difference'))} saw no difference.</p>
<div class="pairs">${Object.entries(PAIRS).map(([id, name]) => `<div><h3>${name}</h3>${SIDES.map(([s, says]) => `<figure><img src="../tested/${id}-${s}.webp" alt="${name}, made ${s} the guide" loading="lazy" width="${id === 'greenhouse' ? 720 : 960}" height="${id === 'greenhouse' ? 720 : 600}"><figcaption>${says}${id === 'lamp' ? ', switched on' : ''}</figcaption></figure>`).join('')}
<details><summary>What the judges said</summary><p>The brief: ${esc(t.briefs[id])}</p><ul>${t.judges.filter((j) => j.pair === id).map((j) => `<li>${{ with: 'Chose the one with the guide.', without: 'Chose the one without.' }[j.better] ?? 'No difference.'} <br>The worst fault with the guide: ${esc(j.with.worst)}<br>The worst fault without it: ${esc(j.without.worst)}</li>`).join('')}</ul></details></div>`).join('\n')}</div>
<div class="wide" tabindex="0" role="group" aria-label="Scores"><table><thead><tr><th scope="col">The judges’ average, out of 10</th><th scope="col">With</th><th scope="col">Without</th></tr></thead><tbody>
${row('Did what was asked', (s) => mean(s, 'asked'))}
${row('How good it looks', (s) => mean(s, 'look'))}
${row('Free of visible faults', (s) => mean(s, 'faults'))}
${group('Counted by a script, page and game')}
${row('Errors on opening', (s) => t.errors[s])}
${row('Wider than a phone', (s) => t.too_wide[s])}
${row('Stops drawing when told its tab is hidden', (s) => `${t.hidden[s].length} of 2`)}
${row('Moves less for people who ask for it', (s) => `${t.calm[s].length} of 2`)}
${group('What it cost, all three')}
${row('Minutes, with waiting', (s) => t.minutes[s])}
${row('Tokens, in millions', (s) => (t.tokens[s] / 1e6).toFixed(1))}
</tbody></table></div>
<p>With the guide it used ${Math.round((t.tokens.with / t.tokens.without - 1) * 100)}% more tokens. The lamp without the guide has no code for a hidden tab, it just comes to rest; and browsers already pause much of what a hidden tab draws. Pictures cannot show whether a game is fun. This is an anecdote with numbers from ${esc(t.date)}, not proof. The briefs, the scores and the limits of this test are in <a href="${esc(t.data)}">one file</a>. Afterwards we added four of the faults they saw to the guide, and have not tested it again.</p>
</section>`;
}

export function agentsPage({ tested, skill, files, home, repo }) {
  const body = skill.replace(/^---\n[\s\S]*?\n---\n/, '');
  const from = repo.replace('https://github.com/', '');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>3D-FOMO for agents: one line, and your agent knows how to build in 3D</title>
<meta name="description" content="A guide for coding agents that build 3D websites, games and films: two or three ways with cost and licence, a yes before building, known traps, and a check at the end.">
<meta property="og:title" content="3D-FOMO for agents">
<meta property="og:description" content="One line for your agent before it builds anything in 3D.">
<meta property="og:image" content="${home}share.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:url" content="${home}agents/">
<link rel="canonical" href="${home}agents/">
<link rel="alternate" type="text/plain" href="../llms.txt" title="The guide as plain text">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#e4342b">
<link rel="icon" href="../icon.svg">
<link rel="preload" as="font" type="font/woff2" href="../fonts/bowlby-one.woff2" crossorigin>
<link rel="stylesheet" href="../style.css">
<noscript><style>[data-copy] { display: none !important; }</style></noscript>
</head>
<body class="hatch">
<a class="skip" href="#guide">Skip to the guide</a>
<nav class="sides" aria-label="Who this is for"><a href="../">People</a><a href="./" aria-current="page">Agents</a></nav>
<main>
<section class="hand">
<div class="top"><div><h1>Give your agent the whole kitchen.</h1>
<p class="lead">Paste this line before you ask for anything in 3D. Your agent reads one page and opens the other lists only when it needs them.</p>
${copy(askFor(home), 'Copy the line')}</div>
${example}</div>
<div class="keep">
<div><h2>Keep it in one project</h2>
<p>Paste the same line into the project’s <code>AGENTS.md</code> or <code>CLAUDE.md</code>. Your agent reads that file every time it starts.</p></div>
<div><h2>Install it as a skill</h2>
${copy(`DISABLE_TELEMETRY=1 npx skills add ${from} --skill build-3d`, 'Copy the command')}
<p>For Claude Code, Codex, Cursor and others. The installer is made by Vercel and reports its use to them; the first word of the command turns that off. The skill itself sends nothing.</p></div>
</div>
</section>
${results({ ...tested, data: `${repo}/blob/main/data/with-without.json` })}
<section class="paper">
<article class="slip" id="guide">
<header><h2>What your agent reads</h2><p>This page, word for word, and the lists below it when a step needs them. <a href="../llms.txt">Plain text</a></p></header>
${markup(body)}
<h3>The lists</h3>
<dl class="bill">${files.map((f) => `<div><dt><a href="../guide/${esc(f.name)}">${esc(f.title)}</a></dt><i></i><dd>${size(f.size)}</dd></div>`).join('')}</dl>
</article>
</section>
</main>
<footer><p>MIT licensed. The recipes belong to the people who wrote them: we link to them and describe them in our own words. Something wrong, or yours and you want it out? <a href="${esc(repo)}/issues">Open an issue</a> and it goes.</p></footer>
<script type="module">
for (const b of document.querySelectorAll('[data-copy]')) {
  const name = b.textContent;
  let back;
  b.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = 'Copied'; }
    catch { b.textContent = 'Your browser blocked the copy'; }
    clearTimeout(back);
    back = setTimeout(() => (b.textContent = name), 1800);
  });
}
</script>
</body>
</html>
`;
}
