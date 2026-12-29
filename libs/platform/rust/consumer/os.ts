import { MachineQuery, ReadCapacity, ReadBootTime } from "./system/queries";
import { Capacity, BootTime, Load, capacity, bootTime, load } from "./bridge/queries";

export { ReadCapacity, ReadBootTime, ReadLoad } from "./system/queries";
export type { MachineQuery } from "./system/queries";
export type { Capacity, BootTime, Load } from "./bridge/queries";
export type { VmPages, Account, CpuSample, InterfaceAddress, Interfaces } from "./bridge/os";
export {
    processors,
    accountDetails,
    networkSnapshot,
    kernelSnapshot,
    priority,
    vmPages,
    nativeCpus,
} from "./bridge/os";

export function systemQuery(query: MachineQuery): Capacity | BootTime | Load {
    if (is<ReadCapacity>(query)) {
        return capacity();
    }
    if (is<ReadBootTime>(query)) {
        return bootTime();
    }
    return load();
}
