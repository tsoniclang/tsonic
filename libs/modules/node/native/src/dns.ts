import { ResolverState, currentResolver, defaultOrder, setOrder } from "common:network/dns/resolver";
import { lookupTask, lookupAllTask, serviceTask } from "./dns/lookup";
import {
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
} from "./dns/answers";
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
import type { AnyRecord } from "common:network/dns/records";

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
    type AnyRecord,
} from "common:network/dns/records";
export {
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

export class Resolver {
    private readonly state: ResolverState;

    constructor() {
        this.state = new ResolverState(null, null);
    }

    constructor(options: ResolverOptions) {
        this.state = new ResolverState(options.timeout, options.tries);
    }

    setLocalAddress(ipv4: string): void {
        this.state.setLocalAddress(ipv4, null);
    }

    setLocalAddress(ipv4: string, ipv6: string): void {
        this.state.setLocalAddress(ipv4, ipv6);
    }

    setServers(servers: string[]): void {
        this.state.setServers(servers);
    }

    getServers(): string[] {
        return this.state.getServers();
    }

    cancel(): void {
        this.state.cancel();
    }

    resolveCaa(hostname: string): Task<CaaRecord[]> {
        return resolveCaaFor(this.state, hostname);
    }

    resolveNaptr(hostname: string): Task<NaptrRecord[]> {
        return resolveNaptrFor(this.state, hostname);
    }

    resolveTlsa(hostname: string): Task<TlsaRecord[]> {
        return resolveTlsaFor(this.state, hostname);
    }

    resolveSoa(hostname: string): Task<SoaRecord> {
        return resolveSoaFor(this.state, hostname);
    }

    resolveAny(hostname: string): Task<AnyRecord[]> {
        return resolveAnyFor(this.state, hostname);
    }

    resolve4(hostname: string): Task<string[]> {
        return resolve4For(this.state, hostname);
    }

    resolve6(hostname: string): Task<string[]> {
        return resolve6For(this.state, hostname);
    }

    resolveCname(hostname: string): Task<string[]> {
        return resolveCnameFor(this.state, hostname);
    }

    resolveMx(hostname: string): Task<MxRecord[]> {
        return resolveMxFor(this.state, hostname);
    }

    resolveNs(hostname: string): Task<string[]> {
        return resolveNsFor(this.state, hostname);
    }

    resolvePtr(hostname: string): Task<string[]> {
        return resolvePtrFor(this.state, hostname);
    }

    resolveSrv(hostname: string): Task<SrvRecord[]> {
        return resolveSrvFor(this.state, hostname);
    }

    resolveTxt(hostname: string): Task<string[][]> {
        return resolveTxtFor(this.state, hostname);
    }

    reverse(ip: string): Task<string[]> {
        return reverseFor(this.state, ip);
    }
}

export function getDefaultResultOrder(): string {
    return defaultOrder();
}

export function getServers(): string[] {
    return currentResolver().getServers();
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
    setOrder(order);
}

export function setServers(servers: string[]): void {
    currentResolver().setServers(servers);
}
