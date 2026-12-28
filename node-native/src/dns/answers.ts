import { resolve } from "common:network/dns/query";
import { ResolverState } from "common:network/dns/resolver";
import {
    AnyARecord, AnyAaaaRecord, AnyCaaRecord, AnyCnameRecord, AnyMxRecord, AnyNaptrRecord, AnyNsRecord,
    AnyPtrRecord, AnySoaRecord, AnySrvRecord, AnyTlsaRecord, AnyTxtRecord, type AnyRecord
} from "common:network/dns/records";
import { CaaRecord, MxRecord, NaptrRecord, SoaRecord, SrvRecord, TlsaRecord } from "./records";

export async function resolveCaaFor(resolver: ResolverState | null, host: string): Task<CaaRecord[]> {
    const rows = await resolve(resolver, host, 257);
    const result: CaaRecord[] = [];
    for (const row of rows) {
        if (is<AnyCaaRecord>(row)) result.add(new CaaRecord(row.critical, row.tag, row.value));
    }
    return move(result);
}

export async function resolveMxFor(resolver: ResolverState | null, host: string): Task<MxRecord[]> {
    const rows = await resolve(resolver, host, 15);
    const result: MxRecord[] = [];
    for (const row of rows) {
        if (is<AnyMxRecord>(row)) result.add(new MxRecord(row.priority, row.exchange));
    }
    return move(result);
}

export async function resolveNaptrFor(resolver: ResolverState | null, host: string): Task<NaptrRecord[]> {
    const rows = await resolve(resolver, host, 35);
    const result: NaptrRecord[] = [];
    for (const row of rows) {
        if (is<AnyNaptrRecord>(row)) {
            result.add(new NaptrRecord(row.flags, row.service, row.regexp, row.replacement, row.order, row.preference));
        }
    }
    return move(result);
}

export async function resolveSoaFor(resolver: ResolverState | null, host: string): Task<SoaRecord> {
    const rows = await resolve(resolver, host, 6);
    for (const row of rows) {
        if (is<AnySoaRecord>(row)) {
            return new SoaRecord(row.nsname, row.hostmaster, row.serial, row.refresh, row.retry, row.expire, row.minttl);
        }
    }
    throw new Error("ENODATA: No SOA record in DNS answer");
}

export async function resolveSrvFor(resolver: ResolverState | null, host: string): Task<SrvRecord[]> {
    const rows = await resolve(resolver, host, 33);
    const result: SrvRecord[] = [];
    for (const row of rows) {
        if (is<AnySrvRecord>(row)) result.add(new SrvRecord(row.name, row.port, row.priority, row.weight));
    }
    return move(result);
}

export async function resolveTlsaFor(resolver: ResolverState | null, host: string): Task<TlsaRecord[]> {
    const rows = await resolve(resolver, host, 52);
    const result: TlsaRecord[] = [];
    for (const row of rows) {
        if (is<AnyTlsaRecord>(row)) {
            result.add(new TlsaRecord(row.certUsage, row.selector, row.match, [...row.data]));
        }
    }
    return move(result);
}

export async function resolveTxtFor(resolver: ResolverState | null, host: string): Task<string[][]> {
    const rows = await resolve(resolver, host, 16);
    const result: string[][] = [];
    for (const row of rows) {
        if (is<AnyTxtRecord>(row)) result.add([...row.entries]);
    }
    return move(result);
}

async function names(resolver: ResolverState | null, host: string, kind: uint32): Task<string[]> {
    const rows = await resolve(resolver, host, kind);
    const result: string[] = [];
    for (const row of rows) {
        if (is<AnyARecord>(row)) result.add(row.address);
        else if (is<AnyAaaaRecord>(row)) result.add(row.address);
        else if (is<AnyCnameRecord>(row)) result.add(row.value);
        else if (is<AnyNsRecord>(row)) result.add(row.value);
        else if (is<AnyPtrRecord>(row)) result.add(row.value);
    }
    return move(result);
}

export function resolve4For(resolver: ResolverState | null, host: string): Task<string[]> {
    return names(resolver, host, 1);
}

export function resolve6For(resolver: ResolverState | null, host: string): Task<string[]> {
    return names(resolver, host, 28);
}

export function resolveCnameFor(resolver: ResolverState | null, host: string): Task<string[]> {
    return names(resolver, host, 5);
}

export function resolveNsFor(resolver: ResolverState | null, host: string): Task<string[]> {
    return names(resolver, host, 2);
}

export function resolvePtrFor(resolver: ResolverState | null, host: string): Task<string[]> {
    return names(resolver, host, 12);
}

export function reverseFor(resolver: ResolverState | null, host: string): Task<string[]> {
    return names(resolver, host, 0);
}

export function resolveAnyFor(resolver: ResolverState | null, host: string): Task<AnyRecord[]> {
    return resolve(resolver, host, 255);
}
