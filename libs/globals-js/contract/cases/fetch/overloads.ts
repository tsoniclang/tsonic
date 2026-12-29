import { console } from "js:console";
import { fetch, Request, RequestInit, Response } from "js:fetch";
import { URL } from "js:url";

async function check(response: owned<Response>, expected: string): Task<void> {
    if (!response.ok) throw new Error("ok");
    if (response.status !== 200) throw new Error("status");
    if (response.bodyUsed()) throw new Error("bodyUsed before");
    const text = await response.text();
    if (text !== expected) throw new Error("text");
    if (!response.bodyUsed()) throw new Error("bodyUsed after");
}

export async function main(): Task<void> {
    const url = "data:text/plain,abc";

    let request = new Request(url);
    let init = new RequestInit();
    init.method = "GET";
    const first = await fetch(request, move(init));
    await check(move(first), "abc");

    let target = new URL(url);
    const second = await fetch(target);
    await check(move(second), "abc");

    let targetWithInit = new URL(url);
    let initWithUrl = new RequestInit();
    initWithUrl.method = "GET";
    const third = await fetch(targetWithInit, move(initWithUrl));
    await check(move(third), "abc");

    console.log("records-l2-overloads ok");
}
