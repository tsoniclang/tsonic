import { AddressInfo, ConnectOptions, ServerOptions, SocketAddress } from "node:net";
import { stdout } from "node:process";

function testAddressInfo(): void {
    const info = new AddressInfo("192.0.2.10", "ipv4", 8080);
    if (info.address !== "192.0.2.10") throw new Error("AddressInfo.address mismatch");
    if (info.family !== "ipv4") throw new Error("AddressInfo.family mismatch");
    if (info.port !== 8080) throw new Error("AddressInfo.port mismatch");
}

function testConnectOptions(): void {
    const defaults = new ConnectOptions("127.0.0.1", 80);
    if (defaults.host !== "127.0.0.1") throw new Error("ConnectOptions.host default mismatch");
    if (defaults.port !== 80) throw new Error("ConnectOptions.port default mismatch");
    if (defaults.localAddress !== null) throw new Error("ConnectOptions.localAddress default mismatch");
    if (defaults.localPort !== null) throw new Error("ConnectOptions.localPort default mismatch");
    if (defaults.autoSelectFamily !== null) throw new Error("ConnectOptions.autoSelectFamily default mismatch");
    if (defaults.autoSelectFamilyAttemptTimeout !== null) throw new Error("ConnectOptions.autoSelectFamilyAttemptTimeout default mismatch");

    let options = new ConnectOptions("127.0.0.1", 80);
    options.host = "192.0.2.20";
    options.port = 443;
    options.localAddress = "127.0.0.2";
    options.localPort = 12345;
    options.autoSelectFamily = false;
    options.autoSelectFamilyAttemptTimeout = 250;
    if (options.host !== "192.0.2.20") throw new Error("ConnectOptions.host mismatch");
    if (options.port !== 443) throw new Error("ConnectOptions.port mismatch");
    if ((options.localAddress ?? "") !== "127.0.0.2") throw new Error("ConnectOptions.localAddress mismatch");
    if ((options.localPort ?? 0) !== 12345) throw new Error("ConnectOptions.localPort mismatch");
    if ((options.autoSelectFamily ?? true) !== false) throw new Error("ConnectOptions.autoSelectFamily mismatch");
    if ((options.autoSelectFamilyAttemptTimeout ?? 0) !== 250) throw new Error("ConnectOptions.autoSelectFamilyAttemptTimeout mismatch");
}

function testServerOptions(): void {
    const defaults = new ServerOptions();
    if (defaults.allowHalfOpen !== null) throw new Error("ServerOptions.allowHalfOpen default mismatch");
    if (defaults.pauseOnConnect !== null) throw new Error("ServerOptions.pauseOnConnect default mismatch");
    if (defaults.keepAlive !== null) throw new Error("ServerOptions.keepAlive default mismatch");
    if (defaults.keepAliveInitialDelay !== null) throw new Error("ServerOptions.keepAliveInitialDelay default mismatch");

    let options = new ServerOptions();
    options.allowHalfOpen = true;
    options.pauseOnConnect = false;
    options.keepAlive = true;
    options.keepAliveInitialDelay = 15000;
    if ((options.allowHalfOpen ?? false) !== true) throw new Error("ServerOptions.allowHalfOpen mismatch");
    if ((options.pauseOnConnect ?? true) !== false) throw new Error("ServerOptions.pauseOnConnect mismatch");
    if ((options.keepAlive ?? false) !== true) throw new Error("ServerOptions.keepAlive mismatch");
    if ((options.keepAliveInitialDelay ?? 0) !== 15000) throw new Error("ServerOptions.keepAliveInitialDelay mismatch");
}

function testSocketAddress(): void {
    const defaults = new SocketAddress();
    if (defaults.address !== "127.0.0.1") throw new Error("SocketAddress.address default mismatch");
    if (defaults.family !== "ipv4") throw new Error("SocketAddress.family default mismatch");
    if (defaults.port !== 0) throw new Error("SocketAddress.port default mismatch");
    if (defaults.flowlabel !== 0) throw new Error("SocketAddress.flowlabel default mismatch");

    const v4 = new SocketAddress("192.0.2.1", "IPv4", 123, 42);
    if (v4.flowlabel !== 0 || v4.family !== "ipv4" || v4.address !== "192.0.2.1") throw new Error("IPv4 label");
    const address = new SocketAddress("2001:0DB8:0000:0:0:0:0:0001", "IPv6", 123, 42);
    if (address.address !== "2001:db8::1") throw new Error("IPv6 spelling");
    if (address.family !== "ipv6") throw new Error("SocketAddress.family mismatch");
    if (address.port !== 123) throw new Error("SocketAddress.port mismatch");
    if (address.flowlabel !== 42) throw new Error("SocketAddress.flowlabel mismatch");
}

function checkIPv6(input: string, expected: string): void {
    const value = new SocketAddress(input, "ipv6", 65535, 1048575);
    if (value.address !== expected || value.flowlabel !== 1048575) throw new Error(input);
}

function rejectAddress(input: string, family: string): void {
    try { new SocketAddress(input, family, 0, 0); }
    catch (error) {
        if (error.message !== "ERR_INVALID_ADDRESS: Invalid socket address") throw move(error);
        return;
    }
    throw new Error("accepted invalid address");
}

export function main(): void {
    testAddressInfo();
    testConnectOptions();
    testServerOptions();
    testSocketAddress();
    checkIPv6("::", "::");
    checkIPv6("fe80::a%eth0", "fe80::a");
    checkIPv6("::ffff:c000:0202", "::ffff:192.0.2.2");
    checkIPv6("::abcd:1234", "::171.205.18.52");
    checkIPv6("::0.0.1.2", "::102");
    checkIPv6("0:1:0:0:2:0:0:3", "0:1::2:0:0:3");
    checkIPv6("1:2:3:4:5:6:7:0", "1:2:3:4:5:6:7:0");
    checkIPv6("1:2:3:4:5:6:0:0", "1:2:3:4:5:6::");
    rejectAddress("", "ipv4");
    rejectAddress("", "ipv6");
    rejectAddress("::1", "ipv4");
    rejectAddress("127.0.0.1", "ipv6");
    stdout().write("netdata ok\n");
}
