import { trim } from "common:text";
import { Console, ConsoleOptions } from "node:console";
import { PassThrough, Writable } from "node:stream";
import { text } from "node:stream/consumers";
import { stdout } from "node:process";

export async function main(): Task<void> {
    const outPass = new PassThrough();
    const errPass = new PassThrough();
    const outWriter = new Writable(outPass.clone());
    const errWriter = new Writable(errPass.clone());
    let options = new ConsoleOptions();
    options.stdout = outWriter.clone();
    options.stderr = errWriter.clone();
    const client = new Console(options);

    await client.groupEnd();
    await client.log("log %s %d %%", "value", "42", "extra");
    await client.info("info %i %f", "7", "1.5");
    await client.debug("debug %o %O", "one", "two");
    await outWriter.write("raw");
    await client.assert(true, "silent");
    await client.warn("warn %s", "w");
    await client.error("error %s", "e", "tail");
    await client.trace("trace %s", "t");
    await client.assert(false, "assert %s", "a");

    await client.trace("");
    await client.assert(false, "");
    await outWriter.end();
    await errWriter.end();
    const outText = await text(outPass.clone());
    const errText = await text(errPass.clone());
    outWriter.close();
    errWriter.close();
    outPass.close();
    errPass.close();

    const expectedOut = "log value 42 % extra\ninfo 7 1.5\ndebug 'one' 'two'\nraw";
    const expectedErr = "warn w\nerror e tail\nTrace: trace t\nAssertion failed: assert a\nTrace\nAssertion failed: \n";
    if (outText !== expectedOut) throw new Error("unexpected stdout bytes");
    if (errText !== expectedErr) throw new Error("unexpected stderr bytes");

    stdout().write("out:" + outText + "\n");
    stdout().write("err:" + errText.trim() + "\n");
    stdout().write("writers ok\n");
}
