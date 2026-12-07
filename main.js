
import * as d3 from 'https://cdn.jsdelivr.net/npm/d3@7.9.0/+esm';

let turf;

const turfReady = import(
  'https://cdn.jsdelivr.net/npm/@turf/turf@7.2.0/+esm'
)
  .then(module => {
    turf = module;
  })
  .catch(error => {
    console.error('Turf failed to load:', error);
  });


// ======================================
// 1. MAPBOX ACCESS TOKEN
// ======================================

mapboxgl.accessToken = 'pk.eyJ1Ijoidm1hcnJvcXVpbmd1em1hbiIsImEiOiJjbXdkeWljcjQwMHh1MnpvZWI5dTdrOGl3In0.xo5Vd3LYeQQlubikstOSUw';


// ======================================
// 2. WEBSITE CONTROLS
// ======================================

const beforeYearSelect =
  document.querySelector('#before-year');

const afterYearSelect =
  document.querySelector('#after-year');

const beforeYearLabel =
  document.querySelector('#before-year-label');

const futureYear =
  document.querySelector('#future-year');

const beforeScenarioSelect =
  document.querySelector('#before-scenario');

const afterScenarioSelect =
  document.querySelector('#after-scenario');

const beforeScenarioLabel =
  document.querySelector('#before-scenario-label');

const afterScenarioLabel =
  document.querySelector('#after-scenario-label');

const monthSelect =
  document.querySelector('#month');

const scenarioNames = {
  ssp245: 'SSP2-4.5',
  ssp370: 'SSP3-7.0'
};


// ZIP CODE CONTROLS

const zipInput =
  document.querySelector('#zip-input');

const zipSearchButton =
  document.querySelector('#zip-search-button');

const zipResetButton =
  document.querySelector('#zip-reset-button');

const zipMessage =
  document.querySelector('#zip-message');

let zipFeatures = [];
let selectedZip = null;


// Default comparison

// Default comparison: same scenario, different years
beforeYearSelect.value = '2020';
afterYearSelect.value = '2090';

beforeScenarioSelect.value = 'ssp370';
afterScenarioSelect.value = 'ssp370';


// ======================================
// 3. INITIALIZE MAPBOX MAPS
// ======================================

const mapSettings = {
    style: "mapbox://styles/mapbox/light-v11",
    center: [-116.85, 33.02],
    zoom: 8.5,
    minZoom: 8.5,
    maxZoom: 12.5,
    maxBounds: [
      [-117.70, 32.45],
      [-115.70, 33.65]
    ]
};



// Left map

const beforeMap = new mapboxgl.Map({

  container: 'before',

  ...mapSettings,

  minZoom: 7

});


// Right map

const afterMap = new mapboxgl.Map({

  container: 'after',

  ...mapSettings,

  minZoom: 7

});

// Allow normal page scrolling over the maps.
// Users can still zoom with the map's +/- buttons.
beforeMap.scrollZoom.disable();
afterMap.scrollZoom.disable();


// Wait for the initial map load

const mapsReady = Promise.all(

  [beforeMap, afterMap].map(map =>

    new Promise(resolve => {

      if (map.loaded()) {

        resolve();

      } else {

        map.once('load', resolve);

      }

    })

  )

);


// Navigation controls

afterMap.addControl(
  new mapboxgl.NavigationControl()
);


// Draggable comparison slider

const comparison = new mapboxgl.Compare(

  beforeMap,

  afterMap,

  '#comparison-container'

);


// Briefly move the divider to demonstrate that it is draggable.
function setupSliderDemo() {
  const container = document.querySelector(
    "#comparison-container"
  );

  const prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;

  if (!container || prefersReducedMotion) return;

  let hasPlayed = false;
  let frameId = null;
  let userInteracted = false;

  container.addEventListener("pointerdown", () => {
    userInteracted = true;
    if (frameId !== null) {
      cancelAnimationFrame(frameId);
    }
  }, { once: true });

  const observer = new IntersectionObserver(entries => {
    if (
      !entries[0].isIntersecting ||
      hasPlayed ||
      userInteracted
    ) {
      return;
    }

    hasPlayed = true;
    observer.disconnect();

    const duration = 1700;
    let startTime = null;

    function animate(timestamp) {
      if (userInteracted) return;

      if (startTime === null) startTime = timestamp;

      const progress = Math.min(
        1,
        (timestamp - startTime) / duration
      );

      // Move right, then left, and return to center.
      const offset = Math.sin(progress * Math.PI * 2);
      const width = container.clientWidth;

      comparison.setSlider(
        width * (0.5 + offset * 0.16)
      );

      if (progress < 1) {
        frameId = requestAnimationFrame(animate);
      } else {
        comparison.setSlider(width * 0.5);
      }
    }

    frameId = requestAnimationFrame(animate);
  }, {
    threshold: 0.5
  });

  observer.observe(container);
}



// Log map errors

beforeMap.on('error', event => {

  console.error('Before map error:', event.error);

});

afterMap.on('error', event => {

  console.error('After map error:', event.error);

});


// ======================================
// 4. DATA CONTAINERS
// ======================================

let monthlyData = [];

let temperatureRegions = null;

let dataReady = false;


// Coordinate matching between CSV and GeoJSON

function locationKey(lat, lon) {

  return `${Number(lat).toFixed(3)},${Number(lon).toFixed(3)}`;

}


// ======================================
// 5. TEMPERATURE COLOR SCALE
// ======================================



const temperatureColor = [
  "case",
  ["==", ["get", "temperature"], null],
  "#aaaaaa",
  [
    "interpolate",
    ["linear"],
    ["get", "temperature"],
    65, "#256fa5",
    75, "#69b6db",
    85, "#f0c66d",
    95, "#eb8454",
    100, "#c8433e",
    110, "#741d38",
    115, "#741d38"
  ]
];



const temperatureColorScale = d3.scaleLinear()
  .domain([65, 75, 85, 95, 100, 110, 115])
  .range([
    '#256fa5',
    '#69b6db',
    '#f0c66d',
    '#eb8454',
    '#c8433e',
    '#741d38',
    '#741d38'
  ])
  .clamp(true);


// ======================================
// 6. ADD TEMPERATURE LAYERS
// ======================================

function addTemperatureLayer(map, geojsonData) {


  // Keep climate polygons below Mapbox's place labels.
  const firstLabelLayer = map.getStyle().layers.find(
    layer =>
      layer.type === "symbol" &&
      layer.layout?.["text-field"]
  );

  const labelLayerId = firstLabelLayer?.id;

  // Add geographic source

  map.addSource('temperature-regions', {

    type: 'geojson',

    data: structuredClone(geojsonData)

  });


  // Colored temperature regions

  map.addLayer({

    id: 'temperature-fill',

    type: 'fill',

    source: 'temperature-regions',

    paint: {

      'fill-color': temperatureColor,

      'fill-opacity': 0.7

    }

  }, labelLayerId);


  // Geographic outlines

  map.addLayer({

    id: 'temperature-outline',

    type: 'line',

    source: 'temperature-regions',

    paint: {

      'line-color': '#555555',

      'line-width': 0.5,

      'line-opacity': 0.5

    }

  }, labelLayerId);


  // ======================================
  // TEMPERATURE HOVER TOOLTIP
  // ======================================

  const temperaturePopup = new mapboxgl.Popup({

    closeButton: false,

    closeOnClick: false,

    offset: 15

  });


  // Change cursor

  map.on('mouseenter', 'temperature-fill', () => {

    map.getCanvas().style.cursor = 'pointer';

  });


  // Update tooltip

  map.on('mousemove', 'temperature-fill', event => {

    const feature = event.features[0];

    if (!feature) return;


    const rawTemp = feature.properties.temperature;

    const temp = rawTemp == null

      ? null

      : Number(rawTemp);


    const tempText =

      temp !== null && Number.isFinite(temp)

        ? `${temp.toFixed(1)}°F`

        : 'No temperature data';


    // Identify which map is being hovered over

    const isBefore = map === beforeMap;


    const year = isBefore

      ? beforeYearSelect.value

      : afterYearSelect.value;


    const month =
      monthSelect.selectedOptions[0].text;


    const scenario = isBefore

      ? beforeScenarioSelect.selectedOptions[0].text

      : afterScenarioSelect.selectedOptions[0].text;


    // Tooltip content

    const tooltipHTML = `

      <div class="temperature-tooltip">

        <h3>Projected Temperature</h3>

        <div class="tooltip-temperature">

          ${tempText}

        </div>

        <p><strong>Year:</strong> ${year}</p>

        <p><strong>Month:</strong> ${month}</p>

        <p><strong>Scenario:</strong> ${scenario}</p>

        <p class="tooltip-note">

          Average daily maximum temperature

        </p>

      </div>

    `;

      temperaturePopup
        .setLngLat(event.lngLat)
        .setHTML(tooltipHTML)
        .addTo(map);

      // Display the tooltip above both Mapbox comparison layers.
      const comparisonContainer =
        document.querySelector('#comparison-container');

      if (comparisonContainer) {
        comparisonContainer.appendChild(
          temperaturePopup.getElement()
        );
      }
    });

  // Remove tooltip

  map.on('mouseleave', 'temperature-fill', () => {

    map.getCanvas().style.cursor = '';

    temperaturePopup.remove();

  });

}


// ======================================
// 7. ZIP-CODE BOUNDARY LAYERS
// ======================================

function addZipLayers(map, geojsonData) {

  map.addSource('zipcodes', {

    type: 'geojson',

    data: geojsonData

  });


  // Draw ZIP-code outlines

  map.addLayer({

    id: 'zipcode-outlines',

    type: 'line',

    source: 'zipcodes',

    paint: {

      'line-color': '#374151',

      'line-width': 0.7,

      'line-opacity': 0.6

    }

  }, map.getStyle().layers.find(
    layer =>
      layer.type === "symbol" &&
      layer.layout?.["text-field"]
  )?.id);


  // Highlight selected ZIP code

  map.addLayer({

    id: 'zipcode-highlight',

    type: 'line',

    source: 'zipcodes',

    filter: [

      '==',

      ['to-string', ['get', 'zip']],

      ''

    ],

    paint: {

      'line-color': '#152f45',

      'line-width': 4,

      'line-opacity': 1

    }

  });

}


// Show a no-data explanation when hovering over
// uncolored areas inside San Diego at closer zoom.

function addNoDataTooltip(map) {
    const popup = new mapboxgl.Popup({
        closeButton: false,
        closeOnClick: false,
        offset: 15,
        className: "no-data-popup"
    });

    map.on("mousemove", event => {
        // Keep the county-wide view uncluttered.
        if (map.getZoom() < 10 || !dataReady || !turf) {
            popup.remove();
            return;
        }

        // Check whether the cursor is inside a ZIP polygon.
        const point = turf.point([
            event.lngLat.lng,
            event.lngLat.lat
        ]);

        const insideCountyArea = zipFeatures.some(feature =>
            turf.booleanPointInPolygon(point, feature)
        );

        if (!insideCountyArea) {
            popup.remove();
            return;
        }

        // Check whether a climate grid cell covers this point.
        const climateFeatures = map.queryRenderedFeatures(
            event.point,
            { layers: ["temperature-fill"] }
        );

        const hasTemperature = climateFeatures.some(feature => {
            const value = feature.properties?.temperature;
            return value != null &&
                value !== "" &&
                Number.isFinite(Number(value));
        });

        if (hasTemperature) {
            popup.remove();
            return;
        }

        // Show the explanation over an uncovered area.
        popup
            .setLngLat(event.lngLat)
            .setHTML(`
                <div class="no-data-message">
                    <strong>No temperature data</strong>
                    <p>
                        Temperature data is unavailable
                        for this area. Uncolored areas
                        do not indicate zero warming.
                    </p>
                </div>
            `)
            .addTo(map);
    });

    map.on("mouseleave", () => popup.remove());

    map.on("zoom", () => {
        if (map.getZoom() < 10) popup.remove();
    });
}




// ======================================
// 8. GET TEMPERATURE DATA
// ======================================

function getTemperatureGeoJSON(year, month, scenario) {

  // Match scenario to correct CSV column

  const columnNames = {

    ssp245: 'MAX_F_SSP245',

    ssp370: 'MAX_F_SSP370'

  };


  const temperatureColumn = columnNames[scenario];


  // Filter selected year and month

  const selectedRows = monthlyData.filter(row =>

    Number(row.year) === Number(year) &&

    Number(row.month) === Number(month)

  );


  // Create coordinate lookup

  const temperatureLookup = new Map();


  selectedRows.forEach(row => {

    const key = locationKey(

      row.latitude,

      row.longitude

    );


    const rawTemp = row[temperatureColumn];


    const temp = rawTemp == null || rawTemp === ''

      ? null

      : Number(rawTemp);


    temperatureLookup.set(

      key,

      temp !== null && Number.isFinite(temp)

        ? temp

        : null

    );

  });


  // Copy geographic regions

  const updatedGeoJSON =
    structuredClone(temperatureRegions);


  updatedGeoJSON.features.forEach(feature => {

    const { latitude, longitude } =
      feature.properties;


    const key =
      locationKey(latitude, longitude);


    feature.properties.temperature =

      temperatureLookup.get(key) ?? null;

  });


  return updatedGeoJSON;

}


// ======================================
// 9. UPDATE BOTH MAPS
// ======================================

function updateComparison() {

  const beforeYear =
    Number(beforeYearSelect.value);

  const afterYear =
    Number(afterYearSelect.value);


  const beforeScenario =
    beforeScenarioSelect.value;

  const afterScenario =
    afterScenarioSelect.value;


  const month =
    Number(monthSelect.value);


  // Update year labels

  beforeYearLabel.textContent = beforeYear;

  futureYear.textContent = afterYear;


  // Update scenario labels

  beforeScenarioLabel.textContent =
    scenarioNames[beforeScenario];

  afterScenarioLabel.textContent =
    scenarioNames[afterScenario];


  if (!dataReady) return;


  // LEFT MAP

  const beforeData = getTemperatureGeoJSON(

    beforeYear,

    month,

    beforeScenario

  );


  // RIGHT MAP

  const afterData = getTemperatureGeoJSON(

    afterYear,

    month,

    afterScenario

  );


  // Update both temperature layers

  beforeMap.getSource('temperature-regions')

    .setData(beforeData);


  afterMap.getSource('temperature-regions')

    .setData(afterData);

  // Update personalized statistics

  safelyUpdateZipSummary();

}


// ======================================
// 10. LOAD TEMPERATURE DATA
// ======================================

async function initializeComparison() {

  try {

    const [csvData, geojsonData, zipData] =

      await Promise.all([

        d3.csv(

          'data/loca2_monthly.csv',

          d3.autoType

        ),

        d3.json(

          'data/loca2_regions.geojson'

        ),

        d3.json(

          'data/san_diego_zipcodes.geojson'

        )

      ]);


    zipFeatures = zipData.features;

    monthlyData = csvData;

    temperatureRegions = geojsonData;


    // Wait for Mapbox

    await mapsReady;


    // Add temperature overlays

    addTemperatureLayer(

      beforeMap,

      temperatureRegions

    );


    addTemperatureLayer(

      afterMap,

      temperatureRegions

    );


    // Add ZIP boundaries

    addZipLayers(beforeMap, zipData);

    addZipLayers(afterMap, zipData);

    addNoDataTooltip(beforeMap);
    
    addNoDataTooltip(afterMap);


    dataReady = true;


    // Show default comparison

    updateComparison();

    setupSliderDemo();


    console.log(

      'Two-year comparison map ready!'

    );


  } catch (error) {

    console.error(

      'Error initializing comparison:',

      error

    );


    zipMessage.textContent =
      'Error loading climate data. Check the console.';

  }

}


// ======================================
// 11. EVENT LISTENERS
// ======================================


const MIN_YEAR = 2015;
const MAX_YEAR = 2100;

function validateComparisonYears(changedSide) {
  let before = Number(beforeYearSelect.value);
  let after = Number(afterYearSelect.value);

  // Restore valid values if an input is left empty.
  if (!Number.isInteger(before)) before = 2020;
  if (!Number.isInteger(after)) after = 2090;

  before = Math.max(MIN_YEAR, Math.min(MAX_YEAR, before));
  after = Math.max(MIN_YEAR, Math.min(MAX_YEAR, after));

  // Preserve whichever year the user just changed.
  if (before > after) {
    if (changedSide === "before") {
      after = before;
    } else {
      before = after;
    }
  }

  beforeYearSelect.value = String(before);
  afterYearSelect.value = String(after);

  // Show the current allowed range.
  beforeYearSelect.max = String(after);
  afterYearSelect.min = String(before);

  updateComparison();
}

beforeYearSelect.addEventListener("change", () => {
  validateComparisonYears("before");
});

afterYearSelect.addEventListener("change", () => {
  validateComparisonYears("after");
});

validateComparisonYears("before");




function validateComparisonScenarios(changedSide) {
  const before = beforeScenarioSelect.value;
  const after = afterScenarioSelect.value;

  // Prevent high emissions on the left
  // when intermediate emissions is on the right.
  if (before === 'ssp370' && after === 'ssp245') {
    if (changedSide === 'before') {
      afterScenarioSelect.value = 'ssp370';
    } else {
      beforeScenarioSelect.value = 'ssp245';
    }
  }

  // Disable invalid choices in the dropdowns.
  beforeScenarioSelect.querySelector(
    'option[value="ssp370"]'
  ).disabled = afterScenarioSelect.value === 'ssp245';

  afterScenarioSelect.querySelector(
    'option[value="ssp245"]'
  ).disabled = beforeScenarioSelect.value === 'ssp370';

  updateComparison();
}

beforeScenarioSelect.addEventListener('change', () => {
  validateComparisonScenarios('before');
});

afterScenarioSelect.addEventListener('change', () => {
  validateComparisonScenarios('after');
});

// Set initial dropdown restrictions.
validateComparisonScenarios('before');


monthSelect.addEventListener(

  'change',

  updateComparison

);


// ======================================
// 12. ZIP-CODE SEARCH AND ZOOM
// ======================================

function getFeatureBounds(feature) {

  const bounds = new mapboxgl.LngLatBounds();


  function addCoordinates(coordinates) {

    if (

      typeof coordinates[0] === 'number' &&

      typeof coordinates[1] === 'number'

    ) {

      bounds.extend(coordinates);

      return;

    }


    coordinates.forEach(addCoordinates);

  }


  addCoordinates(feature.geometry.coordinates);


  return bounds;

}


// Highlight selected ZIP code

function highlightZip(zip) {

  const filter = [

    '==',

    ['to-string', ['get', 'zip']],

    String(zip)

  ];


  beforeMap.setFilter(

    'zipcode-highlight',

    filter

  );


  afterMap.setFilter(

    'zipcode-highlight',

    filter

  );

}


// Search ZIP code

function searchZipCode() {

  const zip = zipInput.value.trim();


  if (!/^\d{5}$/.test(zip)) {

    zipMessage.textContent =

      'Please enter a valid five-digit ZIP code.';

    return;

  }


  if (

    !dataReady ||

    !beforeMap.getLayer('zipcode-highlight')

  ) {

    zipMessage.textContent =

      'Map data is still loading. Please try again.';

    return;

  }


  const feature = zipFeatures.find(

    f => String(f.properties.zip) === zip

  );


  if (!feature) {

    zipMessage.textContent =

      'ZIP code not found in the San Diego County dataset.';

    return;

  }


  selectedZip = zip;


  // Highlight boundary

  highlightZip(zip);


  // Zoom to ZIP code

  const bounds = getFeatureBounds(feature);


  const zoomOptions = {

    padding: 65,

    maxZoom: 13,

    duration: 1000

  };


  beforeMap.resize();

  afterMap.resize();


  beforeMap.fitBounds(bounds, zoomOptions);


  zipMessage.textContent =

    `Showing ZIP code ${zip}` +

    (feature.properties.community

      ? ` — ${feature.properties.community}`

      : '');


  // Update personalized statistics separately

  safelyUpdateZipSummary();

// Personalized neighborhood reveal

const reveal = document.querySelector(
  '#neighborhood-reveal'
);

const revealName = document.querySelector(
  '#neighborhood-reveal-name'
);

if (reveal && revealName) {
  revealName.textContent = selectedZip;
  reveal.hidden = false;

  if (!window.matchMedia(
    '(prefers-reduced-motion: reduce)'
  ).matches) {
    reveal.animate(
      [
        {
          opacity: 0,
          transform: 'translateY(20px)'
        },
        {
          opacity: 1,
          transform: 'translateY(0)'
        }
      ],
      {
        duration: 700,
        easing: 'ease-out'
      }
    );
  }
}

  // Scroll to map

  document.querySelector('#climate-explorer')

    ?.scrollIntoView({

      behavior: 'smooth',

      block: 'start'

    });

}


// Reset map

function resetZipSearch() {

  zipInput.value = '';

  selectedZip = null;

  zipMessage.textContent = '';


  const summary =
    document.querySelector('#zip-summary');


  if (summary) {

    summary.hidden = true;

  }


  if (!dataReady) return;


  const emptyFilter = [

    '==',

    ['to-string', ['get', 'zip']],

    ''

  ];
  const reveal = document.querySelector(
  '#neighborhood-reveal'
  );

  if (reveal) {
    reveal.hidden = true;
}


  beforeMap.setFilter(

    'zipcode-highlight',

    emptyFilter

  );


  afterMap.setFilter(

    'zipcode-highlight',

    emptyFilter

  );


  beforeMap.flyTo({

    center: [-116.85, 33.02],

    zoom: 8.5,

    duration: 1000

  });

}


// Search button

zipSearchButton.addEventListener(

  'click',

  searchZipCode

);


// Example ZIP-code buttons
document.querySelectorAll('.zip-example-buttons button')
  .forEach(button => {
    button.addEventListener('click', () => {
      zipInput.value = button.dataset.zip;
      searchZipCode();
    });
  });


// Enter key

zipInput.addEventListener(

  'keydown',

  event => {

    if (event.key === 'Enter') {

      searchZipCode();

    }

  }

);


// Reset button

zipResetButton.addEventListener(

  'click',

  resetZipSearch

);


// ======================================
// 13. PERSONALIZED ZIP-CODE STATISTICS
// ======================================

const zipOverlapCache = new Map();


function getZipOverlaps(zipFeature) {

  const zip =
    String(zipFeature.properties.zip);


  if (zipOverlapCache.has(zip)) {

    return zipOverlapCache.get(zip);

  }


  const overlaps = [];

  const zipBounds = turf.bbox(zipFeature);


  temperatureRegions.features.forEach(

    (cell, index) => {

      const cellBounds = turf.bbox(cell);


      // Skip cells outside ZIP code

      if (

        cellBounds[2] < zipBounds[0] ||

        cellBounds[0] > zipBounds[2] ||

        cellBounds[3] < zipBounds[1] ||

        cellBounds[1] > zipBounds[3]

      ) {

        return;

      }


      // Geographic intersection

      const intersection = turf.intersect(

        turf.featureCollection([zipFeature, cell])

      );


      if (!intersection) return;


      const overlapArea =

        turf.area(intersection);


      if (overlapArea > 0) {

        overlaps.push({

          index: index,

          area: overlapArea

        });

      }

    }

  );


  zipOverlapCache.set(zip, overlaps);


  return overlaps;

}


// ======================================
// UPDATE PERSONALIZED SUMMARY
// ======================================

function updateZipSummary() {

  const summary =
    document.querySelector('#zip-summary');


  if (!summary) return;


  if (!dataReady || !selectedZip) {

    summary.hidden = true;

    return;

  }


  const zipFeature = zipFeatures.find(

    feature =>

      String(feature.properties.zip) ===

      String(selectedZip)

  );


  if (!zipFeature) {

    summary.hidden = true;

    return;

  }


  const beforeYear =
    Number(beforeYearSelect.value);

  const afterYear =
    Number(afterYearSelect.value);

  const month =
    Number(monthSelect.value);


  const beforeScenario =
    beforeScenarioSelect.value;

  const afterScenario =
    afterScenarioSelect.value;


  const beforeData = getTemperatureGeoJSON(

    beforeYear,

    month,

    beforeScenario

  );


  const afterData = getTemperatureGeoJSON(

    afterYear,

    month,

    afterScenario

  );


  const overlaps =
    getZipOverlaps(zipFeature);

  
  // Compare the prediction to August 2100, high emissions,
  // regardless of the current Mapbox controls.

  const predictionData = getTemperatureGeoJSON(2100, 8, 'ssp370');

  let predictionWeightedTotal = 0;
  let predictionCoveredArea = 0;

  overlaps.forEach(({ index, area }) => {
    const temperature =
      predictionData.features[index].properties.temperature;

    if (Number.isFinite(temperature)) {
      predictionWeightedTotal += temperature * area;
      predictionCoveredArea += area;
    }
  });

  const projectedPredictionTemp = predictionCoveredArea > 0
    ? predictionWeightedTotal / predictionCoveredArea
    : null;

  const guess = Number(
    document.querySelector('#prediction-slider').value
  );

  document.querySelector('#prediction-guess-result').textContent =
    `${guess}°F`;

  document.querySelector('#prediction-actual-result').textContent =
    projectedPredictionTemp === null
      ? 'N/A'
      : `${projectedPredictionTemp.toFixed(1)}°F`;

  const predictionAccuracy =
    document.querySelector('#prediction-accuracy');

  if (projectedPredictionTemp === null) {
    predictionAccuracy.textContent =
      'No temperature projection is available for this ZIP code.';
  } else {
    const difference = guess - projectedPredictionTemp;

    predictionAccuracy.textContent =
      Math.abs(difference) < 0.05
        ? 'Your prediction matched the projection!'
        : `Your prediction was ${Math.abs(difference).toFixed(1)}°F ` +
          `${difference > 0 ? 'higher' : 'lower'} than the projection.`;
  }



  let beforeTotal = 0;

  let afterTotal = 0;

  let totalArea = 0;


  // Calculate area-weighted averages

  overlaps.forEach(overlap => {

    const beforeTemp =

      beforeData.features[overlap.index]

        .properties.temperature;


    const afterTemp =

      afterData.features[overlap.index]

        .properties.temperature;


    if (

      Number.isFinite(beforeTemp) &&

      Number.isFinite(afterTemp)

    ) {

      beforeTotal +=

        beforeTemp * overlap.area;


      afterTotal +=

        afterTemp * overlap.area;


      totalArea += overlap.area;

    }

  });


  const beforeTemp = totalArea > 0

    ? beforeTotal / totalArea

    : null;


  const afterTemp = totalArea > 0

    ? afterTotal / totalArea

    : null;


  const difference = totalArea > 0

    ? afterTemp - beforeTemp

    : null;


  // LOCATION

  const community =

    zipFeature.properties.community;


  document.querySelector('#summary-location')

    .textContent = community

      ? `${community} · ZIP ${selectedZip}`

      : `ZIP ${selectedZip}`;


  // SELECTED MONTH

  const monthName =

    monthSelect.selectedOptions[0].text;


  document.querySelector('#summary-context')

    .textContent =

      `Projected temperatures for ${monthName}`;


  // SELECTED YEARS AND SCENARIOS

  document.querySelector('#summary-before-year')

    .textContent =

      `${beforeYear} · ${scenarioNames[beforeScenario]}`;


  document.querySelector('#summary-after-year')

    .textContent =

      `${afterYear} · ${scenarioNames[afterScenario]}`;


  // TEMPERATURES

  document.querySelector('#summary-before-temp')

    .textContent = beforeTemp === null

      ? 'N/A'

      : `${beforeTemp.toFixed(1)}°F`;


  document.querySelector('#summary-after-temp')

    .textContent = afterTemp === null

      ? 'N/A'

      : `${afterTemp.toFixed(1)}°F`;


    // UPDATE TWO-BAR TEMPERATURE COMPARISON

    // Use the same fixed temperature scale for both bars.
    const BAR_MIN = 60;
    const BAR_MAX = 130;

    function getBarWidth(temperature) {
      if (!Number.isFinite(temperature)) {
        return 0;
      }

      const percentage =
        ((temperature - BAR_MIN) / (BAR_MAX - BAR_MIN)) * 100;

      return Math.max(0, Math.min(100, percentage));
    }

    document.querySelector('#summary-before-bar')
      .style.width = `${getBarWidth(beforeTemp)}%`;

    document.querySelector('#summary-after-bar')
      .style.width = `${getBarWidth(afterTemp)}%`;

    
    // Match temperature values and bars to the Mapbox color scale.

    function applyTemperatureColor(temperature, valueId, barId) {
      const color = Number.isFinite(temperature)
        ? temperatureColorScale(temperature)
        : '#91a5b7';

      document.querySelector(valueId).style.color = color;
      document.querySelector(barId).style.backgroundColor = color;
    }

    applyTemperatureColor(
      beforeTemp,
      '#summary-before-temp',
      '#summary-before-bar'
    );

    applyTemperatureColor(
      afterTemp,
      '#summary-after-temp',
      '#summary-after-bar'
    );

    // TEMPERATURE DIFFERENCE

  const differenceElement =
    document.querySelector('#summary-difference');

  const changeText = {
  set textContent(value) {
    // The annotation now provides the explanation.
  }
};


  differenceElement.classList.remove(

    'warmer',

    'cooler'

  );


  if (difference === null) {

    differenceElement.textContent = 'N/A';

    changeText.textContent = 'Insufficient data';

  } else {

    const roundedDifference =

      Number(difference.toFixed(1));


    differenceElement.textContent =

      `${roundedDifference > 0 ? '+' : ''}` +

      `${roundedDifference.toFixed(1)}°F`;


    if (roundedDifference > 0) {

      differenceElement.classList.add('warmer');

      changeText.textContent = 'Warmer';

    } else if (roundedDifference < 0) {

      differenceElement.classList.add('cooler');

      changeText.textContent = 'Cooler';

    } else {

      changeText.textContent =

        'No difference at displayed precision';

    }

  }

// DYNAMIC TEMPERATURE ANNOTATION


    // DYNAMIC TEMPERATURE ANNOTATION

    const annotation =
      document.querySelector('#temperature-annotation');

    if (annotation) {
      const locationName = community || `ZIP ${selectedZip}`;

      const beforeScenarioName =
        beforeScenario === 'ssp370'
          ? 'high-emissions'
          : 'intermediate-emissions';

      const afterScenarioName =
        afterScenario === 'ssp370'
          ? 'high-emissions'
          : 'intermediate-emissions';

      if (difference === null) {
        annotation.textContent =
          `Insufficient data to compare projected temperatures ` +
          `for ${locationName}.`;
      } else {
        const changeDescription =
          difference > 0 ? 'increase'
          : difference < 0 ? 'decrease'
          : 'change';

        const scenarioDescription =
          beforeScenario === afterScenario
            ? `Under the ${beforeScenarioName} scenario, `
            : `Comparing the ${beforeScenarioName} scenario ` +
              `with the ${afterScenarioName} scenario, `;

        annotation.textContent =
          `${scenarioDescription}${locationName}'s projected ` +
          `monthly average daily high temperature shows a ` +
          `${changeDescription} between ${beforeYear} and ${afterYear}.`;
      }
    }

  // Geographic coverage

  const coverage = Math.min(

    100,

    totalArea / turf.area(zipFeature) * 100

  );


  document.querySelector('#summary-note')

    .textContent =

      `Area-weighted estimate of monthly average ` +

      `daily maximum temperatures using LOCA2. ` +

      `${coverage.toFixed(0)}% of the ZIP-code area ` +

      `has data for both selected projections. ` +

      `These are regional projections, not exact ` +

      `neighborhood forecasts.`;

  const scrollCue = document.querySelector('#map-scroll-cue');

  if (scrollCue) {
    scrollCue.hidden = false;
  }

  summary.hidden = false;

}


// ======================================
// 14. SAFE STATISTICS UPDATE
// ======================================

async function safelyUpdateZipSummary() {

  await turfReady;


  try {

    updateZipSummary();

  } catch (error) {

    console.error('ZIP summary error:', error);


    const summary =

      document.querySelector('#zip-summary');


    if (summary) {

      summary.hidden = true;

    }

  }

}


// ======================================
// RESET MAP CAMERA TO SAN DIEGO COUNTY
// ======================================

const mapResetViewButton =
  document.querySelector('#map-reset-view');

mapResetViewButton.addEventListener('click', () => {

  // Return to the original county view
  // Mapbox Compare synchronizes the two maps
  beforeMap.flyTo({
    center: [-116.85, 33.02],
    zoom: 8.5,
    bearing: 0,
    pitch: 0,
    duration: 1000
  });

});

// ======================================
// 15. INITIALIZE EVERYTHING
// ======================================

initializeComparison();


// Keep maps correctly sized

const comparisonContainer =

  document.querySelector('#comparison-container');


if (

  comparisonContainer &&

  typeof ResizeObserver !== 'undefined'

) {

  const observer = new ResizeObserver(() => {

    beforeMap.resize();

    afterMap.resize();

  });


  observer.observe(comparisonContainer);

}
