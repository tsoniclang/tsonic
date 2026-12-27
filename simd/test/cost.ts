import { Mask, Vector, saturatingAdd } from "@tsonic/simd";
import { now, report, handDot, handAdd, handLanes } from "./control";

function load(data: Slice<float32>, i: uint32, checked: boolean): Vector<float32, 8> {
    if (checked) return Vector.load<float32, 8>(data, i);
    return unsafe(() => Vector.loadAt<float32, 8>(data, i));
}

function dot(a: Slice<float32>, b: Slice<float32>, checked: boolean): float32 {
    if (a.count % 8 !== 0 || a.count !== b.count) throw new Error("dot inputs");
    let total: float32 = 0;
    for (let i: uint32 = 0; i < a.count; i += 8) {
        total += load(a, i, checked).dot(load(b, i, checked));
    }
    return total;
}

function add(a: Slice<float32>, b: Slice<float32>, z: mut<Slice<float32>>, checked: boolean): void {
    if (a.count % 8 !== 0 || a.count !== b.count || a.count !== z.count) throw new Error("multiply-add inputs");
    for (let i: uint32 = 0; i < a.count; i += 8) {
        const value = load(a, i, checked).multiplyAdd(load(b, i, checked), load(z, i, checked));
        if (checked) value.store(z, i);
        else unsafe(() => value.storeAt(z, i));
    }
}

function sample(a: Slice<float32>, b: Slice<float32>, checked: boolean, hand: boolean): void {
    const kind = (hand ? "hand-" : "vector-") + (checked ? "checked-" : "raw-");
    let total: float32 = 0;
    const start = now();
    for (let k = 0; k < 8; k += 1) {
        total += hand ? handDot(a, b, checked) : dot(a, b, checked);
    }
    report(kind + "dot", now() - start);
    if (total !== 114688) throw new Error("dot result");

    let output: float32[] = [];
    for (let i: uint32 = 0; i < a.count; i += 1) output.add(0);
    const next = now();
    for (let k = 0; k < 8; k += 1) {
        if (hand) handAdd(a, b, output, checked);
        else add(a, b, output, checked);
    }
    report(kind + "add", now() - next);
    for (let i: uint32 = 0; i < a.count; i += 1) {
        if (output[i] !== float32(i % 8) * 0.5) throw new Error("multiply-add result");
    }
}

function lanes(a: Slice<int16>, output: mut<Slice<int16>>, operation: uint32): void {
    if (a.count % 8 !== 0 || a.count !== output.count) throw new Error("lane inputs");
    const order: uint32[8] = comptime([2, 0, 1, 5, 7, 4, 6, 3]);
    const mask = new Mask<8>([1, 0, 1, 0, 1, 0, 1, 0]);
    const fallback = new Vector<int16, 8>(-1);
    for (let i: uint32 = 0; i < a.count; i += 8) {
        const previous = Vector.load<int16, 8>(output, i);
        if (operation === 0) {
            const v = Vector.load<int16, 8>(a, i).shuffle(order);
            (v + previous).store(output, i);
        } else if (operation === 1) {
            const v = Vector.load<int16, 8>(a, i);
            saturatingAdd<int16, 8>(v, previous).store(output, i);
        } else {
            const v = Vector.maskedLoad<int16, 8>(a, i, mask, fallback);
            (v + previous).store(output, i);
        }
    }
}

function laneSample(a: Slice<int16>, hand: boolean, operation: uint32): void {
    let output: int16[] = [];
    output.reserve(a.count);
    for (let i: uint32 = 0; i < a.count; i += 1) output.add(0);
    const start = now();
    for (let k = 0; k < 8; k += 1) {
        if (hand) handLanes(a, output, operation);
        else lanes(a, output, operation);
    }
    const elapsed = now() - start;
    const name = operation === 0 ? "shuffle" : operation === 1 ? "saturate" : "masked";
    report((hand ? "hand-" : "vector-") + name, elapsed);
    const order: uint32[8] = [2, 0, 1, 5, 7, 4, 6, 3];
    for (let i: uint32 = 0; i < a.count; i += 1) {
        const source = operation === 0 ? i - i % 8 + order[i % 8] : i;
        let value: int32 = operation === 2 && i % 2 !== 0 ? -8 : 8 * int32(a[source]);
        if (operation === 1 && value > 32767) value = 32767;
        if (operation === 1 && value < -32768) value = -32768;
        if (output[i] !== int16(value)) throw new Error(name);
    }
}

export function main(): void {
    let x: float32[] = [];
    let y: float32[] = [];
    let inputs: int16[] = [];
    for (let i: uint32 = 0; i < 65536; i += 1) {
        x.add(float32(i % 8) * 0.125);
        y.add(0.5);
        inputs.add(int16(int32(i % 10001) - 5000));
    }
    for (let run = 0; run < 16; run += 1) {
        const first = run % 2 === 0;
        sample(x, y, true, first);
        sample(x, y, true, !first);
        sample(x, y, false, !first);
        sample(x, y, false, first);
        for (let operation: uint32 = 0; operation < 3; operation += 1) {
            laneSample(inputs, first, operation);
            laneSample(inputs, !first, operation);
        }
    }
}
