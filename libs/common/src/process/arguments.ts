import { contains, isEmpty, startsWith } from "../text";
export function invalid(file: string, args: Slice<string>, cwd: string | null): string | null {
    if (file.isEmpty()) {
        return "Empty executable";
    }
    if (file.contains("\x00") || (cwd !== null && cwd.contains("\x00"))) {
        return "Null byte";
    }
    for (const arg of args) {
        if (arg.contains("\x00")) {
            return "Null byte";
        }
    }
    return null;
}

export function validateEnvironment(entries: Slice<string>): void {
    for (const entry of entries) {
        if (entry.contains("\x00")) {
            throw new Error("ERR_INVALID_ARG_VALUE: Null byte");
        }
        if (entry.startsWith("=") || !entry.contains("=")) {
            throw new Error("ERR_INVALID_ARG_VALUE: Invalid environment");
        }
    }
}

export function completionError(problem: string | null): void {
    if (problem === null) {
        return;
    }
    if (problem === "ENOBUFS") {
        throw new Error("ERR_CHILD_PROCESS_STDIO_MAXBUFFER: Maximum buffer exceeded");
    }
    throw new Error(problem + ": Child process failed");
}
