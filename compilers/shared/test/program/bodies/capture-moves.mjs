import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { build } from "../../cases/current.mjs";
import { projectOf } from "../../cases/read.mjs";

function capture(api, source, root) {
    const project = projectOf({ library: true, source, ambient: { app: ["lang:all"] } });
    const result = api.checkSource(build(api, project));
    assert.deepEqual(result.diagnostics, [], source);
    assert.ok(result.assembly);
    const selected = api.textSelection(result.assembly, root);
    const captures = [];
    for (const { number, device } of api.readings(result.assembly, selected)) {
        const body = api.readingBody(selected, number, device);
        const positions = new Set(body.signature.captures.map(ref => ref.position));
        for (const [position, binding] of body.bindings.entries()) {
            if (positions.has(position)) {
                captures.push(binding);
            } else {
                assert.equal(binding.storage.movesOutOfCapture, false, binding.name);
            }
        }
    }
    assert.equal(captures.length, 1, source);
    return captures[0];
}

export async function captureMoves(api) {
    for (const [file, entry, name] of [
        ["calls/arguments/owned-captures-3", "f", "p"],
        ["captures/lifetimes/move-out-and-put-back-before-each-return", "run", "r"],
    ]) {
        const source = await readFile("test/cases/corpus/closures/" + file + ".ts", "utf8");
        const binding = capture(api, source, entry);
        assert.equal(binding.name, name);
        assert.equal(binding.mutable, true);
        assert.equal(binding.storage.movesOutOfCapture, true);
        assert.equal(binding.storage.replacesInput, false);
        assert.equal(binding.storage.conditional, false);
        assert.equal(binding.storage.partial, false);
    }

    // Invocation count alone cannot say whether the home survives the call.
    for (const [type, statement, moves, partial = false] of [
        ["() => void", "take(move(p)); p = new Pair();", true],
        ["once<() => void>", "take(move(p));", false],
        ["() => void", "p = new Pair();", false],
        ["() => void", "read(p);", false],
        // Read the whole pair so the environment owns the pair and the move takes only a field.
        ["() => void", "read(p); const item = move(p.item); p.item = new Item(); read(p);", false, true],
    ]) {
        const source = `
            class Item { n: int32; constructor() { this.n = 1; } }
            class Pair { item: Item; constructor() { this.item = new Item(); } }
            function read(p: Pair): void {}
            function take(p: owned<Pair>): void {}
            export function run(): void {
                let p = new Pair();
                let call: ${type} = move((): void => { ${statement} });
                call();
            }
        `;
        const binding = capture(api, source, "run");
        assert.equal(binding.storage.movesOutOfCapture, moves, statement);
        assert.equal(binding.storage.partial, partial, statement);
    }
}
