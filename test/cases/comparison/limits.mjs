const highest = 400;

// Limits below `enough` to try: all of them, or some with equal distances and the last ones.
function lower(enough) {
    if (enough <= highest) return Array.from({ length: enough }, (_, i) => i);
    const rows = new Set(Array.from({ length: highest }, (_, i) => Math.floor(i * enough / highest)));
    for (const distance of [1, 2, 3]) rows.add(enough - distance);
    return [...rows];
}

const refused = (outcome, dimension) => outcome.limited?.dimension === dimension;

// The smallest limit that does not refuse, if a larger one refuses less.
export function smallest(check, project, dimension) {
    const at = limit => check({ ...project, limits: { ...project.limits, [dimension]: limit } });
    let low = -1, high = 1;
    while (refused(at(high), dimension)) {
        if (high >= project.limits[dimension]) return null;
        low = high;
        high = Math.min(high * 2, project.limits[dimension]);
    }
    while (high - low > 1) {
        const middle = Math.floor((low + high) / 2);
        if (refused(at(middle), dimension)) low = middle;
        else high = middle;
    }
    return { enough: high, at };
}

// Each lower limit refuses with its dimension, and the smallest sufficient one gives the outcome of a large one.
export function cut(check, project, dimension) {
    const found = smallest(check, project, dimension);
    if (found === null) return { outcome: null, differences: ["no limit of " + dimension + " is sufficient"] };
    const wrong = lower(found.enough).find(limit => !refused(found.at(limit), dimension));
    return {
        outcome: found.at(found.enough),
        differences: wrong === undefined ? [] : ["the limit " + wrong + " of " + dimension + " does not refuse, but " + (found.enough - 1) + " does"],
    };
}
