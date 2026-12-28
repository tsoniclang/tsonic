import { getuid, geteuid, getgid, getegid, getrusage, getgroups } from "./system/worker";
import { getrlimit as linuxLimit } from "./process/linux";
import { getrlimit as darwinLimit, pthread_self, pthread_mach_thread_np, thread_info, proc_pidinfo } from "./process/darwin";
import { address } from "./pointers";
import { adopt, Endpoint } from "./io";
import { processSlot } from "./loop";
import { register as registerSignal, unregister } from "./process/signals";
import { EINVAL } from "libc";
import { File, read_to_string } from "std::fs";
import { umask } from "libc";
import { linux } from "./system/host";
import { size_of, zeroed } from "std::mem";
import {
    setuid, seteuid, setgid, setegid,
    rusage, RUSAGE_SELF, RUSAGE_THREAD,
    thread_basic_info,
    THREAD_BASIC_INFO, THREAD_BASIC_INFO_COUNT, KERN_SUCCESS,
    proc_taskallinfo, PROC_PIDTASKALLINFO,
    kill, setgroups, initgroups, rlimit, RLIMIT_AS, RLIM_INFINITY
} from "libc";
import { Error as IoError } from "std::io";
import { CString } from "std::ffi";
import { args_os, current_exe, set_current_dir } from "std::env";
import { abort, exit, id } from "std::process";
import { parent_id } from "std::os::unix::process";
import { resolve } from "./system/accounts";

export type Resources = { user: int64, system: int64, counters: int64[14] | null };
export type TaskInfo = { epochMicros: int64, virtual: int64, resident: int64 };

export function programArguments(): string[] {
    let values: string[] = [];
    for (const value of args_os().sequence()) values.add(value.as_os_str().to_string_lossy());
    return move(values);
}

export function executablePath(): string {
    const file = current_exe();
    const path = file.as_path().to_str();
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
    if (linux()) {
        if (unsafe(() => setgroups(uint64(groups.count), groups.slice(0))) !== 0) throw IoError.last_os_error();
    } else {
        if (groups.count > 2147483647) throw new Error("Too many supplementary groups");
        if (unsafe(() => setgroups(int32(groups.count), groups.slice(0))) !== 0) throw IoError.last_os_error();
    }
}

export function initializeGroups(user: string, extraGroup: uint32): void {
    const name = new CString(user.toBytes());
    if (linux()) {
        if (unsafe(() => initgroups(name, extraGroup)) !== 0) throw IoError.last_os_error();
    } else if (unsafe(() => initgroups(name, int32(extraGroup))) !== 0) throw IoError.last_os_error();
}

export function addressLimit(): int64 | null {
    let limit = unsafe(() => zeroed<rlimit>());
    if (linux()) {
        if (unsafe(() => linuxLimit(RLIMIT_AS, limit)) !== 0) throw IoError.last_os_error();
    } else {
        if (unsafe(() => darwinLimit(RLIMIT_AS, limit)) !== 0) throw IoError.last_os_error();
    }
    const value = limit.rlim_cur;
    if (value === RLIM_INFINITY) return null;
    if (value > uint64(9223372036854775807)) throw new Error("EOVERFLOW: Address limit exceeds int64");
    return int64(value);
}

function micros(seconds: int64, part: int64): int64 {
    if (seconds < 0 || part < 0 || part >= 1000000 || seconds > (int64(9223372036854775807) - part) / 1000000) {
        throw new Error("EOVERFLOW: Invalid resource time");
    }
    return seconds * 1000000 + part;
}

export function resourceNumbers(thread: boolean): Resources {
    if (thread && !linux()) {
        const port = unsafe(() => pthread_mach_thread_np(unsafe(() => pthread_self())));
        let record: thread_basic_info[1] = [unsafe(() => zeroed<thread_basic_info>())];
        let count: uint32[1] = [THREAD_BASIC_INFO_COUNT];
        if (uint64(count[0]) * size_of<int32>() > size_of<thread_basic_info>()) {
            throw new Error("Thread timing record too small");
        }
        const words = unsafe(() => address<thread_basic_info>(record.slice(0))).cast<int32>();
        const result = unsafe(() => thread_info(port, uint32(THREAD_BASIC_INFO), words, count.slice(0)));
        if (result !== KERN_SUCCESS || count[0] !== THREAD_BASIC_INFO_COUNT) {
            throw new Error("Thread timing query failed");
        }
        const info = record[0];
        return {
            user: micros(int64(info.user_time.seconds), int64(info.user_time.microseconds)),
            system: micros(int64(info.system_time.seconds), int64(info.system_time.microseconds)),
            counters: null
        };
    }
    let data = unsafe(() => zeroed<rusage>());
    let who = RUSAGE_SELF;
    if (linux() && thread) who = RUSAGE_THREAD;
    if (unsafe(() => getrusage(who, data)) !== 0) throw IoError.last_os_error();
    const user = micros(data.ru_utime.tv_sec, int64(data.ru_utime.tv_usec));
    const system = micros(data.ru_stime.tv_sec, int64(data.ru_stime.tv_usec));
    if (thread) return { user, system, counters: null };
    const peak = linux() ? data.ru_maxrss : data.ru_maxrss / 1024;
    return {
        user, system,
        counters: [
            peak, data.ru_ixrss, data.ru_idrss, data.ru_isrss, data.ru_minflt, data.ru_majflt,
            data.ru_nswap, data.ru_inblock, data.ru_oublock, data.ru_msgsnd, data.ru_msgrcv,
            data.ru_nsignals, data.ru_nvcsw, data.ru_nivcsw
        ]
    };
}

export function taskSnapshot(): TaskInfo {
    if (linux()) throw new Error("Task snapshots require Darwin");
    let record: proc_taskallinfo[1] = [unsafe(() => zeroed<proc_taskallinfo>())];
    const bytes = unsafe(() => address<proc_taskallinfo>(record.slice(0))).cast<uint8>();
    const size = int32(size_of<proc_taskallinfo>());
    const pid = int32(id());
    const used = unsafe(() => proc_pidinfo(pid, PROC_PIDTASKALLINFO, 0, bytes, size));
    if (used <= 0) throw IoError.last_os_error();
    if (used !== size) throw new Error("Incomplete Darwin task information");
    const data = record[0];
    if (data.ptinfo.pti_virtual_size > uint64(9223372036854775807) || data.ptinfo.pti_resident_size > uint64(9223372036854775807)) {
        throw new Error("EOVERFLOW: Task size exceeds int64");
    }
    return {
        epochMicros: micros(int64(data.pbsd.pbi_start_tvsec), int64(data.pbsd.pbi_start_tvusec)),
        virtual: int64(data.ptinfo.pti_virtual_size),
        resident: int64(data.ptinfo.pti_resident_size)
    };
}

export function accountNumber(name: string, user: boolean): uint32 { return resolve(name, user); }

function linuxMask(): uint32 {
    const text = read_to_string("/proc/self/status");
    for (const line of text.split("\n")) {
        if (!line.startsWith("Umask:")) continue;
        const colon = line.find(":");
        if (colon === null) break;
        const digits = line.slice(colon.next() ?? line.end).trim();
        if (digits.isEmpty) break;
        let value: uint32 = 0;
        for (const byte of digits.toBytes()) {
            if (byte < 48 || byte > 55 || value > 63) throw new Error("Invalid Linux file mask");
            value = value * 8 + uint32(byte) - 48;
        }
        return value;
    }
    throw new Error("Missing Linux file mask");
}

class MaskLock {}

function createMaskLock(): Mutex<MaskLock> {
    return new Mutex<MaskLock>(new MaskLock());
}

export function fileMask(mask: uint32 | null): uint32 {
    const lock = processSlot<Mutex<MaskLock>>(createMaskLock);
    using guard = lock.value.lock();
    if (mask !== null) {
        const bits = mask & 0o777;
        if (linux()) return unsafe(() => umask(bits));
        return uint32(unsafe(() => umask(uint16(bits))));
    }
    if (linux()) return linuxMask();
    const old = unsafe(() => umask(0o077));
    unsafe(() => umask(old));
    return uint32(old);
}

export function signalFile(number: int32, nativeCode: (error: Error) => int32 | null): File {
    if (number <= 0 || number >= 128) throw IoError.from_raw_os_error(EINVAL);
    return registerSignal(number, nativeCode);
}

export function signalSource(number: int32, nativeCode: (error: Error) => int32 | null): Endpoint {
    return adopt(signalFile(number, nativeCode));
}

export function releaseSignal(number: int32): void {
    if (number <= 0 || number >= 128) throw IoError.from_raw_os_error(EINVAL);
    unregister(number);
}
