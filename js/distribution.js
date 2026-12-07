// ============================================================================
// DISTRIBUTION.JS - Section 2: How far apart each pair finished
// ============================================================================
// Question: was the opening pair typical?
//
// Three stacked histograms, one per head-start column. Each bar is the share
// of pairs whose later gap (leader's new average minus challenger's) fell in
// that bin. Bars left of zero (orange) = leader overtaken; right (blue) = stayed ahead.
//
// Interactions:
//   - hover or focus a bar for its exact count (tooltip)
//   - after the reader picks a restaurant (listen 'choice'), mark the opening pair
//   - "See how review counts change the odds": announce('explore')
//
// Read more:
//   Linear scales https://d3js.org/d3-scale/linear
//   Axes          https://d3js.org/d3-axis
// ============================================================================

import {
    story, state, n, stars, shareText, AHEAD, OVERTAKEN,
    text, chart, widthOf, navigate, inspectMarks, announce, listen, onResize
} from './data.js';


// ============================================================================
// PREPARE THE BINS (once)
// ============================================================================
// byInitialGap[col] is a list of counts. The middle bin holds exact ties;
// bin i is (i - center) steps away from zero.

const { step, byInitialGap } = story.laterGaps;
const center = (byInitialGap[0].length - 1) / 2;

function binOf(count, i) {
    const offset = i - center;
    const near = Math.max(0, Math.abs(offset) - 1) * step;
    const far = Math.abs(offset) * step;
    return {
        count,
        offset,
        lo: offset < 0 ? -far : near,
        hi: offset < 0 ? -near : far,
        label: offset < 0
            ? '−' + far.toFixed(2) + ' to −' + near.toFixed(2)
            : '+' + near.toFixed(2) + ' to +' + far.toFixed(2)
    };
}

const groups = byInitialGap.map((bins, col) => {
    const total = d3.sum(bins);
    const overtaken = d3.sum(bins.slice(0, center));
    return {
        col,
        total,
        overtaken,
        tie: bins[center],
        ahead: total - overtaken - bins[center],
        items: bins.map(binOf).filter(d => d.offset && d.count)
    };
});

// Trim the shared x-axis to bins holding at least 0.05% of their panel, and report what falls outside
const kept = groups.flatMap(g => g.items.filter(d => d.count / g.total >= .0005));
const lo = Math.min(-1, Math.floor(d3.min(kept, d => d.lo) * 2) / 2);
const hi = Math.max(1, Math.ceil(d3.max(kept, d => d.hi) * 2) / 2);
let hidden = 0;
for (const g of groups) {
    hidden += d3.sum(g.items.filter(d => d.lo < lo || d.hi > hi), d => d.count);
    g.items = g.items.filter(d => d.lo >= lo && d.hi <= hi);
}
const largest = d3.max(groups, g => g.total ? d3.max(g.items, d => d.count / g.total) : 0) || .01;

// The opening pair: which column it is in, and how far apart it finished
const opening = story.opener;
const openCol = story.cells[opening.cell].col;
const openGap = opening.restaurants[0].later - opening.restaurants[1].later;


// ============================================================================
// DRAW (on load, after a choice, and when the page width changes)
// ============================================================================

function draw() {
    // ---- Dimensions ----
    const width = Math.max(280, widthOf('gap-chart'));
    const compact = width < 520;
    const wrapNote = width < 340;
    const left = compact ? 36 : 44;
    const right = width - 8;
    const top = 26;
    const header = wrapNote ? 63 : 48;       // panel title + note
    const plot = compact ? 72 : 86;          // bar area height
    const panelHeight = header + plot + 18;
    const axisY = top + (groups.length - 1) * panelHeight + header + plot;
    const height = axisY + 24;

    // ---- Scales ----
    const x = d3.scaleLinear().domain([lo, hi]).range([left, right]);
    const y = d3.scaleLinear().domain([0, largest]).range([plot, 0]).nice(2);

    const svg = chart('gap-chart', width, height,
        'How far apart each pair finished, in three panels by the leader’s head start. Negative values mean the leader was overtaken.');

    // ---- Direction labels ----
    svg.append('text')
        .attr('class', 'dir-label')
        .attr('x', x(0) - 8)
        .attr('y', 13)
        .attr('text-anchor', 'end')
        .style('fill', OVERTAKEN)
        .text('← Leader overtaken');
    svg.append('text')
        .attr('class', 'dir-label')
        .attr('x', x(0) + 8)
        .attr('y', 13)
        .attr('text-anchor', 'start')
        .style('fill', AHEAD)
        .text('Leader stayed ahead →');

    // ---- One panel per head-start column ----
    groups.forEach((g, i) => {
        const gap = story.gaps[g.col].toLowerCase();
        const panel = svg.append('g')
            .attr('class', 'gap-panel')
            .attr('transform', `translate(0, ${top + i * panelHeight})`)
            .attr('tabindex', 0)
            .attr('role', 'img')
            .attr('aria-label', 'Head start ' + gap + ' stars: ' + n(g.total) + ' pairs. Leader overtaken in ' +
                shareText(g.overtaken, g.total) + ', stayed ahead in ' + shareText(g.ahead, g.total) +
                ', tied in ' + shareText(g.tie, g.total) + '.');

        panel.append('text')
            .attr('class', 'panel-title')
            .attr('y', 12)
            .text('Head start ' + gap + ' stars');

        const note = panel.append('text').attr('class', 'panel-note').attr('y', 29);
        note.append('tspan').style('fill', OVERTAKEN).attr('font-weight', 700)
            .text(shareText(g.overtaken, g.total) + ' overtaken');
        note.append('tspan').text('  ·  ');
        note.append('tspan').style('fill', AHEAD).attr('font-weight', 700)
            .text(shareText(g.ahead, g.total) + ' stayed ahead');
        const tie = note.append('tspan');
        if (wrapNote) tie.attr('x', 0).attr('dy', 15);
        tie.text((wrapNote ? ' ' : '  ·  ') + shareText(g.tie, g.total) + ' tied' +
            (compact ? '' : '  ·  ' + n(g.total) + ' pairs'));

        const area = panel.append('g').attr('transform', `translate(0, ${header})`);

        // Gridlines + y-axis
        area.append('g')
            .attr('class', 'axis grid')
            .attr('transform', `translate(${left}, 0)`)
            .call(d3.axisLeft(y).ticks(2).tickFormat(d3.format('.0%')).tickSize(-(right - left)))
            .call(axis => axis.select('.domain').remove());
        area.append('line')
            .attr('x1', left).attr('x2', right)
            .attr('y1', plot).attr('y2', plot)
            .attr('stroke', '#8f8d82');

        // Bars
        const bars = area.selectAll('.gap-bin')
            .data(g.items)
            .join('rect')
            .attr('class', 'gap-bin')
            .attr('x', d => x(d.lo) + .6)
            .attr('width', d => Math.max(0, x(d.hi) - x(d.lo) - 1.2))
            .attr('y', d => y(d.count / g.total))
            .attr('height', d => plot - y(d.count / g.total))
            .attr('fill', d => d.offset < 0 ? OVERTAKEN : AHEAD);
        inspectMarks(bars, d => 'Head start ' + gap + ' stars\nFinished ' + d.label + ' stars apart · ' +
            (d.offset < 0 ? 'leader overtaken' : 'leader stayed ahead') + '\n' +
            n(d.count) + (d.count === 1 ? ' pair · ' : ' pairs · ') + shareText(d.count, g.total));

        // Zero line
        area.append('line')
            .attr('x1', x(0)).attr('x2', x(0))
            .attr('y1', -6).attr('y2', plot)
            .attr('stroke', '#565850')
            .attr('stroke-dasharray', '3 3');

        // Opening-pair marker, only after the reader has made a choice
        if (state.choice != null && g.col === openCol && openGap >= lo && openGap <= hi) {
            const callout = 'Opening pair ' + d3.format('+.2f')(openGap);
            // Flip the label to the right when it would run into the y-axis
            const side = openGap < 0 && x(openGap) - 8 - callout.length * 7 > left + 30 ? -1 : 1;
            const mark = area.append('g').attr('class', 'opening-gap').attr('aria-hidden', 'true');
            mark.append('line')
                .attr('x1', x(openGap)).attr('x2', x(openGap))
                .attr('y1', 4).attr('y2', plot)
                .attr('stroke', '#172533')
                .attr('stroke-width', 1.5);
            mark.append('circle')
                .attr('cx', x(openGap)).attr('cy', 4).attr('r', 4.5)
                .attr('fill', '#fbfaf5')
                .attr('stroke', '#172533')
                .attr('stroke-width', 2);
            mark.append('text')
                .attr('class', 'callout')
                .attr('x', x(openGap) + side * 8)
                .attr('y', 8)
                .attr('text-anchor', side < 0 ? 'end' : 'start')
                .text(callout);
        }
    });

    // ---- Shared x-axis ----
    svg.append('g')
        .attr('class', 'axis')
        .attr('transform', `translate(0, ${axisY})`)
        .call(d3.axisBottom(x).ticks(compact ? 5 : 10).tickFormat(v => v > 0 ? '+' + v : d3.format('~g')(v)));

    // ---- Notes under the chart ----
    const total = d3.sum(groups, g => g.total);
    text('gap-summary', hidden
        ? 'Not shown: ' + n(hidden) + ' pairs (' + shareText(hidden, total) + ') that finished farther apart than the axis range.'
        : '');
    d3.select('#gap-example').property('hidden', state.choice == null);
    if (state.choice != null) {
        const result = opening.outcome === 'tie'
            ? 'tied in later reviews.'
            : 'finished ' + stars(Math.abs(openGap)) + ' stars ' + (openGap < 0 ? 'behind.' : 'ahead.');
        text('gap-example', 'The opening pair (marked in the “' + story.gaps[openCol].toLowerCase() + '” panel): ' +
            opening.restaurants[0].name + ' ' + result);
    }
}

draw();
listen('choice', draw);
onResize(draw);


// ============================================================================
// INTERACTION: go on to the heatmap
// ============================================================================

d3.select('#explore').on('click', event => {
    event.preventDefault();
    announce('explore');
    navigate('patterns', 'patterns-title');
});
