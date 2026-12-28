import {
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
    TlsaRecord
} from "node:dns";
import { stdout } from "node:process";

function check(ok: boolean, message: string): void {
    if (!ok) throw new Error(message);
}

function checkAnyAddressRecords(): void {
    const a = new AnyARecord("192.0.2.1", 300);
    check(a.type === "A", "AnyARecord.type");
    check(a.address === "192.0.2.1", "AnyARecord.address");
    check(a.ttl === 300, "AnyARecord.ttl");

    const aaaa = new AnyAaaaRecord("2001:db8::1", 301);
    check(aaaa.type === "AAAA", "AnyAaaaRecord.type");
    check(aaaa.address === "2001:db8::1", "AnyAaaaRecord.address");
    check(aaaa.ttl === 301, "AnyAaaaRecord.ttl");
}

function checkAnyValueRecords(): void {
    const cname = new AnyCnameRecord("alias.example.test");
    check(cname.type === "CNAME", "AnyCnameRecord.type");
    check(cname.value === "alias.example.test", "AnyCnameRecord.value");

    const ns = new AnyNsRecord("ns1.example.test");
    check(ns.type === "NS", "AnyNsRecord.type");
    check(ns.value === "ns1.example.test", "AnyNsRecord.value");

    const ptr = new AnyPtrRecord("ptr.example.test");
    check(ptr.type === "PTR", "AnyPtrRecord.type");
    check(ptr.value === "ptr.example.test", "AnyPtrRecord.value");
}

function checkAnyMxAndSrvRecords(): void {
    const mx = new AnyMxRecord("mail.example.test", 10);
    check(mx.type === "MX", "AnyMxRecord.type");
    check(mx.exchange === "mail.example.test", "AnyMxRecord.exchange");
    check(mx.priority === 10, "AnyMxRecord.priority");

    const srv = new AnySrvRecord("srv.example.test", 443, 10, 5);
    check(srv.type === "SRV", "AnySrvRecord.type");
    check(srv.name === "srv.example.test", "AnySrvRecord.name");
    check(srv.port === 443, "AnySrvRecord.port");
    check(srv.priority === 10, "AnySrvRecord.priority");
    check(srv.weight === 5, "AnySrvRecord.weight");
}

function checkAnyNaptrAndCaaRecords(): void {
    const naptr = new AnyNaptrRecord(
        "U",
        "E2U+sip",
        "!^.*$!sip:info@example.test!",
        "example.test",
        100,
        20
    );
    check(naptr.type === "NAPTR", "AnyNaptrRecord.type");
    check(naptr.flags === "U", "AnyNaptrRecord.flags");
    check(naptr.service === "E2U+sip", "AnyNaptrRecord.service");
    check(naptr.regexp === "!^.*$!sip:info@example.test!", "AnyNaptrRecord.regexp");
    check(naptr.replacement === "example.test", "AnyNaptrRecord.replacement");
    check(naptr.order === 100, "AnyNaptrRecord.order");
    check(naptr.preference === 20, "AnyNaptrRecord.preference");

    const caa = new AnyCaaRecord(0, "issue", "ca.example.test");
    check(caa.type === "CAA", "AnyCaaRecord.type");
    check(caa.critical === 0, "AnyCaaRecord.critical");
    check(caa.tag === "issue", "AnyCaaRecord.tag");
    check(caa.value === "ca.example.test", "AnyCaaRecord.value");
}

function checkAnySoaRecord(): void {
    const soa = new AnySoaRecord(
        "ns1.example.test",
        "hostmaster.example.test",
        2024010101,
        3600,
        600,
        86400,
        300
    );
    check(soa.type === "SOA", "AnySoaRecord.type");
    check(soa.nsname === "ns1.example.test", "AnySoaRecord.nsname");
    check(soa.hostmaster === "hostmaster.example.test", "AnySoaRecord.hostmaster");
    check(soa.serial === 2024010101, "AnySoaRecord.serial");
    check(soa.refresh === 3600, "AnySoaRecord.refresh");
    check(soa.retry === 600, "AnySoaRecord.retry");
    check(soa.expire === 86400, "AnySoaRecord.expire");
    check(soa.minttl === 300, "AnySoaRecord.minttl");
}

function checkAnyTxtRecord(): void {
    let entries: string[] = [];
    entries.push("v=spf1");
    entries.push("include:example.test");
    const txt = new AnyTxtRecord(entries);
    check(txt.type === "TXT", "AnyTxtRecord.type");
    check(txt.entries.len() === 2, "AnyTxtRecord.entries.count");
    check(txt.entries[0] === "v=spf1", "AnyTxtRecord.entries[0]");
    check(txt.entries[1] === "include:example.test", "AnyTxtRecord.entries[1]");
}

function checkTlsaRecords(): void {
    let tlsaData: uint8[] = [];
    tlsaData.push(1);
    tlsaData.push(2);
    tlsaData.push(3);
    tlsaData.push(4);
    const tlsa = new TlsaRecord(3, 1, 1, move(tlsaData));
    check(tlsa.certUsage === 3, "TlsaRecord.certUsage");
    check(tlsa.selector === 1, "TlsaRecord.selector");
    check(tlsa.match === 1, "TlsaRecord.match");
    check(tlsa.data.len() === 4, "TlsaRecord.data.count");
    check(tlsa.data[0] === 1, "TlsaRecord.data[0]");

    let anyTlsaData: uint8[] = [];
    anyTlsaData.push(5);
    anyTlsaData.push(6);
    anyTlsaData.push(7);
    anyTlsaData.push(8);
    const anyTlsa = new AnyTlsaRecord(2, 0, 1, move(anyTlsaData));
    check(anyTlsa.type === "TLSA", "AnyTlsaRecord.type");
    check(anyTlsa.certUsage === 2, "AnyTlsaRecord.certUsage");
    check(anyTlsa.selector === 0, "AnyTlsaRecord.selector");
    check(anyTlsa.match === 1, "AnyTlsaRecord.match");
    check(anyTlsa.data.len() === 4, "AnyTlsaRecord.data.count");
    check(anyTlsa.data[0] === 5, "AnyTlsaRecord.data[0]");
}

function checkCaaRecord(): void {
    const caa = new CaaRecord(1, "issuewild", "ca.example.test");
    check(caa.critical === 1, "CaaRecord.critical");
    check(caa.tag === "issuewild", "CaaRecord.tag");
    check(caa.value === "ca.example.test", "CaaRecord.value");
}

function checkMxRecord(): void {
    const mx = new MxRecord(20, "mx.example.test");
    check(mx.priority === 20, "MxRecord.priority");
    check(mx.exchange === "mx.example.test", "MxRecord.exchange");
}

function checkNaptrRecord(): void {
    const naptr = new NaptrRecord(
        "S",
        "SIP+D2U",
        "!^.*$!sip:info@example.test!",
        "example.test",
        200,
        30
    );
    check(naptr.flags === "S", "NaptrRecord.flags");
    check(naptr.service === "SIP+D2U", "NaptrRecord.service");
    check(naptr.regexp === "!^.*$!sip:info@example.test!", "NaptrRecord.regexp");
    check(naptr.replacement === "example.test", "NaptrRecord.replacement");
    check(naptr.order === 200, "NaptrRecord.order");
    check(naptr.preference === 30, "NaptrRecord.preference");
}

function checkSoaRecord(): void {
    const soa = new SoaRecord(
        "ns2.example.test",
        "hostmaster.example.test",
        2024010102,
        7200,
        900,
        172800,
        600
    );
    check(soa.nsname === "ns2.example.test", "SoaRecord.nsname");
    check(soa.hostmaster === "hostmaster.example.test", "SoaRecord.hostmaster");
    check(soa.serial === 2024010102, "SoaRecord.serial");
    check(soa.refresh === 7200, "SoaRecord.refresh");
    check(soa.retry === 900, "SoaRecord.retry");
    check(soa.expire === 172800, "SoaRecord.expire");
    check(soa.minttl === 600, "SoaRecord.minttl");
}

function checkSrvRecord(): void {
    const srv = new SrvRecord("service.example.test", 8443, 15, 10);
    check(srv.name === "service.example.test", "SrvRecord.name");
    check(srv.port === 8443, "SrvRecord.port");
    check(srv.priority === 15, "SrvRecord.priority");
    check(srv.weight === 10, "SrvRecord.weight");
}

function checkLookupAndResolverOptions(): void {
    const address = new LookupAddress("192.0.2.20", 4);
    check(address.address === "192.0.2.20", "LookupAddress.address");
    check(address.family === 4, "LookupAddress.family");

    const service = new LookupServiceResult("example.test", "443");
    check(service.hostname === "example.test", "LookupServiceResult.hostname");
    check(service.service === "443", "LookupServiceResult.service");

    const lookupDefaults = new LookupOptions();
    check(lookupDefaults.verbatim === null, "LookupOptions.verbatim default");
    let lookup = new LookupOptions();
    lookup.verbatim = true;
    check((lookup.verbatim ?? false) === true, "LookupOptions.verbatim");

    const resolver = new ResolverOptions(5000, 3);
    check(resolver.timeout === 5000, "ResolverOptions.timeout");
    check(resolver.tries === 3, "ResolverOptions.tries");
}

export function main(): void {
    checkAnyAddressRecords();
    checkAnyValueRecords();
    checkAnyMxAndSrvRecords();
    checkAnyNaptrAndCaaRecords();
    checkAnySoaRecord();
    checkAnyTxtRecord();
    checkTlsaRecords();
    checkCaaRecord();
    checkMxRecord();
    checkNaptrRecord();
    checkSoaRecord();
    checkSrvRecord();
    checkLookupAndResolverOptions();
    stdout().write("dnsdata ok\n");
}
