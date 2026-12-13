// Fills every <span data-stat="name"> in index.html from story.json, so the prose numbers cannot
// drift from the charts after the analysis is re-run.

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

// Gap in share overtaken between "fewer reviews" and "more reviews" leaders in one column
const spread = col => {
    const fewer = cellAt(0, col).rate;
    const more = cellAt(2, col).rate;
    return fewer == null || more == null ? null : fewer - more;
};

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
    aheadClose: percent(share(inColumn(0), 'ahead')),
    aheadMid: percent(share(inColumn(1), 'ahead')),
    aheadWide: percent(share(inColumn(2), 'ahead')),
    overCloseFewer: percent(closeFewer.rate),
    overCloseMore: percent(cellAt(2, 0).rate),
    aheadCloseFewer: percent(closeFewer.total ? closeFewer.ahead / closeFewer.total : null),
    wideSpread: spread(2) == null ? '—' : points(spread(2), 1),
    weight: n(story.weight),
    gainPts: points(diff / e.total),
    differentShare: percent(e.different / e.total),
    closeShareOfDifferent: percent(e.different ? d3.sum(inColumn(0), c => c.different) / e.different : null)
};

d3.selectAll('[data-stat]')
    .filter(function () { return stats[this.dataset.stat] != null; })
    .text(function () { return stats[this.dataset.stat]; });
