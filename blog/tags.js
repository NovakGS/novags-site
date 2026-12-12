/* Field Notes tag filter: reads each card's <ul class="note-tags">, builds the buttons, and shows the matching posts.
   Links like /blog/?tag=accuracy open with that tag picked. */
(function () {
  var list = document.querySelector('.post-list');
  var bar = document.querySelector('.tag-filter');
  var status = document.getElementById('tag-status');
  if (!list || !bar) return;

  function slug(s) { return s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''); }

  var posts = [].slice.call(list.children).map(function (li) {
    var labels = [].map.call(li.querySelectorAll('.note-tags li'), function (t) { return t.textContent.trim(); });
    return { li: li, slugs: labels.map(slug), labels: labels };
  });
  var counts = {}, names = {};
  posts.forEach(function (p) {
    p.slugs.forEach(function (s, i) { counts[s] = (counts[s] || 0) + 1; names[s] = names[s] || p.labels[i]; });
  });
  var order = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a] || names[a].localeCompare(names[b]); });
  if (!order.length) return;

  function button(s, label, n) {
    var b = document.createElement('button');
    b.type = 'button';
    b.dataset.tag = s;
    b.setAttribute('aria-pressed', 'false');
    b.appendChild(document.createTextNode(label));
    var c = document.createElement('span');
    c.className = 'n';
    c.textContent = n;
    c.setAttribute('aria-hidden', 'true');
    b.appendChild(c);
    var h = document.createElement('span');
    h.className = 'sr-only';
    h.textContent = n === 1 ? ', 1 post' : ', ' + n + ' posts';
    b.appendChild(h);
    bar.appendChild(b);
  }
  button('', 'All', posts.length);
  order.forEach(function (s) { button(s, names[s], counts[s]); });

  function apply(tag, announce) {
    if (tag && !counts[tag]) tag = '';
    [].forEach.call(bar.children, function (b) { b.setAttribute('aria-pressed', String(b.dataset.tag === tag)); });
    var shown = posts.filter(function (p) {
      var on = !tag || p.slugs.indexOf(tag) > -1;
      p.li.hidden = !on;
      p.li.classList.remove('flip');
      return on;
    });
    // Alternate image sides among the posts on screen, counting from the oldest one shown.
    for (var i = shown.length - 2; i >= 0; i -= 2) shown[i].li.classList.add('flip');
    if (announce && status) {
      status.textContent = tag ? 'Showing ' + shown.length + (shown.length === 1 ? ' post' : ' posts') + ' tagged ' + names[tag] : 'Showing all posts';
    }
    var url = new URL(location.href);
    if (tag) url.searchParams.set('tag', tag); else url.searchParams.delete('tag');
    if (url.href !== location.href) history.replaceState(null, '', url);
  }

  bar.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (b) apply(b.dataset.tag, true);
  });

  list.classList.add('js');
  bar.hidden = false;
  apply(new URLSearchParams(location.search).get('tag') || '', false);
})();
