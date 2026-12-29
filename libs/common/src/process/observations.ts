import { resourceNumbers as resources, addressLimit, taskSnapshot } from "platform:process";
import { clockTicks, pageSize } from "./auxiliary";
import { linux } from "platform:system/host";
import { kernelText, optionalText } from "./files";
import { age, pages } from "./procfs";
import { minimum, hierarchy } from "./memory";
import { availablePhysical, elapsed, systemUptime } from "./machine";

function count(value: int64): int64 {
    if (value < 0) {
        throw new Error("Negative process counter");
    }
    return value;
}

export function cpuNumbers(thread: boolean): int64[2] {
    const values = resources(thread);
    return [count(values.user), count(values.system)];
}

export function resourceNumbers(): int64[16] {
    const values = resources(false);
    const rest: borrow<int64[14] | null> = values.counters;
    if (rest === null) {
        throw new Error("Missing process resource counters");
    }
    for (const value of rest) {
        count(value);
    }
    return [
        count(values.user),
        count(values.system),
        rest[0],
        rest[1],
        rest[2],
        rest[3],
        rest[4],
        rest[5],
        rest[6],
        rest[7],
        rest[8],
        rest[9],
        rest[10],
        rest[11],
        rest[12],
        rest[13],
    ];
}

export function processAge(): float64 {
    if (!linux()) {
        return elapsed(taskSnapshot().epochMicros);
    }
    const stat = kernelText("/proc/self/stat");
    return age(stat, systemUptime(), clockTicks());
}

function footprint(resident: boolean): int64 {
    if (linux()) {
        return pages(kernelText("/proc/self/statm"), pageSize(), resident);
    }
    const data = taskSnapshot();
    return count(resident ? data.resident : data.virtual);
}

export function residentBytes(): int64 {
    return footprint(true);
}

function controller(remaining: boolean): int64 | null {
    if (!linux()) {
        return null;
    }
    const groups = optionalText("/proc/self/cgroup");
    if (groups === null) {
        return null;
    }
    return hierarchy(groups, kernelText("/proc/self/mountinfo"), remaining);
}

function address(remaining: boolean): int64 | null {
    const limit = addressLimit();
    if (limit === null) {
        return null;
    }
    count(limit);
    if (!remaining) {
        return limit;
    }
    const used = footprint(false);
    return used >= limit ? 0 : limit - used;
}

export function memoryLimit(): int64 {
    return minimum(address(false), controller(false)) ?? 0;
}

export function availableBytes(): int64 {
    const headroom = minimum(address(true), controller(true));
    const free = availablePhysical();
    return headroom !== null && headroom < free ? headroom : free;
}
