import dns from "dns/promises";

export class NodeAnyRecord {}

export function setOrder(order) {
    dns.setDefaultResultOrder(order);
}

// Node DNS errors put the code after query text; the library contract puts it first.
function coded(error) {
    return new Error(error.code + ": " + error.message);
}

function sync(work) {
    try {
        return work();
    } catch (error) {
        throw coded(error);
    }
}

async function task(work) {
    try {
        return await work();
    } catch (error) {
        throw coded(error);
    }
}

function lookupOptions(family, hints, verbatim, order, all) {
    return {
        all, family, hints: hints ?? undefined, verbatim: verbatim ?? undefined, order: order ?? undefined,
    };
}

export function lookupOneNative(hostname, family, hints, verbatim, order) {
    return task(() => dns.lookup(hostname, lookupOptions(family, hints, verbatim, order, false)));
}

export function lookupAllNative(hostname, family, hints, verbatim, order) {
    return task(() => dns.lookup(hostname, lookupOptions(family, hints, verbatim, order, true)));
}

export function lookupServiceNative(address, port) {
    return task(() => dns.lookupService(address, port));
}

export function resolve4Native(resolver, hostname) {
    return task(() => (resolver ?? dns).resolve4(hostname));
}

export function resolve6Native(resolver, hostname) {
    return task(() => (resolver ?? dns).resolve6(hostname));
}

export function resolveCnameNative(resolver, hostname) {
    return task(() => (resolver ?? dns).resolveCname(hostname));
}

export function resolveCaaNative(resolver, hostname) {
    return task(async () => (await (resolver ?? dns).resolveCaa(hostname)).map(caaFields));
}

export function resolveMxNative(resolver, hostname) {
    return task(() => (resolver ?? dns).resolveMx(hostname));
}

export function resolveNaptrNative(resolver, hostname) {
    return task(() => (resolver ?? dns).resolveNaptr(hostname));
}

export function resolveNsNative(resolver, hostname) {
    return task(() => (resolver ?? dns).resolveNs(hostname));
}

export function resolvePtrNative(resolver, hostname) {
    return task(() => (resolver ?? dns).resolvePtr(hostname));
}

export function resolveSoaNative(resolver, hostname) {
    return task(() => (resolver ?? dns).resolveSoa(hostname));
}

export function resolveSrvNative(resolver, hostname) {
    return task(() => (resolver ?? dns).resolveSrv(hostname));
}

export function resolveTlsaNative(resolver, hostname) {
    return task(() => (resolver ?? dns).resolveTlsa(hostname).then(tlsaFieldsList));
}

export function resolveTxtNative(resolver, hostname) {
    return task(() => (resolver ?? dns).resolveTxt(hostname));
}

export function resolveAnyNative(resolver, hostname) {
    return task(() => (resolver ?? dns).resolveAny(hostname).then(anyRecords));
}

export function reverseNative(resolver, ip) {
    return task(() => (resolver ?? dns).reverse(ip));
}

// Node replaces the bound methods of this object when the default servers change.
export function getServersNative() {
    return dns.getServers();
}

export function setServersNative(servers) {
    return sync(() => dns.setServers(servers));
}

export function createResolverNative(timeout, tries) {
    return sync(() => timeout === null ? new dns.Resolver() : new dns.Resolver({ timeout, tries }));
}

export function resolverSetLocalAddressNative(resolver, ipv4, ipv6) {
    return sync(() => {
        if (ipv6 === null) {
            resolver.setLocalAddress(ipv4);
        } else {
            resolver.setLocalAddress(ipv4, ipv6);
        }
    });
}

export function resolverSetServersNative(resolver, servers) {
    return sync(() => resolver.setServers(servers));
}

function anyRecords(records) {
    return records.filter(record => record !== undefined);
}

export function anyRecordType(record) {
    if (record.type === undefined && record.certUsage !== undefined) return "TLSA";
    return record.type;
}

function readAddressRecord(record) {
    return { address: record.address, ttl: record.ttl };
}
export const readAnyARecord = readAddressRecord;
export const readAnyAaaaRecord = readAddressRecord;

export function readAnyMxRecord(record) {
    return { exchange: record.exchange, priority: record.priority };
}

export function readAnyNaptrRecord(record) {
    return {
        flags: record.flags,
        service: record.service,
        regexp: record.regexp,
        replacement: record.replacement,
        order: record.order,
        preference: record.preference
    };
}

function readValueRecord(record) {
    return { value: record.value };
}
export const readAnyCnameRecord = readValueRecord;
export const readAnyNsRecord = readValueRecord;
export const readAnyPtrRecord = readValueRecord;

export function readAnySoaRecord(record) {
    return {
        nsname: record.nsname,
        hostmaster: record.hostmaster,
        serial: record.serial,
        refresh: record.refresh,
        retry: record.retry,
        expire: record.expire,
        minttl: record.minttl
    };
}

export function readAnySrvRecord(record) {
    return {
        name: record.name,
        port: record.port,
        priority: record.priority,
        weight: record.weight
    };
}

export function readAnyTxtRecord(record) {
    return { entries: record.entries.slice() };
}

function caaFields(record) {
    // Node returns the value under the CAA property tag, including extension tags.
    const tag = Object.keys(record).find(key => key !== "critical" && key !== "type");
    return { critical: record.critical, tag, value: record[tag] };
}
export const readAnyCaaRecord = caaFields;

function tlsaFields(record) {
    return {
        certUsage: record.certUsage,
        selector: record.selector,
        match: record.match,
        data: new Uint8Array(record.data)
    };
}

function tlsaFieldsList(records) {
    return records.map(tlsaFields);
}

export const readAnyTlsaRecord = tlsaFields;
