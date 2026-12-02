// Loaded with defer: HTML exists when the script runs.
(() => {
  const slider = document.querySelector('#prediction-slider');
  const output = document.querySelector('#prediction-output');
  if (!slider || !output) return;
  function update() {
    output.value = `${slider.value}°F`;
    output.textContent = output.value;
  }
  slider.addEventListener('input', update);
  slider.addEventListener('change', update);
  update();
})();
