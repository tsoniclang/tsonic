export { setDefaultResultOrder as setOrder } from "dns/promises";
import {
    HostAnyAddressFields_Object,
    HostAnyMxFields_Object,
    HostAnyNaptrFields_Object,
    HostAnySoaFields_Object,
    HostAnySrvFields_Object,
    HostAnyTxtFields_Object,
    HostAnyValueFields_Object,
    HostCaaFields_Object,
    HostLookupServiceFields_Object,
    HostTlsaFields_Object,
    NodeAnyRecord,
    anyRecordType,
    createResolverNative as jsCreateResolverNative,
    lookupAllNative as jsLookupAllNative,
    lookupOneNative as jsLookupOneNative,
    lookupServiceNative as jsLookupServiceNative,
    readAnyARecord as jsReadAnyARecord,
    readAnyAaaaRecord as jsReadAnyAaaaRecord,
    readAnyCaaRecord as jsReadAnyCaaRecord,
    readAnyCnameRecord as jsReadAnyCnameRecord,
    readAnyMxRecord as jsReadAnyMxRecord,
    readAnyNaptrRecord as jsReadAnyNaptrRecord,
    readAnyNsRecord as jsReadAnyNsRecord,
    readAnyPtrRecord as jsReadAnyPtrRecord,
    readAnySoaRecord as jsReadAnySoaRecord,
    readAnySrvRecord as jsReadAnySrvRecord,
    readAnyTlsaRecord as jsReadAnyTlsaRecord,
    readAnyTxtRecord as jsReadAnyTxtRecord,
    resolve4Native,
    resolve6Native,
    resolveAnyNative,
    resolveCaaNative as jsResolveCaaNative,
    resolveCnameNative,
    resolveMxNative,
    resolveNaptrNative,
    resolveNsNative,
    resolvePtrNative,
    resolveSoaNative,
    resolveSrvNative,
    resolveTlsaNative as jsResolveTlsaNative,
    resolveTxtNative,
    reverseNative
} from "./platform-host.js";
export {
    getServersNative,
    resolverSetLocalAddressNative,
    resolverSetServersNative,
    setServersNative
} from "./platform-host.js";
import type {
    LookupAddress_Object as NodeLookupAddress,
    MxRecord_Object as NodeMxRecord,
    NaptrRecord_Object as NodeNaptrRecord,
    SoaRecord_Object as NodeSoaRecord,
    SrvRecord_Object as NodeSrvRecord
} from "dns";
import type { Resolver as NodeResolver } from "dns/promises";
import {
    getDefaultResultOrder as nodeGetDefaultResultOrder
} from "dns/promises";
import {
    AnyAaaaRecord,
    AnyARecord,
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
    CaaRecord,
    LookupAddress,
    LookupServiceResult,
    MxRecord,
    NaptrRecord,
    SoaRecord,
    SrvRecord,
    TlsaRecord
} from "./records";
import type { AnyRecord } from "./records";

export type ResolverRef = NodeResolver;

export function defaultOrder(): string { return nodeGetDefaultResultOrder(); }

type LookupServiceFields = { hostname: string, service: string };
type CaaFields = { critical: float64, tag: string, value: string };
type AnyAddressFields = { address: string, ttl: float64 };
type AnyValueFields = { value: string };
type AnyMxFields = { exchange: string, priority: float64 };
type AnyNaptrFields = { flags: string, service: string, regexp: string, replacement: string, order: float64, preference: float64 };
type AnySoaFields = { nsname: string, hostmaster: string, serial: float64, refresh: float64, retry: float64, expire: float64, minttl: float64 };
type AnySrvFields = { name: string, port: float64, priority: float64, weight: float64 };
type AnyTxtFields = { entries: string[] };
type TlsaFields = { certUsage: float64, selector: float64, match: float64, data: uint8[] };

function lookupOneNative(hostname: string, family: int32, hints: uint32 | null, verbatim: boolean | null, order: string | null): Task<NodeLookupAddress> {
    return jsLookupOneNative(hostname, float64(family), sendUint32OrNull(hints), verbatim, order);
}
function lookupAllNative(hostname: string, family: int32, hints: uint32 | null, verbatim: boolean | null, order: string | null): Task<NodeLookupAddress[]> {
    return jsLookupAllNative(hostname, float64(family), sendUint32OrNull(hints), verbatim, order);
}
async function lookupServiceNative(address: string, port: uint32): Task<LookupServiceFields> {
    const result = await jsLookupServiceNative(address, float64(port));
    return readLookupServiceFields(result);
}

async function resolveCaaNative(resolver: NodeResolver | null, hostname: string): Task<CaaFields[]> {
    const result = await jsResolveCaaNative(resolver, hostname);
    return readCaaFieldsList(result);
}

async function resolveTlsaNative(resolver: NodeResolver | null, hostname: string): Task<TlsaFields[]> {
    const result = await jsResolveTlsaNative(resolver, hostname);
    return readTlsaFieldsList(result);
}

export function createResolverNative(timeout: int32 | null, tries: uint32 | null): NodeResolver {
    return jsCreateResolverNative(sendInt32OrNull(timeout), sendUint32OrNull(tries));
}

function readAnyARecord(record: NodeAnyRecord): AnyAddressFields {
    return readAnyAddressFields(jsReadAnyARecord(record));
}
function readAnyAaaaRecord(record: NodeAnyRecord): AnyAddressFields {
    return readAnyAddressFields(jsReadAnyAaaaRecord(record));
}
function readAnyCnameRecord(record: NodeAnyRecord): AnyValueFields {
    return readAnyValueFields(jsReadAnyCnameRecord(record));
}
function readAnyMxRecord(record: NodeAnyRecord): AnyMxFields {
    return readAnyMxFields(jsReadAnyMxRecord(record));
}
function readAnyNaptrRecord(record: NodeAnyRecord): AnyNaptrFields {
    return readAnyNaptrFields(jsReadAnyNaptrRecord(record));
}
function readAnyNsRecord(record: NodeAnyRecord): AnyValueFields {
    return readAnyValueFields(jsReadAnyNsRecord(record));
}
function readAnyPtrRecord(record: NodeAnyRecord): AnyValueFields {
    return readAnyValueFields(jsReadAnyPtrRecord(record));
}
function readAnySoaRecord(record: NodeAnyRecord): AnySoaFields {
    return readAnySoaFields(jsReadAnySoaRecord(record));
}
function readAnySrvRecord(record: NodeAnyRecord): AnySrvFields {
    return readAnySrvFields(jsReadAnySrvRecord(record));
}
function readAnyTxtRecord(record: NodeAnyRecord): AnyTxtFields {
    return readAnyTxtFields(jsReadAnyTxtRecord(record));
}
function readAnyCaaRecord(record: NodeAnyRecord): CaaFields {
    return readCaaFields(jsReadAnyCaaRecord(record));
}
function readAnyTlsaRecord(record: NodeAnyRecord): TlsaFields {
    return readTlsaFields(jsReadAnyTlsaRecord(record));
}

export async function lookupTask(
    hostname: string,
    family: int32 | null,
    hints: uint32 | null,
    verbatim: boolean | null,
    order: string | null
): Task<LookupAddress> {
    const found = await lookupOneNative(hostname, family ?? 0, hints, verbatim, order);
    return toLookupAddress(found);
}

export async function lookupAllTask(
    hostname: string,
    family: int32 | null,
    hints: uint32 | null,
    verbatim: boolean | null,
    order: string | null
): Task<LookupAddress[]> {
    const found = await lookupAllNative(hostname, family ?? 0, hints, verbatim, order);
    return toLookupAddresses(found);
}

export async function serviceTask(
    address: string,
    port: uint32
): Task<LookupServiceResult> {
    const found = await lookupServiceNative(address, port);
    return new LookupServiceResult(found.hostname, found.service);
}

export async function resolveCaaFor(resolver: NodeResolver | null, hostname: string): Task<CaaRecord[]> {
    const records = await resolveCaaNative(resolver, hostname);
    return toCaaRecords(records);
}

export async function resolveNaptrFor(resolver: NodeResolver | null, hostname: string): Task<NaptrRecord[]> {
    const records = await resolveNaptrNative(resolver, hostname);
    return toNaptrRecords(records);
}

export async function resolveTlsaFor(resolver: NodeResolver | null, hostname: string): Task<TlsaRecord[]> {
    const records = await resolveTlsaNative(resolver, hostname);
    return toTlsaRecords(move(records));
}

export async function resolveSoaFor(resolver: NodeResolver | null, hostname: string): Task<SoaRecord> {
    const record = await resolveSoaNative(resolver, hostname);
    return toSoaRecord(record);
}

export async function resolveAnyFor(resolver: NodeResolver | null, hostname: string): Task<AnyRecord[]> {
    const records = await resolveAnyNative(resolver, hostname);
    return toAnyRecords(records);
}

export async function resolve4For(resolver: NodeResolver | null, hostname: string): Task<string[]> {
    const records = await resolve4Native(resolver, hostname);
    return move(records);
}

export async function resolve6For(resolver: NodeResolver | null, hostname: string): Task<string[]> {
    const records = await resolve6Native(resolver, hostname);
    return move(records);
}

export async function resolveCnameFor(resolver: NodeResolver | null, hostname: string): Task<string[]> {
    const records = await resolveCnameNative(resolver, hostname);
    return move(records);
}

export async function resolveMxFor(resolver: NodeResolver | null, hostname: string): Task<MxRecord[]> {
    const records = await resolveMxNative(resolver, hostname);
    return toMxRecords(records);
}

export async function resolveNsFor(resolver: NodeResolver | null, hostname: string): Task<string[]> {
    const records = await resolveNsNative(resolver, hostname);
    return move(records);
}

export async function resolvePtrFor(resolver: NodeResolver | null, hostname: string): Task<string[]> {
    const records = await resolvePtrNative(resolver, hostname);
    return move(records);
}

export async function resolveSrvFor(resolver: NodeResolver | null, hostname: string): Task<SrvRecord[]> {
    const records = await resolveSrvNative(resolver, hostname);
    return toSrvRecords(records);
}

export async function resolveTxtFor(resolver: NodeResolver | null, hostname: string): Task<string[][]> {
    const records = await resolveTxtNative(resolver, hostname);
    return move(records);
}

export async function reverseFor(resolver: NodeResolver | null, ip: string): Task<string[]> {
    const names = await reverseNative(resolver, ip);
    return move(names);
}

function toAnyNaptrRecord(item: NodeAnyRecord): AnyNaptrRecord {
    const fields = readAnyNaptrRecord(item);
    return new AnyNaptrRecord(
            fields.flags,
            fields.service,
            fields.regexp,
            fields.replacement,
            uint32(fields.order),
            uint32(fields.preference)
        );
}

function toAnySoaRecord(item: NodeAnyRecord): AnySoaRecord {
    const fields = readAnySoaRecord(item);
    return new AnySoaRecord(
            fields.nsname,
            fields.hostmaster,
            uint32(fields.serial),
            uint32(fields.refresh),
            uint32(fields.retry),
            uint32(fields.expire),
            uint32(fields.minttl)
        );
}

function toAnyTlsaRecord(item: NodeAnyRecord): AnyTlsaRecord {
    const { certUsage, selector, match, data } = readAnyTlsaRecord(item);
    return new AnyTlsaRecord(
            uint32(certUsage),
            uint32(selector),
            uint32(match),
            move(data)
        );
}

function toAnyRecords(found: NodeAnyRecord[]): AnyRecord[] {
    let result: AnyRecord[] = [];
    for (const item of found) {
        const kind = anyRecordType(item);
        if (kind === "A") {
            const fields = readAnyARecord(item);
            result.push(new AnyARecord(fields.address, uint32(fields.ttl)));
        } else if (kind === "AAAA") {
            const fields = readAnyAaaaRecord(item);
            result.push(new AnyAaaaRecord(fields.address, uint32(fields.ttl)));
        } else if (kind === "CAA") {
            const fields = readAnyCaaRecord(item);
            result.push(
                new AnyCaaRecord(uint32(fields.critical), fields.tag, fields.value)
            );
        } else if (kind === "CNAME") {
            const fields = readAnyCnameRecord(item);
            result.push(new AnyCnameRecord(fields.value));
        } else if (kind === "MX") {
            const fields = readAnyMxRecord(item);
            result.push(new AnyMxRecord(fields.exchange, int32(fields.priority)));
        } else if (kind === "NAPTR") {
            result.push(toAnyNaptrRecord(item));
        } else if (kind === "NS") {
            const fields = readAnyNsRecord(item);
            result.push(new AnyNsRecord(fields.value));
        } else if (kind === "PTR") {
            const fields = readAnyPtrRecord(item);
            result.push(new AnyPtrRecord(fields.value));
        } else if (kind === "SOA") {
            result.push(toAnySoaRecord(item));
        } else if (kind === "SRV") {
            const fields = readAnySrvRecord(item);
            result.push(
                new AnySrvRecord(
                    fields.name,
                    uint32(fields.port),
                    int32(fields.priority),
                    int32(fields.weight)
                )
            );
        } else if (kind === "TLSA") {
            result.push(toAnyTlsaRecord(item));
        } else {
            const fields = readAnyTxtRecord(item);
            result.push(new AnyTxtRecord(fields.entries));
        }
    }
    return move(result);
}

function toCaaRecords(found: CaaFields[]): CaaRecord[] {
    let result: CaaRecord[] = [];
    for (const fields of found) {
        result.push(new CaaRecord(uint32(fields.critical), fields.tag, fields.value));
    }
    return move(result);
}

function toLookupAddress(found: NodeLookupAddress): LookupAddress {
    return new LookupAddress(found.address(), int32(found.family()));
}

function toLookupAddresses(found: NodeLookupAddress[]): LookupAddress[] {
    let result: LookupAddress[] = [];
    for (const item of found) {
        result.push(toLookupAddress(item));
    }
    return move(result);
}

function toMxRecords(found: NodeMxRecord[]): MxRecord[] {
    let result: MxRecord[] = [];
    for (const item of found) {
        result.push(new MxRecord(int32(item.priority()), item.exchange()));
    }
    return move(result);
}

function toNaptrRecords(found: NodeNaptrRecord[]): NaptrRecord[] {
    let result: NaptrRecord[] = [];
    for (const item of found) {
        result.push(
            new NaptrRecord(
                item.flags(),
                item.service(),
                item.regexp(),
                item.replacement(),
                uint32(item.order()),
                uint32(item.preference())
            )
        );
    }
    return move(result);
}

function toSoaRecord(item: NodeSoaRecord): SoaRecord {
    return new SoaRecord(
        item.nsname(),
        item.hostmaster(),
        uint32(item.serial()),
        uint32(item.refresh()),
        uint32(item.retry()),
        uint32(item.expire()),
        uint32(item.minttl())
    );
}

function toSrvRecords(found: NodeSrvRecord[]): SrvRecord[] {
    let result: SrvRecord[] = [];
    for (const item of found) {
        result.push(
            new SrvRecord(item.name(), uint32(item.port()), int32(item.priority()), int32(item.weight()))
        );
    }
    return move(result);
}

function toTlsaRecords(found: owned<TlsaFields[]>): TlsaRecord[] {
    let result: TlsaRecord[] = [];
    while (true) {
        const item = found.pop();
        if (item === null) {
            break;
        }
        const { certUsage, selector, match, data } = move(item);
        result.push(
            new TlsaRecord(uint32(certUsage), uint32(selector), uint32(match), move(data))
        );
    }
    let first: uint32 = 0;
    if (result.len() > 1) {
        let last: uint32 = result.len() - 1;
        while (first < last) {
            result.swap(first, last);
            first += 1;
            last -= 1;
        }
    }
    return move(result);
}

function sendUint32OrNull(item: uint32 | null): float64 | null {
    if (item === null) {return null;}
    return float64(item);
}

function readLookupServiceFields(item: HostLookupServiceFields_Object): LookupServiceFields {
    return {
        hostname: item.hostname(),
        service: item.service()
    };
}

function readCaaFields(item: HostCaaFields_Object): CaaFields {
    return {
        critical: item.critical(),
        tag: item.tag(),
        value: item.value()
    };
}

function readCaaFieldsList(items: HostCaaFields_Object[]): CaaFields[] {
    let result: CaaFields[] = [];
    result.reserve(items.len());
    for (const item of items) {result.push(readCaaFields(item));}
    return move(result);
}

function readTlsaFields(item: HostTlsaFields_Object): TlsaFields {
    return {
        certUsage: item.certUsage(),
        selector: item.selector(),
        match: item.match(),
        data: item.data()
    };
}

function readTlsaFieldsList(items: HostTlsaFields_Object[]): TlsaFields[] {
    let result: TlsaFields[] = [];
    result.reserve(items.len());
    for (const item of items) {result.push(readTlsaFields(item));}
    return move(result);
}

function sendInt32OrNull(item: int32 | null): float64 | null {
    if (item === null) {return null;}
    return float64(item);
}

function readAnyAddressFields(item: HostAnyAddressFields_Object): AnyAddressFields {
    return {
        address: item.address(),
        ttl: item.ttl()
    };
}

function readAnyValueFields(item: HostAnyValueFields_Object): AnyValueFields {
    return {
        value: item.value()
    };
}

function readAnyMxFields(item: HostAnyMxFields_Object): AnyMxFields {
    return {
        exchange: item.exchange(),
        priority: item.priority()
    };
}

function readAnyNaptrFields(item: HostAnyNaptrFields_Object): AnyNaptrFields {
    return {
        flags: item.flags(),
        service: item.service(),
        regexp: item.regexp(),
        replacement: item.replacement(),
        order: item.order(),
        preference: item.preference()
    };
}

function readAnySoaFields(item: HostAnySoaFields_Object): AnySoaFields {
    return {
        nsname: item.nsname(),
        hostmaster: item.hostmaster(),
        serial: item.serial(),
        refresh: item.refresh(),
        retry: item.retry(),
        expire: item.expire(),
        minttl: item.minttl()
    };
}

function readAnySrvFields(item: HostAnySrvFields_Object): AnySrvFields {
    return {
        name: item.name(),
        port: item.port(),
        priority: item.priority(),
        weight: item.weight()
    };
}

function readAnyTxtFields(item: HostAnyTxtFields_Object): AnyTxtFields {
    return {
        entries: item.entries()
    };
}
