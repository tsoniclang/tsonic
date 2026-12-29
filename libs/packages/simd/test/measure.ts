import { now as clock, report as record, handDot, handAdd, handLanes } from "./control";

export function now(): float64 {
    return clock();
}
export function report(name: string, value: float64): void {
    record(name, value);
}

export function products(a: Slice<float32>, b: Slice<float32>, checked: boolean): float32[] {
    const kind = checked ? "hand-checked-" : "hand-raw-";
    let total: float32 = 0;
    const start = now();
    for (let k = 0; k < 8; k += 1) {
        total += handDot(a, b, checked);
    }
    report(kind + "dot", now() - start);
    if (total !== 114688) {
        throw new Error("dot result");
    }

    let output: float32[] = [];
    for (let i: uint32 = 0; i < a.len(); i += 1) {
        output.push(0);
    }
    const next = now();
    for (let k = 0; k < 8; k += 1) {
        handAdd(a, b, output, checked);
    }
    report(kind + "add", now() - next);
    return output;
}

export function integers(a: Slice<int16>, operation: uint32, name: string): int16[] {
    let output: int16[] = [];
    output.reserve(a.len());
    for (let i: uint32 = 0; i < a.len(); i += 1) {
        output.push(0);
    }
    const start = now();
    for (let k = 0; k < 8; k += 1) {
        handLanes(a, output, operation);
    }
    report("hand-" + name, now() - start);
    return output;
}
