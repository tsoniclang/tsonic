import { Environment } from "System";
import { RuntimeInformation } from "System.Runtime.InteropServices";

export function targetArchitecture(): string {
    return RuntimeInformation.ProcessArchitecture().ToString().ToLowerInvariant();
}

export function processors(): uint32 {
    return uint32(Environment.ProcessorCount());
}

export type InterfaceAddress = {
    owner: uint32;
    family: int32;
    address: string;
    netmask: string;
    mac: string;
    internal: boolean;
    scope: uint32 | null;
};

export type Interfaces = { names: string[]; rows: InterfaceAddress[] };

export { networkSnapshot } from "./os/interfaces";

export {
    systemQuery,
    vmPages,
    kernelSnapshot,
    priority,
    accountDetails,
    nativeCpus,
    ReadCapacity,
    ReadBootTime,
    ReadLoad,
} from "service:os";
export type { MachineQuery, Capacity, BootTime, Load, VmPages, Account, CpuSample } from "service:os";
