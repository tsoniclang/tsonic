import { Mutex } from "common:mutex";
import { Rc } from "common:rc";
import { console } from "js:console";
import { fetch, RequestInit, Response } from "js:fetch";
import { AbortController } from "js:abort";
import { ReadableStreamDefaultReader } from "js:streams";

async function before(url: string): Task<void> {
    let controller = new AbortController();
    let options = new RequestInit();
    options.signal = controller.signal.clone();
    const pending = fetch(url + "/early", move(options));
    let check = await fetch(url + "/wait");
    console.log(await check.text());
    controller.abort("before headers");
    try {
        const response = await move(pending);
        throw new Error("unexpected headers");
    } catch (error) {
        if (error.message !== "AbortError: before headers") throw move(error);
    }
}

async function after(url: string): Task<void> {
    let pending = await fetch(url + "/unread");
    if (pending.status !== 200) throw new Error("headers");
    pending.cancelBody();
}

async function values(url: string): Task<void> {
    let pending = await fetch(url + "/slow");
    const parts = pending.values();
    if (parts === null) throw new Error("missing values");
    for await (const part of move(parts)) {
        if (part.len() !== 7) throw new Error("first part");
        return;
    }
    throw new Error("empty body");
}

async function copied(url: string): Task<ReadableStreamDefaultReader> {
    let request = await fetch(url + "/slow");
    const body = request.body();
    if (body === null) throw new Error("no body");
    const first = body.getReader();
    return first.clone();
}

async function cloneDuringAbort(url: string): Task<void> {
    let controller = new AbortController();
    let signal = controller.signal.clone();
    let bodies: Response[] = [];
    const saved = new Rc<Mutex<Response[]>>(new Mutex<Response[]>(move(bodies)));
    const earlier = saved.clone();
    const subscription = signal.onAbort(move((): void => {
        let guard = earlier.value.lock();
        let original = guard.value.remove(0);
        const clone = original.clone();
        guard.value.push(move(original));
        guard.value.push(move(clone));
    }));
    let options = new RequestInit();
    options.signal = signal.clone();
    let response = await fetch(url + "/slow", move(options));
    {
        let guard = saved.value.lock();
        guard.value.push(move(response));
    }
    controller.abort("during clone");
    for (let i: uint32 = 0; i < 2; i += 1) {
        let body: Response;
        {
            let guard = saved.value.lock();
            body = guard.value.remove(0);
        }
        try {
            const text = await body.text();
            throw new Error("received " + text);
        } catch (error) {
            if (error.message !== "AbortError: during clone") throw move(error);
        }
    }
}

export async function main(): Task<void> {
    const url = "http://127.0.0.1:0";
    await before(url);
    await after(url);
    await cloneDuringAbort(url);
    await values(url);
    const last = await copied(url);
    const first = await last.read();
    if (first.value === null || first.value.len() !== 7) throw new Error("copy closed too early");
    const eof = await last.read();
    if (!eof.done) throw new Error("expected EOF");
    let response = await fetch(url + "/slow");
    let secondResponse = response.clone();
    response.cancelBody();
    console.log(await secondResponse.text());
    let init = new RequestInit();
    init.method = "POST";
    init.body = "sent";
    let echo = await fetch(url + "/echo", move(init));
    console.log(await echo.text());
    let controller = new AbortController();
    let options = new RequestInit();
    options.signal = controller.signal.clone();
    let stalled = await fetch(url + "/stall", move(options));
    const read = stalled.readChunk();
    controller.abort("stop");
    try { const data = await move(read); } catch (error) { console.log(error.message); }
    let check = await fetch(url + "/check");
    console.log(await check.text());
}
