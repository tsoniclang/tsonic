import { startsWith } from "common:text";
import { clone as cloneHandle } from "lang:ownership";
import { Blob, Request, RequestInit, Response, fetch } from "js:fetch";

async function absent(): Task<void> {
    let request = new Request("data:,ok");
    if (request.body() !== null || request.values() !== null || request.bodyUsed()) throw new Error("absent stream");
    if ((await request.bytes()).len() !== 0 || !request.bodyUsed()) throw new Error("empty request ignored");
    let response = new Response();
    if (response.body() !== null || response.values() !== null || response.bodyUsed()) throw new Error("absent response");
    if (await response.text() !== "" || !response.bodyUsed()) throw new Error("empty response ignored");
    let chunked = new Response();
    if (await chunked.readChunk() !== null || await chunked.readChunk() !== null) throw new Error("absent EOF");
    if (!chunked.bodyUsed()) throw new Error("absent chunk ignored");
    let used = 0;
    try { await request.text(); }
    catch (error) { if (!error.message.startsWith("ERR_BODY_USED:")) throw move(error); used += 1; }
    try { response.clone(); }
    catch (error) { if (!error.message.startsWith("ERR_BODY_USED:")) throw move(error); used += 1; }
    try { await response.bytes(); }
    catch (error) { if (!error.message.startsWith("ERR_BODY_USED:")) throw move(error); used += 1; }
    try { await chunked.bytes(); }
    catch (error) { if (!error.message.startsWith("ERR_BODY_USED:")) throw move(error); used += 1; }
    if (used !== 4) throw new Error("second read accepted");
}

async function transfer(): Task<void> {
    let init = new RequestInit();
    init.method = "POST";
    init.body = "original";
    let base = new Request("data:,ok", init);
    let alias = base.cloneHandle();
    let clone = base.clone();
    if (base.bodyUsed() || clone.bodyUsed()) throw new Error("clone consumed base");
    let next = new Request(base);
    if (!base.bodyUsed() || !alias.bodyUsed()) throw new Error("inherited body copied");
    if (await next.text() !== "original" || await clone.text() !== "original") throw new Error("transfer");
    let source = new Request("data:,ok", init);
    init.body = "new";
    let replacement = new Request(source, init);
    if (source.bodyUsed() || await replacement.text() !== "new") throw new Error("replacement");
    let options = new RequestInit();
    options.mode = "no-cors";
    options.method = "PUT";
    let refused = false;
    try { new Request(source, options); }
    catch (error) { if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw move(error); refused = true; }
    if (!refused || source.bodyUsed()) throw new Error("incompatible transfer");
    options.method = "post";
    let inherited = new Request(source, options);
    if (!source.bodyUsed() || await inherited.text() !== "original") throw new Error("inherited POST");
    let fresh = new Request(next, init);
    if (await fresh.text() !== "new") throw new Error("replacement after consumption");
    let post = new Request("data:,ok", init);
    let response = await fetch(post);
    if (!post.bodyUsed() || await response.text() !== "ok") throw new Error("local transfer");
}

async function options(): Task<void> {
    let init = new RequestInit();
    init.referrer = "https://example.invalid";
    init.referrerPolicy = "origin";
    const valid = new Request("data:,ok", init);
    if (valid.referrer !== "https://example.invalid/") throw new Error("referrer serialization");
    const inherited = new Request(valid, new RequestInit());
    if (inherited.referrer !== valid.referrer || inherited.referrerPolicy !== "origin") throw new Error("inherit referrer");
    let mode = new RequestInit();
    mode.mode = "no-cors";
    const reset = new Request(valid, mode);
    if (reset.referrer !== "about:client" || reset.referrerPolicy !== "") throw new Error("referrer override");
    init.referrer = "";
    const empty = new Request("data:,ok", init);
    if (empty.referrer !== "") throw new Error("empty referrer");
    init.referrer = "not a URL";
    let refused = 0;
    try { new Request("data:,ok", init); }
    catch (error) { if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw move(error); refused += 1; }
    init.referrer = null;
    init.method = "PATCH";
    init.mode = "no-cors";
    try { new Request("data:,ok", init); }
    catch (error) { if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw move(error); refused += 1; }
    const task = fetch("data:,ok", move(init));
    try { await move(task); }
    catch (error) { if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw move(error); refused += 1; }
    if (refused !== 3) throw new Error("validation");
}

async function snapshots(): Task<void> {
    let bytes: uint8[] = [65, 66];
    const first = new Blob(bytes, "TEXT/PLAIN");
    bytes[0] = 67;
    if (await first.text() !== "AB" || first.type !== "text/plain") throw new Error("borrowed bytes");
    let response = new Response(new Blob("text", "TEXT/PLAIN"));
    const body = await response.blob();
    let read = await body.bytes();
    read[0] = 88;
    if (body.type !== "text/plain" || await body.text() !== "text") throw new Error("owned bytes");
}

export async function main(): Task<void> {
    await absent();
    await transfer();
    await options();
    await snapshots();
}
