import { Atomic } from "lang:threads";
import { createInterface as createReadline } from "node:readline";
import { createInterface as createPromised } from "node:readline/promises";
import { EventEmitter, once } from "node:events";
import { PassThrough } from "node:stream";
import { stdout } from "node:process";

function expectBytes(data: uint8[] | null, text: string): void {
    if (data === null) throw new Error("missing output");
    const expected = text.toBytes();
    if (data.count !== expected.count) throw new Error("output length");
    for (let index: uint32 = 0; index < data.count; index += 1) {
        if (data[index] !== expected[index]) throw new Error("output bytes");
    }
}

export async function main(): Task<void> {
    const input = new PassThrough();
    const writer = copy(input);
    const output = new PassThrough();
    const queries = copy(output);
    const calls = new Shared<Atomic<uint32>>(new Atomic<uint32>(0));
    const counter = copy(calls);
    const events = new Shared<EventEmitter<string>>(new EventEmitter<string>());
    const signal = copy(events);
    const iface = createReadline(move(input), move(output));
    const answered = once(events.value, "answer");
    iface.question("name? ", move((answer: string): void => {
        const current = counter.value.load();
        counter.value.store(current + 1);
        signal.value.emit("answer", answer);
    }));
    const firstQuery = await queries.read();
    expectBytes(firstQuery, "name? ");
    await writer.write("alice\n");
    const answer = await move(answered);
    if (answer !== "alice" || calls.value.load() !== 1) throw new Error("callback answer");
    let tailLines = iface.lines();
    await writer.write("tail\n");
    await writer.end();
    let sawTail = false;
    for await (const line of move(tailLines)) {
        if (line !== "tail") throw new Error("tail line");
        sawTail = true;
        break;
    }
    await writer.finished();
    if (!sawTail || calls.value.load() !== 1) throw new Error("listener retained");
    iface.close();
    writer.close();
    queries.close();
    stdout().write("callback " + answer + "\n");
    stdout().write("listener removed\n");

    const input2 = new PassThrough();
    const writer2 = copy(input2);
    const output2 = new PassThrough();
    const queries2 = copy(output2);
    const iface2 = createPromised(move(input2), move(output2));
    const pending = iface2.question("user? ");
    const secondQuery = await queries2.read();
    expectBytes(secondQuery, "user? ");
    await writer2.write("bob\n");
    const secondAnswer = await move(pending);
    if (secondAnswer !== "bob") throw new Error("promise answer");
    const again = iface2.question("again? ");
    const thirdQuery = await queries2.read();
    expectBytes(thirdQuery, "again? ");
    await writer2.write("carol\n");
    const thirdAnswer = await move(again);
    if (thirdAnswer !== "carol") throw new Error("second promise answer");
    iface2.close();
    writer2.close();
    queries2.close();
    stdout().write("promises " + secondAnswer + "\n");
}
