import { AgentOptions, RequestOptions, ServerOptions } from "node:https";
import { stdout } from "node:process";

function expectTrue(value: boolean | null, label: string): void { if ((value ?? false) !== true) throw new Error(label); }
function expectFalse(value: boolean | null, label: string): void { if ((value ?? true) !== false) throw new Error(label); }
function expectString(value: string | null, expected: string, label: string): void { if ((value ?? "") !== expected) throw new Error(label); }
function expectU32(value: uint32 | null, expected: uint32, label: string): void { if (value === null || value !== expected) throw new Error(label); }
function selectProtocol(servername: string, protocols: string[]): string | null { return null; }

function checkProtocols(protocols: string[] | null, count: uint32): void {
    if (protocols === null || protocols.count !== count || protocols[0] !== "http/1.1") throw new Error("ALPN protocols");
}

function checkAgentDefaults(): void {
    const d = new AgentOptions();
    if (d.keepAlive !== null) throw new Error("AgentOptions.keepAlive default");
    if (d.keepAliveMsecs !== null) throw new Error("AgentOptions.keepAliveMsecs default");
    if (d.maxSockets !== null) throw new Error("AgentOptions.maxSockets default");
    if (d.maxTotalSockets !== null) throw new Error("AgentOptions.maxTotalSockets default");
    if (d.maxFreeSockets !== null) throw new Error("AgentOptions.maxFreeSockets default");
    if (d.timeout !== null) throw new Error("AgentOptions.timeout default");
    if (d.scheduling !== null) throw new Error("AgentOptions.scheduling default");
    if (d.ca !== null) throw new Error("AgentOptions.ca default");
    if (d.cert !== null) throw new Error("AgentOptions.cert default");
    if (d.key !== null) throw new Error("AgentOptions.key default");
    if (d.passphrase !== null) throw new Error("AgentOptions.passphrase default");
    if (d.servername !== null) throw new Error("AgentOptions.servername default");
    if (d.rejectUnauthorized !== null) throw new Error("AgentOptions.rejectUnauthorized default");
    if (d.pfx !== null) throw new Error("AgentOptions.pfx default");
    if (d.ciphers !== null) throw new Error("AgentOptions.ciphers default");
    if (d.sigalgs !== null) throw new Error("AgentOptions.sigalgs default");
    if (d.ecdhCurve !== null) throw new Error("AgentOptions.ecdhCurve default");
}

function checkAgentUpdates(): void {
    const maxU32: uint32 = 4294967295;
    let o = new AgentOptions();
    o.keepAlive = true;
    o.keepAliveMsecs = 1;
    o.maxSockets = 1;
    o.maxTotalSockets = maxU32;
    o.timeout = 0;
    o.scheduling = "fifo";
    o.cert = "local-cert";
    o.rejectUnauthorized = false;
    o.pfx = "local-pfx";
    expectTrue(o.keepAlive, "AgentOptions.keepAlive true");
    expectU32(o.keepAliveMsecs, 1, "AgentOptions.keepAliveMsecs 1");
    expectU32(o.maxSockets, 1, "AgentOptions.maxSockets 1");
    expectU32(o.maxTotalSockets, maxU32, "AgentOptions.maxTotalSockets max");
    expectU32(o.timeout, 0, "AgentOptions.timeout zero");
    expectString(o.scheduling, "fifo", "AgentOptions.scheduling fifo");
    expectString(o.cert, "local-cert", "AgentOptions.cert update");
    expectFalse(o.rejectUnauthorized, "AgentOptions.rejectUnauthorized false");
    if (o.pfx === null) throw new Error("AgentOptions.pfx update");
    o.keepAlive = false;
    o.rejectUnauthorized = true;
    o.maxSockets = maxU32;
    o.maxTotalSockets = 0;
    expectFalse(o.keepAlive, "AgentOptions.keepAlive false");
    expectTrue(o.rejectUnauthorized, "AgentOptions.rejectUnauthorized true");
    expectU32(o.maxSockets, maxU32, "AgentOptions.maxSockets max");
    expectU32(o.maxTotalSockets, 0, "AgentOptions.maxTotalSockets zero");
}

function checkRequestDefaults(): void {
    const d = new RequestOptions("example.test", 443);
    if (d.hostname !== "example.test") throw new Error("RequestOptions.hostname init");
    if (d.port !== 443) throw new Error("RequestOptions.port init");
    if (d.agent !== null) throw new Error("RequestOptions.agent default");
    if (d.path !== null) throw new Error("RequestOptions.path default");
    if (d.method !== null) throw new Error("RequestOptions.method default");
    if (d.headers !== null) throw new Error("RequestOptions.headers default");
    if (d.timeout !== null) throw new Error("RequestOptions.timeout default");
    if (d.setHost !== null) throw new Error("RequestOptions.setHost default");
    if (d.ca !== null) throw new Error("RequestOptions.ca default");
    if (d.cert !== null) throw new Error("RequestOptions.cert default");
    if (d.key !== null) throw new Error("RequestOptions.key default");
    if (d.pfx !== null) throw new Error("RequestOptions.pfx default");
    if (d.passphrase !== null) throw new Error("RequestOptions.passphrase default");
    if (d.ciphers !== null) throw new Error("RequestOptions.ciphers default");
    if (d.sigalgs !== null) throw new Error("RequestOptions.sigalgs default");
    if (d.ecdhCurve !== null) throw new Error("RequestOptions.ecdhCurve default");
    if (d.secureProtocol !== null) throw new Error("RequestOptions.secureProtocol default");
    if (d.servername !== null) throw new Error("RequestOptions.servername default");
    if (d.rejectUnauthorized !== null) throw new Error("RequestOptions.rejectUnauthorized default");
    if (d.minVersion !== null) throw new Error("RequestOptions.minVersion default");
    if (d.maxVersion !== null) throw new Error("RequestOptions.maxVersion default");
    if (d.alpnProtocols !== null) throw new Error("RequestOptions.alpnProtocols default");
}

function checkRequestUpdates(): void {
    const maxU32: uint32 = 4294967295;
    const alpn: string[] = ["http/1.1", "h2"];
    let o = new RequestOptions("example.test", 443);
    o.port = 8443;
    o.path = "/status";
    o.method = "GET";
    o.timeout = 0;
    o.setHost = false;
    o.cert = "local-cert";
    o.rejectUnauthorized = true;
    o.alpnProtocols = move(alpn);
    expectU32(o.port, 8443, "RequestOptions.port update");
    expectString(o.path, "/status", "RequestOptions.path update");
    expectString(o.method, "GET", "RequestOptions.method get");
    expectU32(o.timeout, 0, "RequestOptions.timeout zero");
    expectFalse(o.setHost, "RequestOptions.setHost false");
    expectString(o.cert, "local-cert", "RequestOptions.cert update");
    expectTrue(o.rejectUnauthorized, "RequestOptions.rejectUnauthorized true");
    checkProtocols(o.alpnProtocols, 2);
    o.timeout = maxU32;
    o.setHost = true;
    o.rejectUnauthorized = false;
    o.method = "POST";
    expectU32(o.timeout, maxU32, "RequestOptions.timeout max");
    expectTrue(o.setHost, "RequestOptions.setHost true");
    expectFalse(o.rejectUnauthorized, "RequestOptions.rejectUnauthorized false");
    expectString(o.method, "POST", "RequestOptions.method post");
}

function checkServerDefaults(): void {
    const d = new ServerOptions();
    if (d.key !== null) throw new Error("ServerOptions.key default");
    if (d.cert !== null) throw new Error("ServerOptions.cert default");
    if (d.pfx !== null) throw new Error("ServerOptions.pfx default");
    if (d.ca !== null) throw new Error("ServerOptions.ca default");
    if (d.passphrase !== null) throw new Error("ServerOptions.passphrase default");
    if (d.requestCert !== null) throw new Error("ServerOptions.requestCert default");
    if (d.rejectUnauthorized !== null) throw new Error("ServerOptions.rejectUnauthorized default");
    if (d.minVersion !== null) throw new Error("ServerOptions.minVersion default");
    if (d.maxVersion !== null) throw new Error("ServerOptions.maxVersion default");
    if (d.ciphers !== null) throw new Error("ServerOptions.ciphers default");
    if (d.sigalgs !== null) throw new Error("ServerOptions.sigalgs default");
    if (d.ecdhCurve !== null) throw new Error("ServerOptions.ecdhCurve default");
    if (d.secureProtocol !== null) throw new Error("ServerOptions.secureProtocol default");
    if (d.alpnProtocols !== null) throw new Error("ServerOptions.alpnProtocols default");
    if (d.ticketKeys !== null) throw new Error("ServerOptions.ticketKeys default");
    if (d.sniCallback !== null) throw new Error("ServerOptions.sniCallback default");
    if (d.alpnCallback !== null) throw new Error("ServerOptions.alpnCallback default");
    if (d.keepAliveTimeout !== null) throw new Error("ServerOptions.keepAliveTimeout default");
    if (d.headersTimeout !== null) throw new Error("ServerOptions.headersTimeout default");
    if (d.requestTimeout !== null) throw new Error("ServerOptions.requestTimeout default");
    if (d.maxHeadersCount !== null) throw new Error("ServerOptions.maxHeadersCount default");
    if (d.maxRequestsPerSocket !== null) throw new Error("ServerOptions.maxRequestsPerSocket default");
}

function checkServerUpdates(): void {
    const maxU32: uint32 = 4294967295;
    const alpn: string[] = ["http/1.1"];
    const seeded = new ServerOptions("local-key", "local-cert");
    if ((seeded.key ?? "") !== "local-key") throw new Error("ServerOptions.key ctor");
    if ((seeded.cert ?? "") !== "local-cert") throw new Error("ServerOptions.cert ctor");
    let o = new ServerOptions();
    o.key = "local-key";
    o.cert = "local-cert";
    o.requestCert = true;
    o.rejectUnauthorized = false;
    o.keepAliveTimeout = 0;
    o.maxHeadersCount = maxU32;
    o.alpnProtocols = move(alpn);
    o.alpnCallback = selectProtocol;
    expectString(o.key, "local-key", "ServerOptions.key update");
    expectString(o.cert, "local-cert", "ServerOptions.cert update");
    expectTrue(o.requestCert, "ServerOptions.requestCert true");
    expectFalse(o.rejectUnauthorized, "ServerOptions.rejectUnauthorized false");
    expectU32(o.keepAliveTimeout, 0, "ServerOptions.keepAliveTimeout zero");
    expectU32(o.maxHeadersCount, maxU32, "ServerOptions.maxHeadersCount max");
    if (o.alpnCallback === null) throw new Error("ServerOptions.alpnCallback update");
    checkProtocols(o.alpnProtocols, 1);
    o.requestCert = false;
    o.rejectUnauthorized = true;
    o.keepAliveTimeout = maxU32;
    o.maxHeadersCount = 0;
    expectFalse(o.requestCert, "ServerOptions.requestCert false");
    expectTrue(o.rejectUnauthorized, "ServerOptions.rejectUnauthorized true");
    expectU32(o.keepAliveTimeout, maxU32, "ServerOptions.keepAliveTimeout max");
    expectU32(o.maxHeadersCount, 0, "ServerOptions.maxHeadersCount zero");
}

export function main(): void {
    checkAgentDefaults();
    checkAgentUpdates();
    checkRequestDefaults();
    checkRequestUpdates();
    checkServerDefaults();
    checkServerUpdates();
    stdout().write("httpsopts ok\n");
}
