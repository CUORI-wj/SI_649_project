// ============================================================================
// PATTERNS.JS - Section 3: Close calls (heatmap + line chart)
// ============================================================================
// Question: in a close race, does the review count matter?
//
// Heatmap: columns = leader's head start, rows = leader's review count compared
// with the challenger's. Color = share of leaders overtaken.
// Line chart: the same nine numbers, one line per row, so the reader can see
// how the share falls as the head start grows.
//
// Interactions:
//   - click (or Enter/Space) a cell or a dot: select it; a second cell in the same
//     column is added as a comparison (dashed outline)
//   - hovering a cell highlights the matching dot, and the other way round
//   - listen('explore'): reset to the closest-race column
//
// Read more:
//   Band scales https://d3js.org/d3-scale/band
//   Point scales https://d3js.org/d3-scale/point
//   Line shapes https://d3js.org/d3-shape/line
// ============================================================================

import {
    story, state, n, percent, points, color, heatMax, rowColors, rowLabelColors, rowPhrases, reviewCounts,
    text, add, chart, widthOf, indexOfCell, describeCell, inspectMarks, hideTip, pairButtons, listen, onResize
} from './data.js';

let heatCells;   // the 9 heatmap cell groups (kept so other functions can restyle them)


// ============================================================================
// LEGEND (once)
// ============================================================================

d3.select('#heat-scale')
    .append('svg')
    .attr('width', 112)
    .attr('height', 13)
    .attr('aria-hidden', 'true')
    .selectAll('rect')
    .data(d3.range(8))
    .join('rect')
    .attr('x', d => d * 14)
    .attr('width', 14)
    .attr('height', 13)
    .attr('fill', d => color(d / 7 * heatMax));
text('scale-high', percent(heatMax));
d3.select('#sparse-key').property('hidden', !story.cells.some(d => d.sparse));


// ============================================================================
// SELECTION LOGIC
// ============================================================================

// Pick a primary cell in a column, and the opposite row as the comparison
function selectColumn(col, row) {
    const cells = story.cells.filter(d => d.col === col && d.total);
    const primary = cells.find(d => d.row === row) ?? d3.greatest(cells, d => d.total) ?? story.cells[col];
    const oppositeRow = primary.row === 2 ? 0 : 2;
    const compare = cells.find(d => d.row === oppositeRow) ?? cells.find(d => d !== primary);
    state.primary = indexOfCell(primary);
    state.compare = compare ? indexOfCell(compare) : null;
}

// Clicking a cell in the primary's column toggles the comparison; any other cell becomes the primary
function selectCell(index, restoreFocus = false) {
    if (state.primary != null && index !== state.primary && index % 3 === state.primary % 3) {
        state.compare = state.compare === index ? null : index;
    } else {
        state.primary = index;
        state.compare = null;
    }
    hideTip();
    highlightCell(null);
    update();
    if (restoreFocus) {
        d3.select(`#column-chart .comparison-bar[data-index="${index}"]`).node()?.focus({ preventScroll: true });
    }
}

// Hover link between the heatmap and the line chart
function highlightCell(d) {
    const hovered = d ? indexOfCell(d) : null;
    heatCells.classed('is-highlighted', cell => indexOfCell(cell) === hovered);
    d3.selectAll('.comparison-bar').classed('is-highlighted', cell => indexOfCell(cell) === hovered);
}

const isSelected = (d, i) => i === state.primary || i === state.compare;

// Keyboard: Enter or Space acts like a click
const onKey = select => (event, d) => {
    if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        select(d);
    }
};


// ============================================================================
// HEATMAP
// ============================================================================

function drawHeat() {
    const width = Math.max(275, Math.round(widthOf('heat-chart')));
    const compact = width < 480;
    const font = compact ? 11 : 13;
    const left = compact ? 78 : 118;
    const gap = compact ? 4 : 7;
    const top = 49;
    const height = 230;

    const x = d3.scaleBand().domain([0, 1, 2]).range([left, width]).paddingInner(gap / ((width - left) / 3));
    const y = d3.scaleBand().domain([0, 1, 2]).range([top, height]).paddingInner(.1);

    const svg = chart('heat-chart', width, height, 'Share of leaders overtaken, by head start and relative review count');

    // ---- Column and row labels ----
    svg.append('text')
        .attr('x', left)
        .attr('y', 15)
        .attr('font-size', font)
        .attr('font-weight', 650)
        .text('Leader’s head start (stars)');
    svg.selectAll('.column')
        .data(story.gaps)
        .join('text')
        .attr('x', (d, i) => x(i) + x.bandwidth() / 2)
        .attr('y', 33)
        .attr('text-anchor', 'middle')
        .attr('font-size', font)
        .text((d, i) => compact ? ['<0.25', '0.25–<0.50', '≥0.50'][i] : d);
    svg.append('text')
        .attr('y', 33)
        .attr('font-size', font)
        .attr('font-weight', 650)
        .text('Leader’s reviews');
    const rowLabel = svg.selectAll('.row')
        .data(story.rows)
        .join('text')
        .attr('y', (d, i) => y(i) + y.bandwidth() / 2 - 3)
        .attr('font-size', font);
    rowLabel.append('tspan').text((d, i) => ['Fewer', 'Similar', 'More'][i]);
    rowLabel.append('tspan')
        .attr('x', 0)
        .attr('dy', '1.25em')
        .attr('class', 'row-ratio')
        .text((d, i) => ['< ½ as many', '½–2× as many', '> 2× as many'][i]);

    // ---- Hatch pattern for small samples ----
    svg.append('defs')
        .append('pattern')
        .attr('id', 'heat-hatch')
        .attr('width', 6)
        .attr('height', 6)
        .attr('patternUnits', 'userSpaceOnUse')
        .attr('patternTransform', 'rotate(40)')
        .append('path')
        .attr('d', 'M 0,0 V 6')
        .attr('stroke', '#686457')
        .attr('stroke-width', 1)
        .attr('opacity', .35);

    // ---- Cells ----
    heatCells = svg.selectAll('.heat-cell')
        .data(story.cells)
        .join('g')
        .attr('class', 'heat-cell')
        .attr('transform', d => `translate(${x(d.col)}, ${y(d.row)})`)
        .attr('role', 'button')
        .attr('tabindex', 0)
        .attr('data-index', (d, i) => i)
        .attr('aria-label', d => 'Head start ' + story.gaps[d.col].toLowerCase() + ' stars, ' +
            rowPhrases[d.row].toLowerCase() + ', ' +
            (d.total ? 'leader overtaken in ' + percent(d.rate) + ' of ' + n(d.total) + ' pairs' : 'no pairs') +
            (d.sparse ? ', small sample' : ''))
        .on('click', (event, d) => selectCell(indexOfCell(d)))
        .on('keydown', onKey(d => selectCell(indexOfCell(d))));

    heatCells.append('rect')
        .attr('width', x.bandwidth())
        .attr('height', y.bandwidth())
        .attr('rx', 4)
        .attr('fill', d => d.rate == null ? '#f2eee4' : color(d.rate));
    heatCells.filter(d => d.sparse)
        .append('rect')
        .attr('width', x.bandwidth())
        .attr('height', y.bandwidth())
        .attr('rx', 4)
        .attr('fill', 'url(#heat-hatch)')
        .attr('pointer-events', 'none');

    // White text on dark cells, dark text on light cells
    const ink = d => d.rate != null && d.rate / heatMax >= .68 ? '#fff' : '#17272f';
    heatCells.append('text')
        .attr('x', x.bandwidth() / 2)
        .attr('y', y.bandwidth() / 2 - 2)
        .attr('text-anchor', 'middle')
        .attr('font-size', compact ? 12 : 16)
        .attr('font-weight', 700)
        .attr('pointer-events', 'none')
        .style('fill', ink)
        .text(d => percent(d.rate));
    heatCells.append('text')
        .attr('x', x.bandwidth() / 2)
        .attr('y', y.bandwidth() / 2 + 15)
        .attr('text-anchor', 'middle')
        .attr('font-size', compact ? 9 : 11)
        .attr('pointer-events', 'none')
        .style('fill', ink)
        .text(d => 'n = ' + n(d.total));

    inspectMarks(heatCells, describeCell, highlightCell);
    markHeat();
}

// Outline the selected cells (solid = primary, dashed = comparison)
function markHeat() {
    heatCells.attr('aria-pressed', isSelected)
        .select('rect')
        .attr('stroke', (d, i) => isSelected(d, i) ? '#172533' : '#8f8e843d')
        .attr('stroke-width', (d, i) => isSelected(d, i) ? 2.5 : 1)
        .attr('stroke-dasharray', (d, i) => i === state.compare ? '5 2.5' : null);
}


// ============================================================================
// LINE CHART: share overtaken as the head start grows
// ============================================================================

// Push labels apart so they do not overlap
function dodge(positions, spacing, low, high) {
    const order = positions.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y);
    for (let k = 1; k < order.length; k++) order[k].y = Math.max(order[k].y, order[k - 1].y + spacing);
    const overflow = order.length ? order[order.length - 1].y - high : 0;
    if (overflow > 0) order.forEach(p => { p.y = Math.max(low, p.y - overflow); });
    return order.sort((a, b) => a.i - b.i).map(p => p.y);
}

function drawColumn() {
    const col = story.cells[state.primary].col;
    text('column-title', 'Head start ' + story.gaps[col].toLowerCase() + ' stars: selected groups');

    const width = Math.max(280, widthOf('column-chart'));
    const compact = width < 520;
    const left = 44;
    const right = width - (compact ? 66 : 168);
    const top = 12;
    const bottom = 190;
    const height = 222;
    const selected = [state.primary, state.compare];
    const chosen = d => selected.includes(indexOfCell(d));

    const x = d3.scalePoint().domain([0, 1, 2]).range([left + 66, right - 12]);
    const y = d3.scaleLinear().domain([0, Math.max(.1, Math.ceil(heatMax * 10) / 10)]).range([bottom, top]);

    const svg = chart('column-chart', width, height,
        'Share of leaders overtaken as the head start grows, one line per review-count group');

    // Shade the selected column
    svg.append('rect')
        .attr('x', x(col) - 56)
        .attr('width', 76)
        .attr('y', top - 6)
        .attr('height', bottom - top + 6)
        .attr('rx', 4)
        .attr('fill', '#ece8dc');

    // ---- Axes ----
    svg.append('g')
        .attr('class', 'axis grid')
        .attr('transform', `translate(${left}, 0)`)
        .call(d3.axisLeft(y).ticks(5).tickFormat(d3.format('.0%')).tickSize(-(right - left)))
        .call(axis => axis.select('.domain').remove());
    svg.append('g')
        .attr('class', 'axis')
        .attr('transform', `translate(0, ${bottom})`)
        .call(d3.axisBottom(x).tickSize(0).tickPadding(9)
            .tickFormat(i => compact ? ['<0.25', '0.25–0.50', '≥0.50'][i] : story.gaps[i] + ' stars'))
        .call(axis => axis.select('.domain').attr('stroke', '#8f8d82'));

    // ---- One line per review-count row ----
    const rows = [0, 1, 2].map(row => story.cells
        .filter(c => c.row === row && c.rate != null)
        .sort((a, b) => a.col - b.col));
    const line = d3.line().x(c => x(c.col)).y(c => y(c.rate));
    svg.selectAll('.row-line')
        .data(rows)
        .join('path')
        .attr('class', 'row-line')
        .attr('fill', 'none')
        .attr('stroke', (d, i) => rowColors[i])
        .attr('stroke-width', 2.5)
        .attr('d', line);

    // Line labels at the right end
    const ends = rows.map(cells => cells[cells.length - 1]);
    const labelY = dodge(ends.map(c => c ? y(c.rate) : bottom), 15, top, bottom);
    svg.selectAll('.row-label')
        .data(ends)
        .join('text')
        .attr('class', 'row-label')
        .attr('x', right + 4)
        .attr('y', (d, i) => labelY[i] + 4)
        .style('fill', (d, i) => rowLabelColors[i])
        .text((d, i) => compact
            ? ['Fewer', 'Similar', 'More'][i]
            : ['Leader: fewer reviews', 'Similar counts', 'Leader: more reviews'][i]);

    // ---- Dots (clickable, linked to the heatmap) ----
    const dots = svg.selectAll('.comparison-bar')
        .data(story.cells.filter(c => c.rate != null))
        .join('g')
        .attr('class', 'comparison-bar')
        .attr('tabindex', 0)
        .attr('role', 'button')
        .attr('data-index', d => indexOfCell(d))
        .attr('aria-label', describeCell)
        .attr('aria-pressed', chosen)
        .on('click', (event, d) => selectCell(indexOfCell(d), true))
        .on('keydown', onKey(d => selectCell(indexOfCell(d), true)));

    dots.append('circle')   // larger invisible hit area
        .attr('cx', d => x(d.col))
        .attr('cy', d => y(d.rate))
        .attr('r', 13)
        .attr('fill', 'transparent');
    dots.append('circle')
        .attr('class', 'dot')
        .attr('cx', d => x(d.col))
        .attr('cy', d => y(d.rate))
        .attr('r', d => chosen(d) ? 7 : 5)
        .attr('fill', d => rowColors[d.row])
        .attr('stroke', d => chosen(d) ? '#172533' : '#fbfaf5')
        .attr('stroke-width', d => chosen(d) ? 2.5 : 1.5)
        .attr('stroke-dasharray', d => indexOfCell(d) === state.compare ? '3 2' : null);
    dots.filter(chosen)
        .append('text')
        .attr('class', 'dot-label')
        .attr('x', d => x(d.col) - 12)
        .attr('y', d => y(d.rate) + 4)
        .attr('text-anchor', 'end')
        .text(d => percent(d.rate));

    inspectMarks(dots, describeCell, highlightCell);
}


// ============================================================================
// CELL REPORTS: text + example pairs for the selected cells
// ============================================================================

function drawReports() {
    const selected = [state.primary];
    if (state.compare != null) selected.push(state.compare);
    const cells = selected.map(i => story.cells[i]);

    d3.select('#cell-reports')
        .selectAll('article')
        .data(cells)
        .join('article')
        .attr('class', 'cell-report')
        .each(function (cell) {
            const article = d3.select(this);
            article.selectAll('*').remove();
            add(article, 'h4', rowPhrases[cell.row]);
            if (cell.total) {
                add(article, 'p', 'Leader overtaken in ' + n(cell.reverse) + ' of ' + n(cell.total) + ' pairs.', 'small');
                if (cell.sparse) add(article, 'p', 'Small sample · fewer than ' + story.minCell + ' pairs.', 'muted small');
            } else {
                add(article, 'p', 'This group has no eligible pairs.', 'muted small');
            }
            if (cell.examples.length) {
                const list = add(article, 'div', null, 'case-list').attr('aria-label', 'Example restaurant pairs');
                pairButtons(list, cell.examples);
            }
        });

    const [primary, compare] = cells;
    if (!compare) {
        text('heat-comparison', rowPhrases[primary.row] + ' selected. Select another cell in this column to compare.');
    } else if (primary.rate == null || compare.rate == null) {
        text('heat-comparison', 'One of the selected groups has no eligible pairs.');
    } else {
        text('heat-comparison', 'Leaders with ' + reviewCounts[primary.row] + ' were overtaken ' + percent(primary.rate) +
            ' of the time, versus ' + percent(compare.rate) + ' for leaders with ' + reviewCounts[compare.row] +
            ': a difference of about ' + points(primary.rate - compare.rate, 1) + ' percentage points.');
    }
}


// ============================================================================
// UPDATE (after every selection change)
// ============================================================================

function update() {
    markHeat();
    drawColumn();
    drawReports();
}

selectColumn(0, 0);
drawHeat();
update();

listen('explore', () => {
    selectColumn(0, 0);
    update();
});

onResize(() => {
    drawHeat();
    drawColumn();
});
