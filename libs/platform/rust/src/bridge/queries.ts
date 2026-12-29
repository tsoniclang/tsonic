import { ReadCapacity, ReadBootTime, ReadLoad, systemQuery, Capacity, BootTime, Load } from "../os";

export type { Capacity, BootTime, Load } from "../os";
export type MachineReply = Capacity | BootTime | Load;

export function capacity(): MachineReply {
    return systemQuery(new ReadCapacity());
}
export function bootTime(): MachineReply {
    return systemQuery(new ReadBootTime());
}
export function load(): MachineReply {
    return systemQuery(new ReadLoad());
}
