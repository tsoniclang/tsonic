import { bounds, order } from "./fault.mjs";

// The part from `from` up to and without `to` of `count` elements.
export function checkPart(count, from, to, operation, site, start, end) {
    if (from > to) order(operation, site, start, end);
    if (to > count) bounds(operation, site, start, end);
}

// The part with all elements of an array.
export function partOf(data) { return { data, start: 0, count: data.length }; }

// Two elements of the part change places.
export function exchange(data, start, count, first, second, operation, site, from, to) {
    if (first >= count || second >= count) bounds(operation, site, from, to);
    if (first === second) return;
    const held = data[start + first];
    data[start + first] = data[start + second];
    data[start + second] = held;
}

// An array with the elements of the part. It is the array itself if the part has all of them.
export function elementsOf({ data, start, count }) { return count === data.length ? data : data.slice(start, start + count); }

export function joinPart(part, separator) { return elementsOf(part).join(separator); }

export function removeItem(list, index, ...site) {
    if (index >= list.length) bounds(...site);
    return list.splice(index, 1)[0];
}

export function subrange(data, offset, count, first, after, ...site) {
    checkPart(count, first, after, ...site);
    return { data, start: offset + first, count: after - first };
}
