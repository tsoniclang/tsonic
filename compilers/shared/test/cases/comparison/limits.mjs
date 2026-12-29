import { isDeepStrictEqual } from "node:util";

// Find the first sufficient allowance. Only the two adjacent outcomes are compared.
export function cut(check, project, dimension, ordinary) {
    const at = limit => check({ ...project, limits: { ...project.limits, [dimension]: limit } });
    const refused = limit => at(limit).limited?.dimension === dimension;
    let low = -1,
        high = 1;
    while (refused(high)) {
        if (high >= project.limits[dimension]) {
            return ["no limit of " + dimension + " is sufficient"];
        }
        low = high;
        high = Math.min(high * 2, project.limits[dimension]);
    }
    while (high - low > 1) {
        const middle = Math.floor((low + high) / 2);
        if (refused(middle)) {
            low = middle;
        } else {
            high = middle;
        }
    }
    if (low < 0 || !refused(low)) {
        return ["no refusal just below " + high + " of " + dimension];
    }
    return isDeepStrictEqual(at(high), ordinary)
        ? []
        : ["different answer with the smallest " + dimension + " of " + high];
}
