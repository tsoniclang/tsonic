import { Set } from "common:collections";
import { isEmpty, startsWith } from "common:text";
import {
    AnyAaaaRecord, AnyARecord, AnyCaaRecord, AnyCnameRecord, AnyMxRecord, AnyNaptrRecord,
    AnyNsRecord, AnyPtrRecord, AnySoaRecord, AnySrvRecord, AnyTlsaRecord, AnyTxtRecord,
    LookupOptions, ResolverOptions, lookup, lookupService, resolveAny, resolveCaa, resolveSoa,
    resolve4, resolve6, resolveCname, resolveMx, resolveNs, resolvePtr, resolveSrv, reverse,
    setDefaultResultOrder, setServers,
    type AnyRecord
} from "node:dns";
import { Resolver, getDefaultResultOrder, getServers, lookupAll, resolveNaptr, resolveTlsa, resolveTxt } from "node:dns";
import { stdout } from "node:process";

function check(ok: boolean, name: string): void {
    if (!ok) throw new Error(name);
}

function mixed(records: AnyRecord[]): void {
    let kinds = new Set<string>();
    for (const item of records) {
        if (is<AnyARecord>(item)) {
            check(item.address === "192.0.2.1" && item.ttl === 60, "A");
        } else if (is<AnyAaaaRecord>(item)) {
            check(item.address === "::1" && item.ttl === 60, "AAAA");
        } else if (is<AnyCaaRecord>(item)) {
            check(item.critical === 128 && item.tag === "issue" && item.value === "ca.test", "CAA");
        } else if (is<AnyMxRecord>(item)) {
            check(item.priority === 10 && item.exchange === "mail.test", "MX");
        } else if (is<AnyNaptrRecord>(item)) {
            check(item.flags === "s" && item.service === "SIP+D2U" && item.regexp === "", "NAPTR text");
            check(item.order === 20 && item.preference === 5 && item.replacement === "sip.test", "NAPTR");
        } else if (is<AnyNsRecord>(item)) {
            check(item.value === "ns.test", "NS");
        } else if (is<AnyPtrRecord>(item)) {
            check(item.value === "ptr.test", "PTR");
        } else if (is<AnySoaRecord>(item)) {
            check(item.nsname === "ns.test" && item.hostmaster === "admin.test", "SOA names");
            check(item.serial === 1 && item.refresh === 2 && item.retry === 3 && item.expire === 4 && item.minttl === 5, "SOA");
        } else if (is<AnySrvRecord>(item)) {
            check(item.name === "server.test" && item.port === 8080 && item.priority === 3 && item.weight === 7, "SRV");
        } else if (is<AnyTlsaRecord>(item)) {
            check(item.certUsage === 3 && item.selector === 1 && item.match === 0, "TLSA");
            check(item.data.len() === 3 && item.data[0] === 1 && item.data[1] === 2 && item.data[2] === 255, "TLSA data");
        } else if (is<AnyTxtRecord>(item)) {
            check(item.entries.len() === 2 && item.entries[0] === "one" && item.entries[1] === "two", "TXT");
        } else throw new Error("unexpected record");
        kinds.insert(item.type);
    }
    check(records.len() === 11 && kinds.len() === 11, "mixed reply");
}

async function domainQueries(): Task<void> {
    const ip = await lookup("127.0.0.1");
    check(ip.address === "127.0.0.1" && ip.family === 4, "literal");
    const v4 = await resolve4("record.test");
    check(v4.len() === 1 && v4[0] === "192.0.2.1", "v4");
    const v6 = await resolve6("record.test");
    check(v6.len() === 1 && v6[0] === "::1", "v6");
    const cname = await resolveCname("alias.test");
    check(cname.len() === 1 && cname[0] === "target.test", "CNAME");
    const mx = await resolveMx("record.test");
    check(mx[0].exchange === "mail.test" && mx[0].priority === 10, "MX query");
    const ns = await resolveNs("record.test");
    check(ns[0] === "ns.test", "NS query");
    const ptr = await resolvePtr("record.test");
    check(ptr[0] === "ptr.test", "PTR query");
    const srv = await resolveSrv("record.test");
    check(srv[0].name === "server.test" && srv[0].port === 8080, "SRV query");
    const names = await reverse("192.0.2.1");
    check(names[0] === "ptr.test", "reverse");
}

async function resolverQueries(resolver: owned<Resolver>): Task<Resolver> {
    resolver.setLocalAddress("127.0.0.1", "::1");
    const v6 = await resolver.resolve6("record.test");
    check(v6[0] === "::1", "resolver v6");
    const caa = await resolver.resolveCaa("record.test");
    check(caa[0].value === "ca.test", "resolver CAA");
    const alias = await resolver.resolveCname("alias.test");
    check(alias[0] === "target.test", "resolver alias");
    const mx = await resolver.resolveMx("record.test");
    check(mx[0].exchange === "mail.test", "resolver MX");
    const naptr = await resolver.resolveNaptr("record.test");
    check(naptr[0].replacement === "sip.test", "resolver NAPTR");
    const ns = await resolver.resolveNs("record.test");
    check(ns[0] === "ns.test", "resolver NS");
    const ptr = await resolver.resolvePtr("record.test");
    check(ptr[0] === "ptr.test", "resolver PTR");
    const soa = await resolver.resolveSoa("record.test");
    check(soa.nsname === "ns.test" && soa.serial === 1, "resolver SOA");
    const srv = await resolver.resolveSrv("record.test");
    check(srv[0].name === "server.test" && srv[0].weight === 7, "resolver SRV");
    const tlsa = await resolver.resolveTlsa("record.test");
    check(tlsa[0].data[1] === 2, "resolver TLSA");
    const pair = await resolver.resolveTlsa("pair.test");
    check(pair.len() === 2 && pair[0].data[0] === 42 && pair[1].data[0] === 77, "TLSA order");
    const txt = await resolver.resolveTxt("record.test");
    check(txt[0][0] === "one", "resolver TXT");
    return move(resolver);
}

async function resolverErrors(resolver: owned<Resolver>): Task<void> {
    let rejected = 0;
    try { setDefaultResultOrder("unknown"); }
    catch (error) { if (error.message.startsWith("ERR_INVALID_ARG_VALUE:")) rejected += 1; }
    try { new Resolver(new ResolverOptions(-2, 1)); }
    catch (error) { if (error.message.startsWith("ERR_OUT_OF_RANGE:")) rejected += 1; }
    try { new Resolver(new ResolverOptions(1000, 0)); }
    catch (error) { if (error.message.startsWith("ERR_OUT_OF_RANGE:")) rejected += 1; }
    try { resolver.setLocalAddress("bad"); }
    catch (error) { if (error.message.startsWith("ERR_INVALID_ARG_VALUE:")) rejected += 1; }
    try { await resolver.reverse("bad"); }
    catch (error) { if (error.message.startsWith("EINVAL:")) rejected += 1; }
    try { await resolver.resolve4("missing.test"); }
    catch (error) { if (error.message.startsWith("ENOTFOUND:")) rejected += 1; }
    const pending = resolver.resolve4("pending.test");
    resolver.cancel();
    try { await move(pending); }
    catch (error) { if (error.message.startsWith("ECANCELLED:")) rejected += 1; }
    mixed(await resolver.resolveAny("record.test"));
    try { resolver.setServers(["bad"]); }
    catch (error) { if (error.message.startsWith("ERR_INVALID_IP_ADDRESS:")) rejected += 1; }
    let options = new LookupOptions();
    options.family = 3;
    const invalid = lookup("127.0.0.1", options);
    try { await move(invalid); }
    catch (error) { if (error.message.startsWith("ERR_INVALID_ARG_VALUE:")) rejected += 1; }
    options.family = null;
    options.order = "unknown";
    const invalidAll = lookupAll("127.0.0.1", options);
    try { await move(invalidAll); }
    catch (error) { if (error.message.startsWith("ERR_INVALID_ARG_VALUE:")) rejected += 1; }
    options.order = null;
    options.hints = 0x80000000;
    try { await lookup("127.0.0.1", options); }
    catch (error) { if (error.message.startsWith("ERR_INVALID_ARG_VALUE:")) rejected += 1; }
    check(rejected === 11, "resolver errors");
}

export async function main(): Task<void> {
    const server = "127.0.0.1:0";
    setServers([server]);
    await domainQueries();
    check(getServers()[0] === server, "shared servers");
    const caa = await resolveCaa("record.test");
    check(caa.len() === 1 && caa[0].tag === "issue" && caa[0].critical === 128 && caa[0].value === "ca.test", "CAA query");
    const custom = await resolveCaa("custom.test");
    check(custom[0].tag === "validation" && custom[0].value === "example", "custom CAA tag");
    const naptr = await resolveNaptr("record.test");
    check(naptr[0].service === "SIP+D2U" && naptr[0].replacement === "sip.test", "NAPTR query");
    const soa = await resolveSoa("record.test");
    check(soa.serial === 1 && soa.minttl === 5, "SOA query");
    const txt = await resolveTxt("record.test");
    check(txt.len() === 1 && txt[0].len() === 2 && txt[0][1] === "two", "TXT grouping");
    const tlsa = await resolveTlsa("record.test");
    check(tlsa[0].data[2] === 255, "TLSA query");
    const alias = await resolveAny("alias.test");
    const first: borrow<AnyRecord> = alias[0];
    check(is<AnyCnameRecord>(first) && first.value === "target.test" && first.type === "CNAME", "alias");
    mixed(await resolveAny("record.test"));

    const configured = new Resolver(new ResolverOptions(1000, 1));
    configured.setServers([server]);
    check(configured.getServers()[0] === server, "resolver servers");
    configured.setLocalAddress("127.0.0.1");
    const resolver = await resolverQueries(move(configured));
    for (const order of ["verbatim", "ipv4first", "ipv6first"]) {
        setDefaultResultOrder(order);
        check(getDefaultResultOrder() === order, "lookup order");
    }
    const service = await lookupService("127.0.0.1", 80);
    check(!service.hostname.isEmpty() && !service.service.isEmpty(), "lookup service");
    await resolverErrors(move(resolver));
    stdout().write("records ok\n");
}
