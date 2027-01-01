import { Map } from "../collections";
import { Mutex } from "../mutex";
import { next, contains, end, find, isEmpty, slice, start } from "../text";
import { executor, slot } from "../threads";
import { workingFolder as directory, environment } from "platform:system/context";

import { linux } from "platform:system/host";

export function workingFolder(): string {
    return directory();
}
export function platformName(): string {
    return linux() ? "linux" : "darwin";
}

export function validateEnvironmentName(name: string): void {
    if (name.contains("\x00")) {
        throw new Error("ERR_INVALID_ARG_VALUE: The environment variable name must not contain null bytes");
    }
}

export function validateEnvironmentValue(value: string): void {
    if (value.contains("\x00")) {
        throw new Error("ERR_INVALID_ARG_VALUE: The environment variable value must not contain null bytes");
    }
}

export function usable(name: string): boolean {
    validateEnvironmentName(name);
    return !name.isEmpty() && !name.contains("=");
}

class Environment {
    readonly entries: Mutex<Map<string, string>>;

    constructor() {
        let values = new Map<string, string>();
        for (const entry of environment()) {
            const equal = entry.find("=");
            if (equal === null) {
                continue;
            }
            const key = entry.slice(entry.start(), equal);
            if (key.isEmpty() || values.get(key) !== null) {
                continue;
            }
            values.set(key, entry.slice(entry.next(equal) ?? entry.end()));
        }
        this.entries = new Mutex<Map<string, string>>(move(values));
    }
}

function create(): Environment {
    return new Environment();
}

export function variable(name: string): string | null {
    if (!usable(name)) {
        return null;
    }
    const state = slot<Environment>(executor, create);
    let guard = state.value.entries.lock();
    return guard.value.get(name);
}

export function change(name: string, value: string | null): void {
    if (value !== null) {
        validateEnvironmentValue(value);
    }
    if (!usable(name)) {
        return;
    }
    const state = slot<Environment>(executor, create);
    let guard = state.value.entries.lock();
    if (value === null) {
        guard.value.remove(name);
    } else {
        guard.value.set(name, value);
    }
}

export function snapshot(namesOnly: boolean): string[] {
    const state = slot<Environment>(executor, create);
    let guard = state.value.entries.lock();
    let result: string[] = [];
    result.reserve(guard.value.len());
    for (const entry of guard.value) {
        result.push(namesOnly ? entry.key : entry.key + "=" + entry.value);
    }
    return move(result);
}
