import { Map } from "common:collections";
import { contains, split, toLowercase } from "common:text";
import { IPv6Address, formatIPv6, parseIPv4, parseIPv6 } from "common:network/ip";

function familyName(type: string): string {
    const family = type.toLowercase();
    if (family === "ipv4") {
        return "IPv4";
    }
    if (family === "ipv6") {
        return "IPv6";
    }
    throw new Error(`ERR_INVALID_ARG_VALUE: The property 'options.family' is invalid. Received '${type}'`);
}

function parse(text: string, ipv4: boolean): IPv6Address | null {
    if (!ipv4) {
        if (text.contains("%")) {
            return parseIPv6(text.split("%")[0]);
        }
        return parseIPv6(text);
    }
    const value = parseIPv4(text);
    if (value === null) {
        return null;
    }
    return new IPv6Address(0, 0, 65535, value);
}

function required(text: string, family: string): IPv6Address {
    const address = parse(text, family === "IPv4");
    if (address === null) {
        throw new Error("ERR_INVALID_ADDRESS: Invalid socket address");
    }
    return address;
}

function mapped(value: IPv6Address): boolean {
    return value.w0 === 0 && value.w1 === 0 && value.w2 === 65535;
}

function before(a: IPv6Address, b: IPv6Address): boolean {
    if (a.w0 !== b.w0) {
        return a.w0 < b.w0;
    }
    if (a.w1 !== b.w1) {
        return a.w1 < b.w1;
    }
    if (a.w2 !== b.w2) {
        return a.w2 < b.w2;
    }
    return a.w3 < b.w3;
}

function word(a: uint32, b: uint32, bits: int32): boolean {
    if (bits <= 0) {
        return true;
    }
    if (bits >= 32) {
        return a === b;
    }
    return (a ^ b) >> uint32(32 - bits) === 0;
}

class Subnet {
    readonly network: IPv6Address;
    readonly prefix: int32;
    readonly label: string;

    constructor(network: IPv6Address, prefix: int32, label: string) {
        this.network = network;
        this.prefix = prefix;
        this.label = label;
    }

    contains(a: IPv6Address): boolean {
        return (
            word(a.w0, this.network.w0, this.prefix) &&
            word(a.w1, this.network.w1, this.prefix - 32) &&
            word(a.w2, this.network.w2, this.prefix - 64) &&
            word(a.w3, this.network.w3, this.prefix - 96)
        );
    }
}

class Range {
    readonly first: IPv6Address;
    readonly last: IPv6Address;
    readonly label: string;

    constructor(first: IPv6Address, last: IPv6Address, label: string) {
        this.first = first;
        this.last = last;
        this.label = label;
    }

    contains(a: IPv6Address, ipv4: boolean): boolean {
        if (ipv4 && (!mapped(this.first) || !mapped(this.last))) {
            return false;
        }
        return !before(a, this.first) && !before(this.last, a);
    }
}

export class BlockListHandle {
    private exact: Map<string, string>;
    private subnets: Subnet[];
    private ranges: Range[];

    constructor() {
        this.exact = new Map<string, string>();
        this.subnets = [];
        this.ranges = [];
    }

    addAddress(this: mut<BlockListHandle>, address: string, type: string): void {
        const family = familyName(type);
        const key = formatIPv6(required(address, family));
        const label = family === "IPv4" ? address : key;
        this.exact.set(key, `Address: ${family} ${label}`);
    }

    addSubnet(this: mut<BlockListHandle>, network: string, prefix: int32, type: string): void {
        const family = familyName(type);
        const base = required(network, family);
        const limit: int32 = family === "IPv4" ? 32 : 128;
        if (prefix < 0 || prefix > limit) {
            throw new Error(
                `ERR_OUT_OF_RANGE: The value of "prefix" is out of range. It must be >= 0 && <= ${limit}. Received ${prefix}`,
            );
        }
        const label = family === "IPv4" ? network : formatIPv6(base);
        this.subnets.push(new Subnet(base, prefix + (128 - limit), `Subnet: ${family} ${label}/${prefix}`));
    }

    addRange(this: mut<BlockListHandle>, start: string, end: string, type: string): void {
        const family = familyName(type);
        const first = required(start, family);
        const last = required(end, family);
        const a = family === "IPv4" ? start : formatIPv6(first);
        if (before(last, first)) {
            throw new Error(
                `ERR_INVALID_ARG_VALUE: The argument 'start' must come before end. Received SocketAddress { address: '${a}', port: 0, family: '${family.toLowercase()}', flowlabel: 0 }`,
            );
        }
        const b = family === "IPv4" ? end : formatIPv6(last);
        this.ranges.push(new Range(first, last, `Range: ${family} ${a}-${b}`));
    }

    check(address: string, type: string): boolean {
        const ipv4 = type.toLowercase() === "ipv4";
        const value = parse(address, ipv4);
        if (value === null) {
            return false;
        }
        if (this.exact.len() !== 0 && this.exact.containsKey(formatIPv6(value))) {
            return true;
        }
        for (const subnet of this.subnets) {
            if (subnet.contains(value)) {
                return true;
            }
        }
        for (const range of this.ranges) {
            if (range.contains(value, ipv4)) {
                return true;
            }
        }
        return false;
    }

    rules(): string[] {
        let result: string[] = [];
        for (const entry of this.exact) {
            result.push(entry.value);
        }
        let i = this.subnets.len();
        while (i !== 0) {
            i -= 1;
            result.push(this.subnets[i].label);
        }
        i = this.ranges.len();
        while (i !== 0) {
            i -= 1;
            result.push(this.ranges[i].label);
        }
        return move(result);
    }
}

export function blockRules(handle: BlockListHandle): string[] {
    return handle.rules();
}
