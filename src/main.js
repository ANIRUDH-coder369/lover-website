import './styles.css';
import {
  DEFAULT_LOVE_PROFILE,
  DEFAULT_PHOTOS,
  encodeShareUrl,
  loadLoveProfile,
  saveLoveProfile,
} from './data/loveContent.js';
import { LoveWorld } from './three/LoveWorld.js';
import { RomanticSynth } from './audio/RomanticSynth.js';
import { YouTubeSongPlayer } from './audio/YouTubeSongPlayer.js';

let profile = loadLoveProfile();
const synth = new RomanticSynth();

// DOM elements
const canvas = document.getElementById('love-canvas');
const introOverlay = document.getElementById('intro-overlay');
const openHeartBtn = document.getElementById('open-heart-btn');
const introTitle = document.getElementById('intro-title');
const introSubtitle = document.getElementById('intro-subtitle');

const hudTop = document.getElementById('hud-top');
const hudBottom = document.getElementById('hud-bottom');
const hudTitle = document.getElementById('hud-title');
const hudHeadline = document.getElementById('hud-headline');
const togetherTimer = document.getElementById('together-timer');
const loveCountVal = document.getElementById('love-count-val');
const interactionHint = document.getElementById('interaction-hint');

const btnSendLove = document.getElementById('btn-send-love');
const btnBigPhotos = document.getElementById('btn-big-photos');
const btnLetter = document.getElementById('btn-letter');
const btnCustomize = document.getElementById('btn-customize');
const btnRain = document.getElementById('btn-rain');
const btnTheme = document.getElementById('btn-theme');
const btnIntroTheme = document.getElementById('btn-intro-theme');
const btnMusic = document.getElementById('btn-music');
const btnReset = document.getElementById('btn-reset');
const chapterTabs = Array.from(document.querySelectorAll('.chapter-tab'));

const memoryCard = document.getElementById('memory-card');
const memoryIndexEl = document.getElementById('memory-index');
const memoryTitleEl = document.getElementById('memory-title');
const memoryCaptionEl = document.getElementById('memory-caption');
const memoryPreviewWrap = document.getElementById('memory-preview-wrap');
const memoryPreviewImg = document.getElementById('memory-preview-img');
const memoryExpandBtn = document.getElementById('memory-expand-btn');
const memoryCloseBtn = document.getElementById('memory-close-btn');
const memoryPrevBtn = document.getElementById('memory-prev');
const memoryNextBtn = document.getElementById('memory-next');
const memoryKissBtn = document.getElementById('memory-kiss');

const bigPhotoModal = document.getElementById('big-photo-modal');
const bigPhotoClose = document.getElementById('big-photo-close');
const bigPhotoIndexEl = document.getElementById('big-photo-index');
const bigPhotoImg = document.getElementById('big-photo-img');
const bigPhotoTitleEl = document.getElementById('big-photo-title');
const bigPhotoCaptionEl = document.getElementById('big-photo-caption');
const bigPhotoPrevBtn = document.getElementById('big-photo-prev');
const bigPhotoNextBtn = document.getElementById('big-photo-next');
const bigPhotoKissBtn = document.getElementById('big-photo-kiss');

const letterModal = document.getElementById('letter-modal');
const letterClose = document.getElementById('letter-close');
const letterHeading = document.getElementById('letter-heading');
const letterBodyDisplay = document.getElementById('letter-body-display');
const letterSignature = document.getElementById('letter-signature');
const letterShowerBtn = document.getElementById('letter-shower-btn');

const customizeModal = document.getElementById('customize-modal');
const customizeClose = document.getElementById('customize-close');
const customizeForm = document.getElementById('customize-form');
const inputHerName = document.getElementById('input-her-name');
const inputYourName = document.getElementById('input-your-name');
const inputDate = document.getElementById('input-date');
const inputHeadline = document.getElementById('input-headline');
const inputLetter = document.getElementById('input-letter');
const inputYoutubeUrl = document.getElementById('input-youtube-url');
const inputSongFile = document.getElementById('input-song-file');
const songStatusLabel = document.getElementById('song-status-label');
const ytDock = document.getElementById('yt-dock');
const ytDockToggle = document.getElementById('yt-dock-toggle');
const captionsList = document.getElementById('captions-list');
const btnResetDefaults = document.getElementById('btn-reset-defaults');
const btnCopyLink = document.getElementById('btn-copy-link');
const toastEl = document.getElementById('toast');

let activePhotoIndex = -1;
let toastTimer = null;
let rainOn = true;
let musicWanted = false;
const THEME_KEY = 'lover_website_theme_v1';
let currentTheme =
  localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark';

const ytPlayer = new YouTubeSongPlayer('yt-player-mount', profile.youtubeUrl, {
  lazy: true,
  onPlayingChange: (playing) => {
    if (playing && !synth.hasCustomTrack) {
      synth.setExternalSongActive(true);
      updateMusicButtonUI(true);
    }
  },
  onError: () => {
    synth.setExternalSongActive(false);
    if (musicWanted && !synth.hasCustomTrack) {
      synth.start();
      updateMusicButtonUI(true);
    }
  },
});

function updateMusicButtonUI(playing) {
  const label = synth.hasCustomTrack ? synth.trackLabel : 'Yad Lagla';
  btnMusic.setAttribute('aria-pressed', playing ? 'true' : 'false');
  btnMusic.textContent = playing ? `♪ ${label}: On` : `♪ ${label}: Off`;
}

function startBackgroundSong() {
  musicWanted = true;
  if (synth.hasCustomTrack || ytPlayer.hasError) {
    synth.setExternalSongActive(false);
    synth.start();
  } else {
    synth.setExternalSongActive(true);
    synth.start();
    ytPlayer.play();
  }
  updateMusicButtonUI(true);
}

function stopBackgroundSong() {
  musicWanted = false;
  ytPlayer.pause();
  synth.stop();
  updateMusicButtonUI(false);
}

function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastEl.classList.add('hidden');
  }, 2600);
}

function applyProfileToUI() {
  const isCustomName =
    profile.herName && profile.herName !== DEFAULT_LOVE_PROFILE.herName;
  introTitle.textContent = isCustomName
    ? `For ${profile.herName}`
    : 'For My Forever Love';
  introSubtitle.textContent = 'Every beat of this heart belongs only to you.';
  hudTitle.textContent = isCustomName
    ? `For ${profile.herName}`
    : 'For My Love';
  hudHeadline.textContent = profile.headline;

  letterHeading.textContent = isCustomName
    ? `My Dearest ${profile.herName}`
    : 'My Dearest Love';
  letterBodyDisplay.textContent = profile.letterBody;
  letterSignature.textContent = `Forever yours, ${profile.yourName}`;
  document.title = isCustomName
    ? `For ${profile.herName} ♥`
    : 'For My Forever Love ♥';

  if (activePhotoIndex >= 0) {
    renderMemoryCard(activePhotoIndex);
  }
}

function updateTogetherClock() {
  if (!profile.togetherSince) {
    togetherTimer.textContent = 'Endless Love';
    return;
  }
  const start = new Date(`${profile.togetherSince}T00:00:00`);
  if (Number.isNaN(start.getTime())) {
    togetherTimer.textContent = 'Endless Love';
    return;
  }
  const diffMs = Math.max(0, Date.now() - start.getTime());
  const days = Math.floor(diffMs / 86400000);
  const hours = Math.floor((diffMs % 86400000) / 3600000);
  const mins = Math.floor((diffMs % 3600000) / 60000);
  const secs = Math.floor((diffMs % 60000) / 1000);
  const pad = (n) => String(n).padStart(2, '0');
  togetherTimer.textContent = `${days}d ${pad(hours)}h ${pad(mins)}m ${pad(secs)}s together ♥`;
}

function renderMemoryCard(index) {
  if (index < 0 || index >= DEFAULT_PHOTOS.length) {
    memoryCard.classList.add('hidden');
    return;
  }
  const photo = DEFAULT_PHOTOS[index];
  const label = `MEMORY ${String(index + 1).padStart(2, '0')} / ${DEFAULT_PHOTOS.length}`;
  const captionText = `"${profile.captions[index] || photo.caption}"`;

  memoryIndexEl.textContent = label;
  memoryPreviewImg.src = photo.src;
  memoryPreviewImg.alt = photo.title;
  memoryTitleEl.textContent = photo.title;
  memoryCaptionEl.textContent = captionText;
  memoryCard.classList.remove('hidden');

  if (!bigPhotoModal.classList.contains('hidden')) {
    renderBigPhotoModal(index);
  }
}

function renderBigPhotoModal(index) {
  const safeIdx =
    ((index < 0 ? 0 : index) % DEFAULT_PHOTOS.length + DEFAULT_PHOTOS.length) %
    DEFAULT_PHOTOS.length;
  const photo = DEFAULT_PHOTOS[safeIdx];
  bigPhotoIndexEl.textContent = `MEMORY ${String(safeIdx + 1).padStart(2, '0')} / ${DEFAULT_PHOTOS.length}`;
  bigPhotoImg.src = photo.src;
  bigPhotoImg.alt = photo.title;
  bigPhotoTitleEl.textContent = photo.title;
  bigPhotoCaptionEl.textContent = `"${profile.captions[safeIdx] || photo.caption}"`;
  bigPhotoModal.dataset.idx = String(safeIdx);
}

function openBigPhoto(index) {
  const targetIdx = index >= 0 ? index : 0;
  world.focusPhoto(targetIdx);
  renderBigPhotoModal(targetIdx);
  bigPhotoModal.classList.remove('hidden');
  synth.playSparkleChime(783.99);
}

// Build 3D World
const world = new LoveWorld(canvas, DEFAULT_PHOTOS, {
  onPhotoFocus: (idx) => {
    activePhotoIndex = idx;
    renderMemoryCard(idx);
    if (idx >= 0) {
      synth.playSparkleChime(659.25);
      interactionHint.classList.add('faded');
    }
  },
  onLoveCount: (count) => {
    loveCountVal.textContent = String(count);
  },
  onSpecialInteraction: (kind) => {
    if (kind === 'ring') {
      synth.playSparkleChime(1046.5);
      showToast('Will You Be Mine Forever? ♥');
    } else if (kind === 'teddy') {
      synth.playSparkleChime(783.99);
      showToast('Teddy sends a warm hug — I Love You ♥');
    } else if (kind === 'card') {
      synth.playSparkleChime(659.25);
      letterModal.classList.remove('hidden');
    }
  },
});

// Intro open interaction
openHeartBtn.addEventListener('click', () => {
  world.openExperience();
  introOverlay.classList.add('hidden');
  hudTop.classList.remove('hidden');
  hudBottom.classList.remove('hidden');
  ytDock.classList.remove('hidden-dock');

  startBackgroundSong();
  window.setTimeout(() => {
    interactionHint.classList.add('faded');
  }, 8000);
});

// Chapter mode tabs
chapterTabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    const mode = tab.dataset.mode;
    chapterTabs.forEach((t) => {
      const active = t === tab;
      t.classList.toggle('active', active);
      t.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    world.setMode(mode);
    synth.playSparkleChime(587.33);
  });
});

// Top HUD buttons
btnSendLove.addEventListener('click', () => {
  world.sendLoveSurge();
  synth.playSparkleChime(880);
});

btnBigPhotos.addEventListener('click', () => {
  openBigPhoto(activePhotoIndex >= 0 ? activePhotoIndex : 0);
});

btnReset.addEventListener('click', () => {
  world.resetView();
});

btnRain.addEventListener('click', () => {
  rainOn = !rainOn;
  world.setRainEnabled(rainOn);
  synth.setRainEnabled(rainOn);
  btnRain.setAttribute('aria-pressed', rainOn ? 'true' : 'false');
  btnRain.textContent = rainOn ? '🌧 Rain: On' : '🌧 Rain: Off';
});

function applyTheme(theme) {
  currentTheme = theme === 'light' ? 'light' : 'dark';
  const isLight = currentTheme === 'light';
  document.documentElement.dataset.theme = currentTheme;
  world.setTheme(currentTheme);

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', isLight ? '#ffeef4' : '#12030e');
  }

  const label = isLight ? '🌙 Dark' : '☀ Light';
  btnTheme.textContent = label;
  btnTheme.setAttribute('aria-pressed', isLight ? 'true' : 'false');
  btnIntroTheme.textContent = label;

  try {
    localStorage.setItem(THEME_KEY, currentTheme);
  } catch {
    // Ignore storage issues
  }
}

function toggleTheme() {
  applyTheme(currentTheme === 'light' ? 'dark' : 'light');
  showToast(
    currentTheme === 'light' ? 'Light Dawn Mode ♥' : 'Moonlit Dark Mode ♥'
  );
}

btnTheme.addEventListener('click', toggleTheme);
btnIntroTheme.addEventListener('click', toggleTheme);

btnMusic.addEventListener('click', () => {
  if (musicWanted) {
    stopBackgroundSong();
  } else {
    startBackgroundSong();
  }
});

ytDockToggle.addEventListener('click', () => {
  const isMin = ytDock.classList.toggle('minimized');
  ytDockToggle.textContent = isMin ? 'Show' : 'Hide';
});

inputSongFile.addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  ytPlayer.pause();
  synth.setExternalSongActive(false);
  synth.loadCustomFile(file);
  musicWanted = true;
  songStatusLabel.textContent = `Loaded MP3: ${file.name}`;
  updateMusicButtonUI(true);
  showToast(`Playing "${synth.trackLabel}" ♥`);
});

// Memory card controls
memoryCloseBtn.addEventListener('click', () => {
  world.clearPhotoFocus();
});

memoryPrevBtn.addEventListener('click', () => {
  const nextIdx =
    (activePhotoIndex - 1 + DEFAULT_PHOTOS.length) % DEFAULT_PHOTOS.length;
  world.focusPhoto(nextIdx);
});

memoryNextBtn.addEventListener('click', () => {
  const nextIdx = (activePhotoIndex + 1) % DEFAULT_PHOTOS.length;
  world.focusPhoto(nextIdx);
});

memoryKissBtn.addEventListener('click', () => {
  const item = world.gallery.items[activePhotoIndex];
  const pos = item ? item.root.position : undefined;
  world.sendLoveSurge(pos);
  synth.playSparkleChime(987.77);
});

memoryExpandBtn.addEventListener('click', () => {
  openBigPhoto(activePhotoIndex);
});

memoryPreviewWrap.addEventListener('click', () => {
  openBigPhoto(activePhotoIndex);
});

// Big Photo Lightbox controls
bigPhotoClose.addEventListener('click', () => {
  bigPhotoModal.classList.add('hidden');
});

bigPhotoModal.addEventListener('click', (e) => {
  if (e.target === bigPhotoModal) bigPhotoModal.classList.add('hidden');
});

bigPhotoPrevBtn.addEventListener('click', () => {
  const cur = Number(bigPhotoModal.dataset.idx || 0);
  const nextIdx = (cur - 1 + DEFAULT_PHOTOS.length) % DEFAULT_PHOTOS.length;
  world.focusPhoto(nextIdx);
  renderBigPhotoModal(nextIdx);
});

bigPhotoNextBtn.addEventListener('click', () => {
  const cur = Number(bigPhotoModal.dataset.idx || 0);
  const nextIdx = (cur + 1) % DEFAULT_PHOTOS.length;
  world.focusPhoto(nextIdx);
  renderBigPhotoModal(nextIdx);
});

bigPhotoKissBtn.addEventListener('click', () => {
  world.sendLoveSurge();
  synth.playSparkleChime(987.77);
  showToast('Sent a heart burst with love ♥');
});

// Love Letter modal
btnLetter.addEventListener('click', () => {
  letterModal.classList.remove('hidden');
  synth.playSparkleChime(659.25);
});

letterClose.addEventListener('click', () => {
  letterModal.classList.add('hidden');
});

letterModal.addEventListener('click', (e) => {
  if (e.target === letterModal) letterModal.classList.add('hidden');
});

letterShowerBtn.addEventListener('click', () => {
  letterModal.classList.add('hidden');
  world.sendLoveSurge();
  synth.playSparkleChime(880);
});

// Customize modal
function openCustomizeModal() {
  inputHerName.value = profile.herName;
  inputYourName.value = profile.yourName;
  inputDate.value = profile.togetherSince || '';
  inputHeadline.value = profile.headline;
  inputLetter.value = profile.letterBody;
  inputYoutubeUrl.value = profile.youtubeUrl || DEFAULT_LOVE_PROFILE.youtubeUrl;
  songStatusLabel.textContent = synth.hasCustomTrack
    ? `Active MP3: ${synth.trackLabel}`
    : ytPlayer.hasError
      ? 'Fallback: Built-in Yad Lagla instrumental'
      : `YouTube Track: ${ytPlayer.videoId}`;

  captionsList.innerHTML = '';
  DEFAULT_PHOTOS.forEach((photo, idx) => {
    const row = document.createElement('div');
    row.className = 'caption-row';

    const img = document.createElement('img');
    img.src = photo.src;
    img.alt = photo.title;

    const input = document.createElement('input');
    input.type = 'text';
    input.value = profile.captions[idx] || photo.caption;
    input.dataset.captionIdx = String(idx);
    input.maxLength = 160;

    row.appendChild(img);
    row.appendChild(input);
    captionsList.appendChild(row);
  });

  customizeModal.classList.remove('hidden');
}

btnCustomize.addEventListener('click', openCustomizeModal);

customizeClose.addEventListener('click', () => {
  customizeModal.classList.add('hidden');
});

customizeModal.addEventListener('click', (e) => {
  if (e.target === customizeModal) customizeModal.classList.add('hidden');
});

function readFormProfile() {
  const captionInputs = captionsList.querySelectorAll('input[data-caption-idx]');
  const captions = Array.from(captionInputs).map((el) => el.value);
  return {
    herName: inputHerName.value,
    yourName: inputYourName.value,
    togetherSince: inputDate.value,
    headline: inputHeadline.value,
    youtubeUrl: inputYoutubeUrl.value,
    letterBody: inputLetter.value,
    captions,
  };
}

customizeForm.addEventListener('submit', (e) => {
  e.preventDefault();
  profile = saveLoveProfile(readFormProfile());
  applyProfileToUI();
  updateTogetherClock();
  ytPlayer.setVideo(profile.youtubeUrl);
  customizeModal.classList.add('hidden');
  world.sendLoveSurge();
  showToast('Saved with love ♥');
});

btnResetDefaults.addEventListener('click', () => {
  profile = saveLoveProfile(DEFAULT_LOVE_PROFILE);
  applyProfileToUI();
  updateTogetherClock();
  ytPlayer.setVideo(profile.youtubeUrl);
  openCustomizeModal();
  showToast('Restored default love notes');
});

btnCopyLink.addEventListener('click', async () => {
  profile = saveLoveProfile(readFormProfile());
  applyProfileToUI();
  const url = encodeShareUrl(profile);
  try {
    await navigator.clipboard.writeText(url);
    showToast('Shareable personalized link copied ♥');
  } catch {
    window.location.hash = url.split('#')[1] || '';
    showToast('Updated URL hash — copy address bar to share ♥');
  }
});

// Keyboard shortcuts (Escape closes modals/focus, arrows step memories)
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (!bigPhotoModal.classList.contains('hidden')) {
      bigPhotoModal.classList.add('hidden');
    } else if (!customizeModal.classList.contains('hidden')) {
      customizeModal.classList.add('hidden');
    } else if (!letterModal.classList.contains('hidden')) {
      letterModal.classList.add('hidden');
    } else if (activePhotoIndex >= 0) {
      world.clearPhotoFocus();
    }
  } else if (
    (!bigPhotoModal.classList.contains('hidden') || activePhotoIndex >= 0) &&
    e.key === 'ArrowRight'
  ) {
    const cur = activePhotoIndex >= 0 ? activePhotoIndex : Number(bigPhotoModal.dataset.idx || 0);
    const nextIdx = (cur + 1) % DEFAULT_PHOTOS.length;
    world.focusPhoto(nextIdx);
    if (!bigPhotoModal.classList.contains('hidden')) renderBigPhotoModal(nextIdx);
  } else if (
    (!bigPhotoModal.classList.contains('hidden') || activePhotoIndex >= 0) &&
    e.key === 'ArrowLeft'
  ) {
    const cur = activePhotoIndex >= 0 ? activePhotoIndex : Number(bigPhotoModal.dataset.idx || 0);
    const nextIdx = (cur - 1 + DEFAULT_PHOTOS.length) % DEFAULT_PHOTOS.length;
    world.focusPhoto(nextIdx);
    if (!bigPhotoModal.classList.contains('hidden')) renderBigPhotoModal(nextIdx);
  }
});

// Initialize text, theme & live timer
applyProfileToUI();
applyTheme(currentTheme);
updateTogetherClock();
window.setInterval(updateTogetherClock, 1000);
