class Box {
    value: int32 | null;
    other: int32;
    constructor() { this.value = 41; this.other = 3; }
}
function increment(x: mut<int32>, d: int32): void { x += 1; const y = x / d; }
function clear(x: mut<int32 | null>): void { x = null; }
function project(x: mut<int32>): mut<int32> { return x; }
export function change(box: mut<Box>, d: int32): int32 {
    if (box.value === null) return -1;
    try { increment(box.value, d); }
    catch (error) { return box.value ?? -2; }
    clear(box.value);
    return 0;
}
export function staged(box: mut<Box>): int32 {
    if (box.value === null) return -1;
    let held: mut<int32> = project(box.value);
    held += 1;
    box.other += 1;
    const result = held;
    clear(box.value);
    return result;
}
export function changeObserve(d: int32, startNull: boolean): int32[] {
    let box = new Box();
    if (startNull) { box.value = null; }
    const result = change(box, d);
    return [result, box.value ?? -999, box.other];
}
export function stagedObserve(): int32[] {
    let box = new Box();
    const result = staged(box);
    return [result, box.value ?? -999, box.other];
}
export function afterChange(): boolean {
    let box = new Box();
    if (change(box, 0) !== 42 || (box.value ?? -1) !== 42 || box.other !== 3) return false;
    if (change(box, 1) !== 0 || box.value !== null || box.other !== 3) return false;
    if (change(box, 0) !== -1) return false;
    box.value = 41;
    return staged(box) === 42 && box.value === null && box.other === 4;
}