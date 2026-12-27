import { Vector, storage } from "./vector";

type Whole = int8 | int16 | int32 | int64 | uint8 | uint16 | uint32 | uint64;

declare function intersection<T extends Whole, N extends comptime<uint32>>(a: T[N], b: T[N]): T[N];
declare function leftShift<T extends Whole, N extends comptime<uint32>>(a: T[N], distance: uint32): T[N];
declare function limitedSum<T extends Whole, N extends comptime<uint32>>(a: T[N], b: T[N], kind: uint8): T[N];

export function bitAnd<T extends Whole, N extends comptime<uint32>>(
    left: Vector<T, N>, right: Vector<T, N>
): Vector<T, N> {
    return new Vector<T, N>(intersection<T, N>(left.lanes(), right.lanes()));
}

export function bitOr<T extends Whole, N extends comptime<uint32>>(
    left: Vector<T, N>, right: Vector<T, N>
): Vector<T, N> {
    let a = left.lanes();
    const b = right.lanes();
    for (let i: uint32 = 0; i < N; i += 1) a[i] = a[i] | b[i];
    return new Vector<T, N>(a);
}

export function bitXor<T extends Whole, N extends comptime<uint32>>(
    left: Vector<T, N>, right: Vector<T, N>
): Vector<T, N> {
    let a = left.lanes();
    const b = right.lanes();
    for (let i: uint32 = 0; i < N; i += 1) a[i] = a[i] ^ b[i];
    return new Vector<T, N>(a);
}

export function bitNot<T extends Whole, N extends comptime<uint32>>(
    left: Vector<T, N>
): Vector<T, N> {
    let a = left.lanes();
    for (let i: uint32 = 0; i < N; i += 1) a[i] = ~a[i];
    return new Vector<T, N>(a);
}

export function shiftLeft<T extends Whole, N extends comptime<uint32>>(
    left: Vector<T, N>, distance: uint32
): Vector<T, N> {
    const zero: T = 0;
    const checkedDistance = zero << distance;
    return new Vector<T, N>(leftShift<T, N>(left.lanes(), distance));
}

export function shiftRight<T extends Whole, N extends comptime<uint32>>(
    left: Vector<T, N>, distance: uint32
): Vector<T, N> {
    let a = left.lanes();
    const zero: T = 0;
    const checkedDistance = zero << distance;
    for (let i: uint32 = 0; i < N; i += 1) a[i] = a[i] >> distance;
    return new Vector<T, N>(a);
}

export function shiftRightUnsigned<T extends Whole, N extends comptime<uint32>>(
    left: Vector<T, N>, distance: uint32
): Vector<T, N> {
    let a = left.lanes();
    const zero: T = 0;
    const checkedDistance = zero << distance;
    for (let i: uint32 = 0; i < N; i += 1) a[i] = a[i] >>> distance;
    return new Vector<T, N>(a);
}

export function saturatingAdd<T extends Whole, N extends comptime<uint32>>(
    left: Vector<T, N>, right: Vector<T, N>
): Vector<T, N> {
    return new Vector<T, N>(limitedSum<T, N>(left.lanes(), right.lanes(), storage<T>(0)));
}

export function saturatingSubtract<T extends Whole, N extends comptime<uint32>>(
    left: Vector<T, N>, right: Vector<T, N>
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
        const result = x - y;
        if (y < zero && result < x) a[i] = maximum;
        else if (y > zero && result > x) a[i] = minimum;
        else a[i] = result;
    }
    return new Vector<T, N>(a);
}
