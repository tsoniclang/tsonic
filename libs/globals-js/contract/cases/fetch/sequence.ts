import { fromBytes } from "common:text";
import { console } from "js:console";
import { Response } from "js:fetch";
import { ReadableStream } from "js:streams";

export async function main(): Task<void> {
    let leased = new Response("parts");
    const stream = leased.body();
    if (stream === null) throw new Error("missing body");
    let seen = false;
    for await (const chunk of stream.values()) {
        if ((fromBytes(chunk) ?? "") !== "parts") throw new Error("leased sequence");
        seen = true;
    }
    if (!seen) throw new Error("lost response");
    let interrupted = new Response("stopped");
    let items = interrupted.values();
    if (items === null) throw new Error("missing values");
    for await (const chunk of move(items)) {
        if ((fromBytes(chunk) ?? "") !== "stopped") throw new Error("first item");
        break;
    }
    if (!interrupted.bodyUsed()) throw new Error("undisturbed after break");
    const input: uint8[] = [4, 6];
    let response = new Response(ReadableStream.from(move(input)));
    const first = await response.readChunk();
    if (first === null || first.len() !== 2 || first[0] !== 4) throw new Error("chunk");
    const last = await response.readChunk();
    if (last !== null) throw new Error("eof");
    let other = new Response("abc");
    let body = other.values();
    if (body !== null) {
        for await (const part of move(body)) {
            if (part.len() !== 3 || part[2] !== 99) throw new Error("values");
            console.log("read");
        }
    }
}
