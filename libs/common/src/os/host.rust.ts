import { Map } from "../collections";
import { process, slot } from "../threads";
import { type CpuSample, type VmPages, type Interfaces, machPort, readPages, readCpus } from "platform:os";
import { snapshot } from "platform:system/interfaces";

class MachHost {
    readonly port: uint32;
    constructor() {
        this.port = machPort();
    }
}

function createHost(): MachHost {
    return new MachHost();
}

function hostPort(): uint32 {
    const owner = slot<MachHost>(process, createHost);
    return owner.value.port;
}

export function vmPages(): VmPages {
    return readPages(hostPort());
}
export function nativeCpus(): CpuSample[] {
    return readCpus(hostPort());
}

export function networkSnapshot(): Interfaces {
    let names: string[] = [];
    let indices = new Map<string, uint32>();
    let index = (name: string): uint32 => {
        const previous = indices.get(name);
        if (previous !== null) {
            return previous;
        }
        const owner = names.len();
        indices.set(name, owner);
        names.push(name);
        return owner;
    };
    const rows = snapshot(index);
    return { names: move(names), rows: move(rows) };
}
