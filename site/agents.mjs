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

export function agentsPage({ skill, files, home, repo }) {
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
<meta property="og:image" content="${home}shop.webp">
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
