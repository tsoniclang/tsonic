import { comptime } from "lang:comptime";
import { Vector } from "common:simd";

type Whole = int8 | int16 | int32 | int64 | uint8 | uint16 | uint32 | uint64;

export function bitAnd<T extends Whole, N extends comptime<uint32>>(
    left: Vector<T, N>,
    right: Vector<T, N>,
): Vector<T, N> {
    let a = left.lanes();
    const b = right.lanes();
    for (let i: uint32 = 0; i < N; i += 1) {
        a[i] = a[i] & b[i];
    }
    return new Vector<T, N>(a);
}

export function bitOr<T extends Whole, N extends comptime<uint32>>(
    left: Vector<T, N>,
    right: Vector<T, N>,
): Vector<T, N> {
    let a = left.lanes();
    const b = right.lanes();
    for (let i: uint32 = 0; i < N; i += 1) {
        a[i] = a[i] | b[i];
    }
    return new Vector<T, N>(a);
}

export function bitXor<T extends Whole, N extends comptime<uint32>>(
    left: Vector<T, N>,
    right: Vector<T, N>,
): Vector<T, N> {
    let a = left.lanes();
    const b = right.lanes();
    for (let i: uint32 = 0; i < N; i += 1) {
        a[i] = a[i] ^ b[i];
    }
    return new Vector<T, N>(a);
}

export function bitNot<T extends Whole, N extends comptime<uint32>>(left: Vector<T, N>): Vector<T, N> {
    let a = left.lanes();
    for (let i: uint32 = 0; i < N; i += 1) {
        a[i] = ~a[i];
    }
    return new Vector<T, N>(a);
}

export function shiftLeft<T extends Whole, N extends comptime<uint32>>(
    left: Vector<T, N>,
    distance: uint32,
): Vector<T, N> {
    const zero: T = 0;
    const checkedDistance = zero << distance;
    let a = left.lanes();
    for (let i: uint32 = 0; i < N; i += 1) {
        a[i] = a[i] << distance;
    }
    return new Vector<T, N>(a);
}

export function shiftRight<T extends Whole, N extends comptime<uint32>>(
    left: Vector<T, N>,
    distance: uint32,
): Vector<T, N> {
    let a = left.lanes();
    const zero: T = 0;
    const checkedDistance = zero << distance;
    for (let i: uint32 = 0; i < N; i += 1) {
        a[i] = a[i] >> distance;
    }
    return new Vector<T, N>(a);
}

export function shiftRightUnsigned<T extends Whole, N extends comptime<uint32>>(
    left: Vector<T, N>,
    distance: uint32,
): Vector<T, N> {
    let a = left.lanes();
    const zero: T = 0;
    const checkedDistance = zero << distance;
    for (let i: uint32 = 0; i < N; i += 1) {
        a[i] = a[i] >>> distance;
    }
    return new Vector<T, N>(a);
}

export function saturatingAdd<T extends Whole, N extends comptime<uint32>>(
    left: Vector<T, N>,
    right: Vector<T, N>,
): Vector<T, N> {
    return saturate<T, N>(left, right, false);
}

export function saturatingSubtract<T extends Whole, N extends comptime<uint32>>(
    left: Vector<T, N>,
    right: Vector<T, N>,
): Vector<T, N> {
    return saturate<T, N>(left, right, true);
}

function saturate<T extends Whole, N extends comptime<uint32>>(
    left: Vector<T, N>,
    right: Vector<T, N>,
    subtract: boolean,
): Vector<T, N> {
    const zero: T = 0;
    const ones: T = ~zero;
    const maximum = ones < zero ? ones >>> 1 : ones;
    const minimum: T = ~maximum;
    let a = left.lanes();
    const b = right.lanes();
    for (let i: uint32 = 0; i < N; i += 1) {
        const x = a[i];
        const y = b[i];
        if (subtract) {
            if (y > zero && x < minimum + y) {
                a[i] = minimum;
            } else if (y < zero && x > maximum + y) {
                a[i] = maximum;
            } else {
                a[i] = x - y;
            }
        } else if (y > zero && x > maximum - y) {
            a[i] = maximum;
        } else if (y < zero && x < minimum - y) {
            a[i] = minimum;
        } else {
            a[i] = x + y;
        }
    }
    return new Vector<T, N>(a);
}
