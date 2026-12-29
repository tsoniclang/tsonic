import { Atomic } from "common:atomic";
function note(log: Atomic<int32>, digit: int32, value: int32): int32 {
    log.store(log.load() * 10 + digit);
    return value;
}

function fail(): int32 { throw new Error("preparation"); }

export function run(): int32 {
    const cell = new Atomic<int32>(0);
    const log = new Atomic<int32>(0);
    if (cell.compareExchange(0, 7) !== 0) return -1;
    if (cell.compareExchange(note(log, 1, 0), note(log, 2, 9)) !== 7) return -2;
    if (cell.load() !== 7 || cell.compareExchange(7, 7) !== 7) return -3;
    try {
        cell.compareExchange(note(log, 3, 7), fail());
        return -4;
    } catch (e) {
        if (e.message !== "preparation" || cell.load() !== 7) return -5;
    }
    const flag = new Atomic<boolean>(false);
    if (flag.compareExchange(false, true) || !flag.load()) return -6;
    return log.load();
}
