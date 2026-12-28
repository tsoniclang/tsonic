import { isEmpty, startsWith } from "common:text";
import { execFile, execFileSync } from "node:child_process";
import { GlobOptions, globSync, utimesSync, createReadStream, createWriteStream, StreamOptions, WriteStreamOptions, writeFileSync, readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { text } from "node:stream/consumers";
import { stdout } from "node:process";

async function openFailure(): Task<void> {
    let options = new WriteStreamOptions();
    options.autoClose = false;
    options.highWaterMark = 0;
    const valid = createWriteStream("zero", options);
    await valid.write("x");
    await valid.end();
    valid.close();
    if (readFileSync("zero", "utf8") !== "x") throw new Error("zero write mark");
    const failed = createWriteStream("no-parent/data", options);
    const waiting = failed.write("before open");
    try { await move(waiting); throw new Error("write to missing parent"); }
    catch (error) { if (!error.message.startsWith("ENOENT")) throw move(error); }
    try { await failed.finished(); throw new Error("lost open failure"); }
    catch (error) { if (!error.message.startsWith("ENOENT")) throw move(error); }
    failed.close();
    failed.close();
    if (!failed.isClosed()) throw new Error("manual close");

    const ending = createWriteStream("no-parent/end", options);
    try { await ending.end(); throw new Error("end before open"); }
    catch (error) { if (!error.message.startsWith("ENOENT")) throw move(error); }
    ending.close();

    const expected = readFileSync("data.txt");
    const opening = createReadStream("data.txt");
    const item = opening.read();
    opening.close();
    // A native read can finish before close. A pending read must fail.
    try {
        const bytes = await move(item);
        if (bytes === null || bytes.len() !== expected.len()) throw new Error("incomplete read");
        for (let i: uint32 = 0; i < expected.len(); i += 1) {
            if (bytes[i] !== expected[i]) throw new Error("wrong bytes");
        }
    }
    catch (error) { if (!error.message.startsWith("ERR_STREAM_PREMATURE_CLOSE:")) throw move(error); }

    let input = new StreamOptions();
    input.highWaterMark = 0;
    try { createReadStream("absent", input); throw new Error("zero read mark"); }
    catch (error) { if (!error.message.startsWith("ERR_OUT_OF_RANGE:")) throw move(error); }
    input.highWaterMark = 1;
    input.autoClose = false;
    const bad = createReadStream("absent", input);
    try { await bad.read(); throw new Error("missing file"); }
    catch (error) { if (!error.message.startsWith("ENOENT")) throw move(error); }
    bad.close();
    if (!bad.isClosed()) throw new Error("failed read close");
}

async function encodingsAndDefaults(): Task<void> {
    writeFileSync("data.txt", "abcdef");
    if (readFileSync("data.txt", "ASCII") !== "abcdef") throw new Error("ascii");
    if (readFileSync("data.txt", "utf16le") !== "扡摣晥") throw new Error("utf16le");
    if (await readFile("data.txt", "base64") !== "YWJjZGVm") throw new Error("base64");
    const unknown = readFile("data.txt", "unknown");
    try { await move(unknown); throw new Error("invalid encoding"); }
    catch (error) { if (!error.message.startsWith("ERR_INVALID_ARG_VALUE")) throw move(error); }
    const fresh = createWriteStream("fresh.txt");
    await fresh.write("created");
    await fresh.end();
    fresh.close();
    if (readFileSync("fresh.txt", "utf8") !== "created") throw new Error("default file");
}

async function pipeRanges(): Task<void> {
    const made = execFileSync("/usr/bin/mkfifo", ["range", "position", "sink"]);
    if ((made.exitCode ?? -1) !== 0) throw new Error("mkfifo failed");

    let range = new StreamOptions();
    range.end = 0;
    const input = execFile("/bin/sh", ["-c", "printf xyz >range"]);
    const first = await text(createReadStream("range", range));
    const sent = await move(input);
    if (first !== "x" || (sent.exitCode ?? -1) !== 0) throw new Error("inclusive pipe end");

    let start = new StreamOptions();
    start.start = 0;
    const writer = execFile("/bin/sh", ["-c", ": >position"]);
    const source = createReadStream("position", start);
    try { await source.read(); throw new Error("accepted positioned pipe read"); }
    catch (error) { if (!error.message.startsWith("ESPIPE:")) throw move(error); }
    finally { source.close(); }
    const opened = await move(writer);
    if ((opened.exitCode ?? -1) !== 0) throw new Error("position writer");

    let output = new WriteStreamOptions();
    output.start = 0;
    const reader = execFile("/bin/sh", ["-c", "cat <sink"]);
    const sink = createWriteStream("sink", output);
    try { await sink.write("xyz"); throw new Error("accepted positioned pipe write"); }
    catch (error) { if (!error.message.startsWith("ESPIPE:")) throw move(error); }
    finally { sink.close(); }
    const received = await move(reader);
    if ((received.exitCode ?? -1) !== 0 || !received.stdout.isEmpty()) throw new Error("pipe received bytes");
}

export async function main(): Task<void> {
    await encodingsAndDefaults();
    let input = new StreamOptions();
    const found = globSync("*.txt", new GlobOptions());
    if (found.len() !== 2) throw new Error("glob count");
    if (!((found[0] === "fresh.txt" && found[1] === "data.txt") ||
        (found[0] === "data.txt" && found[1] === "fresh.txt"))) throw new Error("glob defaults");
    try {
        createReadStream("bad\x00file");
        throw new Error("accepted invalid path");
    } catch (error) {
        if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw move(error);
    }
    try {
        const zero = float64(found.len() - 2);
        utimesSync("data.txt", zero / zero, 0.0);
        throw new Error("accepted nonfinite time");
    } catch (error) {
        if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw move(error);
    }
    input.autoClose = true;
    input.flags = "r+";
    input.encoding = "UTF-8";
    input.start = 1;
    input.end = 3;
    input.highWaterMark = 1;
    const chunk = await text(createReadStream("data.txt", input));
    if (chunk !== "bcd") throw new Error("inclusive byte range");
    let output = new WriteStreamOptions();
    output.flags = "r+";
    output.encoding = "utf8";
    output.mode = 65535;
    output.start = 2;
    const sink = createWriteStream("data.txt", output);
    await sink.write("XY");
    await sink.end();
    sink.close();
    if (readFileSync("data.txt", "utf8") !== "abXYef") throw new Error("write at offset");
    output.encoding = "latin1";
    try { createWriteStream("data.txt", output); throw new Error("byte stream encoding"); }
    catch (error) { if (!error.message.startsWith("ERR_INVALID_ARG_VALUE")) throw move(error); }
    input.end = 0;
    try {
        createReadStream("data.txt", input);
        throw new Error("reversed range");
    } catch (error) {
        if (!error.message.startsWith("ERR_OUT_OF_RANGE")) throw move(error);
    }
    try {
        await text(createReadStream("missing"));
        throw new Error("missing stream");
    } catch (error) {
        if (!error.message.startsWith("ENOENT")) throw move(error);
    }
    await openFailure();
    await pipeRanges();
    stdout().write("stream ranges\n");
}
