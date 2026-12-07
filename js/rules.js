// ============================================================================
// RULES.JS - Section 4: A better score? (slope chart)
// ============================================================================
// Question: if we blend each rating with a cuisine benchmark (the "rating +
// review count" rule), does the pick change?
//
// Slope chart: the left end of each line is the starting score (initial or
// adjusted, depending on the rule); the right end is the average from later reviews.
// The dotted line is the cuisine benchmark the adjusted score is pulled toward.
//
// Interactions:
//   - "Rating only" / "Rating + review count" buttons: the starting points slide
//     to the new score with a transition
//   - hover or focus a line: tooltip, and the other restaurant fades
//   - listen('pair'): show a pair picked from an example button elsewhere
//
// Read more:
//   Transitions https://d3js.org/d3-transition
//   Easing      https://d3js.org/d3-ease
// ============================================================================

import {
    story, state, n, stars, counts, palette, reduceMotion,
    text, chart, widthOf, navigate, labelPair, pairLocation, inspectMarks, listen, onResize
} from './data.js';

let slope;   // the elements and scale of the current slope chart, used by positionSlope


// ============================================================================
// LABEL PLACEMENT
// ============================================================================

// Keep two endpoint labels at least `spacing` apart, inside [top, bottom]
function endpointLabels(positions, top, bottom, spacing) {
    const ordered = positions.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y);
    if (ordered[1].y - ordered[0].y < spacing) {
        const midpoint = Math.max(top + spacing / 2, Math.min(bottom - spacing / 2, (ordered[1].y + ordered[0].y) / 2));
        ordered[0].y = midpoint - spacing / 2;
        ordered[1].y = midpoint + spacing / 2;
    }
    return ordered.sort((a, b) => a.i - b.i).map(p => p.y);
}


// ============================================================================
// SLOPE CHART: create the elements (on a new pair or a resize)
// ============================================================================

function drawSlope() {
    const pair = state.pair;
    const data = pair.restaurants;
    const width = Math.max(275, Math.round(widthOf('slope-chart')));
    const compact = width < 480;
    const height = 270;
    const left = compact ? 84 : width * .25;
    const right = width - left;

    // y domain: every score shown, rounded out to half stars
    const domain = d3.extent(data.flatMap(d => [d.initial, d.later, d.adjusted]).concat(pair.prior));
    const lower = Math.max(1, Math.min(4.5, Math.floor((domain[0] - .05) * 2) / 2));
    const upper = Math.min(5, Math.max(lower + .5, Math.ceil((domain[1] + .05) * 2) / 2));
    const y = d3.scaleLinear().domain([lower, upper]).range([234, 57]);

    const svg = chart('slope-chart', width, height, data.map(d => d.name + ', initial ' + stars(d.initial) +
        ' stars from ' + counts(d.initialCount) + ', adjusted ' + stars(d.adjusted) + ', later ' + stars(d.later) +
        ' stars from ' + counts(d.laterCount)).join('. ') + '. Cuisine benchmark ' + stars(pair.prior) + ' stars.');

    // ---- Column headings ----
    svg.append('text')
        .attr('class', 'period start-period')
        .attr('x', left)
        .attr('y', 20)
        .attr('text-anchor', 'middle');
    svg.append('text')
        .attr('class', 'period')
        .attr('x', right)
        .attr('y', 20)
        .attr('text-anchor', 'middle')
        .text('Later reviews');

    // ---- Gridlines (skip ones that would collide with the benchmark label) ----
    const ticks = svg.selectAll('.grid-line')
        .data(y.ticks(4).filter(t => Math.abs(y(t) - y(pair.prior)) > 16))
        .join('g')
        .attr('transform', d => `translate(0, ${y(d)})`);
    ticks.append('line')
        .attr('x1', left)
        .attr('x2', right)
        .attr('stroke', '#e2dfd3');
    ticks.append('text')
        .attr('class', 'tick-label')
        .attr('x', (left + right) / 2)
        .attr('y', -4)
        .attr('text-anchor', 'middle')
        .text(d3.format('.1f'));

    // ---- Benchmark ----
    const bench = svg.append('g').attr('class', 'benchmark');
    bench.append('line')
        .attr('x1', left).attr('x2', right)
        .attr('y1', y(pair.prior)).attr('y2', y(pair.prior))
        .attr('stroke', '#7a6a3a')
        .attr('stroke-width', 1.5)
        .attr('stroke-dasharray', '2 4');
    bench.append('text')
        .attr('class', 'bench-label')
        .attr('x', left + 10)
        .attr('y', y(pair.prior) - 6)
        .text((compact ? 'Benchmark ' : 'Cuisine benchmark ') + stars(pair.prior) + ' ★');

    // ---- One group per restaurant ----
    const describe = d => d.name + '\nInitial: ' + stars(d.initial) + ' stars · ' + counts(d.initialCount) +
        '\nAdjusted: ' + stars(d.adjusted) + ' (pulled ' + stars(Math.abs(d.initial - d.adjusted)) + ' toward the benchmark)' +
        '\nLater: ' + stars(d.later) + ' stars · ' + counts(d.laterCount);

    const series = svg.selectAll('.series')
        .data(data)
        .join('g')
        .attr('class', 'series')
        .attr('tabindex', 0)
        .attr('role', 'img')
        .attr('aria-label', describe);
    inspectMarks(series, describe, d => series.classed('series-muted', other => d != null && other !== d));

    const stroke = (d, i) => palette[i];
    const fill = (d, i) => i ? '#fbfaf5' : palette[i];   // the challenger gets hollow dots
    const radius = (d, i) => i ? 4 : 5;

    // Elements whose left end moves with the rule (positioned in positionSlope)
    series.append('line')   // wide invisible hit area
        .attr('class', 'hit')
        .attr('x1', left).attr('x2', right)
        .attr('y2', d => y(d.later))
        .attr('stroke', 'transparent')
        .attr('stroke-width', 16);
    series.append('line')
        .attr('class', 'slope')
        .attr('x1', left).attr('x2', right)
        .attr('y2', d => y(d.later))
        .attr('stroke', stroke)
        .attr('stroke-width', 2.5)
        .attr('stroke-dasharray', (d, i) => i ? '6 4' : null);
    series.append('line')   // shows how far the score moved
        .attr('class', 'move')
        .attr('x1', left).attr('x2', left)
        .attr('y1', d => y(d.initial))
        .attr('stroke', stroke)
        .attr('stroke-width', 3)
        .attr('opacity', .45);
    series.append('circle')   // ghost of the initial rating
        .attr('class', 'ghost')
        .attr('cx', left)
        .attr('cy', d => y(d.initial))
        .attr('r', 4)
        .attr('fill', '#fbfaf5')
        .attr('stroke', stroke)
        .attr('stroke-width', 1.5)
        .attr('stroke-dasharray', '2 2');
    series.append('line')
        .attr('class', 'start-leader')
        .attr('x1', left).attr('x2', left - 8)
        .attr('stroke', stroke)
        .attr('opacity', .7);
    series.append('circle')
        .attr('class', 'start-dot')
        .attr('cx', left)
        .attr('r', radius)
        .attr('fill', fill)
        .attr('stroke', stroke)
        .attr('stroke-width', 2);
    series.append('text')
        .attr('class', 'end-value start-value')
        .attr('x', left - 10)
        .attr('text-anchor', 'end');
    series.append('text')
        .attr('class', 'end-count start-count')
        .attr('x', left - 10)
        .attr('text-anchor', 'end');

    // Right end: later reviews (does not depend on the rule)
    const later = endpointLabels(data.map(d => y(d.later)), 51, 239, 33);
    series.append('line')
        .attr('x1', right).attr('x2', right + 8)
        .attr('y1', d => y(d.later))
        .attr('y2', (d, i) => later[i])
        .attr('stroke', stroke)
        .attr('opacity', .7);
    series.append('circle')
        .attr('cx', right)
        .attr('cy', d => y(d.later))
        .attr('r', radius)
        .attr('fill', fill)
        .attr('stroke', stroke)
        .attr('stroke-width', 2);
    series.append('text')
        .attr('class', 'end-value')
        .attr('x', right + 10)
        .attr('y', (d, i) => later[i] - 1)
        .text(d => stars(d.later) + ' ★');
    series.append('text')
        .attr('class', 'end-count')
        .attr('x', right + 10)
        .attr('y', (d, i) => later[i] + 13)
        .text(d => counts(d.laterCount));

    slope = { svg, series, y, data };
    positionSlope(false);
}


// ============================================================================
// SLOPE CHART: move the left ends to the current rule's score
// ============================================================================

function positionSlope(animate) {
    if (!slope) return;
    const { svg, series, y, data } = slope;
    const countRule = state.rule === 'count';
    const start = d => countRule ? d.adjusted : d.initial;
    const labels = endpointLabels(data.map(d => y(start(d))), 51, 239, 33);

    // Animate only when the rule changes (not on first draw), and never for reduced-motion users
    const move = selection => animate && !reduceMotion
        ? selection.transition().duration(700).ease(d3.easeCubicInOut)
        : selection;

    svg.select('.start-period').text(countRule ? 'Adjusted score' : 'Initial reviews');
    move(svg.select('.benchmark')).attr('opacity', countRule ? 1 : .5);
    move(series.select('.hit')).attr('y1', d => y(start(d)));
    move(series.select('.slope')).attr('y1', d => y(start(d)));
    move(series.select('.move')).attr('y2', d => y(start(d)));
    move(series.select('.ghost')).attr('opacity', countRule ? 1 : 0);
    move(series.select('.start-dot')).attr('cy', d => y(start(d)));
    move(series.select('.start-leader'))
        .attr('y1', d => y(start(d)))
        .attr('y2', (d, i) => labels[i]);

    series.select('.start-value').text(d => stars(start(d)) + ' ★');
    series.select('.start-count')
        .text(d => countRule ? 'was ' + stars(d.initial) + ' · ' + n(d.initialCount) : counts(d.initialCount));
    move(series.select('.start-value')).attr('y', (d, i) => labels[i] - 1);
    move(series.select('.start-count')).attr('y', (d, i) => labels[i] + 13);
}


// ============================================================================
// RULE TOGGLE + SCORE CARDS
// ============================================================================

function updateRule() {
    const pair = state.pair;
    const countRule = state.rule === 'count';
    const picked = countRule ? pair.countPick : 0;

    d3.select('#rating-rule').attr('aria-pressed', !countRule);
    d3.select('#count-rule').attr('aria-pressed', countRule);
    d3.select('#rule-pick').selectAll('span').classed('is-pick', (d, i) => i === picked);
    text('score-label', countRule ? 'Initial → adjusted scores' : 'Initial scores');
    positionSlope(true);

    // One score card per restaurant: line swatch, name, score(s)
    const cards = d3.select('#pair-scores')
        .selectAll('div')
        .data(pair.restaurants)
        .join(enter => {
            const card = enter.append('div');
            const label = card.append('dt');
            label.append('span').attr('class', 'slope-swatch').attr('aria-hidden', 'true');
            label.append('span').attr('class', 'swatch-name');
            card.append('dd');
            return card;
        });
    cards.select('.slope-swatch')
        .style('color', (d, i) => palette[i])
        .classed('dashed', (d, i) => i === 1);
    cards.select('.swatch-name').text(d => d.name);
    cards.select('dd').text(d => countRule ? stars(d.initial) + ' → ' + stars(d.adjusted) : stars(d.initial));
}

d3.select('#rating-rule').on('click', () => { state.rule = 'rating'; updateRule(); });
d3.select('#count-rule').on('click', () => { state.rule = 'count'; updateRule(); });


// ============================================================================
// DRAW A PAIR
// ============================================================================

function drawPair() {
    const pair = state.pair;
    text('pair-title', labelPair(pair));
    text('pair-place', pairLocation(pair));
    d3.select('#rule-pick').selectAll('span').data(pair.restaurants).join('span').text(d => d.name);
    text('later-leader', pair.outcome === 'tie' ? 'Tied' : pair.restaurants[pair.outcome === 'ahead' ? 0 : 1].name);
    drawSlope();
    updateRule();
}


// ============================================================================
// INTRO TEXT: walk through the opening pair
// ============================================================================

function rulesExample() {
    const pair = story.opener;
    const moved = r => r.name + ' goes from ' + stars(r.initial) + ' stars (' + counts(r.initialCount) + ') to ' + stars(r.adjusted);
    const result = !pair.countPick ? 'Both scores move toward the benchmark, but the pick stays the same.'
        : pair.outcome === 'tie' ? 'The pick flips, though the two later tied.'
        : 'The pick flips, and this time the new pick ' + (pair.outcome === 'reverse' ? 'was right.' : 'was wrong.');
    text('rules-example', 'Try it on the opening pair below: switch rules and watch both starting scores slide toward the ' +
        'dotted benchmark line. Under the rating + review count rule, ' + moved(pair.restaurants[0]) + ', while ' +
        moved(pair.restaurants[1]) + '. ' + result);
}

rulesExample();
drawPair();

listen('pair', pair => {
    state.pair = pair;
    state.rule = 'rating';
    drawPair();
    navigate('rules', 'rules-title');
});

onResize(drawSlope);
