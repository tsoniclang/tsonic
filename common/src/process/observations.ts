import {
    cpuNumbers as cpu, resourceNumbers as resources, runtimeMemory, addressLimit,
    nativeMemory, nativeAge, clockTicks, pageSize
} from "platform:process";
import { linux } from "platform:system/host";
import { kernelText, optionalText } from "./files";
import { age, pages } from "./procfs";
import { minimum, hierarchy } from "./memory";
import { freeMemory, systemUptime } from "./machine";

function count(value: int64): int64 {
    if (value < 0) throw new Error("Negative process counter");
    return value;
}

export function cpuNumbers(thread: boolean): int64[2] {
    const values = cpu(thread);
    return [count(values[0]), count(values[1])];
}

export function resourceNumbers(): int64[16] {
    const values = resources();
    for (const value of values) count(value);
    return move(values);
}

export function processAge(): float64 {
    if (!linux()) {
        const seconds = nativeAge();
        if (!(seconds >= 0.0 && seconds < 1.0 / 0.0)) throw new Error("Invalid process age");
        return seconds;
    }
    const stat = kernelText("/proc/self/stat");
    return age(stat, systemUptime(), clockTicks());
}

function footprint(resident: boolean): int64 {
    if (!linux()) return count(nativeMemory(resident));
    return pages(kernelText("/proc/self/statm"), pageSize(), resident);
}

export function memoryNumbers(): int64[5] {
    const data = runtimeMemory();
    return [footprint(true), count(data[0]), count(data[1]), count(data[2]), count(data[3])];
}

function controller(remaining: boolean): int64 | null {
    if (!linux()) return null;
    const groups = optionalText("/proc/self/cgroup");
    if (groups === null) return null;
    return hierarchy(groups, kernelText("/proc/self/mountinfo"), remaining);
}

function address(remaining: boolean): int64 | null {
    const limit = addressLimit();
    if (limit === null) return null;
    count(limit);
    if (!remaining) return limit;
    const used = footprint(false);
    return used >= limit ? 0 : limit - used;
}

export function memoryLimit(): int64 {
    return minimum(address(false), controller(false)) ?? 0;
}

export function availableBytes(): int64 {
    const headroom = minimum(address(true), controller(true));
    const free = freeMemory();
    return headroom !== null && headroom < free ? headroom : free;
}
