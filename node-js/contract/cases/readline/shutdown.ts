import { createInterface as createReadline, ReadLineOptions } from "node:readline";
import { createInterface as createPromised } from "node:readline/promises";
import { PassThrough } from "node:stream";
import { stdout } from "node:process";

function expectOptions(options: ReadLineOptions): void {
    if ((options.crlfDelay ?? 0) !== 75) throw new Error("crlfDelay");
    if ((options.historySize ?? 0) !== 7) throw new Error("historySize");
    if ((options.removeHistoryDuplicates ?? false) !== true) throw new Error("removeHistoryDuplicates");
}

function shutdownCallback(streamFirst: boolean): void {
    const input2 = new PassThrough();
    const feeder2 = copy(input2);
    const output2 = new PassThrough();
    const queries2 = copy(output2);
    const callbackIface = createReadline(move(input2), move(output2));
    callbackIface.setPrompt("cb> ");
    if (callbackIface.getPrompt() !== "cb> ") throw new Error("callback prompt");
    callbackIface.prompt();
    callbackIface.prompt(true);
    callbackIface.write("typed");
    if (callbackIface.isClosed()) throw new Error("callback live");
    callbackIface.pause();
    callbackIface.resume();
    if (callbackIface.isClosed()) throw new Error("callback resumed");
    if (streamFirst) queries2.close();
    callbackIface.close();
    if (!callbackIface.isClosed()) throw new Error("callback close");
    feeder2.close();
    if (!streamFirst) queries2.close();
}

function shutdownPromise(streamFirst: boolean): void {
    const input3 = new PassThrough();
    const feeder3 = copy(input3);
    const output3 = new PassThrough();
    const queries3 = copy(output3);
    const promiseIface = createPromised(move(input3), move(output3));
    promiseIface.setPrompt("pr> ");
    if (promiseIface.getPrompt() !== "pr> ") throw new Error("promise prompt");
    promiseIface.prompt();
    promiseIface.prompt(true);
    promiseIface.write("sent");
    if (promiseIface.isClosed()) throw new Error("promise live");
    promiseIface.pause();
    promiseIface.resume();
    if (promiseIface.isClosed()) throw new Error("promise resumed");
    if (streamFirst) queries3.close();
    promiseIface.close();
    if (!promiseIface.isClosed()) throw new Error("promise close");
    feeder3.close();
    if (!streamFirst) queries3.close();
}

async function shutdown(streamFirst: boolean): Task<void> {
    const input1 = new PassThrough();
    const feeder1 = copy(input1);
    const output1 = new PassThrough();
    const queries1 = copy(output1);
    let options = new ReadLineOptions(move(input1));
    options.output = move(output1);
    options.crlfDelay = 75;
    options.historySize = 7;
    options.removeHistoryDuplicates = true;
    expectOptions(options);
    const inputIface = createReadline(move(options));
    let lines = inputIface.lines();
    await feeder1.write("alpha\n");
    await feeder1.end();
    let sawLine = false;
    for await (const line of move(lines)) {
        if (line !== "alpha") throw new Error("input field");
        sawLine = true;
        break;
    }
    await feeder1.finished();
    if (!sawLine) throw new Error("missing line");
    inputIface.close();
    if (!inputIface.isClosed()) throw new Error("input close");
    feeder1.close();
    queries1.close();

    shutdownCallback(streamFirst);
    shutdownPromise(streamFirst);
}

export async function main(): Task<void> {
    await shutdown(false);
    await shutdown(true);
    stdout().write("clean shutdown\n");
}
