import {
    getuid, geteuid, getgid, getegid, setuid, seteuid, setgid, setegid,
    kill, getgroups, setgroups, initgroups, getrlimit, rlimit, RLIMIT_AS, RLIM_INFINITY
} from "libc";
import { Error as IoError } from "std::io";
import { CString } from "std::ffi";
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

export function signalProcess(pid: int32, signal: int32): boolean {
    if (unsafe(() => kill(pid, signal)) !== 0) throw IoError.last_os_error();
    return true;
}

export function setNumber(user: boolean, effective: boolean, number: uint32): void {
    if (user) {
        if (effective) {
            if (unsafe(() => seteuid(number)) !== 0) throw IoError.last_os_error();
        } else if (unsafe(() => setuid(number)) !== 0) throw IoError.last_os_error();
    } else if (effective) {
        if (unsafe(() => setegid(number)) !== 0) throw IoError.last_os_error();
    } else if (unsafe(() => setgid(number)) !== 0) throw IoError.last_os_error();
}

export function groupNumbers(): uint32[] {
    let groups: uint32[] = [];
    const count = unsafe(() => getgroups(0, groups.slice(0)));
    if (count < 0) throw IoError.last_os_error();
    if (count === 0) return move(groups);
    groups.resize(uint32(count), 0);
    const used = unsafe(() => getgroups(count, groups.slice(0)));
    if (used < 0) throw IoError.last_os_error();
    if (used > count) throw new Error("Group count exceeds the supplied capacity");
    groups.resize(uint32(used), 0);
    return move(groups);
}

export function setSupplementary(groups: uint32[]): void {
    if (unsafe(() => setgroups(uint64(groups.count), groups.slice())) !== 0) throw IoError.last_os_error();
}

export function initializeGroups(user: string, extraGroup: uint32): void {
    const name = new CString(user);
    if (unsafe(() => initgroups(name, extraGroup)) !== 0) throw IoError.last_os_error();
}

export function addressLimit(): int64 | null {
    let limit: rlimit = { rlim_cur: 0, rlim_max: 0 };
    if (unsafe(() => getrlimit(RLIMIT_AS, limit)) !== 0) throw IoError.last_os_error();
    const value = limit.rlim_cur;
    if (value === RLIM_INFINITY) return null;
    if (value > 9223372036854775807) throw new Error("EOVERFLOW: Address limit exceeds int64");
    return int64(value);
}
