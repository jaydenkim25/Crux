'use strict';

const configURL = 'https://p01--wordbuilder--675vggg6lnyg.code.run/browser/config.json';
const $ = selector => document.querySelector(selector);
const address = $('#address');
const tabs = [];
let active;

// Only trust the assigned browser service, never another code.run project or
// the site's launcher and game origins. Resolve it again on every reconnect.
async function browserOrigin(signal) {
  const response = await fetch(configURL, {
    signal, credentials: 'omit', redirect: 'error', cache: 'no-store', referrerPolicy: 'no-referrer'
  });
  if (!response.ok) throw new Error('Browser unavailable');
  const { runtimeOrigin } = await response.json();
  const match = typeof runtimeOrigin === 'string' &&
    /^https:\/\/([a-z](?:[a-z0-9-]{0,6}[a-z0-9])?)--wordbuilder--675vggg6lnyg\.code\.run$/.exec(runtimeOrigin);
  if (!match || match[1].includes('--') ||
      ['p01', 'launch', 'admin', 'api', 'www', 'assets', 'internal', 'root'].includes(match[1])) {
    throw new Error('Invalid browser origin');
  }
  return runtimeOrigin;
}

function webURL(value) {
  if (typeof value !== 'string' || !/^https?:\/\//i.test(value)) return '';
  try {
    const url = new URL(value);
    if (!url.hostname || url.username || url.password) return '';
    return url.href;
  } catch {
    return '';
  }
}

function destination(raw) {
  const value = raw.trim();
  if (/^https?:\/\//i.test(value)) return webURL(value);
  if (/^(?:[\w-]+\.)+[\w-]+(?::\d+)?(?:[/?#]|$)/.test(value) && !/\s/.test(value)) {
    return webURL('https://' + value);
  }
  if (!value || /^[a-z][\w+.-]*:/i.test(value)) return '';
  return 'https://duckduckgo.com/?q=' + encodeURIComponent(value);
}

function render(tab, updateAddress = false) {
  const label = 'Tab ' + (tabs.indexOf(tab) + 1);
  tab.label.textContent = label;
  tab.label.title = tab.url || label;
  tab.button.classList.toggle('active', tab === active);
  tab.label.setAttribute('aria-pressed', String(tab === active));
  if (tab.frame) tab.frame.hidden = tab !== active || !tab.ready;
  if (tab !== active) return;

  if (updateAddress || document.activeElement !== address) address.value = tab.url;
  $('#home').hidden = Boolean(tab.url);
  $('#notice').hidden = !tab.failed;
  if (tab.failed) $('#notice p').textContent = tab.status;
  $('#settings').hidden = !tab.ready;
  $('#back').disabled = tab.index === 0;
  $('#forward').disabled = tab.index === tab.history.length - 1;
  $('#reload').disabled = $('#opennew').disabled = !tab.url;
  $('#status').textContent = tab.failed ? (tab.reconnect ? 'Offline' : 'Connection failed') : tab.status;
  $('#engine').textContent = tab.engine ? tab.engine + ' · trbos' : 'Via trbos';
}

function select(tab) {
  const previous = active;
  active = tab;
  if (previous && previous !== tab) {
    previous.draft = $('#homesearch').value;
    render(previous);
  }
  if (previous !== tab) $('#homesearch').value = tab.draft || '';
  if (tab.reconnect && navigator.onLine) connect(tab);
  else render(tab, true);
  tab.button.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function disconnect(tab) {
  clearTimeout(tab.timer);
  tab.request?.abort();
  tab.request = null;
  tab.frame?.remove();
  tab.frame = null;
  tab.origin = '';
  tab.ready = tab.failed = tab.pending = tab.reconnect = false;
  tab.engine = '';
}

function closeTab(tab) {
  const index = tabs.indexOf(tab);
  disconnect(tab);
  tab.button.remove();
  tabs.splice(index, 1);
  tabs.slice(index).forEach(remaining => render(remaining));
  if (tab !== active) return;
  active = null;
  if (tabs.length) select(tabs[index] || tabs[index - 1]);
  else newTab();
}

function newTab() {
  const button = document.createElement('div');
  button.className = 'tab';
  const label = document.createElement('button');
  label.className = 'label';
  const close = document.createElement('button');
  close.className = 'close';
  close.title = 'Close tab';
  close.textContent = '×';
  button.append(label, close);
  $('#tabs').insertBefore(button, $('#addtab'));
  const tab = { button, label, history: [''], index: 0, url: '', status: 'Ready' };
  button.onclick = event => event.target === close ? closeTab(tab) : select(tab);
  tabs.push(tab);
  select(tab);
}

function send(tab, type, url) {
  tab.frame.contentWindow.postMessage({ type, url }, tab.origin);
}

function unavailable(tab) {
  const started = Boolean(tab.origin);
  const ready = tab.ready;
  disconnect(tab);
  tab.failed = true;
  tab.reconnect = !navigator.onLine;
  if (tab.reconnect) tab.status = 'Offline. Crux will retry when you reconnect.';
  else if (ready) tab.status = 'The browser stopped responding. Try again.';
  else if (started) tab.status = 'The browser did not start. Try again.';
  else tab.status = 'Browser configuration unavailable. Try again.';
  render(tab);
}

function watchNavigation(tab) {
  clearTimeout(tab.timer);
  // Give the engine time to show its own 30-second page error first.
  tab.timer = setTimeout(() => unavailable(tab), 45000);
  tab.status = 'Loading…';
}

async function connect(tab) {
  disconnect(tab);
  tab.status = 'Finding browser…';
  render(tab, true);
  const request = tab.request = new AbortController();
  function fail() {
    if (tab.request === request) unavailable(tab);
  }
  if (!navigator.onLine) return fail();
  window.addEventListener('offline', fail, { signal: request.signal });
  tab.timer = setTimeout(fail, 8000);
  try {
    const origin = await browserOrigin(request.signal);
    if (tab.request !== request) return;
    clearTimeout(tab.timer);
    tab.timer = setTimeout(fail, 30000);
    tab.status = 'Starting browser…';
    render(tab);
    tab.origin = origin;
    const frame = tab.frame = document.createElement('iframe');
    frame.className = 'runtime';
    frame.hidden = true;
    frame.title = 'Browser';
    frame.referrerPolicy = 'no-referrer';
    frame.allow = 'autoplay; fullscreen; picture-in-picture; gamepad';
    frame.onerror = fail;
    // Keep the destination out of the launch URL and send it after the handshake.
    frame.src = origin + '/';
    $('main').append(frame);
  } catch {
    fail();
  }
}

function push(tab, url) {
  if (tab.history[tab.index] === url) return;
  tab.history.length = tab.index + 1;
  tab.history.push(url);
  tab.index++;
}

function load(tab) {
  tab.url = tab.history[tab.index];
  if (!tab.url) {
    disconnect(tab);
    tab.status = 'Ready';
    $('#homesearch').value = '';
  } else if (tab.ready) {
    tab.pending = true;
    watchNavigation(tab);
    send(tab, 'crux:navigate', tab.url);
  } else if (!tab.request) {
    return connect(tab);
  }
  render(tab, true);
}

// Retry a failed connection once on a network transition. Leave connected
// tabs alone so the runtime can recover without losing their state.
window.addEventListener('online', () => {
  if (active?.failed) connect(active);
});

window.addEventListener('message', event => {
  const tab = tabs.find(t => t.frame && t.frame.contentWindow === event.source);
  if (!tab || tab.origin !== event.origin) return;
  const data = event.data;
  if (data?.type === 'browser:ready') {
    // Retry inside the runtime can replace its document in the same frame.
    if (tab.ready) {
      tab.ready = false;
      tab.status = 'Restarting browser…';
      clearTimeout(tab.timer);
      tab.timer = setTimeout(() => unavailable(tab), 30000);
      render(tab);
    }
    send(tab, 'crux:connect');
  } else if (data?.type === 'crux:ready' && !tab.ready) {
    clearTimeout(tab.timer);
    tab.request?.abort();
    tab.request = null;
    tab.ready = true;
    // The runtime's own Retry can restore a destination during startup.
    if (webURL(data.url) !== tab.url) return load(tab);
    watchNavigation(tab);
    render(tab);
  } else if (tab.ready && data?.type === 'crux:state') {
    const url = webURL(data.url);
    if (!url) return;
    tab.engine = data.engine === 'uv' ? 'Ultraviolet' : 'Scramjet';
    if (data.state === 'ready') {
      clearTimeout(tab.timer);
      // A redirect replaces the requested address. Following a link adds a page.
      if (tab.pending) tab.history[tab.index] = url;
      else push(tab, url);
      tab.url = url;
      tab.pending = false;
      tab.status = 'Page loaded';
    } else if (data.state === 'error') {
      clearTimeout(tab.timer);
      tab.pending = false;
      tab.status = 'Page unavailable';
    } else if (data.state === 'loading') {
      watchNavigation(tab);
    }
    render(tab);
  }
});

function submit(event, input) {
  event.preventDefault();
  if (!input.value.trim()) return;
  const url = destination(input.value);
  if (!url) {
    $('#status').textContent = 'Enter an HTTP or HTTPS address without credentials.';
    return;
  }
  input.blur();
  $('#homesearch').value = '';
  push(active, url);
  load(active);
}

$('#homeform').onsubmit = event => submit(event, $('#homesearch'));
$('#navform').onsubmit = event => submit(event, address);
$('#addtab').onclick = () => { newTab(); address.focus(); };
$('#homebtn').onclick = () => { push(active, ''); load(active); };
$('#back').onclick = () => { active.index--; load(active); };
$('#forward').onclick = () => { active.index++; load(active); };
$('#settings').onclick = () => send(active, 'crux:settings');
$('#reload').onclick = () => {
  if (!active.ready) return connect(active);
  watchNavigation(active);
  render(active);
  send(active, 'crux:reload');
};
$('#retry').onclick = () => connect(active);
$('#launcher').onclick = () => window.open(
  'https://trbos.github.io/#/browser?url=' + encodeURIComponent(active.url), '_blank', 'noopener,noreferrer'
);
$('#opennew').onclick = () => window.open(active.url, '_blank', 'noopener,noreferrer');
newTab();
