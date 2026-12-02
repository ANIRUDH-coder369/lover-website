import './proposal.css';
import { RomanticSynth } from './src/audio/RomanticSynth.js';
import { ProposalWorld } from './proposal-world.js';
import { PROPOSAL_CONTENT } from './proposal-content.js';

const $ = (selector) => document.querySelector(selector);
const canvas = $('#proposal-canvas');
const story = $('#story');
const storyKicker = $('#chapter-label');
const storyOverline = $('#story-overline');
const storyTitle = $('#story-title');
const storyBody = $('#story-body');
const enterButton = $('#enter-button');
const continueButton = $('#continue-button');
const yesButton = $('#yes-button');
const thinkButton = $('#think-button');
const chapterActions = $('#chapter-actions');
const proposalActions = $('#proposal-actions');
const memoryHint = $('#memory-hint');
const progressFill = $('#progress-fill');
const memoryCard = $('#memory-card');
const toast = $('#toast');
const soundToggle = $('#sound-toggle');
const soundLabel = $('#sound-label');
const synth = new RomanticSynth();

let chapter = 0;
let memoryIndex = -1;
let toastTimer;

const copy = [
  {
    label: 'A little universe, just for you',
    overline: 'Somewhere in this universe...',
    title: PROPOSAL_CONTENT.openingTitle,
    body: PROPOSAL_CONTENT.openingBody,
  },
  {
    label: 'The garden',
    overline: 'Take a breath. We have all the time in the world.',
    title: PROPOSAL_CONTENT.gardenTitle,
    body: PROPOSAL_CONTENT.gardenBody,
  },
  {
    label: 'A few favorite memories',
    overline: 'Some moments stay warm forever.',
    title: PROPOSAL_CONTENT.memoriesTitle,
    body: PROPOSAL_CONTENT.memoriesBody,
  },
  {
    label: 'One question, from my heart',
    overline: PROPOSAL_CONTENT.proposalLead,
    title: PROPOSAL_CONTENT.question,
    body: PROPOSAL_CONTENT.proposalBody,
  },
  {
    label: 'Our next chapter',
    overline: 'And just like that...',
    title: PROPOSAL_CONTENT.finalMessage,
    body: `With all my love, ${PROPOSAL_CONTENT.yourName}. ♥`,
  },
];

function showToast(message) {
  toast.textContent = message;
  toast.classList.remove('is-hidden');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.add('is-hidden'), 4200);
}

let world = null;

function renderChapter(nextChapter) {
  chapter = nextChapter;
  const current = copy[chapter];
  storyKicker.textContent = current.label;
  storyOverline.textContent = current.overline;
  storyTitle.innerHTML = current.title;
  storyBody.textContent = current.body;
  story.classList.toggle('story-intro', chapter === 0);
  story.classList.toggle('story-proposal', chapter === 3);
  story.classList.toggle('story-finale', chapter === 4);
  enterButton.classList.toggle('is-hidden', chapter !== 0);
  chapterActions.classList.toggle('is-hidden', ![1, 2].includes(chapter));
  proposalActions.classList.toggle('is-hidden', chapter !== 3);
  memoryHint.classList.toggle('is-hidden', chapter !== 2);
  progressFill.style.width = `${[0, 22, 48, 76, 100][chapter]}%`;
  story.classList.remove('story-arriving');
  requestAnimationFrame(() => story.classList.add('story-arriving'));
  world?.setChapter(chapter);
}

function openMemory(index) {
  const memories = PROPOSAL_CONTENT.memories;
  memoryIndex = (index + memories.length) % memories.length;
  const memory = memories[memoryIndex];
  $('#memory-index').textContent = `MEMORY ${String(memoryIndex + 1).padStart(2, '0')} / ${String(memories.length).padStart(2, '0')}`;
  $('#memory-title').textContent = memory.title;
  $('#memory-caption').textContent = memory.caption;
  memoryCard.classList.remove('is-hidden');
  synth.playSparkleChime(659.25);
}

function closeMemory() {
  memoryCard.classList.add('is-hidden');
  world?.clearMemoryFocus();
}

$('#memory-close').addEventListener('click', closeMemory);
$('#memory-previous').addEventListener('click', () => {
  const next = (memoryIndex - 1 + PROPOSAL_CONTENT.memories.length) % PROPOSAL_CONTENT.memories.length;
  world?.focusMemory(next);
  openMemory(next);
});
$('#memory-next').addEventListener('click', () => {
  const next = (memoryIndex + 1) % PROPOSAL_CONTENT.memories.length;
  world?.focusMemory(next);
  openMemory(next);
});
memoryCard.addEventListener('click', (event) => {
  if (event.target === memoryCard) closeMemory();
});
window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeMemory();
});

try {
  world = new ProposalWorld(canvas, PROPOSAL_CONTENT.memories, {
    onMemoryOpen: openMemory,
    onHeartTransform: () => showToast('A little piece of my heart, blooming just for you.'),
  });
} catch (error) {
  console.error('The 3D proposal scene could not start.', error);
  document.body.classList.add('scene-unavailable');
  showToast('This browser could not start the 3D garden. Try a browser with WebGL enabled.');
}

enterButton.addEventListener('click', () => {
  world?.open();
  renderChapter(1);
  synth.playSparkleChime(587.33);
});
continueButton.addEventListener('click', () => {
  if (chapter === 1) {
    renderChapter(2);
    synth.playSparkleChime(659.25);
  } else if (chapter === 2) {
    renderChapter(3);
    synth.playSparkleChime(783.99);
  }
});
yesButton.addEventListener('click', () => {
  renderChapter(4);
  world?.celebrate();
  synth.playSparkleChime(987.77);
});
thinkButton.addEventListener('click', () => {
  showToast(PROPOSAL_CONTENT.maybeMessage);
  thinkButton.textContent = 'Thank you for being here ♡';
  thinkButton.disabled = true;
  synth.playSparkleChime(523.25);
});

soundToggle.addEventListener('click', () => {
  const playing = synth.toggle();
  soundToggle.setAttribute('aria-pressed', String(playing));
  soundLabel.textContent = playing ? 'Sound on' : 'Sound off';
  soundToggle.classList.toggle('sound-on', playing);
});

$('#signature').textContent = `${PROPOSAL_CONTENT.herName} · with love`;
renderChapter(0);
window.addEventListener('pagehide', () => world?.dispose());
