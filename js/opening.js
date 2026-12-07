// ============================================================================
// OPENING.JS - Section 1: Make your choice
// ============================================================================
// Question: of two real restaurants, which one would you pick?
//
// Each restaurant card shows its rating as five stars (partly filled with a
// clipPath) and its review count as a small bar. After the reader picks one,
// the cards reveal the later reviews and the share of all pairs that went each way.
//
// Interactions:
//   - "Choose this restaurant" buttons: reveal the result and announce('choice')
//   - "See where this pair landed": scroll to the distribution chart
//
// Read more:
//   Selections  https://d3js.org/d3-selection
//   Symbols     https://d3js.org/d3-shape/symbol
//   Data joins  https://d3js.org/d3-selection/joining
// ============================================================================

import {
    story, state, n, percent, stars, counts, date, lastDay, palette,
    text, add, navigate, pairLocation, announce
} from './data.js';

const pair = story.opener;
const { start, end } = story.periods.validation;


// ============================================================================
// RESTAURANT MARKS: five stars + a review-count bar
// ============================================================================
// The numbers are written next to the marks; the marks reinforce the comparison visually.

const star = d3.symbol(d3.symbolStar, 116);
const starX = i => 11 + i * 25;

function restaurantMarks(parent, rating, count, maxCount, key) {
    const container = add(parent, 'div', null, 'restaurant-marks');

    // Stars: an empty layer, and a filled layer clipped to the rating
    const svg = container.append('svg')
        .attr('viewBox', '0 0 126 24')
        .attr('aria-hidden', 'true');

    const clipId = 'stars-' + key;
    svg.append('defs')
        .append('clipPath')
        .attr('id', clipId)
        .selectAll('rect')
        .data(d3.range(5))
        .join('rect')
        .attr('x', i => starX(i) - 10)
        .attr('width', i => 20 * Math.max(0, Math.min(1, rating - i)))
        .attr('height', 24);

    for (const filled of [false, true]) {
        svg.append('g')
            .attr('clip-path', filled ? `url(#${clipId})` : null)
            .selectAll('path')
            .data(d3.range(5))
            .join('path')
            .attr('d', star)
            .attr('transform', i => `translate(${starX(i)},12)`)
            .attr('fill', filled ? palette[0] : '#e4e5e2')
            .attr('stroke', filled ? palette[0] : '#96978c')
            .attr('stroke-width', .65);
    }

    // Review-count bar, scaled to the busier of the two restaurants
    const meter = container.append('svg')
        .attr('class', 'count-meter')
        .attr('viewBox', '0 0 126 6')
        .attr('preserveAspectRatio', 'none')
        .attr('aria-hidden', 'true');
    meter.append('rect')
        .attr('width', 126)
        .attr('height', 6)
        .attr('rx', 3)
        .attr('fill', '#dedfd9');
    meter.append('rect')
        .attr('width', 126 * count / maxCount)
        .attr('height', 6)
        .attr('rx', Math.min(3, 63 * count / maxCount))
        .attr('fill', palette[0]);
}

function restaurantMetrics(parent, rating, count, maxCount, key) {
    const metrics = add(parent, 'div', null, 'restaurant-metrics');
    const score = add(metrics, 'div', stars(rating) + ' ', 'rating');
    add(score, 'span', 'stars');
    restaurantMarks(metrics, rating, count, maxCount, key);
    add(metrics, 'span', counts(count), 'restaurant-meta');
}


// ============================================================================
// FEEDBACK TEXT
// ============================================================================

function choiceMessage(index) {
    const chosen = pair.restaurants[index];
    const other = pair.restaurants[1 - index];
    const traits = [];
    if (chosen.initial > other.initial) traits.push('the higher rating');
    if (chosen.initialCount > other.initialCount) traits.push('more reviews');
    const picked = 'You picked ' + chosen.name + (traits.length ? ', the one with ' + traits.join(' and ') : '') + '.';
    if (pair.outcome === 'tie') return picked + ' In new reviews, the two tied at ' + stars(chosen.later) + ' stars.';

    const winner = pair.restaurants[pair.outcome === 'ahead' ? 0 : 1];
    const loser = pair.restaurants[pair.outcome === 'ahead' ? 1 : 0];
    const score = stars(winner.later) + ' stars to ' + stars(loser.later);
    return winner === chosen
        ? picked + ' Good call: in new reviews, it averaged ' + score + '.'
        : picked + ' This time it fell behind: in new reviews, ' + winner.name + ' averaged ' + score + '.';
}


// ============================================================================
// DRAW
// ============================================================================

if (story.demo) {
    const source = d3.select('#source-line').text('');
    add(source, 'span', 'Demo data', 'demo');
    add(source, 'span', ' · Fictional restaurants and reviews');
}

text('opening-place', pairLocation(pair) + (story.demo ? ' · One synthetic pair' : ''));
text('opening-prompt', 'These are their Yelp ratings before ' + date(start) +
    '. Which one do you think earned the better average from new reviews over the next ' + story.months + ' months?');
const openingContext = {
    ahead: 'This pair went the usual way: the higher-rated restaurant stayed ahead.',
    tie: 'Exact ties like this one are rare.'
}[pair.outcome];
d3.select('#opening-context').text(openingContext ?? '').property('hidden', !openingContext);

// Outcome bar: share of all pairs where the leader stayed ahead / was overtaken / tied
const total = d3.sum(story.cells, d => d.total);
text('opening-scope', 'Across all ' + n(total) + ' comparable pairs, the higher-rated restaurant…');
const shares = ['ahead', 'reverse', 'tie'].map(outcome => ({
    outcome,
    share: d3.sum(story.cells, d => d[outcome]) / total
}));
shares.forEach(d => text('opening-' + d.outcome, percent(d.share)));
d3.select('#opening-bar')
    .selectAll('span')
    .data(shares)
    .join('span')
    .attr('class', d => 'seg-' + d.outcome)
    .style('width', d => d.share * 100 + '%');

// One card per restaurant
const maxCount = d3.max(pair.restaurants, d => Math.max(d.initialCount, d.laterCount));
const laterLeader = pair.outcome === 'tie' ? null : pair.outcome === 'ahead' ? 0 : 1;

const cards = d3.select('#opening-options')
    .selectAll('article')
    .data(pair.restaurants)
    .join('article')
    .attr('class', 'restaurant');

cards.each(function (restaurant, i) {
    const card = d3.select(this);
    add(card, 'h3', restaurant.name);
    restaurantMetrics(card, restaurant.initial, restaurant.initialCount, maxCount, 'initial-' + i);
    add(card, 'button', 'Choose this restaurant')
        .attr('type', 'button')
        .attr('aria-label', 'Choose ' + restaurant.name)
        .attr('aria-pressed', 'false');
    const later = add(card, 'div', null, 'later').property('hidden', true);
    add(later, 'span', 'Later reviews', 'period-label');
    restaurantMetrics(later, restaurant.later, restaurant.laterCount, maxCount, 'later-' + i);
});

text('load-status', 'Initial reviews before ' + date(start) + ' · Follow-up through ' + date(lastDay(end)));


// ============================================================================
// INTERACTIONS
// ============================================================================

cards.select('button').on('click', (event, chosen) => {
    const index = pair.restaurants.indexOf(chosen);
    state.choice = index;
    cards.select('button')
        .attr('aria-pressed', (d, i) => i === index)
        .text((d, i) => i === index ? 'Your choice' : 'Choose this restaurant');
    cards.select('.later')
        .property('hidden', false)
        .classed('later-leader', (d, i) => i === laterLeader);
    text('choice-feedback', choiceMessage(index));
    d3.select('#reveal').property('hidden', false);
    announce('choice', index);
});

d3.select('#see-distribution').on('click', event => {
    event.preventDefault();
    navigate('distribution', 'distribution-title');
});
