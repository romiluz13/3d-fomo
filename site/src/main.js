import { room } from './path.js';
import { deal, fromSearch, pick, postIn, tall, toSearch } from './find.mjs';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const PAGE = matchMedia('(max-width: 860px)').matches ? 12 : 24;

const form = $('.filters');
const tickets = $$('.ticket');
const more = $('.more');
let shown = PAGE;

const none = $('.none');
const orders = tickets.map((el) => ({ el, id: el.dataset.id, kind: el.dataset.kind, code: !!el.dataset.code, label: el.dataset.label, free: !!el.dataset.free, easy: !!el.dataset.easy, tools: el.dataset.tools.split(' '), text: el.dataset.find }));

function chosen() {
  const f = new FormData(form);
  return { q: f.get('q'), kind: f.get('kind'), tool: f.get('tool'), shared: !!f.get('shared'), free: !!f.get('free'), easy: !!f.get('easy'), mystery: !!f.get('mystery'), posts: !!f.get('posts') };
}
const wall = $('.orders');
const X = 'https://platform.twitter.com';
const EMBED = (id) => `${X}/embed/Tweet.html?id=${id}&dnt=true&conversation=none`;
// X may be blocked, out of reach, or without the post. Its page speaks as soon as it runs, so a frame that has loaded and stays silent has failed. One failure can be a bad moment, so each post is asked for twice.
const waits = new WeakMap();
function ask(frame, id, failed, again = true) {
  const giveUp = () => {
    if (!frame.isConnected || frame.getAttribute('src') !== EMBED(id)) return;
    if (again) ask(frame, id, failed, false);
    else failed();
  };
  const wait = (ms) => {
    clearTimeout(waits.get(frame)?.timer);
    waits.set(frame, { giveUp, timer: setTimeout(giveUp, ms) });
  };
  frame.onload = () => wait(again ? 2500 : 6000);
  wait(20000);
  frame.src = EMBED(id);
}
function heard(frame, method) {
  const wait = waits.get(frame);
  if (!wait) return;
  if (method === 'twttr.private.initialized') {
    clearTimeout(wait.timer);
    frame.onload = null;
    wait.spoke = true;
  } else if (method === 'twttr.private.no_results' && wait.spoke) wait.giveUp();
}
let open = [];
let columns = [];
let laid = [];
const GAP = 27;
// A moved frame loads again, unless the browser can move it whole.
const put = (column, el, before) => (column.moveBefore && el.isConnected ? column.moveBefore(el, before) : column.insertBefore(el, before));
function lay() {
  const n = Math.max(1, Math.min(4, Math.floor((wall.clientWidth + 24) / 296)));
  if (columns.length !== n) {
    laid = [];
    columns = Array.from({ length: n }, () => document.createElement('div'));
    wall.classList.add('dealt');
    wall.prepend(...columns);
  }
  const kept = laid.every((el, i) => el === open[i]) ? laid.map((el) => columns.indexOf(el.parentNode)) : [];
  // A height is only true at the width of a column.
  open.forEach((el) => columns.includes(el.parentNode) || put(columns[0], el, null));
  while (wall.children.length > n) wall.lastChild.remove();
  const at = deal(open.map((el) => el.offsetHeight + GAP), n, kept);
  const lists = columns.map((_, c) => open.filter((_, i) => at[i] === c));
  lists.forEach((list, c) => list.forEach((el, k) => columns[c].children[k] !== el && put(columns[c], el, columns[c].children[k] || null)));
  lists.forEach((list, c) => { while (columns[c].children.length > list.length) columns[c].lastChild.remove(); });
  laid = open;
}
addEventListener('resize', lay);

// Posts load from X only once the visitor asks, and only near the screen.
const near = new IntersectionObserver((seen) => seen.forEach(({ target, isIntersecting }) => {
  if (!isIntersecting) return target.replaceChildren();
  const frame = document.createElement('iframe');
  frame.title = 'The post on X';
  target.replaceChildren(frame);
  ask(frame, target.dataset.of, () => {
    near.unobserve(target);
    const post = document.createElement('a');
    post.href = `https://x.com/i/status/${target.dataset.of}`;
    post.rel = 'noopener';
    post.textContent = 'X did not show this post here. See it on X';
    target.replaceChildren(post);
    target.style.height = 'auto';
  });
}), { rootMargin: '60% 0px' });
function posts(on) {
  wall.classList.toggle('showing', on);
  if (!on) near.disconnect();
  for (const t of tickets) {
    const has = $('.post', t);
    if (!on || !open.includes(t)) {
      if (has) near.unobserve(has);
      has?.remove();
    } else if (!has && t.dataset.id) {
      const box = document.createElement('div');
      box.className = 'post';
      box.dataset.of = t.dataset.id;
      $('.by', t).after(box);
      near.observe(box);
    }
  }
}
addEventListener('message', (e) => {
  const frame = e.origin === X && $$('.post iframe, dialog iframe').find((f) => f.contentWindow === e.source);
  if (!frame) return;
  heard(frame, e.data?.['twttr.embed']?.method);
  const height = tall(e);
  if (!height) return;
  if (frame.closest('dialog')) frame.closest('dialog').style.height = `min(${height + 64}px, calc(100vh - 2rem))`;
  else frame.parentNode.style.height = `${height}px`;
});

function sift() {
  const f = chosen();
  const match = pick(orders, f);
  open = match.slice(0, shown).map((o) => o.el);
  open.forEach((t) => (t.hidden = false));
  posts(f.posts);
  lay();
  more.hidden = match.length <= shown;
  const lost = !match.length && !!postIn(f.q);
  none.hidden = !lost;
  $('.count').textContent = match.length ? `${match.length} ${match.length === 1 ? 'order' : 'orders'}, ${open.length} shown` : lost ? 'That post isn’t on the wall yet.' : 'No orders match. Untick a box, or try another word or tool.';
}
function changed() {
  shown = PAGE;
  sift();
  const search = toSearch(chosen());
  history.replaceState(null, '', location.pathname + search + (search ? '#wall' : ''));
}
form.addEventListener('input', changed);
form.addEventListener('submit', (e) => e.preventDefault());
$('button', none).addEventListener('click', () => {
  form.reset();
  changed();
  form.q.focus();
});
const asked = fromSearch(location.search);
for (const k of ['q', 'kind', 'tool']) form[k].value = asked[k];
for (const k of ['shared', 'free', 'easy', 'mystery']) if (form[k]) form[k].checked = asked[k];
// A browser may restore the tick after a reload, and X must not see a visit nobody asked for.
form.posts.checked = false;
$$('[data-share]').forEach((b) => (b.dataset.copy = `${location.origin}${location.pathname}?q=${b.dataset.share}#wall`));
$('button', more).addEventListener('click', () => {
  const first = open.length;
  shown += PAGE;
  sift();
  open[first]?.querySelector('.by a')?.focus({ preventScroll: true });
});
sift();

const post = $('dialog');
document.addEventListener('click', async (e) => {
  const box = e.target.closest('[data-serve]');
  if (box && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
    e.preventDefault();
    serve(box);
  }
  if (e.target.closest('[data-show]') && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
    form.reset();
    form.posts.checked = true;
    changed();
    // Gliding there would rush past everything on the way.
    document.documentElement.style.scrollBehavior = 'auto';
    setTimeout(() => (document.documentElement.style.scrollBehavior = ''), 100);
  }
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.copy) {
    const was = (b.dataset.says ??= b.textContent);
    try {
      await navigator.clipboard.writeText(b.dataset.copy);
      b.textContent = 'Copied';
    } catch {
      b.textContent = 'Your browser blocked the copy';
    }
    clearTimeout(b.back);
    b.back = setTimeout(() => (b.textContent = was), 1800);
  }
  if (b.dataset.post) {
    post.style.height = '';
    $('.lost', post).textContent = '';
    $('iframe', post).hidden = false;
    $('a', post).href = `https://x.com/i/status/${b.dataset.post}`;
    post.showModal();
    ask($('iframe', post), b.dataset.post, () => {
      $('.lost', post).textContent = 'X did not show this post here. Your browser may block X, or the post may be gone.';
      $('iframe', post).hidden = true;
      $('iframe', post).removeAttribute('src');
      post.style.height = 'fit-content';
    });
  }
  if (post.contains(b)) post.close();
});
post.addEventListener('close', () => $('iframe', post).removeAttribute('src'));
post.addEventListener('click', (e) => e.target === post && post.close());

function serve(b) {
  const plate = b.closest('.plate');
  if ($('iframe, video', plate)) return;
  const live = b.dataset.serve === 'live';
  const it = document.createElement(live ? 'iframe' : 'video');
  if (live) Object.assign(it, { src: b.href, title: $('h3', b.closest('.dish')).textContent });
  else {
    Object.assign(it, { controls: true, loop: true, autoplay: true, muted: true, playsInline: true });
    // Safari asks for a film in pieces, and our host only sends whole files. So the page fetches it whole.
    fetch(b.href).then((r) => (r.ok ? r.blob() : Promise.reject())).then((film) => it.isConnected && (it.src = URL.createObjectURL(film)), () => (it.src = b.href));
  }
  if (live) {
    // The picture stays until the box has drawn itself.
    it.className = 'coming';
    b.dataset.says = b.textContent;
    b.textContent = 'Opening the box';
    const from = performance.now();
    const look = () => {
      if (!it.isConnected) return;
      if (!it.contentDocument?.querySelector('[data-ready], #still:not([hidden])') && performance.now() - from < 10000) return setTimeout(look, 40);
      it.className = '';
      b.hidden = true;
    };
    setTimeout(look);
  } else b.hidden = true;
  plate.append(it);
  it.focus();
}

// A box keeps drawing while it is open, so it closes once it leaves the screen.
const served = new IntersectionObserver((seen) => seen.forEach(({ target, isIntersecting }) => {
  if (isIntersecting) return;
  const it = $('iframe, video', target);
  if (it) URL.revokeObjectURL(it.src);
  it?.remove();
  const b = $('[data-serve]', target);
  b.hidden = false;
  if (b.dataset.says) b.textContent = b.dataset.says;
}));
$$('.plate').forEach((p) => served.observe(p));

const street = $('.street');
const stage = $('.stage');
const place = () => {
  const { down, right } = room();
  stage.style.setProperty('--down', down);
  stage.style.setProperty('--right', right);
};
place();
document.fonts.ready.then(place);
addEventListener('resize', place);
const hold = $('.hold');
const knobs = $('.knobs');
let shop;
hold.addEventListener('click', () => {
  const on = hold.getAttribute('aria-pressed') !== 'true';
  hold.setAttribute('aria-pressed', on);
  hold.textContent = on ? 'Play motion' : 'Pause motion';
  shop?.hold(on);
});
let inShop = true;
function closeShop() {
  shop = undefined;
  street.classList.remove('lit');
  knobs.hidden = true;
}
new IntersectionObserver(([e]) => ((inShop = e.isIntersecting), (knobs.hidden = !inShop || !shop)), { rootMargin: '-90% 0px 0px' }).observe(street);

try {
  const { openShop } = await import('./shop.js');
  shop = await openShop({ canvas: $('.stage canvas'), facts: JSON.parse($('#facts').textContent), onReady: () => street.classList.add('lit'), onLost: closeShop, onLook: (what) => ($(`[value=${what}]`, knobs).checked = true) });
  knobs.hidden = !inShop;
  // A browser may restore the choice after a reload.
  $('[value=paint]', knobs).checked = true;
  knobs.addEventListener('change', (e) => shop?.wear(e.target.value));
} catch (e) {
  console.warn('The live shop could not open, so the page keeps the picture.', e.message);
}
document.documentElement.classList.add('ready');
