import { contains, startsWith } from "common:text";
import { Headers, fetch, Request, RequestInit } from "js:fetch";
import { console } from "js:console";
import { AbortController } from "js:abort";
import { ReadableStreamDefaultReader } from "js:streams";

async function retainedReader(): Task<ReadableStreamDefaultReader> {
    const input = new Request("data:text/plain,held");
    let response = await fetch(input);
    const body = response.body();
    if (body === null) throw new Error("no body");
    return body.getReader();
}

export async function main(): Task<void> {
    const reader = await retainedReader();
    const chunk = await reader.read();
    if (chunk.done || chunk.value === null || chunk.value[0] !== 104) throw new Error("lost body");
    await reader.cancel("read");

    try {
        const failed = await fetch("ftp://example.invalid/file");
        throw new Error("unsupported fetch scheme accepted");
    } catch (error) {
        if (!error.message.contains("fetch failed")) throw move(error);
    }
    let headers = new Headers();
    let rejected = 0;
    try { headers.get("bad name"); }
    catch (error) { if (error.message.startsWith("ERR_INVALID_ARG_VALUE:")) rejected += 1; }
    try { headers.has("bad name"); }
    catch (error) { if (error.message.startsWith("ERR_INVALID_ARG_VALUE:")) rejected += 1; }
    try { headers.delete("bad name"); }
    catch (error) { if (error.message.startsWith("ERR_INVALID_ARG_VALUE:")) rejected += 1; }
    if (rejected !== 3) throw new Error("header validation");
    const url = "data:text/plain,hello";
    let controller = new AbortController();
    let init = new RequestInit();
    init.signal = controller.signal.clone();
    const input = new Request(url, init);
    let first = await fetch(input);
    if (!first.ok || first.status !== 200 || first.bodyUsed()) throw new Error("status");
    let second = first.clone();
    first.cancelBody();
    console.log(await second.text());
    if (!second.bodyUsed()) throw new Error("bodyUsed");
    try { const data = await second.bytes(); } catch (error) {
        if (error.message.startsWith("ERR_BODY_USED")) console.log("used");
        else throw move(error);
    }
    controller.abort("stopped");
    try { const result = await fetch(url, move(init)); } catch (error) {
        console.log(error.message);
    }
}
