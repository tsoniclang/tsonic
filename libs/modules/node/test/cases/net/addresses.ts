import { startsWith } from "common:text";
import { BlockList, SocketAddress, isIPv4, isIPv6 } from "node:net";
import { stdout } from "node:process";

export function main(): void {
    try { new SocketAddress("::1", "other", 0, 0); throw new Error("unknown family"); }
    catch (error) { if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw move(error); }
    const edge = new SocketAddress("::1", "ipv6", 0, 1048575);
    if (edge.flowlabel !== 1048575) throw new Error("flow limit");
    try { new SocketAddress("::1", "ipv6", 0, 1048576); throw new Error("flow overflow"); }
    catch (error) { if (!error.message.startsWith("ERR_OUT_OF_RANGE:")) throw move(error); }
    let rules = new BlockList();
    rules.addAddress("192.0.2.1");
    rules.addSubnet("198.51.100.0", 24);
    rules.addRange("2001:db8::1", "2001:db8::f", "ipv6");
    if (!rules.check("198.51.100.255") || rules.check("198.51.101.0")) throw new Error("subnet");
    if (!rules.check("2001:db8::2", "ipv6") || rules.check("2001:db8::10", "ipv6")) throw new Error("range");
    const address = new SocketAddress("192.0.2.1", "ipv4", 123, 0);
    if (!rules.check(address) || !isIPv4(address.address)) throw new Error("address");
    let names = rules.rules();
    names.clear();
    if (rules.rules().len() !== 3) throw new Error("alias");
    if (!isIPv6("::ffff:192.0.2.1") || !rules.check("::ffff:192.0.2.1", "ipv6")) throw new Error("mapped");
    let networks = new BlockList();
    networks.addSubnet("::ffff:192.0.2.0", 120, "ipv6");
    if (!networks.check("192.0.2.2") || networks.check("192.0.3.0")) throw new Error("reverse mapping");
    if (networks.check("2001:db8::1", "ipv6")) throw new Error("not a mapped address");
    stdout().write("ok\n");
}
