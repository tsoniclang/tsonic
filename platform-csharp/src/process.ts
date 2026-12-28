import { Environment, GC } from "System";
import { Process, ProcessStartInfo, Stopwatch } from "System.Diagnostics";
import { Directory } from "System.IO";

export function processNumber(): int32 {
    return Environment.ProcessId();
}

export function changeDirectory(path: string): void {
    Directory.SetCurrentDirectory(path);
}

export function setVariable(name: string, value: string): void {
    Environment.SetEnvironmentVariable(name, value);
}

export function unsetVariable(name: string): void {
    Environment.SetEnvironmentVariable(name, null);
}

// ProcessStartInfo exposes a typed snapshot of the process environment.
export function environmentNames(): string[] {
    const snapshot = new ProcessStartInfo().Environment();
    const keys = snapshot.Keys();
    let names: string[] = [];
    names.reserve(uint32(keys.Count()));
    const entries = keys.GetEnumerator();
    try {
        while (entries.MoveNext()) names.add(entries.Current());
    } finally {
        entries.Dispose();
    }
    return move(names);
}

export function executablePath(): string {
    const executable = Environment.ProcessPath();
    if (executable === null) throw new Error("Process path is unavailable");
    return executable;
}

export function programArguments(): string[] {
    const args = Environment.GetCommandLineArgs();
    let values: string[] = [];
    values.add(Environment.ProcessPath() ?? args.get(0));
    for (let i: int32 = 0; i < args.length(); i += 1) values.add(args.get(i));
    return move(values);
}

export function monotonicTime(): int64 {
    const ticks = Stopwatch.GetTimestamp();
    const frequency = Stopwatch.Frequency();
    const whole = ticks / frequency;
    return whole * 1000000000 + (ticks % frequency) * 1000000000 / frequency;
}

function resident(): int64 {
    const process = Process.GetCurrentProcess();
    try { return process.WorkingSet64(); }
    finally { process.Dispose(); }
}

export function memoryNumbers(): int64[5] {
    const rss = resident();
    const committed = GC.GetGCMemoryInfo().TotalCommittedBytes();
    const live = GC.GetTotalMemory(false);
    return [rss, committed > live ? committed : live, live, 0, 0];
}
