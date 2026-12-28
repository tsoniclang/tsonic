import { createInterface as createReadline } from "node:readline";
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
    const iface = createReadline(move(input), move(output));
    const answered = iface.question("name? ");
    const firstQuery = await queries.read();
    expectBytes(firstQuery, "name? ");
    await writer.write("alice\n");
    const answer = await move(answered);
    if (answer !== "alice") throw new Error("first answer");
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
    if (!sawTail) throw new Error("tail missing");
    iface.close();
    writer.close();
    queries.close();
    stdout().write("first " + answer + "\n");
    stdout().write("tail consumed\n");

    const input2 = new PassThrough();
    const writer2 = copy(input2);
    const output2 = new PassThrough();
    const queries2 = copy(output2);
    const iface2 = createReadline(move(input2), move(output2));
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
