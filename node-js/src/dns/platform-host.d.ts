import type {
    LookupAddress as NodeLookupAddress,
    MxRecord as NodeMxRecord,
    NaptrRecord as NodeNaptrRecord,
    SoaRecord as NodeSoaRecord,
    SrvRecord as NodeSrvRecord
} from "../../node-types/dns.js";
import type { Resolver as NodeResolver } from "../../node-types/dns/promises.js";

export interface HostLookupServiceFields {
    hostname: string;
    service: string;
}

export interface HostCaaFields {
    critical: number;
    tag: string;
    value: string;
}

export interface HostTlsaFields {
    certUsage: number;
    selector: number;
    match: number;
    data: Uint8Array;
}

export interface HostAnyAddressFields {
    address: string;
    ttl: number;
}

export interface HostAnyValueFields {
    value: string;
}

export interface HostAnyMxFields {
    exchange: string;
    priority: number;
}

export interface HostAnyNaptrFields {
    flags: string;
    service: string;
    regexp: string;
    replacement: string;
    order: number;
    preference: number;
}

export interface HostAnySoaFields {
    nsname: string;
    hostmaster: string;
    serial: number;
    refresh: number;
    retry: number;
    expire: number;
    minttl: number;
}

export interface HostAnySrvFields {
    name: string;
    port: number;
    priority: number;
    weight: number;
}

export interface HostAnyTxtFields {
    entries: string[];
}

export declare class NodeAnyRecord {
    private constructor();
    private readonly identity: never;
}
export declare function setOrder(order: string): void;
export declare function lookupOneNative(hostname: string, family: number, hints: number | null, verbatim: boolean | null, order: string | null): Promise<NodeLookupAddress>;
export declare function lookupAllNative(hostname: string, family: number, hints: number | null, verbatim: boolean | null, order: string | null): Promise<NodeLookupAddress[]>;
export declare function lookupServiceNative(address: string, port: number): Promise<HostLookupServiceFields>;
export declare function resolve4Native(resolver: NodeResolver | null, hostname: string): Promise<string[]>;
export declare function resolve6Native(resolver: NodeResolver | null, hostname: string): Promise<string[]>;
export declare function resolveCnameNative(resolver: NodeResolver | null, hostname: string): Promise<string[]>;
export declare function resolveCaaNative(resolver: NodeResolver | null, hostname: string): Promise<HostCaaFields[]>;
export declare function resolveMxNative(resolver: NodeResolver | null, hostname: string): Promise<NodeMxRecord[]>;
export declare function resolveNaptrNative(resolver: NodeResolver | null, hostname: string): Promise<NodeNaptrRecord[]>;
export declare function resolveNsNative(resolver: NodeResolver | null, hostname: string): Promise<string[]>;
export declare function resolvePtrNative(resolver: NodeResolver | null, hostname: string): Promise<string[]>;
export declare function resolveSoaNative(resolver: NodeResolver | null, hostname: string): Promise<NodeSoaRecord>;
export declare function resolveSrvNative(resolver: NodeResolver | null, hostname: string): Promise<NodeSrvRecord[]>;
export declare function resolveTlsaNative(resolver: NodeResolver | null, hostname: string): Promise<HostTlsaFields[]>;
export declare function resolveTxtNative(resolver: NodeResolver | null, hostname: string): Promise<string[][]>;
export declare function resolveAnyNative(resolver: NodeResolver | null, hostname: string): Promise<NodeAnyRecord[]>;
export declare function reverseNative(resolver: NodeResolver | null, ip: string): Promise<string[]>;
export declare function getServersNative(): string[];
export declare function setServersNative(servers: string[]): void;
export declare function createResolverNative(timeout: number | null, tries: number | null): NodeResolver;
export declare function resolverSetLocalAddressNative(resolver: NodeResolver, ipv4: string, ipv6: string | null): void;
export declare function resolverSetServersNative(resolver: NodeResolver, servers: string[]): void;
export declare function anyRecordType(record: NodeAnyRecord): string;
export declare function readAnyARecord(record: NodeAnyRecord): HostAnyAddressFields;
export declare function readAnyAaaaRecord(record: NodeAnyRecord): HostAnyAddressFields;
export declare function readAnyCnameRecord(record: NodeAnyRecord): HostAnyValueFields;
export declare function readAnyMxRecord(record: NodeAnyRecord): HostAnyMxFields;
export declare function readAnyNaptrRecord(record: NodeAnyRecord): HostAnyNaptrFields;
export declare function readAnyNsRecord(record: NodeAnyRecord): HostAnyValueFields;
export declare function readAnyPtrRecord(record: NodeAnyRecord): HostAnyValueFields;
export declare function readAnySoaRecord(record: NodeAnyRecord): HostAnySoaFields;
export declare function readAnySrvRecord(record: NodeAnyRecord): HostAnySrvFields;
export declare function readAnyTxtRecord(record: NodeAnyRecord): HostAnyTxtFields;
export declare function readAnyCaaRecord(record: NodeAnyRecord): HostCaaFields;
export declare function readAnyTlsaRecord(record: NodeAnyRecord): HostTlsaFields;
