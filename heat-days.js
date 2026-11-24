
import * as d3 from 'https://cdn.jsdelivr.net/npm/d3@7.9.0/+esm';

const root = d3.select('#heat-line-chart');
const status = document.querySelector('#heat-chart-status');
const detail = document.querySelector('#heat-chart-detail');
const interval = document.querySelector('#heat-interval');

const scenarios = [
  {
    key: 'MAX_F_SSP245',
    name: 'Medium Emissions (SSP2-4.5)',
    color: '#f1c27d'
  },
  {
    key: 'MAX_F_SSP370',
    name: 'High Emissions (SSP3-7.0)',
    color: '#ff8055'
  }
];

const activeScenarios = new Set(scenarios.map(s => s.key));

async function init() {
  try {
    const data = await d3.csv(
      'data/loca2_monthly.csv',
      d3.autoType
    );

    const summerData = data.filter(
      d => d.month >= 6 && d.month <= 9
    );

    const groups = d3.group(
      summerData,
      d => +d.year
    );

    root.selectAll('*').remove();

    const W = 960;
    const H = 460;
    const m = { top: 35, right: 25, bottom: 65, left: 65 };
    const bottom = H - m.bottom;

    const svg = root.append('svg')
      .attr('viewBox', `0 0 ${W} ${H}`)
      .attr('role', 'img')
      .attr('aria-label', 'Projected average summer daily high temperatures');

    const x0 = d3.scaleBand()
      .range([m.left, W - m.right])
      .paddingInner(0.28)
      .paddingOuter(0.12);

    const x1 = d3.scaleBand().padding(0.12);

    const y = d3.scaleLinear()
      .domain([0, 120])
      .range([bottom, m.top]);

    const yAxis = svg.append('g')
      .attr('transform', `translate(${m.left},0)`);

    const xAxis = svg.append('g')
      .attr('transform', `translate(0,${bottom})`);

    svg.append('text')
      .attr('x', m.left)
      .attr('y', 18)
      .attr('fill', '#b8c7d5')
      .text('Average daily high (°F)');

    svg.append('text')
      .attr('x', W / 2)
      .attr('y', H - 15)
      .attr('text-anchor', 'middle')
      .attr('fill', '#b8c7d5')
      .text('Year');

    const barsLayer = svg.append('g');

    const tooltip = root.append('div')
      .attr('class', 'heat-bar-tooltip')
      .style('opacity', 0);

    const legend = root.append('div')
      .attr('class', 'heat-bar-legend');

    const legendItems = legend.selectAll('button')
      .data(scenarios)
      .join('button')
      .attr('type', 'button')
      .attr('class', 'heat-legend-item');

    legendItems.append('span')
      .attr('class', 'heat-legend-color')
      .style('background', d => d.color);

    legendItems.append('span')
      .text(d => d.name);

    legendItems.on('click', (event, d) => {
      if (activeScenarios.has(d.key)) {
        if (activeScenarios.size === 1) return;
        activeScenarios.delete(d.key);
      } else {
        activeScenarios.add(d.key);
      }
      render();
    });

    function render() {
      const yearInterval = +interval.value;
      const years = d3.range(2020, 2101, yearInterval);

      const visibleScenarios = scenarios.filter(
        s => activeScenarios.has(s.key)
      );

      const chartData = years.flatMap(year => {
        const rows = groups.get(year) || [];

        return visibleScenarios.map(scenario => {
          const temperatures = rows
            .map(row => Number(row[scenario.key]))
            .filter(Number.isFinite);

          return {
            year,
            key: scenario.key,
            name: scenario.name,
            color: scenario.color,
            temp: temperatures.length
              ? d3.mean(temperatures)
              : null
          };
        });
      });

      const finiteTemperatures = chartData
        .map(d => d.temp)
        .filter(Number.isFinite);

      y.domain([
        0,
        Math.max(100, d3.max(finiteTemperatures) || 100)
      ]).nice();

      yAxis.call(
        d3.axisLeft(y)
          .ticks(6)
          .tickSize(-(W - m.left - m.right))
      );

      yAxis.selectAll('.tick line')
        .attr('stroke', '#30485b')
        .attr('stroke-dasharray', '4 4');

      yAxis.select('.domain').remove();

      x0.domain(years);

      x1.domain(visibleScenarios.map(s => s.key))
        .range([0, x0.bandwidth()]);

      xAxis.call(
        d3.axisBottom(x0)
          .tickSizeOuter(0)
          .tickFormat(d3.format('d'))
      );

      const bars = barsLayer.selectAll('.heat-bar')
        .data(
          chartData.filter(d => d.temp !== null),
          d => `${d.year}-${d.key}`
        );

      bars.exit().remove();

      const allBars = bars.enter()
        .append('rect')
        .attr('class', 'heat-bar')
        .attr('rx', 4)
        .merge(bars);

      allBars
        .attr('x', d => x0(d.year) + x1(d.key))
        .attr('width', x1.bandwidth())
        .attr('fill', d => d.color)
        .transition()
        .duration(500)
        .attr('y', d => y(d.temp))
        .attr('height', d => bottom - y(d.temp));

      allBars
        .on('pointerenter', (event, d) => {
          tooltip
            .html(`
              <div class="heat-tooltip-year">${d.year}</div>
              <div class="heat-tooltip-value" style="color:${d.color}">
                ${d.temp.toFixed(1)}°F
              </div>
              <div>${d.name}</div>
            `)
            .style('opacity', 1);

          detail.textContent =
            `${d.year} · ${d.name}: ${d.temp.toFixed(1)}°F`;
        })
        .on('pointermove', event => {
          const [x, yPos] = d3.pointer(event, root.node());
          tooltip
            .style('left', `${x + 12}px`)
            .style('top', `${yPos - 85}px`);
        })
        .on('pointerleave', () => {
          tooltip.style('opacity', 0);
        });

      legendItems.classed(
        'inactive',
        d => !activeScenarios.has(d.key)
      );

      status.textContent =
        'Projected average summer daily high temperatures (June–September)';
    }

    interval.addEventListener('change', render);
    render();

  } catch (error) {
    console.error('Summer temperature chart:', error);
    status.textContent = 'Could not load LOCA2 data.';
  }
}

init();
