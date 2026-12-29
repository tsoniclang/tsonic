import {
    type ResolverRef,
    createResolverNative,
    resolverSetLocalAddressNative,
    resolverSetServersNative,
    defaultOrder,
    setOrder,
    getServersNative,
    setServersNative,
    lookupTask,
    lookupAllTask,
    serviceTask,
    resolve4For,
    resolve6For,
    resolveCaaFor,
    resolveCnameFor,
    resolveMxFor,
    resolveNaptrFor,
    resolveNsFor,
    resolvePtrFor,
    resolveSoaFor,
    resolveSrvFor,
    resolveTlsaFor,
    resolveTxtFor,
    resolveAnyFor,
    reverseFor,
} from "./dns/platform";
import {
    CaaRecord,
    LookupAddress,
    LookupOptions,
    LookupServiceResult,
    MxRecord,
    NaptrRecord,
    ResolverOptions,
    SoaRecord,
    SrvRecord,
    TlsaRecord,
} from "./dns/records";
import type { AnyRecord } from "./dns/records";

export {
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
    LookupOptions,
    LookupServiceResult,
    MxRecord,
    NaptrRecord,
    ResolverOptions,
    SoaRecord,
    SrvRecord,
    TlsaRecord,
    type AnyRecord,
} from "./dns/records";

export class Resolver {
    private readonly native: ResolverRef;

    constructor() {
        this.native = createResolverNative(null, null);
    }

    constructor(options: ResolverOptions) {
        this.native = createResolverNative(options.timeout, options.tries);
    }

    setLocalAddress(ipv4: string): void {
        resolverSetLocalAddressNative(this.native, ipv4, null);
    }

    setLocalAddress(ipv4: string, ipv6: string): void {
        resolverSetLocalAddressNative(this.native, ipv4, ipv6);
    }

    setServers(servers: string[]): void {
        resolverSetServersNative(this.native, servers);
    }

    getServers(): string[] {
        return this.native.getServers();
    }

    cancel(): void {
        this.native.cancel();
    }

    resolveCaa(hostname: string): Task<CaaRecord[]> {
        return resolveCaaFor(this.native, hostname);
    }

    resolveNaptr(hostname: string): Task<NaptrRecord[]> {
        return resolveNaptrFor(this.native, hostname);
    }

    resolveTlsa(hostname: string): Task<TlsaRecord[]> {
        return resolveTlsaFor(this.native, hostname);
    }

    resolveSoa(hostname: string): Task<SoaRecord> {
        return resolveSoaFor(this.native, hostname);
    }

    resolveAny(hostname: string): Task<AnyRecord[]> {
        return resolveAnyFor(this.native, hostname);
    }

    resolve4(hostname: string): Task<string[]> {
        return resolve4For(this.native, hostname);
    }

    resolve6(hostname: string): Task<string[]> {
        return resolve6For(this.native, hostname);
    }

    resolveCname(hostname: string): Task<string[]> {
        return resolveCnameFor(this.native, hostname);
    }

    resolveMx(hostname: string): Task<MxRecord[]> {
        return resolveMxFor(this.native, hostname);
    }

    resolveNs(hostname: string): Task<string[]> {
        return resolveNsFor(this.native, hostname);
    }

    resolvePtr(hostname: string): Task<string[]> {
        return resolvePtrFor(this.native, hostname);
    }

    resolveSrv(hostname: string): Task<SrvRecord[]> {
        return resolveSrvFor(this.native, hostname);
    }

    resolveTxt(hostname: string): Task<string[][]> {
        return resolveTxtFor(this.native, hostname);
    }

    reverse(ip: string): Task<string[]> {
        return reverseFor(this.native, ip);
    }
}

export function getDefaultResultOrder(): string {
    return defaultOrder();
}

export function getServers(): string[] {
    return getServersNative();
}

export function lookup(hostname: string): Task<LookupAddress> {
    return lookup(hostname, new LookupOptions());
}

export function lookup(hostname: string, options: LookupOptions): Task<LookupAddress> {
    return lookupTask(hostname, options.family, options.hints, options.verbatim, options.order);
}

export function lookupAll(hostname: string): Task<LookupAddress[]> {
    return lookupAll(hostname, new LookupOptions());
}

export function lookupAll(hostname: string, options: LookupOptions): Task<LookupAddress[]> {
    return lookupAllTask(hostname, options.family, options.hints, options.verbatim, options.order);
}

export function lookupService(address: string, port: uint32): Task<LookupServiceResult> {
    return serviceTask(address, port);
}

export function resolveCaa(hostname: string): Task<CaaRecord[]> {
    return resolveCaaFor(null, hostname);
}

export function resolveNaptr(hostname: string): Task<NaptrRecord[]> {
    return resolveNaptrFor(null, hostname);
}

export function resolveTlsa(hostname: string): Task<TlsaRecord[]> {
    return resolveTlsaFor(null, hostname);
}

export function resolveSoa(hostname: string): Task<SoaRecord> {
    return resolveSoaFor(null, hostname);
}

export function resolveAny(hostname: string): Task<AnyRecord[]> {
    return resolveAnyFor(null, hostname);
}

export function resolve4(hostname: string): Task<string[]> {
    return resolve4For(null, hostname);
}

export function resolve6(hostname: string): Task<string[]> {
    return resolve6For(null, hostname);
}

export function resolveCname(hostname: string): Task<string[]> {
    return resolveCnameFor(null, hostname);
}

export function resolveMx(hostname: string): Task<MxRecord[]> {
    return resolveMxFor(null, hostname);
}

export function resolveNs(hostname: string): Task<string[]> {
    return resolveNsFor(null, hostname);
}

export function resolvePtr(hostname: string): Task<string[]> {
    return resolvePtrFor(null, hostname);
}

export function resolveSrv(hostname: string): Task<SrvRecord[]> {
    return resolveSrvFor(null, hostname);
}

export function resolveTxt(hostname: string): Task<string[][]> {
    return resolveTxtFor(null, hostname);
}

export function reverse(ip: string): Task<string[]> {
    return reverseFor(null, ip);
}

export function setDefaultResultOrder(order: string): void {
    if (order === "ipv4first") {
        setOrder("ipv4first");
        return;
    }
    if (order === "ipv6first") {
        setOrder("ipv6first");
        return;
    }
    if (order === "verbatim") {
        setOrder("verbatim");
        return;
    }
    throw new Error("ERR_INVALID_ARG_VALUE: The order must be verbatim, ipv4first or ipv6first");
}

export function setServers(servers: string[]): void {
    setServersNative(servers);
}
