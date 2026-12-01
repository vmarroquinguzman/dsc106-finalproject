
import * as d3 from 'https://cdn.jsdelivr.net/npm/d3@7/+esm';

// Source: NASA POWER NEX-GDDP-CMIP6
// Climate model: GFDL-ESM4
// 16 sampled locations in the San Diego region.
//
// Each annual value averages June–September daily
// maximum temperatures across the 16 locations.
//
// The chart uses a trailing 10-year average to
// highlight long-term climate trends.

const DATA_URL = 'data/regional_monthly.csv';

const chartRoot = document.querySelector('#trajectory-chart');
const annotationRoot = document.querySelector('#trajectory-annotation');

// Three emissions scenarios
const pathways = [
    {
        key: 'low',
        field: 'MAX_F_SSP126',
        label: 'Low emissions',
        code: 'SSP1-2.6',
        color: '#69b6db'
    },
    {
        key: 'mid',
        field: 'MAX_F_SSP245',
        label: 'Intermediate emissions',
        code: 'SSP2-4.5',
        color: '#f3c17c'
    },
    {
        key: 'high',
        field: 'MAX_F_SSP370',
        label: 'High emissions',
        code: 'SSP3-7.0',
        color: '#ff8257'
    }
    ];


    // =====================================
    // PROCESS REGIONAL TEMPERATURE DATA
    // =====================================

    function processData(rows) {

    // Only include summer months: June–September.
    const summer = rows.filter(d =>
        [6, 7, 8, 9].includes(+d.MO)
    );

    // Calculate one summer average per year and scenario.
    const byYear = d3.rollups(
        summer,

        values => {

        // Check that all 16 locations and four
        // summer months are represented.
        const uniquePoints = new Set(
            values.map(d => `${d.latitude},${d.longitude}`)
        );

        if (values.length !== 64 || uniquePoints.size !== 16) {
            throw new Error(
            `Incomplete summer data for ${values[0]?.YEAR}`
            );
        }

        const result = {
            year: +values[0].YEAR
        };

        for (const pathway of pathways) {

            if (values.some(d =>
            !Number.isFinite(+d[pathway.field])
            )) {
            throw new Error(
                `Missing ${pathway.code} temperature in ${result.year}`
            );
            }

            result[pathway.key] = d3.mean(
            values,
            d => +d[pathway.field]
            );
        }

        return result;
        },

        d => +d.YEAR
    )
        .map(([year, values]) => ({
        ...values,
        year
        }))
        .sort((a, b) => a.year - b.year);

    // Confirm complete coverage from 2015 to 2100.
    if (
        byYear.length !== 86 ||
        byYear[0].year !== 2015 ||
        byYear[byYear.length - 1].year !== 2100
    ) {
        throw new Error(
        'Expected complete annual data from 2015 to 2100'
        );
    }

    // Calculate trailing 10-year averages.
    //
    // For example:
    // 2024 = average of 2015–2024
    // 2100 = average of 2091–2100

    const smoothed = byYear.slice(9).map((d, index) => {

        const decade = byYear.slice(index, index + 10);

        const result = {
        year: d.year
        };

        for (const pathway of pathways) {
        result[pathway.key] = d3.mean(
            decade,
            value => value[pathway.key]
        );
        }

        return result;
    });

    return smoothed;
    }


    // =====================================
    // DRAW D3 TRAJECTORY CHART
    // =====================================

    function renderChart(series) {

    if (!chartRoot) return;

    chartRoot.replaceChildren();

    const width = Math.max(320, chartRoot.clientWidth);
    const compact = width < 620;

    const height = compact ? 395 : 420;

    const margin = {
        top: 28,
        right: compact ? 18 : 185,
        bottom: 60,
        left: 62
    };

    const plotWidth = width - margin.left - margin.right;
    const plotHeight = height - margin.top - margin.bottom;

    // Determine axis ranges from actual data.
    const years = d3.extent(series, d => d.year);

    const temperatures = pathways.flatMap(pathway =>
        series.map(d => d[pathway.key])
    );

    const minTemp =
        Math.floor((d3.min(temperatures) - 1) / 2) * 2;

    const maxTemp =
        Math.ceil((d3.max(temperatures) + 1) / 2) * 2;

    // X-axis: years
    const x = d3.scaleLinear()
        .domain(years)
        .range([0, plotWidth]);

    // Y-axis: summer temperature
    const y = d3.scaleLinear()
        .domain([minTemp, maxTemp])
        .range([plotHeight, 0]);

    // Create SVG
    const svg = d3.select(chartRoot)
        .append('svg')
        .attr('viewBox', `0 0 ${width} ${height}`)
        .attr('role', 'img')
        .attr(
        'aria-label',
        'Line chart showing projected summer temperatures ' +
        'in the San Diego region under low, intermediate, ' +
        'and high emissions scenarios from 2024 to 2100.'
        );

    const g = svg.append('g')
        .attr(
        'transform',
        `translate(${margin.left},${margin.top})`
        );

    const axisColor = '#b8c7d5';

    // =====================================
    // GRIDLINES
    // =====================================

    const grid = g.append('g')
        .attr('class', 'trajectory-grid')
        .call(
        d3.axisLeft(y)
            .ticks(5)
            .tickSize(-plotWidth)
            .tickFormat('')
        );

    grid.selectAll('line')
        .attr('stroke', '#425869')
        .attr('stroke-dasharray', '3 5')
        .attr('opacity', 0.55);

    grid.select('.domain').remove();

    // =====================================
    // AXES
    // =====================================

    const tickYears = [
        2024, 2040, 2060, 2080, 2100
    ];

    const xAxis = g.append('g')
        .attr(
        'transform',
        `translate(0,${plotHeight})`
        )
        .call(
        d3.axisBottom(x)
            .tickValues(tickYears)
            .tickFormat(d3.format('d'))
            .tickSizeOuter(0)
        );

    const yAxis = g.append('g')
        .call(
        d3.axisLeft(y)
            .ticks(5)
            .tickFormat(d => `${d}°F`)
            .tickSizeOuter(0)
        );

    // Style axes
    for (const axis of [xAxis, yAxis]) {

        axis.selectAll('text')
        .attr('fill', axisColor)
        .attr('font-size', compact ? 10 : 12);

        axis.selectAll('line, path')
        .attr('stroke', '#668095');
    }

    // X-axis label
    g.append('text')
        .attr('x', plotWidth / 2)
        .attr('y', plotHeight + 45)
        .attr('text-anchor', 'middle')
        .attr('fill', '#d5e0e9')
        .attr('font-size', compact ? 10 : 12)
        .text('Year (end of 10-year average)');

    // Y-axis description
    g.append('text')
        .attr('x', 0)
        .attr('y', -12)
        .attr('fill', '#d5e0e9')
        .attr('font-size', compact ? 10 : 12)
        .text('Summer average daily high (°F)');

    // =====================================
    // DRAW THREE SCENARIO LINES
    // =====================================

    for (const pathway of pathways) {

        const line = d3.line()
        .x(d => x(d.year))
        .y(d => y(d[pathway.key]));

        // Trajectory line
        g.append('path')
        .datum(series)
        .attr('class', 'trajectory-line')
        .attr('fill', 'none')
        .attr('stroke', pathway.color)
        .attr('stroke-width', 3)
        .attr('stroke-linecap', 'round')
        .attr('stroke-linejoin', 'round')
        .attr('d', line);

        // End-of-century point
        const end = series[series.length - 1];

        g.append('circle')
        .attr('class', 'trajectory-endpoint')
        .attr('cx', x(end.year))
        .attr('cy', y(end[pathway.key]))
        .attr('r', 4.5)
        .attr('fill', pathway.color);

        // Directly label each line on desktop.
        if (!compact) {

        g.append('text')
            .attr('class', 'trajectory-endpoint')
            .attr('x', x(end.year) + 12)
            .attr('y', y(end[pathway.key]) + 4)
            .attr('fill', pathway.color)
            .attr('font-size', 12)
            .attr('font-weight', 600)
            .text(
            `${pathway.label} · ` +
            `${end[pathway.key].toFixed(1)}°F`
            );
        }
    }

    // =====================================
    // MOBILE LEGEND
    // =====================================

    if (compact) {

        const legend = svg.append('g')
        .attr(
            'transform',
            `translate(${margin.left},${height - 14})`
        );

        const labels = [
        'Low',
        'Intermediate',
        'High'
        ];

        const positions = [
        0,
        plotWidth * 0.34,
        plotWidth * 0.75
        ];

        pathways.forEach((pathway, i) => {

        legend.append('circle')
            .attr('cx', positions[i])
            .attr('cy', 0)
            .attr('r', 4)
            .attr('fill', pathway.color);

        legend.append('text')
            .attr('x', positions[i] + 9)
            .attr('y', 4)
            .attr('fill', '#e2eaf0')
            .attr('font-size', 10)
            .text(labels[i]);
        });
    }

    // =====================================
    // END-OF-CENTURY ANNOTATION
    // =====================================

    const end = series[series.length - 1];

    const gap = end.high - end.low;

    if (annotationRoot) {

        annotationRoot.textContent =
        `By 2091–2100, the high-emissions scenario ` +
        `projects an average summer daily high of ` +
        `${end.high.toFixed(1)}°F, compared with ` +
        `${end.low.toFixed(1)}°F under low emissions. ` +
        `That's a ${Math.abs(gap).toFixed(1)}°F ` +
        `difference across the 16 sampled locations.`;
    }
    }


    // =====================================
    // LOAD DATA AND INITIALIZE
    // =====================================

    if (chartRoot) {

    d3.csv(DATA_URL)
        .then(rows => {

        const series = processData(rows);

        // Initial rendering
        renderChart(series);

        // Keep the chart responsive.
        const observer = new ResizeObserver(() => {
            renderChart(series);
        });

        observer.observe(chartRoot);

        })
        .catch(error => {

        console.error(
            'Trajectory chart error:',
            error
        );

        chartRoot.textContent =
            'Temperature chart could not load. ' +
            'Check the data file and browser console.';
        });
    }


// =====================================
// SCROLL-DRIVEN TRAJECTORY REVEAL
// =====================================

function updateTrajectoryScroll() {

    const section = document.querySelector(
        '#future-trajectories'
    );

    if (!section || !chartRoot) return;

    const scrollDistance =
        section.offsetHeight - window.innerHeight;

    if (scrollDistance <= 0) return;

    const progress = Math.max(
        0,
        Math.min(
        1,
        -section.getBoundingClientRect().top /
        scrollDistance
        )
    );

    // The lines draw as the visitor scrolls.
    // Complete the drawing before the section ends.
    const reveal = Math.min(1, progress / 0.85);

    const lines = chartRoot.querySelectorAll(
        '.trajectory-line'
    );

    lines.forEach(line => {

        const length = line.getTotalLength();

        line.style.strokeDasharray = `${length} ${length}`;

        line.style.strokeDashoffset =
        `${length * (1 - reveal)}`;
    });

    // Reveal endpoint labels after the lines finish.
    chartRoot.querySelectorAll(
        '.trajectory-endpoint'
    ).forEach(element => {

        element.style.opacity = reveal >= 0.99 ? '1' : '0';
    });

    // Reveal the conclusion after the completed chart.
    if (annotationRoot) {
        annotationRoot.style.opacity =
        progress >= 0.88 ? '1' : '0';
    }
    }


    // Limit scroll updates to one per animation frame.
    let trajectoryFramePending = false;

    function scheduleTrajectoryUpdate() {

    if (trajectoryFramePending) return;

    trajectoryFramePending = true;

    requestAnimationFrame(() => {
        trajectoryFramePending = false;
        updateTrajectoryScroll();
    });
    }

    window.addEventListener(
    'scroll',
    scheduleTrajectoryUpdate,
    { passive: true }
    );

    window.addEventListener(
    'resize',
    scheduleTrajectoryUpdate
    );

    // The chart loads asynchronously, so initialize
    // the reveal after the SVG has been created.
    const trajectoryObserver = new MutationObserver(() => {
    scheduleTrajectoryUpdate();
    });

    if (chartRoot) {
    trajectoryObserver.observe(chartRoot, {
        childList: true
    });
    }

