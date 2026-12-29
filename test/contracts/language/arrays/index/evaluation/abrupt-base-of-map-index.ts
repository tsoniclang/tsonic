import { Map } from "common:collections";
function map(n: int32): Map<int32, int32> { return new Map<int32, int32>(); }
function end(log: mut<int32[]>): never { log.push(1); throw new Error("end"); }
function later(log: mut<int32[]>): int32 { log.push(2); return 0; }
export function run(): int32 {
    let log: int32[] = [];
    try { const x = map(end(log))[later(log)]; }
    catch (e) {
        if (e.message === "end" && log.len() === 1) return log[0];
    }
    return 0;
}