import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "../../..");
const file = path => readFileSync(resolve(root, path), "utf8");
const contract = name => JSON.parse(file("common/contracts/" + name + ".json"));
const sync = contract("fs");
const tasks = contract("fs/promises");
const watch = contract("fs/watch");
assert.deepEqual([sync, tasks, watch].map(table => Object.keys(table).length), [27, 25, 6]);

function parameter({ name, mode, type }) {
    return name + ": " + (mode === "read" ? type : mode + "<" + type + ">");
}

const source = file("node-native/src/fs/tasks.ts");
const client = file("node-native/src/fs/promises.ts");
assert(!client.includes("platform:fs/promises"));
assert(client.includes('from "./tasks"'));
for (const [name, entry] of Object.entries(tasks)) {
    const [module, key] = entry.operation.split("#");
    const target = sync[key];
    assert(target, name);
    assert.equal(module, target.binding ?? "platform:fs");
    assert.equal(entry.result, "Task<" + target.result + ">");
    assert.equal(entry.completionFails, target.fails);
    assert.equal(entry.fails, false);
    assert.deepEqual(entry.inputs.map(i => i.name), target.inputs.map(i => i.name));
    assert(!entry.inputs.some(i => i.type.startsWith("Slice<") || i.mode === "mut"));
    const parameters = entry.inputs.map(parameter).join(", ");
    const signature = "export function " + name + "(" + parameters + "): " + entry.result + " {";
    assert(source.includes(signature), name);
    assert(client.includes(name + "("), name);
}
assert.equal(sync.statNumbers.result, "int64[8]");
assert.equal(sync.statOptional.result, "int64[8] | null");
assert.deepEqual(sync.makeLink.inputs.map(i => i.name), ["target", "path"]);
assert.equal(tasks.writeBytesTask.inputs[1].mode, "owned");
assert.equal(tasks.cpNative.inputs[2].keeps, true);
assert.equal(sync.writeBytes.inputs[1].escapes, false);
for (const event of Object.values(watch)) assert.equal(event.thread, "program");
assert.equal(sync.changeTimes.inputs[1].type, "int64[4]");
assert.equal(tasks.changeTimesTask.inputs[1].type, "int64[4]");
assert.equal(tasks.changeTimesTask.inputs[1].mode, "owned");
