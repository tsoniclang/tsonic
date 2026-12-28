import { startsWith } from "common:text";
import { AbortSignal } from "js:abort";
import { Blob, FormData, HeaderPair, Headers, Request, RequestInit, Response, ResponseInit, fetch } from "js:fetch";
import { console } from "js:console";

function invalid(run: () => void): void {
    try { run(); }
    catch (error) {
        if (!error.message.startsWith("ERR_INVALID_ARG_VALUE: ")) throw move(error);
        return;
    }
    throw new Error("accepted invalid value");
}

function invalidRequest(init: RequestInit, name: string): void {
    try { new Request("data:,ok", init); }
    catch (error) {
        if (error.message !== "ERR_INVALID_ARG_VALUE: Unsupported " + name + " value: invalid") throw move(error);
        return;
    }
    throw new Error("accepted " + name);
}

function options(): void {
    let init = new RequestInit();
    init.redirect = "invalid";
    invalidRequest(init, "redirect");
    init.redirect = null;
    init.credentials = "invalid";
    invalidRequest(init, "credentials");
    init.credentials = null;
    init.mode = "invalid";
    invalidRequest(init, "mode");
    init.mode = null;
    init.cache = "invalid";
    invalidRequest(init, "cache");
    init.cache = null;
    init.referrerPolicy = "invalid";
    invalidRequest(init, "referrerPolicy");
    init.referrerPolicy = null;
    init.duplex = "invalid";
    invalidRequest(init, "duplex");
    init.duplex = null;
    init.priority = "invalid";
    invalidRequest(init, "priority");
    init.priority = "auto";
    init.integrity = "example";
    init.keepalive = true;
    const request = new Request("data:,ok", init);
    if (!request.keepalive || request.integrity !== "example") throw new Error("init fields");
}

function constructors(): void {
    invalid(() => { const rows: HeaderPair[] = [new HeaderPair("bad name", "ok")]; new Headers(rows); });
    invalid(() => { let h = new Headers(); h.append("bad name", "ok"); });
    invalid(() => { let h = new Headers(); h.set("x", "bad\rvalue"); });
    invalid(() => { let r = new ResponseInit(); r.status = 199; new Response(null, r); });
    invalid(() => { let r = new ResponseInit(); r.statusText = "bad\rstatus"; new Response("ok", r); });
    invalid(() => {
        let r = new ResponseInit();
        r.statusText = "bad\rstatus";
        const data: uint8[] = [1];
        new Response(data, r);
    });
    invalid(() => {
        let r = new ResponseInit();
        r.statusText = "bad\rstatus";
        new Response(new Blob("data", "text/plain"), r);
    });
    invalid(() => { Response.redirect("bad", 301); });
    invalid(() => {
        let init = new RequestInit();
        init.body = new Blob("body", "text/plain");
        new Request("data:,ok", init);
    });
}

async function slices(): Task<void> {
    const b = new Blob("abc", "bad\tmedia");
    if (b.type !== "") throw new Error("invalid media type");
    if ((await b.slice(-10, -2).text()) !== "a") throw new Error("relative end");
    if ((await b.slice(1, 12).text()) !== "bc") throw new Error("past end");
    if (b.slice(1, -12).size !== 0 || b.slice(8, 12).size !== 0 || b.slice(2, 0).size !== 0) {
        throw new Error("empty slice");
    }
}

async function reuse(): Task<void> {
    let init = new RequestInit();
    init.method = "POST";
    init.body = new Blob("body", "text/plain");
    init.signal = AbortSignal.abort("");
    const base = new Request("data:,base");
    let r = new Request(base, init);
    if (!r.signal.aborted() || (await r.text()) !== "body") throw new Error("request from stream");
    let used = 0;
    try { r.clone(); }
    catch (e) { if (!e.message.startsWith("ERR_BODY_USED:")) throw move(e); used += 1; }
    try { new Request(r); }
    catch (e) { if (!e.message.startsWith("ERR_BODY_USED:")) throw move(e); used += 1; }
    try { await r.text(); }
    catch (e) { if (!e.message.startsWith("ERR_BODY_USED:")) throw move(e); used += 1; }
    try { await fetch(r); }
    catch (e) { if (!e.message.startsWith("ERR_BODY_USED:")) throw move(e); used += 1; }
    let response = new Response("body");
    if ((await response.text()) !== "body") throw new Error("response read");
    try { response.clone(); }
    catch (e) { if (!e.message.startsWith("ERR_BODY_USED:")) throw move(e); used += 1; }
    let canceled = new Response("body");
    canceled.cancelBody();
    try { await canceled.readChunk(); }
    catch (e) { if (!e.message.startsWith("ERR_BODY_USED:")) throw move(e); used += 1; }
    try { await canceled.bytes(); }
    catch (e) { if (!e.message.startsWith("ERR_BODY_USED:")) throw move(e); used += 1; }
    if (used !== 7) throw new Error("reused body");
    try { await fetch(base, move(init)); }
    catch (e) {
        if (e.message !== "AbortError") throw move(e);
        return;
    }
    throw new Error("signal ignored");
}

async function noType(): Task<void> {
    let init = new RequestInit();
    const data: uint8[] = [65];
    init.method = "POST";
    init.body = [uint8(65)];
    let input = new Request("data:,a", init);
    const first = await input.blob();
    if (first.type !== "" || (await first.text()) !== "A") throw new Error("untyped request");
    let output = new Response(data);
    const second = await output.blob();
    if (second.type !== "" || (await second.text()) !== "A") throw new Error("untyped response");
    let missing = 0;
    let request = new Request("data:,a", init);
    try { await request.formData(); }
    catch (e) { if (!e.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw move(e); missing += 1; }
    let response = new Response(data);
    try { await response.formData(); }
    catch (e) { if (!e.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw move(e); missing += 1; }
    if (missing !== 2) throw new Error("form data without media type");
}

async function transfer(): Task<void> {
    let empty = new Response();
    if (empty.values() !== null) throw new Error("empty stream");
    let response = new Response("first");
    const first = await response.readChunk();
    if (first === null || first.len() !== 5) throw new Error("missing chunk");
    let errors = 0;
    try { response.body(); }
    catch (e) { if (!e.message.startsWith("ERR_BODY_USED:")) throw move(e); errors += 1; }
    if (await response.readChunk() !== null) throw new Error("failed transfer lost EOF");
    let next = new Response("second");
    const body = next.values();
    if (body === null) throw new Error("missing stream");
    try { next.values(); }
    catch (e) { if (!e.message.startsWith("ERR_BODY_USED:")) throw move(e); errors += 1; }
    for await (const part of move(body)) {
        if (part.len() !== 6) throw new Error("failed transfer affected active stream");
        break;
    }
    if (errors !== 2) throw new Error("repeated transfer");
    let form = new FormData();
    form.append("field", "ok");
    if (form.get("other") !== null || form.getBytes("field") !== null) throw new Error("entry kind");
}

export async function main(): Task<void> {
    await transfer();
    options();
    constructors();
    await slices();
    await reuse();
    await noType();
    console.log("body edges ok");
}
