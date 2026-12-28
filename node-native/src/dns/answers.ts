import { resolve } from "./wait";
import {
    ResolverRef, answerKind, answerCount, answerText, answerNumber, answerTtl, answerAddress, answerEntries,
    answerBytes
} from "./native";
import {
    AnyARecord, AnyAaaaRecord, AnyCaaRecord, AnyCnameRecord, AnyMxRecord, AnyNaptrRecord, AnyNsRecord,
    AnyPtrRecord, AnySoaRecord, AnySrvRecord, AnyTlsaRecord, AnyTxtRecord, type AnyRecord,
    CaaRecord, MxRecord, NaptrRecord, SoaRecord, SrvRecord, TlsaRecord
} from "./records";

// The field number is the one from ares_dns_record.h for this answer type.

export async function resolveCaaFor(resolver: ResolverRef | null, hostname: string): Task<CaaRecord[]> {
    const reply = await resolve(resolver, hostname, 257);
    let result: CaaRecord[] = [];
    const count = answerCount(reply);
    for (let i: uint32 = 0; i < count; i += 1) {
        if (answerKind(reply, i) !== 257) continue;
        result.add(new CaaRecord(
            answerNumber(reply, i, 1),
            answerText(reply, i, 2),
            answerText(reply, i, 3)
        ));
    }
    return move(result);
}

export async function resolveMxFor(resolver: ResolverRef | null, hostname: string): Task<MxRecord[]> {
    const reply = await resolve(resolver, hostname, 15);
    let result: MxRecord[] = [];
    const count = answerCount(reply);
    for (let i: uint32 = 0; i < count; i += 1) {
        if (answerKind(reply, i) !== 15) continue;
        result.add(new MxRecord(int32(answerNumber(reply, i, 1)), answerText(reply, i, 2)));
    }
    return move(result);
}

export async function resolveNaptrFor(resolver: ResolverRef | null, hostname: string): Task<NaptrRecord[]> {
    const reply = await resolve(resolver, hostname, 35);
    let result: NaptrRecord[] = [];
    const count = answerCount(reply);
    for (let i: uint32 = 0; i < count; i += 1) {
        if (answerKind(reply, i) !== 35) continue;
        result.add(new NaptrRecord(
            answerText(reply, i, 3),
            answerText(reply, i, 4),
            answerText(reply, i, 5),
            answerText(reply, i, 6),
            answerNumber(reply, i, 1),
            answerNumber(reply, i, 2)
        ));
    }
    return move(result);
}

export async function resolveSoaFor(resolver: ResolverRef | null, hostname: string): Task<SoaRecord> {
    const reply = await resolve(resolver, hostname, 6);
    const count = answerCount(reply);
    for (let i: uint32 = 0; i < count; i += 1) {
        if (answerKind(reply, i) !== 6) continue;
        return new SoaRecord(
            answerText(reply, i, 1),
            answerText(reply, i, 2),
            answerNumber(reply, i, 3),
            answerNumber(reply, i, 4),
            answerNumber(reply, i, 5),
            answerNumber(reply, i, 6),
            answerNumber(reply, i, 7)
        );
    }
    throw new Error("ENODATA: Missing SOA record");
}

export async function resolveSrvFor(resolver: ResolverRef | null, hostname: string): Task<SrvRecord[]> {
    const reply = await resolve(resolver, hostname, 33);
    let result: SrvRecord[] = [];
    const count = answerCount(reply);
    for (let i: uint32 = 0; i < count; i += 1) {
        if (answerKind(reply, i) !== 33) continue;
        result.add(new SrvRecord(
            answerText(reply, i, 5),
            answerNumber(reply, i, 4),
            int32(answerNumber(reply, i, 2)),
            int32(answerNumber(reply, i, 3))
        ));
    }
    return move(result);
}

export async function resolveTlsaFor(resolver: ResolverRef | null, hostname: string): Task<TlsaRecord[]> {
    const reply = await resolve(resolver, hostname, 52);
    let result: TlsaRecord[] = [];
    const count = answerCount(reply);
    for (let i: uint32 = 0; i < count; i += 1) {
        if (answerKind(reply, i) !== 52) continue;
        result.add(new TlsaRecord(
            answerNumber(reply, i, 1),
            answerNumber(reply, i, 2),
            answerNumber(reply, i, 3),
            answerBytes(reply, i)
        ));
    }
    return move(result);
}

export async function resolveTxtFor(resolver: ResolverRef | null, hostname: string): Task<string[][]> {
    const reply = await resolve(resolver, hostname, 16);
    let result: string[][] = [];
    const count = answerCount(reply);
    for (let i: uint32 = 0; i < count; i += 1) {
        if (answerKind(reply, i) !== 16) continue;
        result.add(answerEntries(reply, i));
    }
    return move(result);
}

async function names(resolver: ResolverRef | null, hostname: string, kind: int32): Task<string[]> {
    const reply = await resolve(resolver, hostname, kind);
    const wanted: uint32 = kind === 0 ? 12 : uint32(kind);
    const count = answerCount(reply);
    let result: string[] = [];
    for (let i: uint32 = 0; i < count; i += 1) {
        if (answerKind(reply, i) !== wanted) continue;
        if (kind === 1 || kind === 28) result.add(answerAddress(reply, i));
        else result.add(answerText(reply, i, 1));
    }
    return move(result);
}

export function resolve4For(resolver: ResolverRef | null, host: string): Task<string[]> {
    return names(resolver, host, 1);
}

export function resolve6For(resolver: ResolverRef | null, host: string): Task<string[]> {
    return names(resolver, host, 28);
}

export function resolveCnameFor(resolver: ResolverRef | null, host: string): Task<string[]> {
    return names(resolver, host, 5);
}

export function resolveNsFor(resolver: ResolverRef | null, host: string): Task<string[]> {
    return names(resolver, host, 2);
}

export function resolvePtrFor(resolver: ResolverRef | null, host: string): Task<string[]> {
    return names(resolver, host, 12);
}

export function reverseFor(resolver: ResolverRef | null, host: string): Task<string[]> {
    return names(resolver, host, 0);
}

export async function resolveAnyFor(resolver: ResolverRef | null, hostname: string): Task<AnyRecord[]> {
    const reply = await resolve(resolver, hostname, 255);
    const count = answerCount(reply);
    let result: AnyRecord[] = [];
    for (let i: uint32 = 0; i < count; i += 1) {
        const kind = answerKind(reply, i);
        if (kind === 1) result.add(new AnyARecord(answerAddress(reply, i), answerTtl(reply, i)));
        else if (kind === 28) result.add(new AnyAaaaRecord(answerAddress(reply, i), answerTtl(reply, i)));
        else if (kind === 257) result.add(new AnyCaaRecord(
            answerNumber(reply, i, 1),
            answerText(reply, i, 2),
            answerText(reply, i, 3)
        ));
        else if (kind === 5) result.add(new AnyCnameRecord(answerText(reply, i, 1)));
        else if (kind === 15) result.add(new AnyMxRecord(answerText(reply, i, 2), int32(answerNumber(reply, i, 1))));
        else if (kind === 35) result.add(new AnyNaptrRecord(
            answerText(reply, i, 3),
            answerText(reply, i, 4),
            answerText(reply, i, 5),
            answerText(reply, i, 6),
            answerNumber(reply, i, 1),
            answerNumber(reply, i, 2)
        ));
        else if (kind === 2) result.add(new AnyNsRecord(answerText(reply, i, 1)));
        else if (kind === 12) result.add(new AnyPtrRecord(answerText(reply, i, 1)));
        else if (kind === 6) result.add(new AnySoaRecord(
            answerText(reply, i, 1),
            answerText(reply, i, 2),
            answerNumber(reply, i, 3),
            answerNumber(reply, i, 4),
            answerNumber(reply, i, 5),
            answerNumber(reply, i, 6),
            answerNumber(reply, i, 7)
        ));
        else if (kind === 33) result.add(new AnySrvRecord(
            answerText(reply, i, 5),
            answerNumber(reply, i, 4),
            int32(answerNumber(reply, i, 2)),
            int32(answerNumber(reply, i, 3))
        ));
        else if (kind === 52) result.add(new AnyTlsaRecord(
            answerNumber(reply, i, 1),
            answerNumber(reply, i, 2),
            answerNumber(reply, i, 3),
            answerBytes(reply, i)
        ));
        else if (kind === 16) result.add(new AnyTxtRecord(answerEntries(reply, i)));
    }
    return move(result);
}
