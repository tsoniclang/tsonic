import { BasicType, type FunctionAst, TypeAst, TypeReference } from "./ast";
import { ast } from "lang:ast";
import { attr, native } from "lang:attributes";
import { bfloat16 } from "lang:numbers";
import { Copy, Plain } from "lang:capabilities";
import { operators } from "lang:arithmetic";
import { add as wrapAdd, subtract as wrapSubtract, multiply as wrapMultiply } from "./wrapping";
import { unsafe } from "lang:unsafe";
import { comptime, code } from "lang:comptime";

type Numeric = int8 | int16 | int32 | int64 | uint8 | uint16 | uint32 | uint64 | float16 | bfloat16 | float32 | float64;

attr(native({ runtime: "simd.Packed", category: "value", device: true, types: [{ takes: "any", storage: "stored" }] }));
declare class Packed<T extends Numeric, N extends comptime<uint32>> implements Plain, Copy {}

attr(
    native({
        runtime: "simd.pack",
        device: true,
        deviceRole: "uniform",
        fails: false,
        reenters: false,
        thread: "any",
        requires: "nothing",
        types: [{ takes: "any" }],
    }),
    { values: native({ escapes: "no" }) },
);
declare function pack<T extends Numeric, N extends comptime<uint32>>(values: T[N]): Packed<T, N>;
attr(
    native({
        runtime: "simd.lanes",
        device: true,
        deviceRole: "uniform",
        fails: false,
        reenters: false,
        thread: "any",
        requires: "nothing",
        types: [{ takes: "any" }],
    }),
);
declare function snapshot<T extends Numeric, N extends comptime<uint32>>(value: Packed<T, N>): T[N];

attr(
    native({
        runtime: "simd.load",
        types: [{ takes: "any" }],
        fails: false,
        reenters: false,
        thread: "any",
        requires: { text: "The start lies in the slice or at its end and all N lanes fit in the remaining count." },
    }),
    { values: native({ escapes: "no" }) },
);
declare function loadPacked<T extends Numeric, N extends comptime<uint32>>(values: Slice<T>, start: uint32): T[N];

attr(
    native({
        runtime: "simd.store",
        fails: false,
        reenters: false,
        thread: "any",
        requires: { text: "The start lies in the slice or at its end and all N lanes fit in the remaining count." },
        types: [{ takes: "any" }],
    }),
    { values: native({ escapes: "no", writes: ["contents", "none"] }) },
);
declare function storePacked<T extends Numeric, N extends comptime<uint32>>(
    value: Packed<T, N>,
    values: mut<Slice<T>>,
    start: uint32,
): void;

attr(
    native({
        runtime: "simd.gather",
        types: [{ takes: "any" }],
        fails: false,
        reenters: false,
        thread: "any",
        requires: { text: "Each position is within the slice." },
    }),
    { values: native({ escapes: "no" }), positions: native({ escapes: "no" }) },
);
declare function gatherPacked<T extends Numeric, N extends comptime<uint32>>(
    values: Slice<T>,
    positions: uint32[N],
): T[N];

function range(total: uint32, start: uint32, count: uint32): void {
    if (start > total || count > total - start) {
        throw new Error("The vector exceeds the slice");
    }
}

function indices<N extends comptime<uint32>>(sliceLength: uint32, elementPositions: uint32[N]): void {
    for (const position of elementPositions) {
        if (position >= sliceLength) {
            throw new Error("The position exceeds the slice");
        }
    }
}

function activeRange(total: uint32, start: uint32, bits: Slice<uint8>): void {
    if (start > total || bits.len() > total - start) {
        activeTail(total, start, bits);
    }
}

function activeTail(total: uint32, start: uint32, bits: Slice<uint8>): void {
    for (let i: uint32 = 0; i < bits.len(); i += 1) {
        if (bits[i] !== 0 && (start > total || i >= total - start)) {
            throw new Error("The mask exceeds the slice");
        }
    }
}

function conversion(t: TypeAst): { text: string; types: TypeReference[] } {
    if (!is<BasicType>(t)) {
        throw new Error("Expected a numeric lane type");
    }
    return { text: "x => " + t.name + "(x)", types: [] };
}

// Choose once for the closed lane type, before the loop over values.
function arithmetic(t: TypeAst, operator: string, whole: string): { text: string; types: TypeReference[] } {
    if (!is<BasicType>(t)) {
        throw new Error("Expected a numeric lane type");
    }
    const floating = t.name === "float16" || t.name === "bfloat16" || t.name === "float32" || t.name === "float64";
    const expression = floating ? "x " + operator + " y" : whole + "(x, y)";
    return { text: "(x, y) => " + expression, types: [] };
}

export class Mask<N extends comptime<uint32>> implements Plain, Copy {
    private readonly packed: Packed<uint8, N>;

    constructor(values: uint8[N]) {
        this.packed = pack<uint8, N>(values);
    }

    get(index: uint32): boolean {
        return this.bytes()[index] !== 0;
    }

    any(): boolean {
        return this.count() !== 0;
    }
    all(): boolean {
        return this.count() === N;
    }

    count(): uint32 {
        const bits = this.bytes();
        let total: uint32 = 0;
        for (const bit of bits) {
            if (bit !== 0) {
                total += 1;
            }
        }
        return total;
    }

    bytes(): uint8[N] {
        return snapshot<uint8, N>(this.packed);
    }
}

attr({
    loadAt: native({
        requires: { text: "The start lies in the slice or at its end and all N lanes fit in the remaining count." },
    }),
    gatherAt: native({ requires: { text: "Each position must be within the source slice." } }),
    scatterAt: native({ requires: { text: "Each position must be within the destination slice." } }),
    maskedLoadAt: native({
        requires: { text: "For each true lane, start plus its index must be within the source slice." },
    }),
    maskedStoreAt: native({
        requires: { text: "For each true lane, start plus its index must be within the destination slice." },
    }),
    storeAt: native({
        requires: { text: "The start lies in the slice or at its end and all N lanes fit in the remaining count." },
    }),
});
export class Vector<T extends Numeric, N extends comptime<uint32>> implements Plain, Copy {
    private readonly packed: Packed<T, N>;

    constructor(values: T[N]) {
        this.packed = pack<T, N>(values);
    }

    constructor(value: T) {
        let values = new T[N]();
        for (let i: uint32 = 0; i < N; i += 1) {
            values[i] = value;
        }
        this.packed = pack<T, N>(values);
    }

    static load<U extends Numeric, M extends comptime<uint32>>(values: Slice<U>, start: uint32): Vector<U, M> {
        range(values.len(), start, M);
        return unsafe(() => Vector.loadAt<U, M>(values, start));
    }

    static loadAt<U extends Numeric, M extends comptime<uint32>>(values: Slice<U>, start: uint32): Vector<U, M> {
        const lanes = unsafe(() => loadPacked<U, M>(values, start));
        return new Vector<U, M>(lanes);
    }

    store(values: mut<Slice<T>>, start: uint32): void {
        range(values.len(), start, N);
        unsafe(() => this.storeAt(values, start));
    }

    storeAt(values: mut<Slice<T>>, start: uint32): void {
        unsafe(() => storePacked<T, N>(this.packed, values, start));
    }

    static gather<U extends Numeric, M extends comptime<uint32>>(
        source: Slice<U>,
        positions: Vector<uint32, M>,
    ): Vector<U, M> {
        indices<M>(source.len(), positions.lanes());
        return unsafe(() => Vector.gatherAt<U, M>(source, positions));
    }

    static gatherAt<U extends Numeric, M extends comptime<uint32>>(
        source: Slice<U>,
        positions: Vector<uint32, M>,
    ): Vector<U, M> {
        const values = unsafe(() => gatherPacked<U, M>(source, positions.lanes()));
        return new Vector<U, M>(values);
    }

    scatter(destination: mut<Slice<T>>, positions: Vector<uint32, N>): void {
        indices<N>(destination.len(), positions.lanes());
        unsafe(() => this.scatterAt(destination, positions));
    }

    scatterAt(destination: mut<Slice<T>>, positions: Vector<uint32, N>): void {
        const lanes = positions.lanes();
        const values = this.lanes();
        for (let i: uint32 = 0; i < N; i += 1) {
            unsafe(() => (destination[lanes[i]] = values[i]));
        }
    }

    static maskedLoad<U extends Numeric, M extends comptime<uint32>>(
        source: Slice<U>,
        start: uint32,
        mask: Mask<M>,
        fallback: Vector<U, M>,
    ): Vector<U, M> {
        const bits = mask.bytes();
        activeRange(source.len(), start, bits);
        return unsafe(() => Vector.maskedLoadAt<U, M>(source, start, mask, fallback));
    }

    static maskedLoadAt<U extends Numeric, M extends comptime<uint32>>(
        source: Slice<U>,
        start: uint32,
        mask: Mask<M>,
        fallback: Vector<U, M>,
    ): Vector<U, M> {
        const bits = mask.bytes();
        let values = fallback.lanes();
        for (let i: uint32 = 0; i < M; i += 1) {
            if (bits[i] !== 0) {
                values[i] = unsafe(() => source[start + i]);
            }
        }
        return new Vector<U, M>(values);
    }

    maskedStore(destination: mut<Slice<T>>, start: uint32, mask: Mask<N>): void {
        activeRange(destination.len(), start, mask.bytes());
        unsafe(() => this.maskedStoreAt(destination, start, mask));
    }

    maskedStoreAt(destination: mut<Slice<T>>, start: uint32, mask: Mask<N>): void {
        const bits = mask.bytes();
        const values = this.lanes();
        for (let i: uint32 = 0; i < N; i += 1) {
            if (bits[i] !== 0) {
                unsafe(() => (destination[start + i] = values[i]));
            }
        }
    }

    shuffle(positions: uint32[N]): Vector<T, N> {
        indices<N>(N, positions);
        const source = this.lanes();
        let result = new T[N]();
        for (let i: uint32 = 0; i < N; i += 1) {
            result[i] = source[positions[i]];
        }
        return new Vector<T, N>(result);
    }

    shuffle(other: Vector<T, N>, positions: uint32[N]): Vector<T, N> {
        const a = this.lanes();
        const b = other.lanes();
        let result = new T[N]();
        for (let i: uint32 = 0; i < N; i += 1) {
            const p = positions[i];
            result[i] = p < N ? a[p] : b[p - N];
        }
        return new Vector<T, N>(result);
    }

    count(): uint32 {
        return N;
    }

    get(index: uint32): T {
        return this.lanes()[index];
    }

    lanes(): T[N] {
        return snapshot<T, N>(this.packed);
    }

    static [operators.add]<U extends Numeric, M extends comptime<uint32>>(
        left: Vector<U, M>,
        right: Vector<U, M>,
    ): Vector<U, M> {
        let a = left.lanes();
        const b = right.lanes();
        const apply = code<(x: U, y: U) => U>(arithmetic(ast<U>(), "+", "wrapAdd"));
        for (let i: uint32 = 0; i < M; i += 1) {
            a[i] = apply(a[i], b[i]);
        }
        return new Vector<U, M>(a);
    }

    static [operators.subtract]<U extends Numeric, M extends comptime<uint32>>(
        left: Vector<U, M>,
        right: Vector<U, M>,
    ): Vector<U, M> {
        let a = left.lanes();
        const b = right.lanes();
        const apply = code<(x: U, y: U) => U>(arithmetic(ast<U>(), "-", "wrapSubtract"));
        for (let i: uint32 = 0; i < M; i += 1) {
            a[i] = apply(a[i], b[i]);
        }
        return new Vector<U, M>(a);
    }

    static [operators.multiply]<U extends Numeric, M extends comptime<uint32>>(
        left: Vector<U, M>,
        right: Vector<U, M>,
    ): Vector<U, M> {
        let a = left.lanes();
        const b = right.lanes();
        const apply = code<(x: U, y: U) => U>(arithmetic(ast<U>(), "*", "wrapMultiply"));
        for (let i: uint32 = 0; i < M; i += 1) {
            a[i] = apply(a[i], b[i]);
        }
        return new Vector<U, M>(a);
    }

    static [operators.divide]<U extends Numeric, M extends comptime<uint32>>(
        left: Vector<U, M>,
        right: Vector<U, M>,
    ): Vector<U, M> {
        let a = left.lanes();
        const b = right.lanes();
        for (let i: uint32 = 0; i < M; i += 1) {
            a[i] /= b[i];
        }
        return new Vector<U, M>(a);
    }

    multiplyAdd(multiplier: Vector<T, N>, addend: Vector<T, N>): Vector<T, N> {
        return this * multiplier + addend;
    }

    sum(): T {
        const values = this.lanes();
        const add = code<(x: T, y: T) => T>(arithmetic(ast<T>(), "+", "wrapAdd"));
        let result: T = 0;
        for (let i: uint32 = 0; i < N; i += 1) {
            result = add(result, values[i]);
        }
        return result;
    }

    dot(other: Vector<T, N>): T {
        return (this * other).sum();
    }

    min(): T {
        const values = this.lanes();
        let result = values[0];
        for (let i: uint32 = 1; i < N; i += 1) {
            if (values[i] < result || values[i] !== values[i]) {
                result = values[i];
            }
        }
        return result;
    }

    max(): T {
        const values = this.lanes();
        let result = values[0];
        for (let i: uint32 = 1; i < N; i += 1) {
            if (values[i] > result || values[i] !== values[i]) {
                result = values[i];
            }
        }
        return result;
    }

    less(other: Vector<T, N>): Mask<N> {
        const a = this.lanes();
        const b = other.lanes();
        let bits = new uint8[N]();
        for (let i: uint32 = 0; i < N; i += 1) {
            bits[i] = a[i] < b[i] ? 1 : 0;
        }
        return new Mask<N>(bits);
    }

    equal(other: Vector<T, N>): Mask<N> {
        const a = this.lanes();
        const b = other.lanes();
        let bits = new uint8[N]();
        for (let i: uint32 = 0; i < N; i += 1) {
            bits[i] = a[i] === b[i] ? 1 : 0;
        }
        return new Mask<N>(bits);
    }

    choose(mask: Mask<N>, other: Vector<T, N>): Vector<T, N> {
        let a = this.lanes();
        const b = other.lanes();
        const bits = mask.bytes();
        for (let i: uint32 = 0; i < N; i += 1) {
            if (bits[i] === 0) {
                a[i] = b[i];
            }
        }
        return new Vector<T, N>(a);
    }

    cast<U extends Numeric>(): Vector<U, N> {
        const values = this.lanes();
        const convert = code<(x: T) => U>(conversion(ast<U>()));
        let result = new U[N]();
        for (let i: uint32 = 0; i < N; i += 1) {
            result[i] = convert(values[i]);
        }
        return new Vector<U, N>(result);
    }
}
