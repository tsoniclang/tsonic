import { workingFolder as directory, variable as getVariable } from "platform:system/context";
import { linux } from "platform:system/host";

export function workingFolder(): string { return directory(); }
export function platformName(): string { return linux() ? "linux" : "darwin"; }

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
    return !name.isEmpty && !name.contains("=");
}

export function variable(name: string): string | null {
    return usable(name) ? getVariable(name) : null;
}
