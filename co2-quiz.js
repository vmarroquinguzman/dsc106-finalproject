
// CO2 guessing game for the conclusion

const form = document.querySelector("#co2-guess-form");
const input = document.querySelector("#co2-guess");
const result = document.querySelector("#co2-result");
const totalLabel = document.querySelector("#co2-total");
const feedback = document.querySelector("#co2-feedback");
const grid = document.querySelector("#co2-month-grid");
const progressLabel = document.querySelector("#co2-visual-progress");
const tryAgain = document.querySelector("#co2-try-again");
const carsStat = document.querySelector(".co2-cars-stat");

const participants = 100000;
const milesPerMonth = 2;
const months = 12;
const kgPerMile = 0.4;

const annualTons =
  participants * milesPerMonth * months * kgPerMile / 1000;

const monthlyTons = annualTons / months;

const monthNames = [
    "JAN", "FEB", "MAR", "APR",
    "MAY", "JUN", "JUL", "AUG",
    "SEP", "OCT", "NOV", "DEC"
];

// Each cloud represents 80 metric tons of avoided CO2.
const cloudSVG = `
    <svg viewBox="0 0 110 78" aria-hidden="true">
        <path
        d="M28 57
            C15 57 10 48 13 37
            C16 28 24 24 34 26
            C37 13 48 8 60 11
            C72 13 78 22 79 29
            C91 27 101 35 101 45
            C101 54 94 59 82 59
            L28 59 Z"
        fill="#a4b5bf"
        stroke="#d6e2e8"
        stroke-width="2"
        />
        <text
        x="56"
        y="46"
        fill="#233d4c"
        font-size="20"
        font-weight="700"
        font-family="Inter, sans-serif"
        text-anchor="middle"
        >CO₂</text>
    </svg>
    `;

    // Build the cloud grid.
    monthNames.forEach(month => {
    const tile = document.createElement("div");
    tile.className = "co2-month";
    tile.innerHTML = `${cloudSVG}<span>${month}</span>`;
    grid.appendChild(tile);
    });

    const tiles = [...grid.querySelectorAll(".co2-month")];

    const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
    );

    let animationTimers = [];

    function stopAnimation() {
    animationTimers.forEach(clearTimeout);
    animationTimers = [];
    }

    function resetVisual() {
    stopAnimation();

    carsStat?.classList.remove("is-revealed");

    tiles.forEach(tile => {
        tile.classList.remove("is-cleared");
    });

    totalLabel.textContent = "0";
    progressLabel.textContent =
        "Make a guess to see the impact.";
    }

    function showFeedback(guess) {
    const difference = Math.abs(guess - annualTons);

    if (difference <= annualTons * 0.1) {
        feedback.textContent = "Your guess was very close!";
    } else if (guess < annualTons) {
        feedback.textContent =
        "The estimated impact is larger than your guess.";
    } else {
        feedback.textContent =
        "The estimated impact is smaller than your guess.";
    }

    progressLabel.textContent =
        "960 metric tons of CO₂ avoided over 12 months";
    }

    function revealImpact(guess) {
    resetVisual();
    result.hidden = false;

    if (reducedMotion.matches) {
        tiles.forEach(tile => tile.classList.add("is-cleared"));
        totalLabel.textContent = annualTons.toLocaleString();
        showFeedback(guess);
        carsStat?.classList.add("is-revealed");
        return;
    }

    tiles.forEach((tile, index) => {
        const timer = setTimeout(() => {
        tile.classList.add("is-cleared");

        const avoided = (index + 1) * monthlyTons;

        totalLabel.textContent = avoided.toLocaleString();
        progressLabel.textContent =
            `${index + 1} of 12 months represented`;

        if (index === 11) {
            showFeedback(guess);
            carsStat?.classList.add("is-revealed");
        }
        }, (index + 1) * 220);

        animationTimers.push(timer);
    });
    }

    form.addEventListener("submit", event => {
    event.preventDefault();

    const guess = Number(input.value);

    if (
        input.value.trim() === "" ||
        !Number.isFinite(guess) ||
        guess < 0
    ) {
        return;
    }

    revealImpact(guess);
    });

    tryAgain.addEventListener("click", () => {
    result.hidden = true;
    resetVisual();
    input.value = "";
    input.focus();
});
