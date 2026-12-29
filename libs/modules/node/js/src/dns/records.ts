export class CaaRecord {
    readonly critical: uint32;
    readonly tag: string;
    readonly value: string;

    constructor(critical: uint32, tag: string, value: string) {
        this.critical = critical;
        this.tag = tag;
        this.value = value;
    }
}

export class NaptrRecord {
    readonly flags: string;
    readonly service: string;
    readonly regexp: string;
    readonly replacement: string;
    readonly order: uint32;
    readonly preference: uint32;

    constructor(
        flags: string,
        service: string,
        regexp: string,
        replacement: string,
        order: uint32,
        preference: uint32,
    ) {
        this.flags = flags;
        this.service = service;
        this.regexp = regexp;
        this.replacement = replacement;
        this.order = order;
        this.preference = preference;
    }
}

export class SoaRecord {
    readonly nsname: string;
    readonly hostmaster: string;
    readonly serial: uint32;
    readonly refresh: uint32;
    readonly retry: uint32;
    readonly expire: uint32;
    readonly minttl: uint32;

    constructor(
        nsname: string,
        hostmaster: string,
        serial: uint32,
        refresh: uint32,
        retry: uint32,
        expire: uint32,
        minttl: uint32,
    ) {
        this.nsname = nsname;
        this.hostmaster = hostmaster;
        this.serial = serial;
        this.refresh = refresh;
        this.retry = retry;
        this.expire = expire;
        this.minttl = minttl;
    }
}

export class LookupServiceResult {
    readonly hostname: string;
    readonly service: string;

    constructor(hostname: string, service: string) {
        this.hostname = hostname;
        this.service = service;
    }
}

export class ResolverOptions {
    readonly timeout: int32;
    readonly tries: uint32;

    constructor(timeout: int32, tries: uint32) {
        this.timeout = timeout;
        this.tries = tries;
    }
}

export class LookupAddress {
    readonly address: string;
    readonly family: int32;

    constructor(address: string, family: int32) {
        this.address = address;
        this.family = family;
    }
}

export class LookupOptions {
    family: int32 | null;
    hints: uint32 | null;
    order: string | null;
    verbatim: boolean | null;

    constructor() {
        this.family = null;
        this.hints = null;
        this.order = null;
        this.verbatim = null;
    }
}

export class MxRecord {
    readonly priority: int32;
    readonly exchange: string;

    constructor(priority: int32, exchange: string) {
        this.priority = priority;
        this.exchange = exchange;
    }
}

export class SrvRecord {
    readonly name: string;
    readonly port: uint32;
    readonly priority: int32;
    readonly weight: int32;

    constructor(name: string, port: uint32, priority: int32, weight: int32) {
        this.name = name;
        this.port = port;
        this.priority = priority;
        this.weight = weight;
    }
}

export class AnyARecord {
    readonly type: string;
    readonly address: string;
    readonly ttl: uint32;

    constructor(address: string, ttl: uint32) {
        this.type = "A";
        this.address = address;
        this.ttl = ttl;
    }
}

export class AnyAaaaRecord {
    readonly type: string;
    readonly address: string;
    readonly ttl: uint32;

    constructor(address: string, ttl: uint32) {
        this.type = "AAAA";
        this.address = address;
        this.ttl = ttl;
    }
}

export class AnyCnameRecord {
    readonly type: string;
    readonly value: string;

    constructor(value: string) {
        this.type = "CNAME";
        this.value = value;
    }
}

export class AnyMxRecord {
    readonly type: string;
    readonly exchange: string;
    readonly priority: int32;

    constructor(exchange: string, priority: int32) {
        this.type = "MX";
        this.exchange = exchange;
        this.priority = priority;
    }
}

export class AnyNaptrRecord {
    readonly type: string;
    readonly flags: string;
    readonly service: string;
    readonly regexp: string;
    readonly replacement: string;
    readonly order: uint32;
    readonly preference: uint32;

    constructor(
        flags: string,
        service: string,
        regexp: string,
        replacement: string,
        order: uint32,
        preference: uint32,
    ) {
        this.type = "NAPTR";
        this.flags = flags;
        this.service = service;
        this.regexp = regexp;
        this.replacement = replacement;
        this.order = order;
        this.preference = preference;
    }
}

export class AnyNsRecord {
    readonly type: string;
    readonly value: string;

    constructor(value: string) {
        this.type = "NS";
        this.value = value;
    }
}

export class AnyPtrRecord {
    readonly type: string;
    readonly value: string;

    constructor(value: string) {
        this.type = "PTR";
        this.value = value;
    }
}

export class AnySoaRecord {
    readonly type: string;
    readonly nsname: string;
    readonly hostmaster: string;
    readonly serial: uint32;
    readonly refresh: uint32;
    readonly retry: uint32;
    readonly expire: uint32;
    readonly minttl: uint32;

    constructor(
        nsname: string,
        hostmaster: string,
        serial: uint32,
        refresh: uint32,
        retry: uint32,
        expire: uint32,
        minttl: uint32,
    ) {
        this.type = "SOA";
        this.nsname = nsname;
        this.hostmaster = hostmaster;
        this.serial = serial;
        this.refresh = refresh;
        this.retry = retry;
        this.expire = expire;
        this.minttl = minttl;
    }
}

export class AnySrvRecord {
    readonly type: string;
    readonly name: string;
    readonly port: uint32;
    readonly priority: int32;
    readonly weight: int32;

    constructor(name: string, port: uint32, priority: int32, weight: int32) {
        this.type = "SRV";
        this.name = name;
        this.port = port;
        this.priority = priority;
        this.weight = weight;
    }
}

export class AnyTxtRecord {
    readonly type: string;
    readonly entries: string[];

    constructor(entries: string[]) {
        this.type = "TXT";
        let items: string[] = [];
        for (const item of entries) {
            items.push(item);
        }
        this.entries = move(items);
    }
}

export class AnyCaaRecord {
    readonly type: string;
    readonly critical: uint32;
    readonly tag: string;
    readonly value: string;

    constructor(critical: uint32, tag: string, value: string) {
        this.type = "CAA";
        this.critical = critical;
        this.tag = tag;
        this.value = value;
    }
}

export class TlsaRecord {
    readonly certUsage: uint32;
    readonly selector: uint32;
    readonly match: uint32;
    readonly data: uint8[];

    constructor(certUsage: uint32, selector: uint32, match: uint32, data: owned<uint8[]>) {
        this.certUsage = certUsage;
        this.selector = selector;
        this.match = match;
        this.data = move(data);
    }
}

export class AnyTlsaRecord {
    readonly type: string;
    readonly certUsage: uint32;
    readonly selector: uint32;
    readonly match: uint32;
    readonly data: uint8[];

    constructor(certUsage: uint32, selector: uint32, match: uint32, data: owned<uint8[]>) {
        this.type = "TLSA";
        this.certUsage = certUsage;
        this.selector = selector;
        this.match = match;
        this.data = move(data);
    }
}

export type AnyRecord =
    | AnyTlsaRecord
    | AnyARecord
    | AnyAaaaRecord
    | AnyCaaRecord
    | AnyCnameRecord
    | AnyMxRecord
    | AnyNaptrRecord
    | AnyNsRecord
    | AnyPtrRecord
    | AnySoaRecord
    | AnySrvRecord
    | AnyTxtRecord;
