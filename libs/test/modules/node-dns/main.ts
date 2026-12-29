import { isEmpty } from "common:text";
import {
    AnyARecord,
    AnyAaaaRecord,
    AnyCaaRecord,
    AnyCnameRecord,
    AnyMxRecord,
    AnyNaptrRecord,
    AnyNsRecord,
    AnyPtrRecord,
    AnyRecord,
    AnySoaRecord,
    AnySrvRecord,
    AnyTlsaRecord,
    AnyTxtRecord,
    CaaRecord,
    LookupAddress,
    LookupOptions,
    LookupServiceResult,
    MxRecord,
    NaptrRecord,
    Resolver,
    ResolverOptions,
    SoaRecord,
    SrvRecord,
    TlsaRecord,
    getDefaultResultOrder,
    getServers,
    lookup,
    lookupAll,
    lookupService,
    resolve4,
    resolve6,
    resolveAny,
    resolveCaa,
    resolveCname,
    resolveMx,
    resolveNaptr,
    resolveNs,
    resolvePtr,
    resolveSoa,
    resolveSrv,
    resolveTlsa,
    resolveTxt,
    reverse,
    setDefaultResultOrder,
    setServers,
} from "node:dns";

export async function main(): Task<void> {
    if (getDefaultResultOrder().isEmpty()) {
        throw new Error("order");
    }
    const addr = await lookup("127.0.0.1");
    if (addr.address !== "127.0.0.1") {
        throw new Error("address");
    }
}

// The checker validates these calls without executing host operations.

function observe<T>(value: T): void {}

function checkAnyARecordFields(subject: AnyARecord): void {
    observe(subject.type);
    observe(subject.address);
    observe(subject.ttl);
}

function checkAnyARecordConstruction(address: string, ttl: uint32): void {
    new AnyARecord(address, ttl);
}

function checkAnyAaaaRecordFields(subject: AnyAaaaRecord): void {
    observe(subject.type);
    observe(subject.address);
    observe(subject.ttl);
}

function checkAnyAaaaRecordConstruction(address: string, ttl: uint32): void {
    new AnyAaaaRecord(address, ttl);
}

function checkAnyCaaRecordFields(subject: AnyCaaRecord): void {
    observe(subject.type);
    observe(subject.critical);
    observe(subject.tag);
    observe(subject.value);
}

function checkAnyCaaRecordConstruction(critical: uint32, tag: string, value: string): void {
    new AnyCaaRecord(critical, tag, value);
}

function checkAnyCnameRecordFields(subject: AnyCnameRecord): void {
    observe(subject.type);
    observe(subject.value);
}

function checkAnyCnameRecordConstruction(value: string): void {
    new AnyCnameRecord(value);
}

function checkAnyMxRecordFields(subject: AnyMxRecord): void {
    observe(subject.type);
    observe(subject.exchange);
    observe(subject.priority);
}

function checkAnyMxRecordConstruction(exchange: string, priority: int32): void {
    new AnyMxRecord(exchange, priority);
}

function checkAnyNaptrRecordFields(subject: AnyNaptrRecord): void {
    observe(subject.type);
    observe(subject.flags);
    observe(subject.service);
    observe(subject.regexp);
    observe(subject.replacement);
    observe(subject.order);
    observe(subject.preference);
}

function checkAnyNaptrRecordConstruction(
    flags: string,
    service: string,
    regexp: string,
    replacement: string,
    order: uint32,
    preference: uint32,
): void {
    new AnyNaptrRecord(flags, service, regexp, replacement, order, preference);
}

function checkAnyNsRecordFields(subject: AnyNsRecord): void {
    observe(subject.type);
    observe(subject.value);
}

function checkAnyNsRecordConstruction(value: string): void {
    new AnyNsRecord(value);
}

function checkAnyPtrRecordFields(subject: AnyPtrRecord): void {
    observe(subject.type);
    observe(subject.value);
}

function checkAnyPtrRecordConstruction(value: string): void {
    new AnyPtrRecord(value);
}
function checkAnyRecord(record: AnyRecord): void {
    observe(record);
}

function checkAnySoaRecordFields(subject: AnySoaRecord): void {
    observe(subject.type);
    observe(subject.nsname);
    observe(subject.hostmaster);
    observe(subject.serial);
    observe(subject.refresh);
    observe(subject.retry);
    observe(subject.expire);
    observe(subject.minttl);
}

function checkAnySoaRecordConstruction(
    nsname: string,
    hostmaster: string,
    serial: uint32,
    refresh: uint32,
    retry: uint32,
    expire: uint32,
    minttl: uint32,
): void {
    new AnySoaRecord(nsname, hostmaster, serial, refresh, retry, expire, minttl);
}

function checkAnySrvRecordFields(subject: AnySrvRecord): void {
    observe(subject.type);
    observe(subject.name);
    observe(subject.port);
    observe(subject.priority);
    observe(subject.weight);
}

function checkAnySrvRecordConstruction(name: string, port: uint32, priority: int32, weight: int32): void {
    new AnySrvRecord(name, port, priority, weight);
}

function checkAnyTlsaRecordFields(subject: AnyTlsaRecord): void {
    observe(subject.type);
    observe(subject.certUsage);
    observe(subject.selector);
    observe(subject.match);
    observe(subject.data);
}

function checkAnyTlsaRecordConstruction(
    certUsage: uint32,
    selector: uint32,
    match: uint32,
    data: owned<uint8[]>,
): void {
    new AnyTlsaRecord(certUsage, selector, match, move(data));
}

function checkAnyTxtRecordFields(subject: AnyTxtRecord): void {
    observe(subject.type);
    observe(subject.entries);
}

function checkAnyTxtRecordConstruction(entries: string[]): void {
    new AnyTxtRecord(entries);
}

function checkCaaRecordFields(subject: CaaRecord): void {
    observe(subject.critical);
    observe(subject.tag);
    observe(subject.value);
}

function checkCaaRecordConstruction(critical: uint32, tag: string, value: string): void {
    new CaaRecord(critical, tag, value);
}

function checkLookupAddressFields(subject: LookupAddress): void {
    observe(subject.address);
    observe(subject.family);
}

function checkLookupAddressConstruction(address: string, family: int32): void {
    new LookupAddress(address, family);
}

function checkLookupOptionsFields(subject: LookupOptions): void {
    observe(subject.family);
    observe(subject.hints);
    observe(subject.order);
    observe(subject.verbatim);
}

function checkLookupOptionsConstruction(): void {
    new LookupOptions();
}

function checkLookupServiceResultFields(subject: LookupServiceResult): void {
    observe(subject.hostname);
    observe(subject.service);
}

function checkLookupServiceResultConstruction(hostname: string, service: string): void {
    new LookupServiceResult(hostname, service);
}

function checkMxRecordFields(subject: MxRecord): void {
    observe(subject.priority);
    observe(subject.exchange);
}

function checkMxRecordConstruction(priority: int32, exchange: string): void {
    new MxRecord(priority, exchange);
}

function checkNaptrRecordFields(subject: NaptrRecord): void {
    observe(subject.flags);
    observe(subject.service);
    observe(subject.regexp);
    observe(subject.replacement);
    observe(subject.order);
    observe(subject.preference);
}

function checkNaptrRecordConstruction(
    flags: string,
    service: string,
    regexp: string,
    replacement: string,
    order: uint32,
    preference: uint32,
): void {
    new NaptrRecord(flags, service, regexp, replacement, order, preference);
}

function checkResolverConstruction(): void {
    new Resolver();
}
function checkResolverSetLocalAddress(subject: Resolver, ipv4: string): void {
    subject.setLocalAddress(ipv4);
}
function checkResolverSetServers(subject: Resolver, servers: string[]): void {
    subject.setServers(servers);
}
function checkResolverGetServers(subject: Resolver): void {
    subject.getServers();
}
function checkResolverCancel(subject: Resolver): void {
    subject.cancel();
}
function checkResolverResolveCaa(subject: Resolver, hostname: string): void {
    subject.resolveCaa(hostname);
}
function checkResolverResolveNaptr(subject: Resolver, hostname: string): void {
    subject.resolveNaptr(hostname);
}
function checkResolverResolveTlsa(subject: Resolver, hostname: string): void {
    subject.resolveTlsa(hostname);
}
function checkResolverResolveSoa(subject: Resolver, hostname: string): void {
    subject.resolveSoa(hostname);
}
function checkResolverResolveAny(subject: Resolver, hostname: string): void {
    subject.resolveAny(hostname);
}
function checkResolverResolve4(subject: Resolver, hostname: string): void {
    subject.resolve4(hostname);
}
function checkResolverResolve6(subject: Resolver, hostname: string): void {
    subject.resolve6(hostname);
}
function checkResolverResolveCname(subject: Resolver, hostname: string): void {
    subject.resolveCname(hostname);
}
function checkResolverResolveMx(subject: Resolver, hostname: string): void {
    subject.resolveMx(hostname);
}
function checkResolverResolveNs(subject: Resolver, hostname: string): void {
    subject.resolveNs(hostname);
}
function checkResolverResolvePtr(subject: Resolver, hostname: string): void {
    subject.resolvePtr(hostname);
}
function checkResolverResolveSrv(subject: Resolver, hostname: string): void {
    subject.resolveSrv(hostname);
}
function checkResolverResolveTxt(subject: Resolver, hostname: string): void {
    subject.resolveTxt(hostname);
}
function checkResolverReverse(subject: Resolver, ip: string): void {
    subject.reverse(ip);
}

function checkResolverOptionsFields(subject: ResolverOptions): void {
    observe(subject.timeout);
    observe(subject.tries);
}

function checkResolverOptionsConstruction(timeout: int32, tries: uint32): void {
    new ResolverOptions(timeout, tries);
}

function checkSoaRecordFields(subject: SoaRecord): void {
    observe(subject.nsname);
    observe(subject.hostmaster);
    observe(subject.serial);
    observe(subject.refresh);
    observe(subject.retry);
    observe(subject.expire);
    observe(subject.minttl);
}

function checkSoaRecordConstruction(
    nsname: string,
    hostmaster: string,
    serial: uint32,
    refresh: uint32,
    retry: uint32,
    expire: uint32,
    minttl: uint32,
): void {
    new SoaRecord(nsname, hostmaster, serial, refresh, retry, expire, minttl);
}

function checkSrvRecordFields(subject: SrvRecord): void {
    observe(subject.name);
    observe(subject.port);
    observe(subject.priority);
    observe(subject.weight);
}

function checkSrvRecordConstruction(name: string, port: uint32, priority: int32, weight: int32): void {
    new SrvRecord(name, port, priority, weight);
}

function checkTlsaRecordFields(subject: TlsaRecord): void {
    observe(subject.certUsage);
    observe(subject.selector);
    observe(subject.match);
    observe(subject.data);
}

function checkTlsaRecordConstruction(certUsage: uint32, selector: uint32, match: uint32, data: owned<uint8[]>): void {
    new TlsaRecord(certUsage, selector, match, move(data));
}

function checkGetDefaultResultOrder(): void {
    getDefaultResultOrder();
}
function checkGetServers(): void {
    getServers();
}
function checkLookup(hostname: string): void {
    lookup(hostname);
}
function checkLookupAll(hostname: string): void {
    lookupAll(hostname);
}
function checkLookupService(address: string, port: uint32): void {
    lookupService(address, port);
}
function checkResolve4(hostname: string): void {
    resolve4(hostname);
}
function checkResolve6(hostname: string): void {
    resolve6(hostname);
}
function checkResolveAny(hostname: string): void {
    resolveAny(hostname);
}
function checkResolveCaa(hostname: string): void {
    resolveCaa(hostname);
}
function checkResolveCname(hostname: string): void {
    resolveCname(hostname);
}
function checkResolveMx(hostname: string): void {
    resolveMx(hostname);
}
function checkResolveNaptr(hostname: string): void {
    resolveNaptr(hostname);
}
function checkResolveNs(hostname: string): void {
    resolveNs(hostname);
}
function checkResolvePtr(hostname: string): void {
    resolvePtr(hostname);
}
function checkResolveSoa(hostname: string): void {
    resolveSoa(hostname);
}
function checkResolveSrv(hostname: string): void {
    resolveSrv(hostname);
}
function checkResolveTlsa(hostname: string): void {
    resolveTlsa(hostname);
}
function checkResolveTxt(hostname: string): void {
    resolveTxt(hostname);
}
function checkReverse(ip: string): void {
    reverse(ip);
}
function checkSetDefaultResultOrder(order: string): void {
    setDefaultResultOrder(order);
}
function checkSetServers(servers: string[]): void {
    setServers(servers);
}
