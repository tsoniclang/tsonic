import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const file = new URL("../../../common/contracts/floor.json", import.meta.url);
const floor = JSON.parse(readFileSync(file, "utf8"));
const sizes = { storage: 8, text: 7, sharing: 6, delivery: 6, wait: 6, task: 3 };
const grouped = Object.groupBy(Object.values(floor), item => item.family);
assert.deepEqual(Object.keys(grouped).sort(), Object.keys(sizes).sort());
for (const [family, count] of Object.entries(sizes)) assert.equal(grouped[family].length, count);

for (const [name, item] of Object.entries(floor)) {
    assert.match(item.rule, /^(0|3|8|9|17|18)$/);
    assert.match(item.binding, /^(builtin|target|host|generated)$/);
    assert.match(item.thread, /^(owner|any)$/);
    assert.equal(typeof item.fails, "boolean");
    assert.equal(typeof item.reenters, "boolean");
    assert(item.behavior.length && item.requires.length && item.result.length, name);
    assert(item.inputs.length <= 5);
    assert.equal(new Set(item.inputs.map(input => input.name)).size, item.inputs.length);
    for (const { mode, type, escapes } of item.inputs) {
        assert.match(mode, /^(read|mut|owned)$/);
        assert(type.length);
        assert.equal(typeof escapes, "boolean");
        if (escapes) assert.equal(mode, "read");
    }
}

assert.equal(floor.pop.result, "T");
assert.equal(floor.pop.fails, true);
assert.equal(floor.replace.inputs[1].mode, "owned");
assert.equal(floor.view.inputs[0].escapes, true);
assert.equal(floor.lock.inputs[0].escapes, true);
assert.equal(floor.unlock.inputs[0].mode, "owned");
assert.equal(floor.compareExchange.result, "T");
assert.deepEqual(floor.compareExchange.inputs.map(arg => arg.name), ["cell", "expected", "desired"]);
assert.equal(floor.post.inputs[1].mode, "owned");
assert.equal(floor.post.result, "Refused<T> | null");
assert.equal(floor.wait.inputs[1].type, "uint64 | null");
assert.equal(floor.resume.thread, "owner");
assert.equal(floor.resume.inputs[1].mode, "owned");
for (const item of grouped.wait) assert.equal(item.thread, item === floor.wake ? "any" : "owner");
assert.equal(floor.spawn.result, "Task<T>");
assert.deepEqual(floor.spawn.inputs.map(input => input.mode), ["owned", "owned"]);
assert.deepEqual(floor.spawn.inputs[1].calls, ["during", "later", "foreign"]);
assert.equal(floor.spawn.failslater, true);
assert.equal(floor.spawn.failsclose, true);
assert.equal(floor.join.binding, "generated");
assert.equal(floor.join.inputs[0].type, floor.spawn.result);
assert.equal(floor.join.thread, "owner");
