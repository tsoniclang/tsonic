import { getuid, geteuid, getgid, getegid } from "libc";
import { args_os, current_exe, set_current_dir } from "std::env";
import { abort, exit, id } from "std::process";
import { parent_id } from "std::os::unix::process";

export type Resources = { user: int64, system: int64, counters: int64[14] | null };
export type TaskInfo = { epochMicros: int64, virtual: int64, resident: int64 };

export function programArguments(): string[] {
    let values: string[] = [];
    for (const value of args_os()) values.add(value.to_string_lossy());
    return move(values);
}

export function executablePath(): string {
    const file = current_exe();
    const path = file.to_str();
    if (path === null) throw new Error("Executable path is not valid UTF-8");
    return path;
}

export function changeDirectory(path: string): void { set_current_dir(path); }

export function abortProgram(): never { return abort(); }

export function finishProgram(code: int32): never { return exit(code); }

export function processNumber(parent: boolean): int32 {
    return int32(parent ? parent_id() : id());
}

export function identityNumber(user: boolean, effective: boolean): uint32 {
    if (user) return effective ? unsafe(() => geteuid()) : unsafe(() => getuid());
    return effective ? unsafe(() => getegid()) : unsafe(() => getgid());
}
