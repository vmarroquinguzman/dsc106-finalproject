// =========================================
// PERSONAL STORYTELLING TRANSITION
// =========================================

const personalSection = document.querySelector(
  '.personal-transition'
);

const reducedMotion = window.matchMedia(
  '(prefers-reduced-motion: reduce)'
).matches;

if (personalSection && !reducedMotion) {

  personalSection.classList.add('is-enhanced');

  const lines = personalSection.querySelectorAll(
    '.personal-line'
  );

  const arrow = personalSection.querySelector(
    '.personal-arrow'
  );

  function updatePersonalStory() {

    const rect = personalSection.getBoundingClientRect();

    const distance = Math.max(
      1,
      personalSection.offsetHeight - window.innerHeight
    );

    const progress = Math.max(
      0,
      Math.min(1, -rect.top / distance)
    );

    lines.forEach((line, index) => {

      const threshold = index * 0.30;

      line.classList.toggle(
        'is-visible',
        progress >= threshold
      );

    });

    arrow?.classList.toggle(
      'is-visible',
      progress >= 0.85
    );

  }

  window.addEventListener(
    'scroll',
    updatePersonalStory,
    { passive: true }
  );

  window.addEventListener(
    'resize',
    updatePersonalStory
  );

  updatePersonalStory();
}
// =========================================
// COAST TO DESERT — REGIONAL JOURNEY
// =========================================

const journey = document.querySelector(
  '#regional-journey'
);

if (journey && !reducedMotion) {

  const track = journey.querySelector(
    '.regional-grid'
  );

  const viewport = journey.querySelector(
    '.regional-journey-window'
  );

  const progressFill = document.querySelector(
    '#journey-progress-fill'
  );

  if (track && viewport) {

    journey.classList.add('is-enhanced');

    function updateRegionalJourney() {

      if (window.innerWidth <= 700) {
        track.style.transform = 'none';
        return;
      }

      const rect = journey.getBoundingClientRect();

      const distance = Math.max(
        1,
        journey.offsetHeight - window.innerHeight
      );

      const progress = Math.max(
        0,
        Math.min(1, -rect.top / distance)
      );

      const travelDistance = Math.max(
        0,
        track.scrollWidth - viewport.clientWidth
      );

      track.style.transform =
        `translateX(${-progress * travelDistance}px)`;

      if (progressFill) {
        progressFill.style.width =
          `${progress * 100}%`;
      }

    }

    let framePending = false;

    function scheduleJourneyUpdate() {

      if (framePending) return;

      framePending = true;

      requestAnimationFrame(() => {
        updateRegionalJourney();
        framePending = false;
      });

    }

    window.addEventListener(
      'scroll',
      scheduleJourneyUpdate,
      { passive: true }
    );

    window.addEventListener(
      'resize',
      scheduleJourneyUpdate
    );

    updateRegionalJourney();

  }
}
// =========================================
// FINAL SLOGAN — LETTER BY LETTER
// =========================================

const finalSlogan = document.querySelector('#final-slogan');

if (
  finalSlogan &&
  !window.matchMedia('(prefers-reduced-motion: reduce)').matches &&
  'IntersectionObserver' in window
) {

  let letterIndex = 0;

  const sloganWords = [
    { text: 'You', italic: true },
    { text: 'make', italic: false },
    { text: 'a', italic: false },
    { text: 'difference.', italic: false }
  ];

  finalSlogan.textContent = '';

  sloganWords.forEach((word, wordIndex) => {

    const wordElement = document.createElement(
      word.italic ? 'em' : 'span'
    );

    wordElement.classList.add('slogan-word');

    wordElement.setAttribute('aria-hidden', 'true');

    Array.from(word.text).forEach(letter => {

      const letterElement = document.createElement('span');

      letterElement.classList.add('slogan-letter');

      letterElement.textContent = letter;

      letterElement.style.setProperty(
        '--letter-index',
        letterIndex
      );

      wordElement.appendChild(letterElement);

      letterIndex++;

    });

    finalSlogan.appendChild(wordElement);

    if (wordIndex < sloganWords.length - 1) {

      finalSlogan.appendChild(
        document.createTextNode(' ')
      );

    }

  });

  finalSlogan.classList.add('is-ready');

  const sloganObserver = new IntersectionObserver(

    (entries, observer) => {

      entries.forEach(entry => {

        if (entry.isIntersecting) {

          finalSlogan.classList.add('is-visible');

          observer.unobserve(entry.target);

        }

      });

    },

    {
      threshold: 0.35
    }

  );

  sloganObserver.observe(finalSlogan);

}