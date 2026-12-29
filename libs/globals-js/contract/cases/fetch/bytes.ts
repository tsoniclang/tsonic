import { Request, Response, RequestInit } from "js:fetch";
import { console } from "js:console";

export async function main(): Task<void> {
    let input: uint8[] = [1, 2, 3];
    let first = new Response(input);
    input[0] = 5;
    let second = first.clone();
    let a = await first.readChunk();
    if (a === null || a[0] !== 1) throw new Error("response snapshot");
    a[0] = 4;
    const b = await second.readChunk();
    if (b === null || b[0] !== 1) throw new Error("response alias");
    let options = new RequestInit();
    options.method = "POST";
    options.body = move(input);
    let request = new Request("https://example.invalid", options);
    options.body = null;
    let clone = request.clone();
    let left = await request.bytes();
    if (left[0] !== 5) throw new Error("request snapshot");
    left[0] = 9;
    const right = await clone.bytes();
    if (right[0] !== 5) throw new Error("request alias");
    console.log("isolated");
}
