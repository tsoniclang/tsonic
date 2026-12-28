import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "../../..");
const contract = name => JSON.parse(readFileSync(resolve(root, "common/contracts/" + name + ".json"), "utf8"));
const sync = contract("fs");
const tasks = contract("fs/promises");
const watch = contract("fs/watch");
assert.deepEqual([sync, tasks, watch].map(table => Object.keys(table).length), [27, 25, 6]);

function parameter({ name, mode, type }) {
    return name + ": " + (mode === "read" ? type : mode + "<" + type + ">");
}

// During transfer a declaration and its rule must move together.
function match(file, table, specifier) {
    const source = readFileSync(resolve(root, "node-native/src/" + file + ".ts"), "utf8");
    const rules = JSON.parse(readFileSync(resolve(root, "node-native/src/" + file + ".rules.json"), "utf8"));
    for (const [name, row] of Object.entries(table)) {
        const inputs = row.inputs.map(parameter).join(", ");
        if (!Object.hasOwn(rules, name)) {
            assert(!source.includes("declare function " + name + "("), name);
            assert(source.includes('from "' + specifier + '"'), name);
            continue;
        }
        assert(source.includes("declare function " + name + "(" + inputs + "): " + row.result + ";"), name);
        const { inputs: facts, ...effects } = rules[name];
        assert.equal(row.inputs.length, facts.length);
        const { fails, reenters, thread, requires } = row;
        assert.deepEqual(effects, { fails, reenters, thread, requires });
        for (const [i, fact] of facts.entries()) {
            const { type, name: label, mode, escapes, ...other } = row.inputs[i];
            assert(type && label && mode);
            const { escapes: retention, ...rest } = fact;
            assert.equal(escapes, retention === "yes");
            assert.deepEqual(other, rest);
        }
    }
}

match("fs", sync, "platform:fs");
match("fs/promises", tasks, "platform:fs/promises");
match("fs/inotify", watch, "platform:fs/watch");
for (const [name, entry] of Object.entries(tasks)) {
    assert(entry.operation.startsWith("platform:fs#"));
    const target = sync[entry.operation.slice("platform:fs#".length)];
    assert(target, name);
    assert.equal(entry.result, "Task<" + target.result + ">");
    assert.equal(entry.completionFails, target.fails);
    assert.equal(entry.fails, false);
    assert.deepEqual(entry.inputs.map(i => i.name), target.inputs.map(i => i.name));
    assert(!entry.inputs.some(i => i.type.startsWith("Slice<") || i.mode === "mut"));
}
assert.deepEqual(sync.makeLink.inputs.map(i => i.name), ["target", "path"]);
assert.equal(tasks.writeBytesTask.inputs[1].mode, "owned");
assert.equal(tasks.cpNative.inputs[2].keeps, true);
assert.equal(sync.writeBytes.inputs[1].escapes, false);
for (const event of Object.values(watch)) assert.equal(event.thread, "program");
