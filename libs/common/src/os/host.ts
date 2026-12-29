import {
    type VmPages,
    type CpuSample,
    type Interfaces,
    vmPages as hostVmPages,
    nativeCpus as hostNativeCpus,
    networkSnapshot as hostNetworkSnapshot,
} from "platform:os";

export function vmPages(): VmPages {
    return hostVmPages();
}

export function nativeCpus(): CpuSample[] {
    return hostNativeCpus();
}

export function networkSnapshot(): Interfaces {
    return hostNetworkSnapshot();
}
