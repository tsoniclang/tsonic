class Box {
    calls: int32;
    value: int32;
    constructor() { this.calls = 0; this.value = 1; }
}
function slot(box: mut<Box>): mut<int32> {
    box.calls += 1;
    return box.value;
}
function twice(box: mut<Box>): mut<int32> {
    box.calls += 2;
    return box.value;
}
function attempt(box: mut<Box>): mut<int32> {
    box.calls += 1;
    if (box.calls > 0) throw new Error("slot");
    return box.value;
}
export function direct(): int32 {
    let box = new Box();
    { let unused: mut<int32> = slot(box); }
    return box.calls;
}
export function indirect(flag: boolean): int32 {
    let box = new Box();
    const fn: (input: mut<Box>) => mut<int32> = flag ? slot : twice;
    { let unused: mut<int32> = fn(box); }
    return box.calls;
}
export function chain(): int32 {
    let box = new Box();
    { let a: mut<int32> = slot(box); let b: mut<int32> = a; let c: mut<int32> = b; c = 7; }
    return box.calls * 10 + box.value;
}
export function failed(): int32 {
    let box = new Box();
    try { let unused: mut<int32> = attempt(box); }
    catch (error) { return box.calls; }
    return -1;
}