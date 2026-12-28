import { startsWith } from "common:text";
import { BlockList, SocketAddress, isIP } from "node:net";
import { stdout } from "node:process";

function checkSubnet(network: string, prefix: int32, ok: string, bad: string): void {
    let list = new BlockList();
    list.addSubnet(network, prefix, "ipv6");
    if (!list.check(ok, "ipv6")) throw new Error("subnet ok: " + network);
    if (list.check(bad, "ipv6")) throw new Error("subnet bad: " + network);
}

function checkRange(start: string, end: string, yes: string, no: string): void {
    let list = new BlockList();
    list.addRange(start, end, "ipv6");
    if (!list.check(yes, "ipv6")) throw new Error("range yes: " + start);
    if (list.check(no, "ipv6")) throw new Error("range no: " + start);
}

function checkIsIP(input: string, expected: int32): void {
    const actual = isIP(input);
    if (actual !== expected) throw new Error("isIP: " + input);
}

function refused(run: () => void, code: string): void {
    try { run(); }
    catch (error) {
        if (!error.message.startsWith(code + ":")) throw move(error);
        return;
    }
    throw new Error("accepted " + code);
}

function checkFamilies(): void {
    let rules = new BlockList();
    rules.addAddress("2001:0DB8:0000::1", "IPV6");
    rules.addSubnet("fe80::1%en0", 64, "IPv6");
    rules.addRange("2001:0DB8::1", "2001:0DB8::2", "IPv6");
    const text = rules.rules();
    if (text.len() !== 3 || text[0] !== "Address: IPv6 2001:db8::1"
        || text[1] !== "Subnet: IPv6 fe80::1/64"
        || text[2] !== "Range: IPv6 2001:db8::1-2001:db8::2") throw new Error("rule text");
    const ip = new SocketAddress("2001:db8::1", "IPv6", 0, 0);
    if (!rules.check(ip) || !rules.check(ip, "ipv4")) throw new Error("typed address family");
    if (!rules.check("2001:db8::1", "unknown") || rules.check("bad")) throw new Error("invalid lookup");
    refused(() => { let b = new BlockList(); b.addAddress("::1", "bad"); }, "ERR_INVALID_ARG_VALUE");
    refused(() => { let b = new BlockList(); b.addAddress("::1", "ipv4"); }, "ERR_INVALID_ADDRESS");
    refused(() => { let b = new BlockList(); b.addSubnet("bad", 33); }, "ERR_INVALID_ADDRESS");
    refused(() => { let b = new BlockList(); b.addSubnet("10.0.0.0", 33); }, "ERR_OUT_OF_RANGE");
    refused(() => { let b = new BlockList(); b.addSubnet("::", 129, "ipv6"); }, "ERR_OUT_OF_RANGE");
    refused(() => { let b = new BlockList(); b.addRange("10.1.1.2", "10.1.1.1"); }, "ERR_INVALID_ARG_VALUE");
}

function checkOrder(): void {
    let list = new BlockList();
    list.addRange("192.0.2.1", "192.0.2.6");
    list.addSubnet("10.0.0.0", 8);
    list.addAddress("::ffff:1.2.3.4", "ipv6");
    list.addRange("2001:db8::1", "2001:db8::f", "ipv6");
    list.addAddress("127.0.0.1");
    list.addSubnet("fe80::", 64, "ipv6");
    list.addAddress("127.0.0.1");
    const text = list.rules();
    if (list.check("127.0.0.1", "unknown") || !list.check("::ffff:127.0.0.1", "unknown")) throw new Error("lookup family");
    if (text.len() !== 6) throw new Error("duplicate address");
    const a = "Address: IPv4 127.0.0.1";
    const b = "Address: IPv6 ::ffff:1.2.3.4";
    if (!((text[0] === a && text[1] === b) || (text[0] === b && text[1] === a))) {
        throw new Error("exact address set");
    }
    if (text[2] !== "Subnet: IPv6 fe80::/64" || text[3] !== "Subnet: IPv4 10.0.0.0/8"
        || text[4] !== "Range: IPv6 2001:db8::1-2001:db8::f"
        || text[5] !== "Range: IPv4 192.0.2.1-192.0.2.6") throw new Error("group order");
}

function checkMapped(): void {
    let exact = new BlockList();
    exact.addAddress("1.2.3.4");
    exact.addAddress("::ffff:1.2.3.4", "ipv6");
    const rules = exact.rules();
    if (rules.len() !== 1 || rules[0] !== "Address: IPv6 ::ffff:1.2.3.4") throw new Error("mapped duplicate");
    let all = new BlockList();
    all.addSubnet("::", 0, "ipv6");
    if (!all.check("1.2.3.4")) throw new Error("lookup under ::/0");
    let range = new BlockList();
    range.addRange("::", "::ffff:255.255.255.255", "ipv6");
    if (range.check("1.2.3.4") || !range.check("::ffff:1.2.3.4", "ipv6")) throw new Error("mixed range");
    range.addRange("::ffff:0.0.0.0", "::ffff:255.255.255.255", "ipv6");
    if (!range.check("1.2.3.4")) throw new Error("mapped range");
}

export function main(): void {
    checkMapped();
    checkOrder();
    checkFamilies();
    let all = new BlockList();
    all.addSubnet("0.0.0.0", 0);
    if (!all.check("192.0.2.4")) throw new Error("zero prefix");
    checkSubnet("2001:db8::", 32, "2001:db8::1", "2001:db9::");
    checkSubnet("2001:db8:1234::", 96, "2001:db8:1234::1", "2001:db8:1235::");
    checkIsIP("1..1.1", 0);
    checkIsIP("192.0.2.1::1", 0);
    checkIsIP("::1:2:3:4:5:6:7:8", 0);
    checkIsIP("::1:192.0.2.1:3", 0);
    checkSubnet("2001:db8:abcd::", 48, "2001:db8:abcd:ffff::1", "2001:db8:abce::1");
    checkSubnet("2001:db8:abcd:ffff:1234::", 80, "2001:db8:abcd:ffff:1234:ffff::1", "2001:db8:abcd:ffff:1235::1");
    checkSubnet("2001:db8:abcd:ffff:1234:abcd::", 112, "2001:db8:abcd:ffff:1234:abcd:0:1", "2001:db8:abcd:ffff:1234:abce:0:1");

    checkRange("2001:db8:2::", "2001:db8:4::", "2001:db8:3::", "2001:db8:5::");
    checkRange("2001:db8:2:0:2::", "2001:db8:2:0:4::", "2001:db8:2:0:3::", "2001:db8:2:0:5::");

    checkIsIP("2001:db8::1::2", 0);
    checkIsIP("ab:c:d:e:f:3:2:1:0", 0);
    checkIsIP("1:2:3:4:5:6:7:", 0);
    checkIsIP("::ffff:127.0.0.01", 0);
    checkIsIP("12345::", 0);
    checkIsIP("::fffe:0:192.0.2.3", 6);
    checkIsIP("abcd:1234:0:0:0:0:0:0", 6);
    checkIsIP("fe80::1%0", 6);
    checkIsIP("ff00::1%en0", 6);
    checkIsIP(":::", 0);

    stdout().write("prefixes ok\n");
}
