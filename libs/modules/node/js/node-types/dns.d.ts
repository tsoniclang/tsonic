export interface LookupAddress {
    address: string;
    family: number;
}
export interface MxRecord {
    priority: number;
    exchange: string;
}
export interface NaptrRecord {
    flags: string;
    service: string;
    regexp: string;
    replacement: string;
    order: number;
    preference: number;
}
export interface SoaRecord {
    nsname: string;
    hostmaster: string;
    serial: number;
    refresh: number;
    retry: number;
    expire: number;
    minttl: number;
}
export interface SrvRecord {
    name: string;
    port: number;
    priority: number;
    weight: number;
}
