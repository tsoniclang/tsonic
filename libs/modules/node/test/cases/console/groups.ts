import { Console, ConsoleOptions } from "node:console";
import { PassThrough, Writable } from "node:stream";
import { text } from "node:stream/consumers";
import { stdout } from "node:process";

export async function main(): Task<void> {
    const aOut = new PassThrough();
    const aErr = new PassThrough();
    const aOutWriter = new Writable(aOut.clone());
    const aErrWriter = new Writable(aErr.clone());
    const first = redirected(aOutWriter, aErrWriter);

    const bOut = new PassThrough();
    const bErr = new PassThrough();
    const bOutWriter = new Writable(bOut.clone());
    const bErrWriter = new Writable(bErr.clone());
    const second = redirected(bOutWriter, bErrWriter);

    await first.log("a0");
    await first.group("g %s", "one");
    await first.log("a1");
    await second.log("b0");
    await second.group("h");
    await second.log("b1");
    await first.log("a2");
    await first.groupEnd();
    await first.log("a3");
    await second.log("b2");
    await second.groupEnd();
    await second.log("b3");

    await first.count("hits");
    await first.count("hits");
    first.countReset("hits");
    await first.count("hits");
    first.countReset("missing");
    await first.count("missing");
    await second.count("hits");
    await second.count("hits");

    await aOutWriter.end();
    await aErrWriter.end();
    await bOutWriter.end();
    await bErrWriter.end();
    const aText = await text(aOut.clone());
    const aErrText = await text(aErr.clone());
    const bText = await text(bOut.clone());
    const bErrText = await text(bErr.clone());
    aOutWriter.close();
    aErrWriter.close();
    bOutWriter.close();
    bErrWriter.close();
    aOut.close();
    aErr.close();
    bOut.close();
    bErr.close();

    checkOutput(aText, bText, aErrText, bErrText);
}

function redirected(out: Writable, err: Writable): Console {
    let options = new ConsoleOptions();
    options.stdout = out.clone();
    options.stderr = err.clone();
    options.colorMode = "never";
    return new Console(options);
}

function checkOutput(aText: string, bText: string, aErrText: string, bErrText: string): void {
    const expectedA = "a0\ng one\n  a1\n  a2\na3\nhits: 1\nhits: 2\nhits: 1\nmissing: 1\n";
    const expectedB = "b0\nh\n  b1\n  b2\nb3\nhits: 1\nhits: 2\n";
    if (aText !== expectedA) throw new Error("unexpected first console output");
    if (bText !== expectedB) throw new Error("unexpected second console output");
    if (aErrText !== "") throw new Error("unexpected first console errors");
    if (bErrText !== "") throw new Error("unexpected second console errors");

    stdout().write("first:" + aText);
    stdout().write("second:" + bText);
    stdout().write("groups ok\n");
}
