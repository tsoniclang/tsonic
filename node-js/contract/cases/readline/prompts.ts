import { createInterface as createReadline, ReadLineOptions } from "node:readline";
import { createInterface as createPromised } from "node:readline/promises";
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

function expectText(actual: string, expected: string): void {
    if (actual !== expected) throw new Error("text mismatch");
}

function expectTrue(value: boolean, label: string): void {
    if (!value) throw new Error(label);
}

async function checkCallback(): Task<void> {
    const input = new PassThrough();
    const writer = copy(input);
    const output = new PassThrough();
    const queries = copy(output);
    let options = new ReadLineOptions(new PassThrough());
    options.input.close();
    options.input = move(input);
    options.output = move(output);
    options.historySize = 3;
    options.removeHistoryDuplicates = true;
    options.crlfDelay = 25;
    expectTrue((options.historySize ?? 0) === 3, "historySize");
    expectTrue((options.removeHistoryDuplicates ?? false) === true, "removeHistoryDuplicates");
    expectTrue((options.crlfDelay ?? 0) === 25, "crlfDelay");
    const iface = createReadline(move(options));
    iface.setPrompt("cb> ");
    expectText(iface.getPrompt(), "cb> ");
    iface.prompt();
    expectBytes(await queries.read(), "cb> ");
    expectTrue(!iface.isClosed(), "callback prompt");
    iface.prompt(true);
    expectBytes(await queries.read(), "cb> ");
    expectTrue(!iface.isClosed(), "callback preserve prompt");
    let seq = iface.lines();
    iface.pause();
    expectTrue(!iface.isClosed(), "callback pause");
    iface.write("W");
    await writer.write("alpha\n");
    iface.resume();
    expectTrue(!iface.isClosed(), "callback resume");
    await writer.end();
    let saw = false;
    for await (const line of move(seq)) {
        expectText(line, "Walpha");
        saw = true;
        break;
    }
    expectTrue(saw, "callback line");
    iface.close();
    expectTrue(iface.isClosed(), "callback close");
    writer.close();
    queries.close();
}

async function checkPromised(): Task<void> {
    const input = new PassThrough();
    const writer = copy(input);
    const output = new PassThrough();
    const queries = copy(output);
    const iface = createPromised(move(input), move(output));
    iface.setPrompt("pr> ");
    expectText(iface.getPrompt(), "pr> ");
    iface.prompt();
    expectBytes(await queries.read(), "pr> ");
    expectTrue(!iface.isClosed(), "promise prompt");
    iface.prompt(true);
    expectBytes(await queries.read(), "pr> ");
    expectTrue(!iface.isClosed(), "promise preserve prompt");
    let seq = iface.lines();
    iface.pause();
    expectTrue(!iface.isClosed(), "promise pause");
    iface.write("P");
    await writer.write("beta\n");
    iface.resume();
    expectTrue(!iface.isClosed(), "promise resume");
    await writer.end();
    let saw = false;
    for await (const line of move(seq)) {
        expectText(line, "Pbeta");
        saw = true;
        break;
    }
    expectTrue(saw, "promise line");
    iface.close();
    expectTrue(iface.isClosed(), "promise close");
    writer.close();
    queries.close();
}

export async function main(): Task<void> {
    await checkCallback();
    await checkPromised();
    stdout().write("readline prompts ok\n");
}
