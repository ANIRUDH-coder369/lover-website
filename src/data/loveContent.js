export const DEFAULT_PHOTOS = [
  {
    id: 1,
    src: '/photos/photo-01.jpg',
    title: 'Emerald Grace',
    caption: 'Every shade of green dims beside the warmth in your smile.',
  },
  {
    id: 2,
    src: '/photos/photo-02.jpg',
    title: 'Fearless & Radiant',
    caption: 'Cool shades, bold spirit, and effortlessly stealing my heart every single day.',
  },
  {
    id: 3,
    src: '/photos/photo-03.jpg',
    title: 'Golden Shyness',
    caption: 'That quiet, shy smile is still my favorite sight in the entire universe.',
  },
  {
    id: 4,
    src: '/photos/photo-04.jpg',
    title: 'Crimson Poetry',
    caption: 'Like poetry draped in deep red — you turn every ordinary day into magic.',
  },
  {
    id: 5,
    src: '/photos/photo-05.jpg',
    title: 'Among The Blooms',
    caption: 'Even the garden flowers lean a little closer whenever you pass by.',
  },
  {
    id: 6,
    src: '/photos/photo-06.jpg',
    title: 'Unforgettable Silhouette',
    caption: 'My eyes always find you first in every crowd, from every single angle.',
  },
  {
    id: 7,
    src: '/photos/photo-07.jpg',
    title: 'Royal Elegance',
    caption: 'True royalty never needed a crown — it shines effortlessly in your grace.',
  },
  {
    id: 8,
    src: '/photos/photo-08.jpg',
    title: 'Music In Your Bangles',
    caption: 'Every tiny chime of your bangles feels like a love song written just for me.',
  },
  {
    id: 9,
    src: '/photos/photo-09.jpg',
    title: 'Mehndi & Sunlight',
    caption: 'Henna fades in a few days, yet my love for you only grows richer with time.',
  },
  {
    id: 10,
    src: '/photos/photo-10.jpg',
    title: 'Pure Sunshine',
    caption: 'Soft white, palm shadows, and the brightest, calmest peace in my heart.',
  },
  {
    id: 11,
    src: '/photos/photo-11.jpg',
    title: 'Timeless Classic',
    caption: 'In monochrome or vibrant indigo, your beauty stops time in its tracks.',
  },
  {
    id: 12,
    src: '/photos/photo-12.jpg',
    title: 'Blush & Forever',
    caption: 'One look at you in rose & gold makes my heart skip two beats at once.',
  },
];

export const DEFAULT_LOVE_PROFILE = {
  herName: 'My Love',
  yourName: 'Yours Forever',
  togetherSince: '2024-02-14',
  headline: 'Every Beat Belongs To You',
  youtubeUrl: 'https://youtu.be/UjbrP2WfS6I',
  letterBody: `My Dearest,

If I could gather every star in the sky and shape them into a heartbeat, it still wouldn't capture how luminous you make my world.

In every laugh, every shy glance, every traditional saree and carefree adventure, you are my favorite chapter and my safest home. Thank you for filling my days with warmth, beauty, and endless love.

No matter where time carries us, every single beat of my heart is yours — today, tomorrow, and always.`,
  captions: DEFAULT_PHOTOS.map((p) => p.caption),
};

const STORAGE_KEY = 'lover_website_3d_profile_v1';

export function loadLoveProfile() {
  try {
    // Check URL hash share payload first (#love=<base64>)
    if (window.location.hash && window.location.hash.startsWith('#love=')) {
      const encoded = window.location.hash.slice('#love='.length);
      const json = decodeURIComponent(escape(atob(encoded)));
      const parsed = JSON.parse(json);
      return normalizeProfile(parsed);
    }
  } catch {
    // Ignore malformed hash
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return normalizeProfile(JSON.parse(raw));
    }
  } catch {
    // Ignore storage issues
  }

  return normalizeProfile({});
}

export function saveLoveProfile(profile) {
  const clean = normalizeProfile(profile);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota errors
  }
  return clean;
}

export function encodeShareUrl(profile) {
  const clean = normalizeProfile(profile);
  const payload = btoa(unescape(encodeURIComponent(JSON.stringify(clean))));
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#love=${payload}`;
}

function normalizeProfile(partial) {
  const captions = DEFAULT_PHOTOS.map((p, idx) =>
    typeof partial.captions?.[idx] === 'string' && partial.captions[idx].trim()
      ? partial.captions[idx].trim()
      : p.caption
  );
  return {
    herName:
      typeof partial.herName === 'string' && partial.herName.trim()
        ? partial.herName.trim()
        : DEFAULT_LOVE_PROFILE.herName,
    yourName:
      typeof partial.yourName === 'string' && partial.yourName.trim()
        ? partial.yourName.trim()
        : DEFAULT_LOVE_PROFILE.yourName,
    togetherSince:
      typeof partial.togetherSince === 'string'
        ? partial.togetherSince
        : DEFAULT_LOVE_PROFILE.togetherSince,
    headline:
      typeof partial.headline === 'string' && partial.headline.trim()
        ? partial.headline.trim()
        : DEFAULT_LOVE_PROFILE.headline,
    youtubeUrl:
      typeof partial.youtubeUrl === 'string' && partial.youtubeUrl.trim()
        ? partial.youtubeUrl.trim()
        : DEFAULT_LOVE_PROFILE.youtubeUrl,
    letterBody:
      typeof partial.letterBody === 'string' && partial.letterBody.trim()
        ? partial.letterBody.trim()
        : DEFAULT_LOVE_PROFILE.letterBody,
    captions,
  };
}
