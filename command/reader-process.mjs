// A single build owns the reader, its uses and the descriptions it obtained from TypeScript.
import { createInterface } from "node:readline";
import { Socket } from "node:net";
import { exported, named, Reader } from "./reader.mjs";

const reader = new Reader();

function answer([question, file, rows]) {
    if (question === "exported") return { names: exported(file) };
    if (question === "named") return { names: named(file, rows) };
    for (const [method, ...args] of rows) {
        if (!["use", "name", "member", "site"].includes(method)) throw new Error("Unknown reader method " + method);
        reader[method](...args);
    }
    if (question === "read") reader.read(file);
    else if (question === "link") reader.link(file);
    else throw new Error("Unknown reader question " + question);
    return { steps: reader.steps() };
}

const channel = new Socket({ fd: Number(process.argv[2]), readable: true, writable: true });
const lines = createInterface({ input: channel, crlfDelay: Infinity });
for await (const line of lines) {
    let result;
    try { result = answer(JSON.parse(line)); }
    catch (error) {
        const missing = error.code === "MODULE_NOT_FOUND" || error.code === "ERR_MODULE_NOT_FOUND";
        result = { error: missing && error.message.includes("typescript") ? "cannot load TypeScript to read JavaScript" : error.message };
    }
    channel.write(JSON.stringify(result) + "\n");
}
channel.end();
