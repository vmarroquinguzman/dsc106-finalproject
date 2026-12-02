
import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";

const chartContainer = document.querySelector("#regional-chart");
const yearLabel = document.querySelector("#regional-chart-year");
const replayButton = document.querySelector("#regional-replay");
const section = document.querySelector("#regional-comparison");

const startYear = 2026;
const endYear = 2100;
const duration = 9000;

const colors = {
    Coastal: "#69b6db",
    Inland: "#f3c17c",
    Desert: "#ff8257"
};

let rows = [];
let svg;
let xScale;
let bars;
let temperatureLabels;
let differenceLabels;
let animationFrame;
let hasPlayed = false;
let warmingHeading;

async function loadRegionalData() {
    try {
        rows = await d3.csv(
        "data/regional_loca2_summer.csv",
        d => ({
            region: d.region,
            year: +d.year,
            temp: +d.MAX_F_SSP370
        })
        );

        rows = rows.filter(d =>
        Number.isFinite(d.temp) &&
        d.year >= startYear &&
        d.year <= endYear
        );

        if (!rows.length) {
        throw new Error("No regional temperature records found.");
        }

        renderChart();
        setupObserver();

    } catch (error) {
        console.error("Regional chart error:", error);
        chartContainer.textContent =
        "Regional temperature data could not be loaded.";
    }
    }

    const regions = ["Coastal", "Inland", "Desert"];

    const dataByRegion = new Map();

    function renderChart() {
    dataByRegion.clear();

    regions.forEach(region => {
        dataByRegion.set(
        region,
        rows
            .filter(d => d.region === region)
            .sort((a, b) => a.year - b.year)
        );
    });

    chartContainer.innerHTML = "";

    const width = 950;
    const height = 375;
    const margin = {
        top: 55,
        right: 175,
        bottom: 40,
        left: 110
    };

    svg = d3.select(chartContainer)
        .append("svg")
        .attr("viewBox", `0 0 ${width} ${height}`)
        .attr("role", "img")
        .attr(
        "aria-label",
        "Animated comparison of projected coastal, inland, and desert summer temperatures"
        );

    xScale = d3.scaleLinear()
        .domain([65, 110])
        .range([margin.left, width - margin.right]);

    const yScale = d3.scaleBand()
        .domain(regions)
        .range([margin.top, height - margin.bottom])
        .padding(0.38);

    // Temperature axis
    svg.append("g")
        .attr(
        "transform",
        `translate(0, ${height - margin.bottom})`
        )
        .call(
        d3.axisBottom(xScale)
            .tickValues([65, 75, 85, 95, 105, 110])
            .tickFormat(d => `${d}°F`)
        )
        .attr("color", "#91a5b7");

    // Region names
    svg.append("g")
        .call(d3.axisLeft(yScale).tickSize(0))
        .attr(
        "transform",
        `translate(${margin.left},0)`
        )
        .select(".domain")
        .remove();

    svg.selectAll(".tick text")
        .attr("fill", "#b8c7d5")
        .attr("font-size", 14);

    const baseline = new Map(
        regions.map(region => [
        region,
        dataByRegion.get(region)[0].temp
        ])
    );

    // Fixed 2026 reference markers
    svg.selectAll(".baseline-marker")
        .data(regions)
        .join("line")
        .attr("class", "baseline-marker")
        .attr("x1", region => xScale(baseline.get(region)))
        .attr("x2", region => xScale(baseline.get(region)))
        .attr("y1", region => yScale(region) - 7)
        .attr(
        "y2",
        region => yScale(region) + yScale.bandwidth() + 7
        )
        .attr("stroke", "#f1f5f9")
        .attr("stroke-width", 2.5)
        .attr("stroke-dasharray", "5 4");


    // Label each dashed marker with its 2026 temperature
    svg.selectAll(".baseline-label")
        .data(regions)
        .join("text")
        .attr("class", "baseline-label")
        .attr("x", region => xScale(baseline.get(region)))
        .attr("y", region => yScale(region) - 14)
        .attr("text-anchor", "middle")
        .attr("fill", "#d6e2ea")
        .attr("font-size", 12)
        .attr("font-weight", 600)
        .text(region => `2026: ${baseline.get(region).toFixed(1)}°F`);

    bars = svg.selectAll(".region-bar")
        .data(regions)
        .join("rect")
        .attr("class", "region-bar")
        .attr("x", xScale(65))
        .attr("y", region => yScale(region))
        .attr("height", yScale.bandwidth())
        .attr("rx", 5)
        .attr("fill", region => colors[region]);

    temperatureLabels = svg.selectAll(".region-value")
        .data(regions)
        .join("text")
        .attr("class", "region-value")
        .attr("y", region =>
        yScale(region) + yScale.bandwidth() / 2 + 5
        )
        .attr("fill", "#f1f5f9")
        .attr("font-size", 17)
        .attr("font-weight", 600);
    
    // Label the projected temperature increase
    warmingHeading = svg.append("text")
        .attr("x", width - margin.right + 25)
        .attr("y", margin.top - 30)
        .attr("fill", "#ffb477")
        .attr("font-size", 12)
        .attr("font-weight", 700)
        .attr("opacity", 0);

    warmingHeading.append("tspan")
        .attr("x", width - margin.right + 25)
        .text("TEMP INCREASE");

    warmingHeading.append("tspan")
        .attr("x", width - margin.right + 25)
        .attr("dy", 16)
        .text("2026–2100");



    differenceLabels = svg.selectAll(".region-difference")
        .data(regions)
        .join("text")
        .attr("class", "region-difference")
        .attr("x", width - margin.right + 25)
        .attr("y", region =>
        yScale(region) + yScale.bandwidth() / 2 + 5
        )
        .attr("fill", "#ffb477")
        .attr("font-size", 17)
        .attr("font-weight", 700)
        .attr("opacity", 0);

    updateYear(startYear);
    }

    function temperatureAtYear(region, year) {
    const values = dataByRegion.get(region);

    const lowerYear = Math.floor(year);
    const upperYear = Math.min(endYear, lowerYear + 1);

    const low = values.find(d => d.year === lowerYear);
    const high = values.find(d => d.year === upperYear);

    if (!low) return values[0].temp;
    if (!high) return low.temp;

    const fraction = year - lowerYear;

    return low.temp + (high.temp - low.temp) * fraction;
    }

    function updateYear(year) {
    yearLabel.textContent = Math.round(year);

    bars
        .attr(
            "width",
            region => Math.max(
                0,
                xScale(temperatureAtYear(region, year)) - xScale(65)
            )
        );

    temperatureLabels
        .attr(
        "x",
        region =>
            xScale(temperatureAtYear(region, year)) + 10
        )
        .text(region =>
        `${temperatureAtYear(region, year).toFixed(1)}°F`
        );

    differenceLabels
        .text(region => {
        const initial = temperatureAtYear(region, startYear);
        const final = temperatureAtYear(region, endYear);
        const change = final - initial;

        return `${change >= 0 ? "+" : ""}${change.toFixed(1)}°F`;
        })
        .attr("opacity", year >= endYear ? 1 : 0);
        warmingHeading.attr("opacity", year >= endYear ? 1 : 0);
    }

    function playAnimation() {
    cancelAnimationFrame(animationFrame);

    const startTime = performance.now();

    function animate(now) {
        const progress = Math.min(
        1,
        (now - startTime) / duration
        );

        const year = startYear + progress * (endYear - startYear);

        updateYear(year);

        if (progress < 1) {
        animationFrame = requestAnimationFrame(animate);
        }
    }

    updateYear(startYear);
    animationFrame = requestAnimationFrame(animate);
    }

    function setupObserver() {
    const observer = new IntersectionObserver(entries => {
        if (entries[0].isIntersecting && !hasPlayed) {
        hasPlayed = true;
        playAnimation();
        observer.disconnect();
        }
    }, {
        threshold: 0.5
    });

    observer.observe(section);
}

replayButton.addEventListener("click", playAnimation);

loadRegionalData();
