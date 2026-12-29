import { Plain } from "lang:capabilities";
import type { Fault } from "./cooperate";

function valid(index: uint32, count: uint32, site: uint32, record: Fault): boolean {
    if (index < count) {
        return true;
    }
    record(1, site);
    return false;
}

export function load<T extends Plain>(
    count: uint32,
    index: uint32,
    site: uint32,
    physical: (at: uint32) => T,
    empty: () => T,
    record: Fault,
): T {
    if (!valid(index, count, site, record)) {
        return empty();
    }
    return physical(index);
}

export function store<T extends Plain>(
    count: uint32,
    index: uint32,
    value: T,
    site: uint32,
    physical: (at: uint32, next: T) => void,
    record: Fault,
): void {
    if (valid(index, count, site, record)) {
        physical(index, value);
    }
}

export function update<T extends Plain>(
    count: uint32,
    index: uint32,
    value: T,
    test: T,
    site: uint32,
    physical: (at: uint32, next: T, expected: T) => T,
    empty: () => T,
    record: Fault,
): T {
    if (!valid(index, count, site, record)) {
        return empty();
    }
    return physical(index, value, test);
}
