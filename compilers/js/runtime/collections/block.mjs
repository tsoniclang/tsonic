// A block is its backing array. A flag belongs to the slot, independently
// of zero, absence, or a host value represented by undefined.
const occupied = Symbol("occupied");

export function allocate(count, Kind) {
    const block = new globalThis[Kind](count);
    block[occupied] = new Uint8Array(count);
    return block;
}

function live(block) {
    const slots = block[occupied];
    if (slots == null) {
        throw new Error("The block was released");
    }
    return slots;
}

function extent(block, at, count) {
    const slots = live(block);
    if (at > slots.length || count > slots.length - at) {
        throw new RangeError("Block index out of range");
    }
    return slots;
}

function slot(block, at, expected) {
    const slots = extent(block, at, 1);
    if (slots[at] !== expected) {
        throw new Error(expected ? "Empty block slot" : "Occupied block slot");
    }
    return slots;
}

export function capacity(block) {
    return live(block).length;
}

export function put(block, at, value) {
    const slots = slot(block, at, 0);
    block[at] = value;
    slots[at] = 1;
}

// Return the owner. The loan keeps the already evaluated index as its key.
export function project(block, at) {
    slot(block, at, 1);
    return block;
}

function vacate(block, slots, at) {
    slots[at] = 0;
    if (Array.isArray(block)) {
        block[at] = undefined;
    }
}

export function take(block, at) {
    const slots = slot(block, at, 1);
    const value = block[at];
    vacate(block, slots, at);
    return value;
}

export function end(block, at, release) {
    const detached = take(block, at);
    if (release !== null) {
        release(detached);
    }
}

function requireRange(slots, first, count, expected) {
    for (let i = first; i < first + count; ++i) {
        if (slots[i] !== expected) {
            throw new Error(expected ? "Empty source slot" : "Occupied destination");
        }
    }
}

export function transfer(to, at, from, start, count) {
    if (to === from) {
        throw new Error("Transfer requires separate blocks");
    }
    const destination = extent(to, at, count);
    const source = extent(from, start, count);
    requireRange(source, start, count, 1);
    requireRange(destination, at, count, 0);
    for (let i = 0; i < count; ++i) {
        to[at + i] = from[start + i];
        destination[at + i] = 1;
        vacate(from, source, start + i);
    }
}

export function slide(block, at, from, count) {
    const slots = extent(block, from, count);
    extent(block, at, count);
    if (at === from || count === 0) {
        return;
    }
    requireRange(slots, from, count, 1);
    const width = Math.min(count, Math.abs(from - at));
    const target = at < from ? at : at + count - width;
    const old = at < from ? from + count - width : from;
    requireRange(slots, target, width, 0);
    block.copyWithin(at, from, from + count);
    slots.fill(1, target, target + width);
    for (let i = old; i < old + width; ++i) {
        vacate(block, slots, i);
    }
}

export function free(block) {
    const slots = live(block);
    if (slots.includes(1)) {
        throw new Error("Block still owns values");
    }
    block[occupied] = null;
}
