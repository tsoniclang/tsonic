import { createInterface as createReadline } from "node:readline";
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

async function finishClosedChecks(): Task<void> {
    const eofInput = new PassThrough();
    const finishInput = copy(eofInput);
    const eofOutput = new PassThrough();
    const eof = createPromised(move(eofInput), move(eofOutput));
    const unanswered = eof.question("?");
    await finishInput.end();
    try {
        await move(unanswered);
        throw new Error("question answered at EOF");
    } catch (error) {
        if (!error.message.startsWith("ERR_USE_AFTER_CLOSE:")) throw move(error);
    }
    eof.close();
    finishInput.close();
    stdout().write("lines closed\n");

    const closedInput = new PassThrough();
    const closedInputHandle = copy(closedInput);
    const closedOutput = new PassThrough();
    const closedOutputHandle = copy(closedOutput);
    const closed = createReadline(move(closedInput), move(closedOutput));
    closed.close();
    closed.prompt();
    try {
        closed.question("never? ", (answer: string): void => {
            stdout().write("unexpected " + answer + "\n");
        });
        throw new Error("missing question error");
    } catch (error) {
        if (!error.message.startsWith("ERR_USE_AFTER_CLOSE:")) throw move(error);
    }
    closedInputHandle.close();
    closedOutputHandle.close();
    stdout().write("question closed\n");

    const input2 = new PassThrough();
    const writer2 = copy(input2);
    const output2 = new PassThrough();
    const queries2 = copy(output2);
    const promised = createPromised(move(input2), move(output2));
    const pending = promised.question("pending? ");
    const query = await queries2.read();
    expectBytes(query, "pending? ");
    promised.close();
    if (!promised.isClosed()) throw new Error("promised closed state");
    let pendingFailed = false;
    try {
        const answer = await move(pending);
        throw new Error("unexpected answer " + answer);
    } catch (error) {
        if (!error.message.startsWith("ERR_USE_AFTER_CLOSE:")) throw move(error);
        pendingFailed = true;
    }
    if (!pendingFailed) throw new Error("question cancellation");
    writer2.close();
    queries2.close();
    promised.close();
    stdout().write("question cancelled\n");
}

export async function main(): Task<void> {
    const input = new PassThrough();
    const writer = copy(input);
    const output = new PassThrough();
    const iface = createReadline(move(input), move(output));
    let lines = iface.lines();
    iface.question("late", (answer: string): void => { throw new Error("answer after close"); });
    iface.close();
    if (!iface.isClosed()) throw new Error("closed state");
    let cancelled = false;
    try {
        for await (const line of move(lines)) {
            throw new Error("unexpected line " + line);
        }
        throw new Error("missing close error");
    } catch (error) {
        if (!error.message.startsWith("ERR_USE_AFTER_CLOSE:")) throw move(error);
        cancelled = true;
    }
    if (!cancelled) throw new Error("lines cancellation");
    writer.close();
    iface.close();
    await finishClosedChecks();
}
