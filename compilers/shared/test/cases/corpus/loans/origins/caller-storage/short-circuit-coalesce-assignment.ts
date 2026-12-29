import { record as note, notes } from "./boundary";
function event(): boolean { note(1); return true; }
function fallback(): int32 { note(2); return 2; }
export function branch(flag: boolean, item: int32 | null): int32 {
    if (flag && event()) note(3);
    if (flag || event()) note(4);
    return item ?? fallback();
}
class Buffer {
    data: int32[2];
    constructor() { this.data = [10, 20]; }
}
function base(b: mut<Buffer>, d: int32): mut<Buffer, b> {
    note(1); const result = 1 / d; return b;
}
function index(i: uint32): uint32 { note(2); return i; }
function value(n: int32): int32 { note(3); return 12 / n; }
export function set(b: mut<Buffer>, i: uint32, d: int32, n: int32, add: boolean): void {
    if (add) base(b, d).data[index(i)] += value(n);
    else base(b, d).data[index(i)] = value(n);
}
export function setCatch(add: boolean, mode: int32): int32[] {
    let b = new Buffer();
    try {
        if (mode === 0) { set(b, 1, 0, 0, add); }
        if (mode === 1) { set(b, 2, 1, 0, add); }
        if (mode === 2) { set(b, 1, 1, 0, add); }
        if (mode === 3) { set(b, 1, 1, 3, add); }
    } catch (error) {
    }
    return [b.data[0], b.data[1]];
}
export function setThrow(add: boolean, mode: int32): void {
    let b = new Buffer();
    if (mode === 0) { set(b, 1, 0, 0, add); }
    if (mode === 1) { set(b, 2, 1, 0, add); }
    if (mode === 2) { set(b, 1, 1, 0, add); }
}
export function events(): int32[] { return notes(); }