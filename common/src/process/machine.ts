import { linux } from "platform:system/host";
import { nativeSystemMemory, nativeUptime, nativeLoads } from "platform:os";
import { kernelText } from "./files";
import { memory, uptime, loads } from "./procfs";

function bytes(total: boolean): int64 {
    const size = linux() ? memory(kernelText("/proc/meminfo"), total) : nativeSystemMemory(total);
    if (size < 0) throw new Error("ERR_OUT_OF_RANGE: Negative memory observation");
    return size;
}

export function freeMemory(): int64 { return bytes(false); }
export function totalMemory(): int64 { return bytes(true); }

function nonnegative(value: float64): float64 {
    if (!(value >= 0.0 && value < 1.0 / 0.0)) throw new Error("Invalid system observation");
    return value;
}

export function systemUptime(): float64 {
    return linux() ? uptime(kernelText("/proc/uptime")) : nonnegative(nativeUptime());
}

export function loadAverages(): float64[] {
    if (linux()) return loads(kernelText("/proc/loadavg"));
    const values = nativeLoads();
    return [nonnegative(values[0]), nonnegative(values[1]), nonnegative(values[2])];
}
