import { linux } from "./system/host";
import { Pointer } from "./pointers";
import { Interfaces, snapshot } from "./system/interfaces";
import { CString } from "std::ffi";
import { Error as IoError } from "std::io";
import { size_of, zeroed } from "std::mem";
import { processSlot } from "./loop";
import {
    uname, utsname, c_char, getpriority, setpriority, PRIO_PROCESS, __errno_location, __error,
    getloadavg, sysctlbyname, timeval, sysconf, _SC_PAGESIZE, _SC_CLK_TCK,
    mach_host_self, mach_task_self, vm_deallocate, host_statistics64, vm_statistics64,
    HOST_VM_INFO64, HOST_VM_INFO64_COUNT, KERN_SUCCESS, host_processor_info, PROCESSOR_CPU_LOAD_INFO,
    CPU_STATE_MAX, CPU_STATE_USER, CPU_STATE_NICE, CPU_STATE_SYSTEM, CPU_STATE_IDLE
} from "libc";
import { ARCH } from "std::env::consts";
import { available_parallelism } from "std::thread";
import { Account, lookup } from "./system/accounts";

export class ReadCapacity implements ImplicitlyCopyable {}
export class ReadBootTime implements ImplicitlyCopyable {}
export class ReadLoad implements ImplicitlyCopyable {}
export type MachineQuery = ReadCapacity | ReadBootTime | ReadLoad;

export type Capacity = { bytes: int64 };
export type BootTime = { epochMicros: int64 };
export type Load = { one: int64, five: int64, fifteen: int64, scale: int64 };
export type VmPages = { free: int64, inactive: int64, purgeable: int64, size: int64 };

export { Account } from "./system/accounts";
export { Interfaces, InterfaceAddress } from "./system/interfaces";
export type CpuSample = { model: string, speed: uint32, times: float64[5] };

export function targetArchitecture(): string { return ARCH(); }

export function processors(): uint32 {
    const count = available_parallelism();
    return uint32(count);
}

export function accountDetails(number: uint32): Account { return lookup(number); }

export function networkSnapshot(): Interfaces { return snapshot(); }

function field(raw: Slice<c_char>): string {
    let bytes: uint8[] = [];
    for (const value of raw) {
        if (value === 0) {
            const text = string.fromBytes(bytes);
            if (text === null) throw new Error("Invalid UTF-8 in uname");
            return text;
        }
        bytes.add(uint8(value));
    }
    throw new Error("Unterminated uname field");
}

export function kernelSnapshot(): string[5] {
    let data = unsafe(() => zeroed<utsname>());
    if (unsafe(() => uname(data)) < 0) throw IoError.last_os_error();
    return [field(data.sysname), field(data.nodename), field(data.release), field(data.version), field(data.machine)];
}

function clearError(cell: Pointer<int32> | null): void {
    if (cell === null) throw new Error("Missing thread error cell");
    unsafe(() => cell.write(0));
}

export function priority(pid: int32, value: int32 | null): int32 {
    const process = uint32(pid);
    if (value !== null) {
        if (unsafe(() => setpriority(PRIO_PROCESS, process, value)) < 0) throw IoError.last_os_error();
        return value;
    }
    if (linux()) clearError(unsafe(() => __errno_location()));
    else clearError(unsafe(() => __error()));
    const result = unsafe(() => getpriority(PRIO_PROCESS, process));
    if (result === -1) {
        const error = IoError.last_os_error();
        const code = error.raw_os_error();
        if (code === null) throw move(error);
        if (code !== 0) throw move(error);
    }
    return result;
}

function readValue<T>(key: string, data: mut<T>): void {
    if (linux()) throw new Error("Darwin sysctl required");
    else {
        const name = new CString(key.toBytes());
        const size = size_of<T>();
        let length = size;
        if (unsafe(() => sysctlbyname(name, data, length, null, 0)) < 0) throw IoError.last_os_error();
        if (length !== size) throw new Error("Unexpected sysctl value size");
    }
}

function fixedLoad(value: float64): int64 {
    const scaled = value * 4294967296.0;
    if (!(scaled >= 0.0 && scaled < 9223372036854775808.0) || float64(int64(scaled)) !== scaled) {
        throw new Error("Invalid system load average");
    }
    return int64(scaled);
}

export function systemQuery(query: MachineQuery): Capacity | BootTime | Load {
    if (linux()) throw new Error("Darwin system query required");
    if (is<ReadCapacity>(query)) {
        let size: uint64 = 0;
        readValue<uint64>("hw.memsize", size);
        if (size > uint64(9223372036854775807)) throw new Error("EOVERFLOW: Physical memory size");
        const capacity: Capacity = { bytes: int64(size) };
        return move(capacity);
    }
    if (is<ReadBootTime>(query)) {
        let time = unsafe(() => zeroed<timeval>());
        readValue<timeval>("kern.boottime", time);
        const fraction = int64(time.tv_usec);
        if (time.tv_sec < 0 || fraction < 0 || fraction >= 1000000 ||
            time.tv_sec > (int64(9223372036854775807) - fraction) / 1000000) {
            throw new Error("EOVERFLOW: System boot time");
        }
        const boot: BootTime = { epochMicros: time.tv_sec * 1000000 + fraction };
        return move(boot);
    }
    let values: float64[3] = [0.0, 0.0, 0.0];
    const count = unsafe(() => getloadavg(values, 3));
    if (count < 0) throw IoError.last_os_error();
    if (count !== 3) throw new Error("Missing system load average");
    const load: Load = {
        one: fixedLoad(values[0]), five: fixedLoad(values[1]), fifteen: fixedLoad(values[2]), scale: int64(4294967296)
    };
    return move(load);
}

class MachHost {
    readonly port: uint32;
    constructor(port: uint32) { this.port = port; }
}

function createHost(): MachHost {
    if (linux()) throw new Error("Darwin host port required");
    else return new MachHost(unsafe(() => mach_host_self()));
}

function hostPort(): uint32 {
    return processSlot<MachHost>(createHost).value.port;
}

function setting(key: int32): int64 {
    const result = unsafe(() => sysconf(key));
    if (result <= 0) throw new Error("Missing system configuration value");
    return result;
}

export function vmPages(): VmPages {
    if (linux()) throw new Error("Darwin VM query required");
    else {
        const port = hostPort();
        let pages = unsafe(() => zeroed<vm_statistics64>());
        let count = HOST_VM_INFO64_COUNT;
        const code = unsafe(() => host_statistics64(port, HOST_VM_INFO64, pages, count));
        if (code !== KERN_SUCCESS) throw new Error(`VM statistics failed (${code})`);
        if (count !== HOST_VM_INFO64_COUNT) throw new Error("Short VM statistics");
        return {
            free: int64(pages.free_count), inactive: int64(pages.inactive_count),
            purgeable: int64(pages.purgeable_count), size: setting(_SC_PAGESIZE)
        };
    }
}

function modelName(): string {
    if (linux()) throw new Error("Darwin CPU query required");
    else {
        const name = new CString("machdep.cpu.brand_string".toBytes());
        let size: uint64 = 0;
        if (unsafe(() => sysctlbyname(name, null, size, null, 0)) < 0) throw IoError.last_os_error();
        if (size === 0 || size > uint64(4294967295)) throw new Error("Invalid CPU model length");
        let bytes: uint8[] = [];
        bytes.resize(uint32(size), 0);
        if (unsafe(() => sysctlbyname(name, bytes.slice(0), size, null, 0)) < 0) throw IoError.last_os_error();
        if (size === 0 || size > uint64(bytes.count) || bytes[uint32(size) - 1] !== 0) {
            throw new Error("Invalid CPU model string");
        }
        const text = string.fromBytes(bytes.slice(0, uint32(size) - 1));
        if (text === null) throw new Error("Invalid UTF-8 in CPU model");
        return text;
    }
}

export function nativeCpus(): CpuSample[] {
    if (linux()) throw new Error("Darwin CPU query required");
    else {
        const model = modelName();
        let frequency: uint64 = 0;
        readValue<uint64>("hw.cpufrequency", frequency);
        const mhz = frequency / 1000000;
        if (mhz > uint64(4294967295)) throw new Error("EOVERFLOW: CPU speed");
        const factor = 1000.0 / float64(setting(_SC_CLK_TCK));
        const port = hostPort();
        let processors: uint32 = 0;
        let count: uint32 = 0;
        let words: Slice<int32> | null = null;
        const code = unsafe(() => host_processor_info(port, PROCESSOR_CPU_LOAD_INFO, processors, words, count));
        if (code !== KERN_SUCCESS) throw new Error(`Processor statistics failed (${code})`);
        if (words === null) throw new Error("Missing processor statistics");
        try {
            const width = uint32(CPU_STATE_MAX);
            if (processors === 0 || uint64(processors) * uint64(width) !== uint64(count) || words.count !== count) {
                throw new Error("Invalid processor statistics length");
            }
            let rows: CpuSample[] = [];
            rows.reserve(processors);
            for (let i: uint32 = 0; i < processors; i += 1) {
                const start = i * width;
                const times: float64[5] = [
                    float64(uint32(words[start + uint32(CPU_STATE_USER)])) * factor,
                    float64(uint32(words[start + uint32(CPU_STATE_NICE)])) * factor,
                    float64(uint32(words[start + uint32(CPU_STATE_SYSTEM)])) * factor,
                    float64(uint32(words[start + uint32(CPU_STATE_IDLE)])) * factor, 0.0
                ];
                rows.add({ model, speed: uint32(mhz), times });
            }
            return move(rows);
        } finally {
            const status = unsafe(() => vm_deallocate(unsafe(() => mach_task_self()), words, uint64(count) * size_of<int32>()));
            if (status !== KERN_SUCCESS) throw new Error(`Processor storage release failed (${status})`);
        }
    }
}
