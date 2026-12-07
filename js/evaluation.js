// ============================================================================
// EVALUATION.JS - Section 4 (continued): How often was each rule right?
// ============================================================================
// Question: does adding review counts pick the later leader more often?
//
// Accuracy cards for both rules, a small line chart of accuracy by benchmark
// weight (how we chose the weight), a bar of the picks that changed, and the
// methodology notes in the footer.
//
// Interactions:
//   - hover or focus a weight point: tooltip with its exact accuracy
//   - "See example pairs where the rules disagreed": buttons that announce('pair')
//
// Read more:
//   Point scales https://d3js.org/d3-scale/point
//   Line shapes  https://d3js.org/d3-shape/line
// ============================================================================

import {
    story, n, percent, accuracy, points, date, year, lastDay, AHEAD, reviewCounts,
    text, add, chart, widthOf, inspectMarks, pairButtons, onResize
} from './data.js';

const e = story.evaluation;
const p = story.periods;


// ============================================================================
// ACCURACY CARDS
// ============================================================================

text('eval-period', 'Follow-up from ' + date(p.validation.start) + ' through ' + date(lastDay(p.validation.end)));
text('all-scope', n(e.total) + ' pairs with an initial leader and a later leader.');

const rules = [
    { label: 'Rating only', correct: e.ratingCorrect },
    { label: 'Rating + review count', correct: e.countCorrect }
];

d3.select('#eval-cards')
    .selectAll('div')
    .data(rules)
    .join('div')
    .each(function (rule) {
        const card = d3.select(this);
        add(card, 'dt', rule.label);
        add(card, 'dd', accuracy.format(rule.correct / e.total), 'metric');
        add(card, 'dd', null, 'acc-bar')
            .attr('aria-hidden', 'true')
            .append('span')
            .style('width', rule.correct / e.total * 100 + '%');
        add(card, 'dd', n(rule.correct) + ' correct', 'muted');
    });

const diff = e.countCorrect - e.ratingCorrect;
text('net-gain', diff
    ? 'Adding counts yielded ' + n(Math.abs(diff)) + (diff > 0 ? ' more' : ' fewer') + ' correct picks out of ' +
      n(e.total) + ' (' + (diff > 0 ? '+' : '−') + points(diff / e.total) + ' percentage points), about 1 in every ' +
      n(Math.round(e.total / Math.abs(diff))) + ' decisions.'
    : 'Both rules got the same number of picks right.');


// ============================================================================
// WHEN THE PICK CHANGED
// ============================================================================

d3.select('#changed-bar').property('hidden', !e.different);
d3.select('#changed-outcomes').property('hidden', !e.different);
text('changed-scope', e.different
    ? 'The rules picked different restaurants for ' + n(e.different) + ' of ' + n(e.total) +
      ' scored pairs (' + accuracy.format(e.different / e.total) + ').'
    : 'The rules picked the same restaurant for every scored pair.');

if (e.different) {
    const groups = [
        { label: 'Picks corrected by adding counts', count: e.countOnDifferent, className: 'corrected' },
        { label: 'New errors from adding counts', count: e.ratingOnDifferent, className: 'new-error' }
    ].map(d => ({ ...d, share: d.count / e.different }));

    d3.select('#changed-bar')
        .selectAll('span')
        .data(groups)
        .join('span')
        .attr('class', d => d.className)
        .style('width', d => d.share * 100 + '%');

    const items = d3.select('#changed-outcomes')
        .selectAll('div')
        .data(groups)
        .join('div')
        .attr('class', d => d.className);
    items.append('dt').text(d => d.label);
    items.append('dd').text(d => n(d.count) + ' · ' + percent(d.share));
}

d3.select('#disagreements').property('hidden', !e.disagreements.length);
pairButtons(d3.select('#disagree-list'), e.disagreements);


// ============================================================================
// WHERE ADDING COUNTS HELPED MOST
// ============================================================================

const stableCells = story.cells.filter(c => !c.sparse && c.decisions >= story.minCell);
const gain = c => (c.countCorrect - c.ratingCorrect) / c.decisions;
const best = d3.greatest(stableCells, gain);
const flatElsewhere = best && stableCells.every(c => c === best || Math.abs(gain(c)) < .005);
text('subgroup', best && gain(best) > 0
    ? 'The biggest improvement, ' + points(gain(best)) + ' percentage points, came where the leader had ' +
      reviewCounts[best.row] + ' and a head start ' + story.gaps[best.col].toLowerCase() + ' stars (' +
      n(best.decisions) + ' scored pairs).' + (flatElsewhere ? ' In every other group, the change was close to zero.' : '')
    : stableCells.length
        ? 'Adding review counts improved accuracy in none of the groups with at least ' + story.minCell + ' scored pairs.'
        : 'Each group had fewer than ' + story.minCell + ' scored pairs.');


// ============================================================================
// WEIGHT CHART: development accuracy by benchmark weight
// ============================================================================

const scores = e.trainingScores;
const acc = d => d.correct / e.trainingTotal;
const bestWeight = d3.greatest(scores, acc);
const none = scores.find(d => d.weight === 0);

text('weight-note', 'Each point is the rule’s accuracy on the ' + n(e.trainingTotal) + ' development pairs from ' +
    year(p.development.start) + '. A weight of 0 is the rating-only rule. Accuracy peaks at ' + bestWeight.weight +
    ' (' + accuracy.format(acc(bestWeight)) + (none ? ', versus ' + accuracy.format(acc(none)) + ' at 0' : '') +
    '), then falls as the benchmark drowns out real reviews. The vertical axis does not start at zero.');

function drawWeight() {
    const width = Math.max(268, widthOf('weight-chart'));
    const height = 157;
    const left = 52;
    const right = width - 14;
    const top = 27;
    const bottom = 133;

    const x = d3.scalePoint().domain(scores.map(d => d.weight)).range([left + 10, right - 10]);
    const y = d3.scaleLinear().domain(d3.extent(scores, acc)).range([bottom, top]).nice(4);

    const svg = chart('weight-chart', width, height, 'Development accuracy by benchmark weight');

    // ---- Axes ----
    svg.append('g')
        .attr('class', 'axis grid')
        .attr('transform', `translate(${left}, 0)`)
        .call(d3.axisLeft(y).ticks(4).tickFormat(d3.format('.1%')).tickSize(-(right - left)))
        .call(axis => axis.select('.domain').remove());
    svg.append('g')
        .attr('class', 'axis')
        .attr('transform', `translate(0, ${bottom})`)
        .call(d3.axisBottom(x).tickSize(4))
        .call(axis => axis.select('.domain').attr('stroke', '#8f8d82'));
    // ---- Line ----
    svg.append('path')
        .datum(scores)
        .attr('fill', 'none')
        .attr('stroke', AHEAD)
        .attr('stroke-width', 2)
        .attr('d', d3.line().x(d => x(d.weight)).y(d => y(acc(d))));

    // ---- Points (the chosen weight is larger and filled) ----
    const marks = svg.selectAll('.weight-point')
        .data(scores)
        .join('g')
        .attr('class', 'weight-point')
        .attr('tabindex', 0)
        .attr('role', 'img')
        .attr('aria-label', d => 'Weight ' + d.weight + ': ' + accuracy.format(acc(d)) + ' correct');
    marks.append('circle')   // larger invisible hit area
        .attr('cx', d => x(d.weight))
        .attr('cy', d => y(acc(d)))
        .attr('r', 12)
        .attr('fill', 'transparent');
    marks.append('circle')
        .attr('cx', d => x(d.weight))
        .attr('cy', d => y(acc(d)))
        .attr('r', d => d.weight === story.weight ? 6 : 3.5)
        .attr('fill', d => d.weight === story.weight ? AHEAD : '#fbfaf5')
        .attr('stroke', AHEAD)
        .attr('stroke-width', 2);
    inspectMarks(marks, d => 'Weight ' + d.weight + (d.weight === 0 ? ' (rating only)' : '') + '\n' +
        accuracy.format(acc(d)) + ' correct · ' + n(d.correct) + ' of ' + n(e.trainingTotal) + ' pairs');

    const chosen = scores.find(d => d.weight === story.weight);
    svg.append('text')
        .attr('class', 'callout')
        .attr('x', x(story.weight))
        .attr('y', y(acc(chosen)) - 12)
        .attr('text-anchor', 'middle')
        .text('Chosen: ' + story.weight);
}

drawWeight();
onResize(drawWeight);


// ============================================================================
// METHODOLOGY (footer)
// ============================================================================

const paragraphs = [
    (story.demo ? 'Demo data uses fictional restaurants and synthetic reviews. ' : '') +
        'Dataset review dates span ' + date(story.coverage.allDates[0]) + ' to ' + date(story.coverage.allDates[1]) +
        '. Each restaurant needed at least ' + story.minHistory + ' earlier and ' + story.minFollowup +
        ' new reviews during a ' + story.months + '-month follow-up.',
    'We fit the adjustment using the development period (' + date(p.development.start) + ' to ' +
        date(p.development.end) + ', end excluded). The benchmark uses mean restaurant ratings calculated before ' +
        date(p.development.start) + '. A shared cuisine is assigned alphabetically when a pair shares several labels.',
    'The later sample contains ' + n(p.validation.sampledPairs) + ' unique pairs from ' +
        n(p.validation.eligibleRestaurants) + ' eligible restaurants. One restaurant can appear in multiple pairs. ' +
        (story.cityCap ? 'We sampled at most ' + n(story.cityCap) + ' pairs per city and state.' : 'We used all eligible pairs.') +
        ' Yelp’s dataset covers selected markets, and eligibility favors restaurants with enough activity in both periods.',
    'The story uses computed review averages. Yelp’s displayed rating may differ. Examples are selected to illustrate the comparisons.'
];

d3.select('#methodology')
    .selectAll('p')
    .data(paragraphs)
    .join('p')
    .text(d => d);
