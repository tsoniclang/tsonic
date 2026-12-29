// `Kind` is the typed array of the value. A boolean uses one byte.
export function createAtomic(Kind, initial) {
    const cell = new Kind(new SharedArrayBuffer(Kind.BYTES_PER_ELEMENT));
    Atomics.store(cell, 0, initial);
    return cell;
}

// Every accepted order uses one sequentially consistent instruction.
// The shared word itself, including its width, travels with the owner.
export function loadWord(cell) {
    return Atomics.load(cell, 0);
}
export function storeWord(cell, value) {
    Atomics.store(cell, 0, value);
}
export function exchangeWord(cell, value) {
    return Atomics.exchange(cell, 0, value);
}
export function addWord(cell, value) {
    return Atomics.add(cell, 0, value);
}
export function compareWord(cell, expected, value) {
    return Atomics.compareExchange(cell, 0, expected, value);
}
export function loadBit(cell) {
    return Atomics.load(cell, 0) !== 0;
}
export function exchangeBit(cell, value) {
    return Atomics.exchange(cell, 0, value) !== 0;
}
export function compareBit(cell, expected, value) {
    return Atomics.compareExchange(cell, 0, expected, value) !== 0;
}
