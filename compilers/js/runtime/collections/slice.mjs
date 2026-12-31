import { bounds, order } from "./fault.mjs";

// The index is an unsigned integer. Read the list length after evaluating both arguments.
export function at(values, index) {
    if (index >= values.length) {
        bounds("Index");
    }
    return values[index];
}

// The part from `from` up to and without `to` of `count` elements.
export function checkPart(count, from, to, operation) {
    if (from > to) {
        order(operation);
    }
    if (to > count) {
        bounds(operation);
    }
}

// The part with all elements of an array.
export function partOf(data) {
    return { data, start: 0, count: data.length };
}

// Two elements of the part change places.
export function exchange(data, start, count, first, second, operation) {
    if (first >= count || second >= count) {
        bounds(operation);
    }
    if (first === second) {
        return;
    }
    const held = data[start + first];
    data[start + first] = data[start + second];
    data[start + second] = held;
}

// An array with the elements of the part. It is the array itself if the part has all of them.
export function elementsOf({ data, start, count }) {
    return count === data.length ? data : data.slice(start, start + count);
}
