import { cString, decodeUtf8 } from "./text";
import { Plain } from "lang:capabilities";
import { unsafe } from "lang:unsafe";
import { linux } from "./system/host";
import { Pointer, address } from "./pointers";
import { Error as IoError } from "std::io";
import { size_of, zeroed } from "std::mem";
import {
    uname,
    getloadavg,
    sysconf,
    mach_host_self,
    host_statistics64,
    host_processor_info,
    munmap,
    utsname,
    c_char,
    getpriority,
    setpriority,
    PRIO_PROCESS,
    __errno_location,
    __error,
    sysctlbyname,
    timeval,
    _SC_PAGESIZE,
    _SC_CLK_TCK,
    vm_statistics64,
    HOST_VM_INFO64,
    HOST_VM_INFO64_COUNT,
    KERN_SUCCESS,
    PROCESSOR_CPU_LOAD_INFO,
    CPU_STATE_MAX,
    CPU_STATE_USER,
    CPU_STATE_NICE,
    CPU_STATE_SYSTEM,
    CPU_STATE_IDLE,
} from "libc";
import { ARCH } from "std::env::consts";
import { available_parallelism } from "std::thread";
import { Account, lookup } from "./system/accounts";

import { MachineQuery, ReadCapacity, ReadBootTime } from "./system/queries";
export { ReadCapacity, ReadBootTime, ReadLoad } from "./system/queries";
export type { MachineQuery } from "./system/queries";

export type Capacity = { bytes: int64 };
export type BootTime = { epochMicros: int64 };
export type Load = { one: int64; five: int64; fifteen: int64; scale: int64 };
export type VmPages = { free: int64; inactive: int64; purgeable: int64; size: int64 };

export { Account } from "./system/accounts";
export { Interfaces, InterfaceAddress } from "./system/interfaces";
export type CpuSample = { model: string; speed: uint32; times: float64[5] };

export function targetArchitecture(): string {
    return ARCH();
}

export function processors(): uint32 {
    const count = available_parallelism();
    return uint32(count);
}

export function accountDetails(number: uint32): Account {
    return lookup(number);
}

function field(raw: Slice<c_char>): string {
    let bytes: uint8[] = [];
    for (const value of raw) {
        if (value === 0) {
            return decodeUtf8(bytes.slice(0), "Invalid UTF-8 in uname");
        }
        bytes.push(uint8(value));
    }
    throw new Error("Unterminated uname field");
}

export function kernelSnapshot(): string[5] {
    let data = unsafe(() => zeroed<utsname>());
    if (unsafe(() => uname(data)) < 0) {
        throw IoError.last_os_error();
    }
    return [field(data.sysname), field(data.nodename), field(data.release), field(data.version), field(data.machine)];
}

function clearError(cell: Pointer<int32> | null): void {
    if (cell === null) {
        throw new Error("Missing thread error cell");
    }
    unsafe(() => cell.write(0));
}

export function priority(pid: int32, value: int32 | null): int32 {
    const process = uint32(pid);
    if (value !== null) {
        if (unsafe(() => setpriority(PRIO_PROCESS, process, value)) < 0) {
            throw IoError.last_os_error();
        }
        return value;
    }
    if (linux()) {
        clearError(unsafe(() => __errno_location()));
    } else {
        clearError(unsafe(() => __error()));
    }
    const result = unsafe(() => getpriority(PRIO_PROCESS, process));
    if (result === -1) {
        const error = IoError.last_os_error();
        const code = error.raw_os_error();
        if (code === null) {
            throw move(error);
        }
        if (code !== 0) {
            throw move(error);
        }
    }
    return result;
}

function readValue<T extends Plain>(key: string, cell: mut<T[1]>): void {
    if (linux()) {
        throw new Error("Darwin sysctl required");
    } else {
        const name = cString(key);
        const size = size_of<T>();
        let length: uint64[1] = [size];
        const output = unsafe(() => address<T>(cell.slice(0)));
        if (unsafe(() => sysctlbyname(name, output.cast<uint8>(), length.slice(0), null, 0)) < 0) {
            throw IoError.last_os_error();
        }
        if (length[0] !== size) {
            throw new Error("Unexpected sysctl value size");
        }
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
    if (linux()) {
        throw new Error("Darwin system query required");
    }
    if (is<ReadCapacity>(query)) {
        let memory: uint64[1] = [0];
        readValue<uint64>("hw.memsize", memory);
        const size = memory[0];
        if (size > uint64(9223372036854775807)) {
            throw new Error("EOVERFLOW: Physical memory size");
        }
        const capacity: Capacity = { bytes: int64(size) };
        return move(capacity);
    }
    if (is<ReadBootTime>(query)) {
        let bootTime: timeval[1] = [unsafe(() => zeroed<timeval>())];
        readValue<timeval>("kern.boottime", bootTime);
        const time: borrow<timeval> = bootTime[0];
        const fraction = int64(time.tv_usec);
        if (
            time.tv_sec < 0 ||
            fraction < 0 ||
            fraction >= 1000000 ||
            time.tv_sec > (int64(9223372036854775807) - fraction) / 1000000
        ) {
            throw new Error("EOVERFLOW: System boot time");
        }
        const boot: BootTime = { epochMicros: time.tv_sec * 1000000 + fraction };
        return move(boot);
    }
    let values: float64[3] = [0.0, 0.0, 0.0];
    const count = unsafe(() => getloadavg(values.slice(0), 3));
    if (count < 0) {
        throw IoError.last_os_error();
    }
    if (count !== 3) {
        throw new Error("Missing system load average");
    }
    const load: Load = {
        one: fixedLoad(values[0]),
        five: fixedLoad(values[1]),
        fifteen: fixedLoad(values[2]),
        scale: int64(4294967296),
    };
    return move(load);
}

export function machPort(): uint32 {
    if (linux()) {
        throw new Error("Darwin host port required");
    } else {
        return unsafe(() => mach_host_self());
    }
}

function setting(key: int32): int64 {
    const result = unsafe(() => sysconf(key));
    if (result <= 0) {
        throw new Error("Missing system configuration value");
    }
    return result;
}

export function readPages(port: uint32): VmPages {
    if (linux()) {
        throw new Error("Darwin VM query required");
    } else {
        let record: vm_statistics64[1] = [unsafe(() => zeroed<vm_statistics64>())];
        let count: uint32[1] = [HOST_VM_INFO64_COUNT];
        if (uint64(count[0]) * size_of<int32>() > size_of<vm_statistics64>()) {
            throw new Error("VM statistics record too small");
        }
        const words = unsafe(() => address<vm_statistics64>(record.slice(0))).cast<int32>();
        const code = unsafe(() => host_statistics64(port, HOST_VM_INFO64, words, count.slice(0)));
        if (code !== KERN_SUCCESS) {
            throw new Error(`VM statistics failed (${code})`);
        }
        if (count[0] !== HOST_VM_INFO64_COUNT) {
            throw new Error("Short VM statistics");
        }
        const pages = record[0];
        return {
            free: int64(pages.free_count),
            inactive: int64(pages.inactive_count),
            purgeable: int64(pages.purgeable_count),
            size: setting(_SC_PAGESIZE),
        };
    }
}

function modelName(): string {
    if (linux()) {
        throw new Error("Darwin CPU query required");
    } else {
        const name = cString("machdep.cpu.brand_string");
        let length: uint64[1] = [0];
        if (unsafe(() => sysctlbyname(name, null, length.slice(0), null, 0)) < 0) {
            throw IoError.last_os_error();
        }
        const capacity = length[0];
        if (capacity === 0 || capacity > uint64(4294967295)) {
            throw new Error("Invalid CPU model length");
        }
        let bytes: uint8[] = [];
        bytes.resize(uint32(capacity), 0);
        const output = unsafe(() => address<uint8>(bytes.slice(0)));
        if (unsafe(() => sysctlbyname(name, output, length.slice(0), null, 0)) < 0) {
            throw IoError.last_os_error();
        }
        const size = length[0];
        if (size === 0 || size > uint64(bytes.len()) || bytes[uint32(size) - 1] !== 0) {
            throw new Error("Invalid CPU model string");
        }
        return decodeUtf8(bytes.slice(0, uint32(size) - 1), "Invalid UTF-8 in CPU model");
    }
}

// The full number of words is checked against processors times width.
function tick(words: Pointer<uint32>, start: uint32, field: uint32, width: uint32): uint32 {
    if (field >= width) {
        throw new Error("Invalid processor state index");
    }
    return unsafe(() => unsafe(() => words.offset(int64(start + field))).read());
}

export function readCpus(port: uint32): CpuSample[] {
    if (linux()) {
        throw new Error("Darwin CPU query required");
    } else {
        const model = modelName();
        let frequency: uint64[1] = [0];
        readValue<uint64>("hw.cpufrequency", frequency);
        const mhz = frequency[0] / 1000000;
        if (mhz > uint64(4294967295)) {
            throw new Error("EOVERFLOW: CPU speed");
        }
        const factor = 1000.0 / float64(setting(_SC_CLK_TCK));
        let processorsOut: uint32[1] = [0];
        let countOut: uint32[1] = [0];
        let words: Pointer<int32> | null = null;
        const code = unsafe(() =>
            host_processor_info(port, PROCESSOR_CPU_LOAD_INFO, processorsOut.slice(0), words, countOut.slice(0)),
        );
        if (code !== KERN_SUCCESS) {
            throw new Error(`Processor statistics failed (${code})`);
        }
        if (words === null) {
            throw new Error("Missing processor statistics");
        }
        const base = words;
        const count = countOut[0];
        try {
            const processors = processorsOut[0];
            const width = uint32(CPU_STATE_MAX);
            if (processors === 0 || uint64(processors) * uint64(width) !== uint64(count)) {
                throw new Error("Invalid processor statistics length");
            }
            const ticks = base.cast<uint32>();
            let rows: CpuSample[] = [];
            rows.reserve(processors);
            for (let i: uint32 = 0; i < processors; i += 1) {
                const start = i * width;
                const times: float64[5] = [
                    float64(tick(ticks, start, uint32(CPU_STATE_USER), width)) * factor,
                    float64(tick(ticks, start, uint32(CPU_STATE_NICE), width)) * factor,
                    float64(tick(ticks, start, uint32(CPU_STATE_SYSTEM), width)) * factor,
                    float64(tick(ticks, start, uint32(CPU_STATE_IDLE), width)) * factor,
                    0.0,
                ];
                rows.push({ model, speed: uint32(mhz), times: move(times) });
            }
            return move(rows);
        } finally {
            const status = unsafe(() => munmap(base.cast<uint8>(), uint64(count) * size_of<int32>()));
            if (status !== 0) {
                throw IoError.last_os_error();
            }
        }
    }
}
