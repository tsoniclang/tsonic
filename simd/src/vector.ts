type Numeric = int8 | int16 | int32 | int64 | uint8 | uint16 | uint32 | uint64 | float16 | bfloat16 | float32 | float64;

declare class Packed<T extends Numeric, N extends comptime<uint32>> implements Plain, ImplicitlyCopyable {
    constructor(values: T[N], kind: uint8);
    lane(index: uint32): T;
    lanes(): T[N];
    ordered(): T;
    plus(other: Packed<T, N>): T[N];
    minus(other: Packed<T, N>): T[N];
    times(other: Packed<T, N>): T[N];
    multiplyAdd(multiplier: Packed<T, N>, addend: Packed<T, N>): T[N];
    less(other: Packed<T, N>): uint8[N];
    equal(other: Packed<T, N>): uint8[N];
    choose(bits: uint8[N], other: Packed<T, N>): T[N];
    store(values: mut<Slice<T>>, start: uint32): void;
}

declare function loaded<T extends Numeric, N extends comptime<uint32>>(
    values: Slice<T>, start: uint32, count: uint32, kind: uint8
): T[N];
declare function gathered<T extends Numeric, N extends comptime<uint32>>(
    values: Slice<T>, positions: uint32[N], kind: uint8
): T[N];
declare function reordered<T extends Numeric, N extends comptime<uint32>>(values: T[N], positions: uint32[N]): T[N];

function range(total: uint32, start: uint32, count: uint32): void {
    if (start > total || count > total - start) throw new Error("The vector exceeds the slice");
}

function indices<N extends comptime<uint32>>(sliceLength: uint32, elementPositions: uint32[N]): void {
    if (!within<N>(elementPositions, sliceLength)) throw new Error("The position exceeds the slice");
}

function activeRange(total: uint32, start: uint32, bits: Slice<uint8>): void {
    if (start > total || bits.count > total - start) activeTail(total, start, bits);
}

function activeTail(total: uint32, start: uint32, bits: Slice<uint8>): void {
    for (let i: uint32 = 0; i < bits.count; i += 1) {
        if (bits[i] !== 0 && (start > total || i >= total - start)) throw new Error("The mask exceeds the slice");
    }
}

declare function within<N extends comptime<uint32>>(positions: uint32[N], count: uint32): boolean;
declare function masked<T extends Numeric, N extends comptime<uint32>>(
    source: Slice<T>, start: uint32, bits: uint8[N], fallback: T[N]
): T[N];

export function storage<T extends Numeric>(zero: T): uint8 {
    if (is<int8>(zero)) return 0;
    if (is<int16>(zero)) return 1;
    if (is<int32>(zero)) return 2;
    if (is<int64>(zero)) return 3;
    if (is<uint8>(zero)) return 4;
    if (is<uint16>(zero)) return 5;
    if (is<uint32>(zero)) return 6;
    if (is<uint64>(zero)) return 7;
    if (is<float16>(zero)) return 8;
    if (is<bfloat16>(zero)) return 9;
    if (is<float32>(zero)) return 10;
    return 11;
}

// Each conversion runs in Tsonic. At the call the two types are the same.
declare function typedLane<T extends Numeric, U extends Numeric>(value: T, destination: U): U;

function converted<T extends Numeric, U extends Numeric>(value: T): U {
    const zero: U = 0;
    if (is<int8>(zero)) return typedLane(int8(value), zero);
    if (is<int16>(zero)) return typedLane(int16(value), zero);
    if (is<int32>(zero)) return typedLane(int32(value), zero);
    if (is<int64>(zero)) return typedLane(int64(value), zero);
    if (is<uint8>(zero)) return typedLane(uint8(value), zero);
    if (is<uint16>(zero)) return typedLane(uint16(value), zero);
    if (is<uint32>(zero)) return typedLane(uint32(value), zero);
    if (is<uint64>(zero)) return typedLane(uint64(value), zero);
    if (is<float16>(zero)) return typedLane(float16(value), zero);
    if (is<bfloat16>(zero)) return typedLane(bfloat16(value), zero);
    if (is<float32>(zero)) return typedLane(float32(value), zero);
    return typedLane(float64(value), zero);
}

export class Mask<N extends comptime<uint32>> implements Plain, ImplicitlyCopyable {
    private readonly packed: Packed<uint8, N>;

    constructor(values: uint8[N]) {
        this.packed = new Packed<uint8, N>(values, storage<uint8>(0));
    }

    get(index: uint32): boolean {
        if (index >= N) return this.packed.lanes()[index] !== 0;
        return unsafe(() => this.packed.lane(index)) !== 0;
    }

    any(): boolean { return this.count() !== 0; }
    all(): boolean { return this.count() === N; }

    count(): uint32 {
        const bits = this.bytes();
        let total: uint32 = 0;
        for (const bit of bits) if (bit !== 0) total += 1;
        return total;
    }

    bytes(): uint8[N] {
        return this.packed.lanes();
    }
}

export class Vector<T extends Numeric, N extends comptime<uint32>> implements Plain, ImplicitlyCopyable {
    private readonly packed: Packed<T, N>;

    constructor(values: T[N]) {
        this.packed = new Packed<T, N>(values, storage<T>(0));
    }

    constructor(value: T) {
        let values = new T[N]();
        for (let i: uint32 = 0; i < N; i += 1) values[i] = value;
        this.packed = new Packed<T, N>(values, storage<T>(0));
    }

    static load<U extends Numeric, M extends comptime<uint32>>(values: Slice<U>, start: uint32): Vector<U, M> {
        range(values.count, start, M);
        return unsafe(() => Vector.loadAt<U, M>(values, start));
    }

    static loadAt<U extends Numeric, M extends comptime<uint32>>(values: Slice<U>, start: uint32): Vector<U, M> {
        const lanes = unsafe(() => loaded<U, M>(values, start, M, storage<U>(0)));
        return new Vector<U, M>(lanes);
    }

    store(values: mut<Slice<T>>, start: uint32): void {
        range(values.count, start, N);
        unsafe(() => this.storeAt(values, start));
    }

    storeAt(values: mut<Slice<T>>, start: uint32): void {
        unsafe(() => this.packed.store(values, start));
    }

    static gather<U extends Numeric, M extends comptime<uint32>>(
        source: Slice<U>, positions: Vector<uint32, M>
    ): Vector<U, M> {
        indices<M>(source.count, positions.lanes());
        return unsafe(() => Vector.gatherAt<U, M>(source, positions));
    }

    static gatherAt<U extends Numeric, M extends comptime<uint32>>(
        source: Slice<U>, positions: Vector<uint32, M>
    ): Vector<U, M> {
        const values = unsafe(() => gathered<U, M>(source, positions.lanes(), storage<U>(0)));
        return new Vector<U, M>(values);
    }

    scatter(destination: mut<Slice<T>>, positions: Vector<uint32, N>): void {
        indices<N>(destination.count, positions.lanes());
        unsafe(() => this.scatterAt(destination, positions));
    }

    scatterAt(destination: mut<Slice<T>>, positions: Vector<uint32, N>): void {
        const lanes = positions.lanes();
        const values = this.lanes();
        for (let i: uint32 = 0; i < N; i += 1) unsafe(() => destination[lanes[i]] = values[i]);
    }

    static maskedLoad<U extends Numeric, M extends comptime<uint32>>(
        source: Slice<U>, start: uint32, mask: Mask<M>, fallback: Vector<U, M>
    ): Vector<U, M> {
        const bits = mask.bytes();
        activeRange(source.count, start, bits);
        const values = unsafe(() => masked<U, M>(source, start, bits, fallback.lanes()));
        return new Vector<U, M>(values);
    }

    static maskedLoadAt<U extends Numeric, M extends comptime<uint32>>(
        source: Slice<U>, start: uint32, mask: Mask<M>, fallback: Vector<U, M>
    ): Vector<U, M> {
        const bits = mask.bytes();
        let values = fallback.lanes();
        for (let i: uint32 = 0; i < M; i += 1) {
            if (bits[i] !== 0) values[i] = unsafe(() => source[start + i]);
        }
        return new Vector<U, M>(values);
    }

    maskedStore(destination: mut<Slice<T>>, start: uint32, mask: Mask<N>): void {
        activeRange(destination.count, start, mask.bytes());
        unsafe(() => this.maskedStoreAt(destination, start, mask));
    }

    maskedStoreAt(destination: mut<Slice<T>>, start: uint32, mask: Mask<N>): void {
        const bits = mask.bytes();
        const values = this.lanes();
        for (let i: uint32 = 0; i < N; i += 1) {
            if (bits[i] !== 0) unsafe(() => destination[start + i] = values[i]);
        }
    }

    shuffle(positions: uint32[N]): Vector<T, N> {
        indices<N>(N, positions);
        return new Vector<T, N>(unsafe(() => reordered<T, N>(this.lanes(), positions)));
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

    count(): uint32 { return N; }

    get(index: uint32): T {
        if (index >= N) return this.packed.lanes()[index];
        return unsafe(() => this.packed.lane(index));
    }

    lanes(): T[N] {
        return this.packed.lanes();
    }

    static [operators.add]<U extends Numeric, M extends comptime<uint32>>(
        left: Vector<U, M>, right: Vector<U, M>
    ): Vector<U, M> {
        if (storage<U>(0) !== 9) return new Vector<U, M>(left.packed.plus(right.packed));
        let a = left.packed.lanes();
        const b = right.packed.lanes();
        for (let i: uint32 = 0; i < M; i += 1) a[i] += b[i];
        return new Vector<U, M>(a);
    }

    static [operators.subtract]<U extends Numeric, M extends comptime<uint32>>(
        left: Vector<U, M>, right: Vector<U, M>
    ): Vector<U, M> {
        if (storage<U>(0) !== 9) return new Vector<U, M>(left.packed.minus(right.packed));
        let a = left.packed.lanes();
        const b = right.packed.lanes();
        for (let i: uint32 = 0; i < M; i += 1) a[i] -= b[i];
        return new Vector<U, M>(a);
    }

    static [operators.multiply]<U extends Numeric, M extends comptime<uint32>>(
        left: Vector<U, M>, right: Vector<U, M>
    ): Vector<U, M> {
        if (storage<U>(0) !== 9) return new Vector<U, M>(left.packed.times(right.packed));
        let a = left.packed.lanes();
        const b = right.packed.lanes();
        for (let i: uint32 = 0; i < M; i += 1) a[i] *= b[i];
        return new Vector<U, M>(a);
    }

    static [operators.divide]<U extends Numeric, M extends comptime<uint32>>(
        left: Vector<U, M>, right: Vector<U, M>
    ): Vector<U, M> {
        let a = left.packed.lanes();
        const b = right.packed.lanes();
        for (let i: uint32 = 0; i < M; i += 1) a[i] /= b[i];
        return new Vector<U, M>(a);
    }

    multiplyAdd(multiplier: Vector<T, N>, addend: Vector<T, N>): Vector<T, N> {
        if (storage<T>(0) === 9) return (this * multiplier) + addend;
        return new Vector<T, N>(this.packed.multiplyAdd(multiplier.packed, addend.packed));
    }

    sum(): T {
        if (storage<T>(0) !== 9) return this.packed.ordered();
        const values = this.packed.lanes();
        let result: T = 0;
        for (let i: uint32 = 0; i < N; i += 1) result += values[i];
        return result;
    }

    dot(other: Vector<T, N>): T {
        return (this * other).sum();
    }

    min(): T {
        const values = this.packed.lanes();
        let result = values[0];
        for (let i: uint32 = 1; i < N; i += 1) {
            if (values[i] < result || values[i] !== values[i]) result = values[i];
        }
        return result;
    }

    max(): T {
        const values = this.packed.lanes();
        let result = values[0];
        for (let i: uint32 = 1; i < N; i += 1) {
            if (values[i] > result || values[i] !== values[i]) result = values[i];
        }
        return result;
    }

    less(other: Vector<T, N>): Mask<N> {
        return new Mask<N>(this.packed.less(other.packed));
    }

    equal(other: Vector<T, N>): Mask<N> {
        return new Mask<N>(this.packed.equal(other.packed));
    }

    choose(mask: Mask<N>, other: Vector<T, N>): Vector<T, N> {
        return new Vector<T, N>(this.packed.choose(mask.bytes(), other.packed));
    }

    cast<U extends Numeric>(): Vector<U, N> {
        const values = this.packed.lanes();
        let result = new U[N]();
        for (let i: uint32 = 0; i < N; i += 1) result[i] = converted<T, U>(values[i]);
        return new Vector<U, N>(result);
    }
}
