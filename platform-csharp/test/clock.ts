import { Stopwatch } from "System.Diagnostics";

function nanos(): uint64 {
    const ticks = uint64(Stopwatch.GetTimestamp());
    const rate = uint64(Stopwatch.Frequency());
    const seconds = ticks / rate;
    const fraction = ticks % rate;
    return seconds * 1000000000 + fraction * 1000000000 / rate;
}

export function main(): void {
    const first = nanos();
    if (nanos() < first) throw new Error("monotonic clock");
}
