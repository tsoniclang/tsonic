import { CompilationTarget } from "std.sys.info";

export function targetArchitecture(): string {
    return CompilationTarget.is_x86() ? "x86_64" : "aarch64";
}

export {
    systemQuery, vmPages, processors, kernelSnapshot, priority, accountDetails, nativeCpus,
    networkSnapshot, ReadCapacity, ReadBootTime, ReadLoad
} from "service:os";
export type {
    MachineQuery, Capacity, BootTime, Load, VmPages, Account, CpuSample, InterfaceAddress,
    Interfaces
} from "service:os";
