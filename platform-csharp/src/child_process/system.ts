import { ProcessStartInfo } from "System.Diagnostics";

export class NativePlan implements ImplicitlyCopyable {
    readonly start: ProcessStartInfo;

    constructor(start: ProcessStartInfo) {
        this.start = start;
    }
}

export function prepare(file: string, args: Slice<string>, cwd: string | null): NativePlan {
    const start = new ProcessStartInfo(file);
    start.UseShellExecute(false);
    if (cwd !== null) start.WorkingDirectory(cwd);
    const argumentsList = start.ArgumentList();
    for (const arg of args) argumentsList.Add(arg);
    return new NativePlan(start);
}

export function useEnvironment(plan: NativePlan, entries: Slice<string>): void {
    const environment = plan.start.Environment();
    environment.Clear();
    for (const entry of entries) {
        const separator = entry.find("=");
        if (separator === null || separator === entry.start) throw new Error("Invalid environment entry");
        const name = entry.slice(entry.start, separator);
        const value = entry.slice(separator.next() ?? entry.end);
        environment.set(name, value);
    }
}
