// ============================================================================
// STATS.JS - fills the numbers quoted in the article text
// ============================================================================
// Every <span data-stat="name"> in index.html gets its value from story.json,
// so the text always matches the charts after the analysis is re-run.
// ============================================================================

import { story, n, percent, points, longDate, year } from './data.js';

const cells = story.cells;
const e = story.evaluation;
const { development, validation } = story.periods;

const inColumn = col => cells.filter(c => c.col === col);
const cellAt = (row, col) => cells.find(c => c.row === row && c.col === col);

// Share of pairs in a group of cells with a given outcome ('ahead', 'reverse', ...)
function share(group, key) {
    const total = d3.sum(group, c => c.total);
    return total ? d3.sum(group, c => c[key]) / total : null;
}

// Difference in share overtaken between "fewer reviews" and "more reviews" leaders in one column
function spread(col) {
    const fewer = cellAt(0, col).rate;
    const more = cellAt(2, col).rate;
    return fewer == null || more == null ? null : fewer - more;
}

const spreads = [0, 1, 2].map(spread).filter(v => v != null);
const closeFewer = cellAt(0, 0);
const diff = e.countCorrect - e.ratingCorrect;

const stats = {
    reviews: (story.coverage.matchedReviews / 1e6).toFixed(1) + ' million',
    coverage: longDate(story.coverage.allDates[0]) + ', to ' + longDate(story.coverage.allDates[1]),
    minHistory: n(story.minHistory),
    minFollowup: n(story.minFollowup),
    months: n(story.months),
    cutoff: longDate(validation.start),
    trainYear: year(development.start),
    testYear: year(validation.start),
    pairs: n(d3.sum(cells, c => c.total)),
    restaurants: n(validation.eligibleRestaurants),
    aheadAll: percent(share(cells, 'ahead')),
    overtakenAll: percent(share(cells, 'reverse')),
    aheadClose: percent(share(inColumn(0), 'ahead')),
    aheadMid: percent(share(inColumn(1), 'ahead')),
    aheadWide: percent(share(inColumn(2), 'ahead')),
    overClose: percent(share(inColumn(0), 'reverse')),
    overWide: percent(share(inColumn(2), 'reverse')),
    overCloseFewer: percent(closeFewer.rate),
    overCloseMore: percent(cellAt(2, 0).rate),
    aheadCloseFewer: percent(closeFewer.total ? closeFewer.ahead / closeFewer.total : null),
    wideSpread: spread(2) == null ? '—' : points(spread(2), 1),
    maxSpread: spreads.length ? points(d3.max(spreads, Math.abs), 1) : '—',
    weight: n(story.weight),
    scored: n(e.total),
    gainCount: n(Math.abs(diff)),
    gainPts: points(diff / e.total),
    differentShare: percent(e.different / e.total),
    closeShareOfDifferent: percent(e.different ? d3.sum(inColumn(0), c => c.different) / e.different : null),
    countWinShare: percent(e.different ? e.countOnDifferent / e.different : null)
};

d3.selectAll('[data-stat]')
    .filter(function () { return stats[this.dataset.stat] != null; })
    .text(function () { return stats[this.dataset.stat]; });
