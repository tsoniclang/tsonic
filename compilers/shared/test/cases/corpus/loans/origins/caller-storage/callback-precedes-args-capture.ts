import { record as note, notes } from "./boundary";
function plus(n: int32): int32 { note(3); return n + 1; }
function callee(): (n: int32) => int32 { note(1); return plus; }
function input(): int32 { note(2); return 41; }
export function order(): int32 { return callee()(input()); }
function invoke(action: mut<() => int32>): int32 { return action(); }
export function edit(n: int32): int32 {
    let state: int32 = 41;
    let action = (): int32 => { state += 1; return state / n; };
    try { return invoke(action); } catch (fault) { return state; }
}
export function events(): int32[] { return notes(); }