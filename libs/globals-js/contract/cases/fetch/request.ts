import { startsWith } from "common:text";
import { console } from "js:console";
import { Request, Response, RequestInit, ResponseInit, FormData, Blob, Headers } from "js:fetch";
import { URL } from "js:url";
function check(condition: boolean, message: string): void {
    if (!condition) throw new Error(message);
}

function checkBytes(data: uint8[]): void {
    if (data.len() !== 4) throw new Error("byte count");
    if (data[0] !== 0 || data[1] !== 127 || data[2] !== 128 || data[3] !== 255) throw new Error("byte values");
}

async function requestBasics(): Task<void> {
    const u = "https://example.invalid/";
    let d = new Request(u);
    check(d.url === u && d.method === "GET" && d.destination === "" && d.keepalive === false && d.integrity === "", "request defaults");
    check(d.headers.get("x-test") === null && d.signal.aborted() === false, "request headers signal");
    let c = new RequestInit();
    c.method = "POST";
    c.redirect = "manual";
    c.mode = "same-origin";
    c.credentials = "include";
    c.cache = "no-store";
    c.referrer = "https://example.invalid/ref";
    c.referrerPolicy = "no-referrer";
    let r = new Request(u, c);
    check(r.url === u && r.method === "POST" && r.redirect === "manual" && r.mode === "same-origin", "request url method mode redirect");
    check(r.credentials === "include" && r.cache === "no-store" && r.integrity === "" && r.keepalive === false, "request credentials cache defaults");
    check(r.referrer === "https://example.invalid/ref" && r.referrerPolicy === "no-referrer" && r.destination === "" && r.headers.get("x-test") === null, "request referrer headers");
    check(d.body() === null && d.values() === null, "request no body");
    let i = new RequestInit();
    i.method = "POST";
    i.body = "abc";
    let t = new Request(u, i);
    check(t.bodyUsed() === false, "request fresh");
    check((await t.text()) === "abc" && t.bodyUsed() === true, "request text used");
    let vr = new Request(u, i);
    check(vr.values() !== null, "request values");
    let br = new Request(u, i);
    let blob = await br.blob();
    check(blob.size === 3 && blob.type === "text/plain;charset=utf-8", "request blob");
    let form = new FormData();
    form.append("a", "one");
    i.body = move(form);
    let fr = new Request(u, i);
    let decoded = await fr.formData();
    check((decoded.get("a") ?? "missing") === "one", "request form");
}

async function requestMore(): Task<void> {
    const u = "https://example.invalid/";
    let r = new Request(u);
    check(new Request(r).url === u, "request from request");
    let i = new RequestInit();
    i.method = "POST";
    i.body = "abc";
    let d = new Request(r, i);
    check(d.method === "POST" && (await d.text()) === "abc", "request from request init");
    let url = new URL(u);
    check(new Request(url).url === u, "request from url");
    let uReq = new Request(url, i);
    check(uReq.url === u && uReq.method === "POST", "request from url init");
    let original = new Request(u, i);
    let clone = original.clone();
    check((await original.text()) === "abc" && (await clone.text()) === "abc", "request clone text");
    let empty = new Response();
    check(empty.status === 200 && empty.statusText === "" && empty.ok === true && empty.headers.get("x-test") === null, "response defaults headers");
    check(empty.url === "" && empty.redirected === false && empty.type === "default" && empty.bodyUsed() === false && empty.body() === null, "response fields body");
    let ri = new ResponseInit();
    ri.status = 201;
    ri.statusText = "Created";
    let nullResp = new Response(null);
    check(nullResp.status === 200 && nullResp.ok === true && nullResp.body() === null, "response null");
    let nullInit = new Response(null, ri);
    check(nullInit.status === 201 && nullInit.statusText === "Created" && nullInit.body() === null && (await nullInit.text()) === "", "response null init");
    let textResp = new Response("abc", ri);
    check(textResp.status === 201 && textResp.statusText === "Created" && (await textResp.text()) === "abc", "response string init");
    let bytes: uint8[] = [0, 127, 128, 255];
    let bytesResp = new Response(bytes, ri);
    check(bytesResp.status === 201 && bytesResp.statusText === "Created", "response bytes init");
    checkBytes(await bytesResp.bytes());
}

function checkHeadersAndFormData(): void {
    const headers = new Headers();
    let headersCopy = headers.clone();
    headersCopy.set("name", "hello");
    if ((headers.get("name") ?? "") !== "hello") throw new Error("headers copy not shared");
    if ((headers.get("NAME") ?? "") !== "hello") throw new Error("headers lookup not case-insensitive");
    const form = new FormData();
    let formCopy = form.clone();
    formCopy.set("name", "hello");
    if ((form.get("name") ?? "") !== "hello") throw new Error("form copy not shared");
}

export async function main(): Task<void> {
    checkHeadersAndFormData();
    await requestBasics();
    await requestMore();
    await streamingPost();
    const u = "https://example.invalid/";
    let ri = new ResponseInit();
    ri.status = 201;
    ri.statusText = "Created";
    let src = new Response("abc");
    let blob = await src.blob();
    check(blob.size === 3 && blob.type === "text/plain;charset=utf-8", "response blob");
    let b1 = new Response(blob);
    check(b1.status === 200 && (await b1.text()) === "abc", "blob response");
    let b2 = new Response(blob, ri);
    check(b2.status === 201 && b2.statusText === "Created" && (await b2.text()) === "abc", "blob init response");
    let form = new FormData();
    form.append("a", "one");
    let fr = new Response(form, ri);
    let fd = await fr.formData();
    check(fr.status === 201 && fr.statusText === "Created", "form init response");
    check((fd.get("a") ?? "") === "one", "form response");
    let qi = new RequestInit();
    qi.method = "POST";
    qi.body = "abc";
    let streamReq = new Request(u, qi);
    let stream = streamReq.body();
    if (stream === null) throw new Error("stream");
    let sr = new Response(move(stream), ri);
    check(sr.status === 201 && sr.statusText === "Created" && (await sr.text()) === "abc", "stream response");
    let err = Response.error();
    check(err.status === 0 && err.ok === false && err.type === "error" && err.bodyUsed() === false && err.body() === null, "error response");
    let red = Response.redirect(u, 302);
    check(red.status === 302 && (red.headers.get("location") ?? "") === u && red.body() === null, "redirect response");
    let ro = new Response("abc");
    let rc = ro.clone();
    check((await ro.text()) === "abc" && (await rc.text()) === "abc", "response clone");
    ri.status = 204;
    let failed = false;
    try {
        new Response("abc", ri);
    } catch (error) {
        failed = true;
    }
    check(failed, "response null status body");
    console.log("records-request ok");
}

async function streamingPost(): Task<void> {
    const url = "https://example.invalid/";
    let headers = new Headers();
    headers.set("x-id", "sent");
    let init = new RequestInit();
    init.method = "POST";
    init.headers = headers.clone();
    init.body = new Blob("from blob", "text/plain");
    let upload = new Request(url, init);
    check((upload.headers.get("x-id") ?? "") === "sent", "initial request header");
    check((upload.headers.get("content-type") ?? "") === "text/plain", "request blob media type");
    check((await upload.text()) === "from blob", "blob request");
    let options = new ResponseInit();
    options.headers = move(headers);
    let response = new Response("from stream", options);
    check((response.headers.get("x-id") ?? "") === "sent", "initial response header");
    let body = response.body();
    if (body === null) throw new Error("missing upload stream");
    init.duplex = "half";
    init.body = move(body);
    let streamed = new Request(url, init);
    check((await streamed.text()) === "from stream", "stream request");
    let refused = false;
    try { new Request("invalid"); } catch (error) {
        refused = error.message.startsWith("ERR_INVALID_ARG_VALUE:");
    }
    check(refused, "malformed request URL");
}
