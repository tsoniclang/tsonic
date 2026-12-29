import { resolve } from "common:network/dns/query";
import { ResolverState } from "common:network/dns/resolver";
import {
    AnyARecord,
    AnyAaaaRecord,
    AnyCaaRecord,
    AnyCnameRecord,
    AnyMxRecord,
    AnyNaptrRecord,
    AnyNsRecord,
    AnyPtrRecord,
    AnySoaRecord,
    AnySrvRecord,
    AnyTlsaRecord,
    AnyTxtRecord,
    type AnyRecord,
} from "common:network/dns/records";
import { CaaRecord, MxRecord, NaptrRecord, SoaRecord, SrvRecord, TlsaRecord } from "./records";

export async function resolveCaaFor(resolver: ResolverState | null, host: string): Task<CaaRecord[]> {
    const rows = await resolve(resolver, host, 257);
    let result: CaaRecord[] = [];
    for (const row of rows) {
        if (is<AnyCaaRecord>(row)) {
            result.push(new CaaRecord(row.critical, row.tag, row.value));
        }
    }
    return move(result);
}

export async function resolveMxFor(resolver: ResolverState | null, host: string): Task<MxRecord[]> {
    const rows = await resolve(resolver, host, 15);
    let result: MxRecord[] = [];
    for (const row of rows) {
        if (is<AnyMxRecord>(row)) {
            result.push(new MxRecord(row.priority, row.exchange));
        }
    }
    return move(result);
}

export async function resolveNaptrFor(resolver: ResolverState | null, host: string): Task<NaptrRecord[]> {
    const rows = await resolve(resolver, host, 35);
    let result: NaptrRecord[] = [];
    for (const row of rows) {
        if (is<AnyNaptrRecord>(row)) {
            result.push(
                new NaptrRecord(row.flags, row.service, row.regexp, row.replacement, row.order, row.preference),
            );
        }
    }
    return move(result);
}

export async function resolveSoaFor(resolver: ResolverState | null, host: string): Task<SoaRecord> {
    const rows = await resolve(resolver, host, 6);
    for (const row of rows) {
        if (is<AnySoaRecord>(row)) {
            return new SoaRecord(
                row.nsname,
                row.hostmaster,
                row.serial,
                row.refresh,
                row.retry,
                row.expire,
                row.minttl,
            );
        }
    }
    throw new Error("ENODATA: No SOA record in DNS answer");
}

export async function resolveSrvFor(resolver: ResolverState | null, host: string): Task<SrvRecord[]> {
    const rows = await resolve(resolver, host, 33);
    let result: SrvRecord[] = [];
    for (const row of rows) {
        if (is<AnySrvRecord>(row)) {
            result.push(new SrvRecord(row.name, row.port, row.priority, row.weight));
        }
    }
    return move(result);
}

export async function resolveTlsaFor(resolver: ResolverState | null, host: string): Task<TlsaRecord[]> {
    const rows = await resolve(resolver, host, 52);
    let result: TlsaRecord[] = [];
    for (const row of rows) {
        if (is<AnyTlsaRecord>(row)) {
            result.push(new TlsaRecord(row.certUsage, row.selector, row.match, [...row.data]));
        }
    }
    return move(result);
}

export async function resolveTxtFor(resolver: ResolverState | null, host: string): Task<string[][]> {
    const rows = await resolve(resolver, host, 16);
    let result: string[][] = [];
    for (const row of rows) {
        if (is<AnyTxtRecord>(row)) {
            result.push([...row.entries]);
        }
    }
    return move(result);
}

async function names(resolver: ResolverState | null, host: string, kind: uint32): Task<string[]> {
    const rows = await resolve(resolver, host, kind);
    let result: string[] = [];
    for (const row of rows) {
        if (is<AnyARecord>(row)) {
            result.push(row.address);
        } else if (is<AnyAaaaRecord>(row)) {
            result.push(row.address);
        } else if (is<AnyCnameRecord>(row)) {
            result.push(row.value);
        } else if (is<AnyNsRecord>(row)) {
            result.push(row.value);
        } else if (is<AnyPtrRecord>(row)) {
            result.push(row.value);
        }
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
