// ============================================================================
// DATA.JS - loads story.json and shares helpers between the chart files
// ============================================================================

// Linking charts (one chart tells the others that something happened):
//
//   import { announce, listen } from './data.js';
//   announce('pair', pair);                // in the chart where it happens
//   listen('pair', pair => { ... });       // in every chart that should react
//
// The messages used on this page:
//   'choice'   index (0 or 1) of the restaurant picked in the opening panel
//   'explore'  the "See how review counts change the odds" link was clicked
//   'pair'     a restaurant pair to show in the rules section (from an example button)
//
// The story object (written by scripts/analyze.py):
//   story.opener      the opening pair: { restaurants: [leader, challenger], outcome, cell, prior, countPick, ... }
//                     each restaurant: { name, city, state, initial, initialCount, later, laterCount, adjusted }
//                     outcome: 'ahead' (leader stayed ahead), 'reverse' (overtaken) or 'tie'
//   story.gaps        labels of the 3 head-start columns, e.g. '< 0.25'
//   story.rows        labels of the 3 review-count rows
//   story.cells       9 heatmap cells: { row, col, total, ahead, reverse, tie, rate, sparse, examples, ... }
//   story.laterGaps   { step, byInitialGap: [[count per bin], ...] } histogram of the later gap, one per column
//   story.evaluation  accuracy of the two decision rules, plus example disagreements
//   story.periods     { development, validation } date ranges
//   story.weight      the benchmark weight (extra reviews) used by the count rule
// ============================================================================


// ============================================================================
// LOAD THE DATA
// ============================================================================
// cache: 'no-cache' makes the browser check for a newer file, so a re-run analysis shows up on reload

export let story;
try {
    story = await d3.json('data/story.json', { cache: 'no-cache' });
    if (!story?.laterGaps?.byInitialGap || !story.opener) throw new Error('story.json is out of date.');
} catch (error) {
    d3.select('#load-status')
        .text('The comparison could not load. Open index.html with Live Server and check that data/story.json is present.');
    throw error;
}


// ============================================================================
// SHARED STATE
// ============================================================================

export const state = {
    choice: null,       // restaurant picked in the opening panel
    primary: null,      // selected heatmap cell (index 0-8)
    compare: null,      // second heatmap cell in the same column, or null
    pair: story.opener, // pair shown in the rules section
    rule: 'rating'      // 'rating' or 'count'
};


// ============================================================================
// FORMATTING
// ============================================================================

const number = new Intl.NumberFormat('en-US');
const pct = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 1 });
export const accuracy = new Intl.NumberFormat('en-US', { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const n = value => number.format(value);
export const percent = value => value == null ? '—' : pct.format(value);
export const stars = value => value.toFixed(2);
export const counts = value => n(value) + (value === 1 ? ' review' : ' reviews');
export const points = (value, precision = 2) =>
    new Intl.NumberFormat('en-US', { maximumFractionDigits: precision }).format(Math.abs(value) * 100);

export const date = value => new Intl.DateTimeFormat('en-US', {
    month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC'
}).format(new Date(value));
export const longDate = value => new Intl.DateTimeFormat('en-US', {
    month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC'
}).format(new Date(value));
export const year = value => new Date(value).getUTCFullYear();
export const lastDay = end => new Date(new Date(end).getTime() - 86400000);

export function shareText(value, total) {
    if (!total) return '—';
    const share = value / total;
    return share > 0 && share < .001 ? '<0.1%' : percent(share);
}


// ============================================================================
// COLORS AND LABELS
// ============================================================================

export const palette = ['#1b365d', '#888574', '#c6d5e5'];
export const AHEAD = '#1b365d';
export const OVERTAKEN = '#b04a22';
export const rowColors = ['#7f3214', '#b04a22', '#dc9a74'];
export const rowLabelColors = ['#7f3214', '#a3431d', '#9a5536'];
export const reviewCounts = ['fewer reviews', 'a similar review count', 'more reviews'];
export const rowPhrases = ['Leader had fewer reviews', 'Similar review counts', 'Leader had more reviews'];
export const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Heatmap color: light (few leaders overtaken) to dark (many overtaken)
export const heatMax = Math.max(.01, d3.max(story.cells, d => d.rate ?? 0));
export const color = d3.scaleLinear()
    .domain([0, heatMax])
    .range(['#f7ebe3', '#7f3214'])
    .interpolate(d3.interpolateLab)
    .clamp(true);

export const indexOfCell = cell => cell.row * 3 + cell.col;
export const labelPair = pair => pair.restaurants.map(r => r.name).join(' vs. ');

export function pairLocation(pair) {
    const first = pair.restaurants[0];
    return first.city + ', ' + first.state + ' · ' + pair.cuisine;
}

export function describeCell(d) {
    return rowPhrases[d.row] + ' · head start ' + story.gaps[d.col].toLowerCase() + ' stars\n' +
        (d.total
            ? 'Overtaken in ' + n(d.reverse) + ' of ' + n(d.total) + ' pairs (' + percent(d.rate) + ')\n' +
              n(d.ahead) + ' stayed ahead · ' + n(d.tie) + ' tied'
            : 'No eligible pairs') +
        (d.sparse && d.total ? '\nSmall sample' : '');
}


// ============================================================================
// SMALL D3 HELPERS
// ============================================================================

// Set the text of the element with this id
export const text = (id, value) => d3.select('#' + id).text(value);

// Append a child element with optional text and class, and return the child
export function add(parent, tag, content, className) {
    const child = parent.append(tag);
    if (content != null) child.text(content);
    if (className) child.attr('class', className);
    return child;
}

// Empty a chart container and append a fresh SVG that scales with the page (viewBox)
export function chart(id, width, height, label) {
    const parent = d3.select('#' + id);
    parent.selectAll('*').remove();
    return parent.append('svg')
        .attr('viewBox', `0 0 ${width} ${height}`)
        .attr('role', 'group')
        .attr('aria-label', label);
}

// Width in pixels available to a chart container
export const widthOf = id => d3.select('#' + id).node().clientWidth;

// Scroll to a section and move keyboard focus to its heading
export function navigate(id, focusId) {
    history.replaceState(null, '', '#' + id);
    d3.select('#' + id).node().scrollIntoView();
    d3.select('#' + focusId).node().focus({ preventScroll: true });
}

// One button per example pair; clicking one shows that pair in the rules section
export function pairButtons(container, pairs) {
    container.selectAll('button')
        .data(pairs)
        .join('button')
        .attr('type', 'button')
        .text(labelPair)
        .on('click', (event, pair) => announce('pair', pair));
}


// ============================================================================
// TOOLTIP
// ============================================================================

const tip = d3.select('#chart-tip');

function showTip(event, message) {
    tip.text(message).property('hidden', false);
    const { offsetWidth, offsetHeight } = tip.node();
    const anchor = event.currentTarget.getBoundingClientRect();
    const pointer = event.type.startsWith('pointer');
    const x = pointer ? event.clientX : anchor.left + anchor.width / 2;
    const y = pointer ? event.clientY : anchor.top;
    tip.style('left', Math.max(8, Math.min(x + 12, innerWidth - offsetWidth - 8)) + 'px')
        .style('top', (y + offsetHeight + 16 < innerHeight ? y + 12 : Math.max(8, y - offsetHeight - 10)) + 'px');
}

export function hideTip() {
    tip.property('hidden', true);
}

// Show a tooltip on hover or keyboard focus. onHighlight(d) is called with the datum, then with null.
export function inspectMarks(selection, label, onHighlight = () => {}) {
    return selection
        .on('pointerenter.tip pointermove.tip focus.tip', (event, d) => {
            showTip(event, label(d));
            onHighlight(d);
        })
        .on('pointerleave.tip blur.tip', event => {
            if (event.type === 'pointerleave' && document.activeElement === event.currentTarget) return;
            hideTip();
            onHighlight(null);
        })
        .on('keydown.tip', event => {
            if (event.key === 'Escape') hideTip();
        });
}

d3.select(window).on('scroll.tip', hideTip, { passive: true });


// ============================================================================
// LINKING CHARTS
// ============================================================================

const channels = new Map();

/** Tell every chart that listens to `name` about a new value. */
export function announce(name, value) {
    (channels.get(name) ?? []).forEach(fn => fn(value));
}

/** Call fn(value) every time some chart announces `name`. */
export function listen(name, fn) {
    if (!channels.has(name)) channels.set(name, []);
    channels.get(name).push(fn);
}

// Redraw charts when the page width changes (not on height-only changes, e.g. mobile toolbars)
const resizeListeners = [];
let pageWidth = document.documentElement.clientWidth;
d3.select(window).on('resize.charts', () => {
    const current = document.documentElement.clientWidth;
    if (current === pageWidth) return;
    pageWidth = current;
    hideTip();
    resizeListeners.forEach(fn => fn());
});

/** Call fn() whenever the page width changes. */
export function onResize(fn) {
    resizeListeners.push(fn);
}
