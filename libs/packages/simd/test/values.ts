import { bfloat16 } from "lang:numbers";
import { unsafe } from "lang:unsafe";
import { Mask, Vector } from "@tsonic/simd";

type NumberLane =
    int8 | int16 | int32 | int64 | uint8 | uint16 | uint32 | uint64 | float16 | bfloat16 | float32 | float64;

function check<T extends NumberLane>(one: T, two: T): void {
    let input: T[6] = [one, two, one, two, one, two];
    const a = Vector.load<T, 5>(input, 1);
    const b = new Vector<T, 5>(one);
    const c = a.multiplyAdd(b, b);
    const three = one + two;
    if (c.get(0) !== three || c.get(3) !== two || c.get(4) !== three) {
        throw new Error("multiply-add");
    }
    if ((a / b).min() !== one || (a - b).max() !== one || (a * b).get(2) !== two) {
        throw new Error("arithmetic");
    }
    const mask = a.equal(b);
    if (mask.get(0) || !mask.get(1) || mask.get(4) || !b.less(a).get(4)) {
        throw new Error("comparison");
    }
    const keep = new Mask<5>([1, 0, 2, 0, 255]);
    if (c.choose(keep, b).get(4) !== three || c.choose(mask, a).get(1) !== two) {
        throw new Error("selection");
    }
    a.store(input, 0);
    if (input[0] !== two || input[1] !== one || input[5] !== two || a.get(4) !== two) {
        throw new Error("snapshot");
    }
    if (a.dot(b) !== a.sum() || a.cast<int32>().sum() !== 8) {
        throw new Error("sum");
    }
}

function ranges(): void {
    let input: int32[] = [1, 2, 3, 4, 5, 6, 7];
    const a = Vector.load<int32, 3>(input.slice(1, 6), 2);
    const b = unsafe(() => Vector.loadAt<int32, 3>(input.slice(1, 6), 2));
    if (a.get(0) !== 4 || b.sum() !== 15) {
        throw new Error("slice read");
    }
    unsafe(() => b.storeAt(input.slice(1, 5), 1));
    if (input[1] !== 2 || input[2] !== 4 || input[4] !== 6 || input[5] !== 6) {
        throw new Error("slice write");
    }
    let failed = 0;
    try {
        Vector.load<int32, 3>(input, 4294967295);
    } catch (error) {
        failed += 1;
    }
    try {
        a.store(input.slice(1, 4), 1);
    } catch (error) {
        failed += 1;
    }
    try {
        Vector.load<int32, 3>(input, 5);
    } catch (error) {
        failed += 1;
    }
    try {
        a.store(input, 4294967295);
    } catch (error) {
        failed += 1;
    }
    if (failed !== 4 || input[2] !== 4 || input[3] !== 5 || input[4] !== 6) {
        throw new Error("partial store");
    }
    const empty = Vector.load<int32, 0>(input, 7);
    empty.store(input, 7);
    if (empty.sum() !== 0 || empty.count() !== 0) {
        throw new Error("empty");
    }
}

function edges(): void {
    const high = new Vector<int32, 3>([2147483647, 2, 3]);
    if (high.multiplyAdd(high, high).get(0) !== -2147483648) {
        throw new Error("integer wrap");
    }
    const bytes = new Vector<uint8, 2>([200, 100]);
    const twice = new Vector<uint8, 2>(2);
    if ((bytes * twice).get(0) !== 144 || bytes.sum() !== 44 || bytes.dot(twice) !== 88) {
        throw new Error("narrow product and reduction");
    }
    const highByte = new Vector<int8, 1>(127);
    if ((highByte + new Vector<int8, 1>(1)).get(0) !== -128) {
        throw new Error("signed lane addition");
    }
    const order = new Vector<float32, 4>([16777216, 1, -16777216, 1]);
    if (order.sum() !== 1 || order.dot(new Vector<float32, 4>(1)) !== 1) {
        throw new Error("order");
    }
    const ordered = new Vector<float32, 8>([16777216, 1, -16777216, 1, 16777216, 1, -16777216, 1]);
    if (ordered.sum() !== 1 || ordered.dot(new Vector<float32, 8>(1)) !== 1) {
        throw new Error("lane order");
    }
    let many = new int32[35]();
    for (let i: uint32 = 0; i < 35; i += 1) {
        many[i] = int32(i);
    }
    const a = Vector.load<int32, 33>(many, 1);
    const b = new Vector<int32, 33>(2);
    a.multiplyAdd(b, b).store(many, 1);
    if (many[0] !== 0 || many[16] !== 34 || many[33] !== 68 || many[34] !== 34) {
        throw new Error("blocks");
    }
}

export function main(): void {
    check<int8>(1, 2);
    check<int16>(1, 2);
    check<int32>(1, 2);
    check<int64>(1, 2);
    check<uint8>(1, 2);
    check<uint16>(1, 2);
    check<uint32>(1, 2);
    check<uint64>(1, 2);
    check<float16>(1, 2);
    check<bfloat16>(1, 2);
    check<float32>(1, 2);
    check<float64>(1, 2);
    ranges();
    edges();
}
