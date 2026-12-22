const get = id => document.getElementById(id);
const video = document.querySelector('video');
const player = get('player');
const dialog = document.querySelector('dialog');
const scrub = get('scrub');
const road = get('road').getContext('2d', {alpha:false});
const glass = get('glass').getContext('2d');
glass.scale(2, 2);
const scenes = [...document.querySelectorAll('[data-start]')];
const fps = 20;
let current = 0;
let recorded = false;
const sunset = createSunset((width,height) => {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  return c;
}, projector, data);
let frame;
let playing = false;
let lastTime = 0, cursor = 0;
let mode = 'ribbon';
let reflection = false;
let resumeOnClose = false;
let hideTimer;

function timestamp(n) {
  return '00:' + String(Math.floor(n / fps)).padStart(2, '0');
}

function show(n) {
  current = Math.max(0, Math.min(n, data.length-1));
  if (recorded) {
    frame = data[current];
    road.drawImage(video, 0, 0, crop.width, crop.height);
  } else {
    frame = sunset.getFrame(current);
    sunset.scene(road, frame, current < 420 ? 0 : 1, current < 420 ? 0 : current < 780 ? 1 : 2);
  }
  redraw();
  get('mph').textContent = Math.round(frame.mph);
  get('elapsed').textContent = timestamp(current);
  scrub.value = current;
  scrub.setAttribute('aria-valuetext', timestamp(current) + ' · frame ' + data[current].id);
  get('progress').style.width = 100 * current / (data.length - 1) + '%';
  const active = scenes.findLast(button => current >= +button.dataset.start);
  for (const button of scenes) button.setAttribute('aria-current', button === active);
}

function advance(now) {
  if (!playing) return;
  cursor = (cursor + Math.max(0, now - lastTime) * fps * +get('rate').value / 1000) % data.length;
  lastTime = now;
  if (current !== Math.floor(cursor)) show(Math.floor(cursor));
  ticker = requestAnimationFrame(advance);
}

function paused() {
  return recorded ? video.paused : !playing;
}
function pause() {
  if (recorded) video.pause();
  else {
    playing = false;
    cancelAnimationFrame(ticker);
    stateChanged();
  }
}
let ticker;
function present(time, metadata) {
  if (recorded && !video.seeking && !video.paused) show(Math.round(metadata.mediaTime * fps));
  video.requestVideoFrameCallback(present);
}
function seek(n) {
  const target = Math.max(0, Math.min(n, data.length - 1));
  if (!recorded) {
    cursor = target;
    lastTime = performance.now();
    show(target);
    return;
  }
  // Hold the requested frame until the camera clip has a timeline.
  if (video.readyState < 1) {
    current = target;
    return;
  }
  // Land just inside the frame, including after repeated single-frame steps.
  video.currentTime = (target + 0.1) / fps;
}
function step(direction) {
  pause();
  const from = recorded && video.seeking ? Math.floor(video.currentTime * fps) : current;
  seek(from + direction);
}
function start() {
  if (!recorded) {
    if (playing) return;
    playing = true;
    lastTime = performance.now();
    ticker = requestAnimationFrame(advance);
    stateChanged();
    return;
  }
  video.play().catch(error => {
    if (error.name !== 'NotAllowedError' && error.name !== 'AbortError') showError();
  });
}
function toggle() {
  if (paused()) start();
  else pause();
}
function stateChanged() {
  const label = paused() ? 'Play' : 'Pause';
  get('toggle').dataset.playing = !paused();
  get('toggle').setAttribute('aria-label', label);
  get('toggle').title = label + ' (Space)';
  wakeControls();
}
function redraw() {
  const head = get('head').valueAsNumber;
  const distance = get('plane').valueAsNumber;
  if (frame) drawExperiment(glass, frame, mode, head, distance, reflection);
}
function setMode(next, mirror = false) {
  mode = next;
  reflection = mirror;
  get('sourceBadge').hidden = reflection;
  document.querySelector('.views').hidden = reflection;
  get('reflect').setAttribute('aria-pressed', reflection);
  get('reflect').textContent = reflection ? 'Back to replay' : 'Desk reflection';
  get('previewText').hidden = reflection;
  get('mirrorText').hidden = !reflection;
  get('previewSettings').hidden = mode !== 'preview';
  get('roadSettings').hidden = mode === 'preview';
  document.querySelector('.speed').hidden = mode === 'preview';
  for (const button of document.querySelectorAll('[data-mode]')) {
    button.setAttribute('aria-pressed', button.dataset.mode === mode);
  }
  redraw();
}
function changeView() {
  const head = get('head').valueAsNumber;
  const distance = get('plane').valueAsNumber;
  const error = drift(30, head, distance) * 100;
  const describe = value => Number(Math.abs(value).toFixed(1)) + ' cm' +
    (value > 0 ? ' right' : value < 0 ? ' left' : '');
  get('offset').textContent = describe(head);
  get('distance').textContent = distance + ' m';
  get('miss').textContent = describe(error);
  redraw();
}
function showError() {
  if (!recorded) return;
  setSource(false);
  get('error').textContent = 'Camera replay unavailable. Showing the animated road.';
  get('error').hidden = false;
  setTimeout(() => { get('error').hidden = true; }, 3500);
}

function setSource(camera) {
  if (camera === recorded) return;
  const resume = !paused();
  pause();
  recorded = camera;
  get('sunset').setAttribute('aria-pressed', !camera);
  get('camera').setAttribute('aria-pressed', camera);
  get('error').hidden = true;
  get('loading').hidden = !camera;
  if (location.protocol !== 'file:') {
    const url = new URL(location.href);
    if (camera) url.searchParams.set('camera','1');
    else url.searchParams.delete('camera');
    history.replaceState(null, '', url);
  }
  if (camera && (!video.src || video.error)) video.src = 'media/road.mp4';
  seek(current);
  if (resume) start();
}

get('sunset').onclick = () => setSource(false);
get('camera').onclick = () => setSource(true);
get('toggle').onclick = toggle;
get('surface').onclick = toggle;
get('previous').onclick = () => step(-1);
get('next').onclick = () => step(1);
get('rate').onchange = event => { video.playbackRate = +event.target.value; };
scrub.oninput = () => seek(+scrub.value);
for (const scene of scenes) scene.onclick = () => seek(Number(scene.dataset.cue ?? scene.dataset.start));
for (const button of document.querySelectorAll('[data-mode]')) {
  button.onclick = () => setMode(button.dataset.mode);
}
get('head').oninput = changeView;
get('plane').oninput = changeView;
window.addEventListener('resize', redraw);
get('reflect').onclick = () => setMode('preview', !reflection);

get('about').onclick = () => {
  resumeOnClose = !paused();
  pause();
  const id = data[current].id;
  const offset = (id - 2) % 1200;
  const segment = Math.floor((id - 2) / 1200);
  get('segment').textContent = segment + ' · ' + (offset / fps).toFixed(2) + ' s';
  get('sourceFrame').textContent = id;
  dialog.showModal();
};
get('close').onclick = () => dialog.close();
dialog.onclose = () => { if (resumeOnClose) start(); };

function wakeControls() {
  clearTimeout(hideTimer);
  player.classList.remove('quiet');
  if (document.fullscreenElement && !paused()) {
    hideTimer = setTimeout(() => player.classList.add('quiet'), 2400);
  }
}
function fullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else if (document.fullscreenEnabled) player.requestFullscreen();
}
get('full').hidden = !document.fullscreenEnabled;
get('full').onclick = fullscreen;
document.onfullscreenchange = () => {
  const label = document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen';
  get('full').setAttribute('aria-label', label);
  get('full').title = label + ' (F)';
  wakeControls();
};
player.onpointermove = wakeControls;
player.onpointerdown = wakeControls;
player.onfocusin = wakeControls;

document.addEventListener('keydown', event => {
  if (dialog.open || event.target.tagName === 'SELECT' || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.target.type === 'range' && event.key.startsWith('Arrow')) return;
  if (event.key === ' ' && event.target.matches('button:focus-visible')) return;
  switch (event.key.toLowerCase()) {
    case ' ': toggle(); break;
    case 'arrowleft': step(-1); break;
    case 'arrowright': step(1); break;
    case 'f': fullscreen(); break;
    case 'm': setMode('preview', !reflection); break;
    default: return;
  }
  event.preventDefault();
  wakeControls();
});

video.onplay = stateChanged;
video.onpause = stateChanged;
video.onseeked = () => {
  if (!recorded) return;
  get('loading').hidden = true;
  show(Math.floor(video.currentTime * fps + 1e-5));
};
video.onloadedmetadata = () => { if (recorded) seek(current); };
if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(present);
else video.ontimeupdate = () => {
  if (recorded && !video.paused && !video.seeking) show(Math.floor(video.currentTime * fps));
};
video.onerror = showError;
setMode('ribbon');
changeView();
seek(182);
if (new URLSearchParams(location.search).get('camera') === '1') setSource(true);
