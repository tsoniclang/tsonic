export interface HostNetworkInterfaceSnapshot {
    name: string;
    addresses: HostNetworkAddressSnapshot[];
}

export interface HostNetworkAddressSnapshot {
    address: string;
    netmask: string;
    family: string;
    mac: string;
    internal: boolean;
    scopeId: number | null;
}

export interface HostConstantsSnapshot {
    signals: HostConstantEntry[];
    errno: HostConstantEntry[];
    priority: HostConstantEntry[];
}

export interface HostConstantEntry {
    name: string;
    value: number;
}

export declare function networkInterfacesSnapshot(): HostNetworkInterfaceSnapshot[];
export declare function constantsSnapshot(): HostConstantsSnapshot;
