import { DateTime } from "System";
import { Stopwatch } from "System.Diagnostics";

const nanos: int64 = 1_000_000_000;
const unixEpoch: int64 = 621_355_968_000_000_000;

function wallClock(): int64 {
    const ticks = DateTime.UtcNow().Ticks() - unixEpoch;
    if (ticks < -92_233_720_368_547_758 || ticks > 92_233_720_368_547_758) {
        throw new Error("EOVERFLOW: UTC time exceeds the nanosecond range");
    }
    return ticks * 100;
}

export function now(real: boolean): int64 {
    if (real) {
        return wallClock();
    }
    const ticks = Stopwatch.GetTimestamp();
    const frequency = Stopwatch.Frequency();
    const seconds = ticks / frequency;
    const residual = ticks % frequency;
    if (seconds < 0 || seconds > 9_223_372_036 || residual < 0 || residual > 9_223_372_036) {
        throw new Error("EOVERFLOW: Monotonic time exceeds the nanosecond range");
    }
    const fraction = (residual * nanos) / frequency;
    if (seconds === 9_223_372_036 && fraction > 854_775_807) {
        throw new Error("EOVERFLOW: Monotonic time exceeds the nanosecond range");
    }
    return seconds * nanos + fraction;
}
