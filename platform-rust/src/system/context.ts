import { current_dir, var_os } from "std::env";

export function workingFolder(): string {
    const folder = current_dir();
    const text = folder.to_str();
    if (text === null) throw new Error("Working directory is not valid UTF-8");
    return text;
}

export function variable(name: string): string | null {
    const value = var_os(name);
    if (value === null) return null;
    const text = value.to_str();
    if (text === null) throw new Error("Environment value is not valid UTF-8");
    return text;
}
