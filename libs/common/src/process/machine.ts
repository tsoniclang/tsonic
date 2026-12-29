import { linux } from "platform:system/host";
import { now } from "platform:clock";
import {
    targetArchitecture,
    processors,
    kernelSnapshot as kernel,
    priority,
    systemQuery,
    ReadCapacity,
    ReadBootTime,
    ReadLoad,
    type Capacity,
    type BootTime,
    type Load,
} from "platform:os";
import { vmPages } from "../os/host";
import { kernelText } from "./files";
import { memory, uptime, loads } from "./procfs";

function invalid(): never {
    throw new Error("Invalid system observation");
}

function checkedAdd(left: int64, right: int64): int64 {
    if (left < 0 || right < 0 || left > 9223372036854775807 - right) {
        invalid();
    }
    return left + right;
}

function physical(reclaim: boolean): int64 {
    if (linux()) {
        return memory(kernelText("/proc/meminfo"), false);
    }
    const info = vmPages();
    let count = info.free;
    if (reclaim) {
        count = checkedAdd(checkedAdd(count, info.inactive), info.purgeable);
    }
    const maximum: int64 = 9223372036854775807;
    if (count < 0 || info.size <= 0 || count > maximum / info.size) {
        invalid();
    }
    return count * info.size;
}

export function freeMemory(): int64 {
    return physical(false);
}
export function availablePhysical(): int64 {
    return physical(true);
}

export function totalMemory(): int64 {
    if (linux()) {
        return memory(kernelText("/proc/meminfo"), true);
    }
    const data = systemQuery(new ReadCapacity());
    if (!is<Capacity>(data) || data.bytes < 0) {
        invalid();
    }
    return data.bytes;
}

export function elapsed(epochMicros: int64): float64 {
    if (epochMicros < 0) {
        invalid();
    }
    const current = now(true) / 1000;
    if (current <= epochMicros) {
        return 0.0;
    }
    return float64(current - epochMicros) / 1000000.0;
}

export function systemUptime(): float64 {
    if (linux()) {
        return uptime(kernelText("/proc/uptime"));
    }
    const data = systemQuery(new ReadBootTime());
    if (!is<BootTime>(data)) {
        invalid();
    }
    return elapsed(data.epochMicros);
}

function average(value: int64, scale: int64): float64 {
    if (value < 0 || scale <= 0) {
        invalid();
    }
    return float64(value) / float64(scale);
}

export function loadAverages(): float64[] {
    if (linux()) {
        return loads(kernelText("/proc/loadavg"));
    }
    const data = systemQuery(new ReadLoad());
    if (!is<Load>(data)) {
        invalid();
    }
    return [average(data.one, data.scale), average(data.five, data.scale), average(data.fifteen, data.scale)];
}

export function arch(): string {
    const raw = targetArchitecture();
    if (raw === "x86_64" || raw === "amd64") {
        return "x64";
    }
    if (raw === "aarch64") {
        return "arm64";
    }
    if (raw === "x86" || raw === "i386" || raw === "i686") {
        return "ia32";
    }
    if (raw === "powerpc") {
        return "ppc";
    }
    if (raw === "powerpc64") {
        return "ppc64";
    }
    return raw;
}

export function availableParallelism(): uint32 {
    try {
        const count = processors();
        return count === 0 ? 1 : count;
    } catch {
        return 1;
    }
}

export function kernelSnapshot(): string[5] {
    return kernel();
}

export function processPriority(pid: int32): int32 {
    return priority(pid, null);
}

export function setProcessPriority(pid: int32, value: int32): void {
    if (value < -20 || value > 19) {
        throw new Error("ERR_OUT_OF_RANGE: The priority must be between -20 and 19");
    }
    priority(pid, value);
}
