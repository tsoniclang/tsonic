export const arrays = [
    Int8Array, Int16Array, Int32Array, BigInt64Array, Uint8Array, Uint16Array,
    Uint32Array, BigUint64Array, Float16Array, Float32Array, Float32Array, Float64Array
];

// Only byte slices cross the boundary as a direct view. Other slices
// retain their offset in the caller's array. A load owns its result.
export function loaded(values, start, count, kind) {
    const bytes = values instanceof Uint8Array;
    const data = bytes ? values : values.data;
    const offset = bytes ? start : values.start + start;
    const result = new arrays[kind](count);
    for (let i = 0; i < count; i++) result[i] = data[offset + i];
    return result;
}

export function within(positions, count) {
    return positions.every(index => index < count);
}

export function masked(values, start, bits, fallback) {
    const bytes = values instanceof Uint8Array;
    const data = bytes ? values : values.data;
    const offset = bytes ? start : values.start + start;
    const result = fallback.slice();
    for (let i = 0; i < bits.length; i++) if (bits[i] !== 0) result[i] = data[offset + i];
    return result;
}

export function reordered(values, positions) {
    return values.map((_, i) => values[positions[i]]);
}

export function gathered(values, positions, kind) {
    const bytes = values instanceof Uint8Array;
    const data = bytes ? values : values.data;
    const start = bytes ? 0 : values.start;
    const result = new arrays[kind](positions.length);
    for (let i = 0; i < positions.length; i++) result[i] = data[start + positions[i]];
    return result;
}

export class Packed {
    constructor(values, kind) {
        this.data = new arrays[kind](values);
    }
    static store(self, values, start) {
        if (values instanceof Uint8Array) {
            values.set(self.data, start);
            return;
        }
        const offset = values.start + start;
        for (let i = 0; i < self.data.length; i++) values.data[offset + i] = self.data[i];
    }
    static lane(self, index) { return self.data[index]; }
    static lanes(self) { return self.data.slice(); }
    static ordered(self) {
        const sum = new self.data.constructor(1);
        for (const lane of self.data) sum[0] += lane;
        return sum[0];
    }
    static plus(self, other) { return self.data.map((x, i) => x + other.data[i]); }
    static minus(self, other) { return self.data.map((x, i) => x - other.data[i]); }
    static times(self, other) {
        if (self.data instanceof Int32Array || self.data instanceof Uint32Array) {
            return self.data.map((x, i) => Math.imul(x, other.data[i]));
        }
        return self.data.map((x, i) => x * other.data[i]);
    }
    static multiplyAdd(self, multiplier, addend) {
        // The typed intermediate rounds the product before the addition.
        const product = Packed.times(self, multiplier);
        for (let i = 0; i < product.length; i++) product[i] += addend.data[i];
        return product;
    }
    static less(self, other) {
        return Uint8Array.from(self.data, (x, i) => x < other.data[i] ? 1 : 0);
    }
    static equal(self, other) {
        return Uint8Array.from(self.data, (x, i) => x === other.data[i] ? 1 : 0);
    }
    static choose(self, bits, other) {
        return self.data.map((x, i) => bits[i] !== 0 ? x : other.data[i]);
    }
}

export function typedLane(value, destination) { return value; }
