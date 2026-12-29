import { Index } from "common:index";
function before(log: mut<int32[]>): int32 { log.push(1); return 0; }
function end(log: mut<int32[]>): never { log.push(2); throw new Error("end"); }
function after(log: mut<int32[]>): int32 { log.push(3); return 1; }
export function run(): int32 {
    let log: int32[] = [];
    before(log);
    try { Index.from<3>(end(log)); }
    catch (e) {
        if (e.message !== "end" || log.len() !== 2) return 0;
        return log[0] * 10 + log[1];
    }
    return -1;
}