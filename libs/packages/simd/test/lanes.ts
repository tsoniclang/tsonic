import { unsafe } from "lang:unsafe";
import { comptime } from "lang:comptime";
import {
    Vector,
    Mask,
    bitAnd,
    bitOr,
    bitXor,
    bitNot,
    shiftLeft,
    shiftRight,
    shiftRightUnsigned,
    saturatingAdd,
    saturatingSubtract,
} from "@tsonic/simd";

type Whole = int8 | int16 | int32 | int64 | uint8 | uint16 | uint32 | uint64;

function limits<T extends Whole>(low: T, high: T): void {
    const a = new Vector<T, 3>([low, 10, high]);
    const b = new Vector<T, 3>([1, 6, 1]);
    const sum = saturatingAdd<T, 3>(a, b);
    const difference = saturatingSubtract<T, 3>(a, b);
    if (sum.get(0) !== low + 1 || sum.get(1) !== 16 || sum.get(2) !== high) {
        throw new Error("add");
    }
    if (difference.get(0) !== low || difference.get(1) !== 4 || difference.get(2) !== high - 1) {
        throw new Error("sub");
    }
    if (bitAnd<T, 3>(a, b).get(1) !== 2 || bitOr<T, 3>(a, b).get(1) !== 14) {
        throw new Error("bits");
    }
    if (bitXor<T, 3>(a, b).get(1) !== 12 || bitNot<T, 3>(a).get(0) !== high) {
        throw new Error("flip");
    }
    if (shiftLeft<T, 3>(a, 1).get(1) !== 20 || shiftRight<T, 3>(a, 1).get(1) !== 5) {
        throw new Error("shift");
    }
}

function masks(): void {
    const some = new Mask<3>([0, 255, 1]);
    if (!some.any() || some.all() || some.count() !== 2) {
        throw new Error("some");
    }
    const none = new Mask<3>([0, 0, 0]);
    const all = new Mask<3>([2, 128, 255]);
    if (none.any() || none.count() !== 0 || !all.all()) {
        throw new Error("none or all");
    }
    let xs: int32[] = [7, 8, 9];
    const fill = new Vector<int32, 3>(-1);
    const a = Vector.maskedLoad<int32, 3>(xs, 0, some, fill);
    if (a.get(0) !== -1 || a.get(1) !== 8 || a.get(2) !== 9) {
        throw new Error("inactive");
    }
    const b = Vector.maskedLoad<int32, 3>(xs, 4294967295, none, fill);
    b.maskedStore(xs, 4294967295, none);
    if (b.sum() !== -3 || xs[0] !== 7) {
        throw new Error("no access");
    }
    const tail = new Mask<3>([1, 1, 0]);
    const c = unsafe(() => Vector.maskedLoadAt<int32, 3>(xs, 1, tail, fill));
    if (c.sum() !== 16) {
        throw new Error("tail read");
    }
    unsafe(() => fill.maskedStoreAt(xs, 1, tail));
    if (xs[0] !== 7 || xs[1] !== -1 || xs[2] !== -1) {
        throw new Error("tail write");
    }
    let failed = 0;
    try {
        a.maskedStore(xs, 1, all);
    } catch (error) {
        failed += 1;
    }
    try {
        Vector.maskedLoad<int32, 3>(xs, 4294967295, some, fill);
    } catch (error) {
        failed += 1;
    }
    if (failed !== 2 || xs[2] !== -1) {
        throw new Error("masked bounds");
    }
}

function partialBlock(): void {
    let input = new int16[3]();
    input[1] = 7;
    input[2] = 11;
    const tail = new Mask<8>([0, 2, 255, 0, 0, 0, 0, 0]);
    const fallback = new Vector<int16, 8>(-1);
    const value = Vector.maskedLoad<int16, 8>(input, 0, tail, fallback);
    if (value.sum() !== 12 || value.get(2) !== 11 || value.get(3) !== -1) {
        throw new Error("tail");
    }
    const single = Vector.maskedLoad<int16, 1>(input, 2, new Mask<1>([1]), new Vector<int16, 1>(0));
    if (single.shuffle([0]).sum() !== 11) {
        throw new Error("one lane");
    }
    const zero = Vector.maskedLoad<int16, 0>(input, 4294967295, new Mask<0>([]), new Vector<int16, 0>(0));
    if (zero.shuffle([]).sum() !== 0) {
        throw new Error("no lanes");
    }
    const empty = new Mask<8>([0, 0, 0, 0, 0, 0, 0, 0]);
    if (Vector.maskedLoad<int16, 8>(input, 4294967295, empty, fallback).sum() !== -8) {
        throw new Error("mask");
    }
}

function permutations(): void {
    const a = new Vector<int32, 3>([1, 2, 3]);
    let lanes = a.lanes();
    lanes[0] = 999;
    const positions: uint32[3] = comptime([2, 0, 1]);
    const b = a.shuffle(positions);
    if (b.get(0) !== 3 || b.get(1) !== 1 || b.get(2) !== 2) {
        throw new Error("reorder");
    }
    const c = a.shuffle(b, [1, 3, 3]);
    if (c.get(0) !== 2 || c.get(1) !== 3 || c.get(2) !== 3) {
        throw new Error("two sources");
    }
    const indexes = new Vector<uint32, 3>([2, 0, 2]);
    let data: int32[] = [4, 5, 6, 7];
    const d = Vector.gather<int32, 3>(data.slice(1), indexes);
    const e = unsafe(() => Vector.gatherAt<int32, 3>(data.slice(1), indexes));
    if (!d.equal(e).all() || d.sum() !== 19) {
        throw new Error("gather");
    }
    a.scatter(data.slice(1), indexes);
    if (data[0] !== 4 || data[1] !== 2 || data[2] !== 6 || data[3] !== 3) {
        throw new Error("scatter order");
    }
    unsafe(() => b.scatterAt(data, indexes));
    const invalid = new Vector<uint32, 3>([0, 4, 1]);
    let failed = 0;
    try {
        c.scatter(data, invalid);
    } catch (error) {
        failed += 1;
    }
    try {
        Vector.gather<int32, 3>(data, invalid);
    } catch (error) {
        failed += 1;
    }
    try {
        a.shuffle([3, 0, 0]);
    } catch (error) {
        failed += 1;
    }
    try {
        a.shuffle(b, [0, 1, 6]);
    } catch (error) {
        failed += 1;
    }
    try {
        a.shuffle([0, 1, 4294967295]);
    } catch (error) {
        if (error.message !== "The position exceeds the slice") {
            throw move(error);
        }
        failed += 1;
    }
    if (failed !== 5 || data[0] !== 1 || data[1] !== 2 || data[2] !== 2) {
        throw new Error("invalid index");
    }
}

export function main(): void {
    limits<int8>(-128, 127);
    limits<int16>(-32768, 32767);
    limits<int32>(-2147483648, 2147483647);
    limits<int64>(-9223372036854775808, 9223372036854775807);
    limits<uint8>(0, 255);
    limits<uint16>(0, 65535);
    limits<uint32>(0, 4294967295);
    limits<uint64>(0, 18446744073709551615);
    const signed = new Vector<int8, 2>([-128, 127]);
    const negative = new Vector<int8, 2>(-1);
    if (saturatingAdd<int8, 2>(signed, negative).get(0) !== -128) {
        throw new Error("underflow");
    }
    if (saturatingSubtract<int8, 2>(signed, negative).get(1) !== 127) {
        throw new Error("overflow");
    }
    const minimum = new Vector<int8, 2>(-128);
    const difference = saturatingSubtract<int8, 2>(signed, minimum);
    if (difference.get(0) !== 0 || difference.get(1) !== 127) {
        throw new Error("subtract signed minimum");
    }
    const empty = new Vector<uint8, 1>(0);
    const one = new Vector<uint8, 1>(1);
    if (saturatingSubtract<uint8, 1>(empty, one).get(0) !== 0 || (empty - one).get(0) !== 255) {
        throw new Error("unsigned subtraction");
    }
    if (shiftRightUnsigned<int8, 2>(negative, 1).get(0) !== 127) {
        throw new Error("logical shift");
    }
    if (shiftRight<int8, 2>(negative, 1).get(0) !== -1) {
        throw new Error("sign extension");
    }
    let failed = false;
    try {
        shiftLeft<int8, 2>(negative, 8);
    } catch (error) {
        failed = true;
    }
    if (!failed) {
        throw new Error("excessive shift");
    }
    masks();
    partialBlock();
    permutations();
}
