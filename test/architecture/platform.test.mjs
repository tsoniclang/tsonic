import assert from "node:assert/strict";
import test from "node:test";
import { digest, pin } from "../../bootstrap/archive.mjs";
import { catalog } from "../../bootstrap/catalog.mjs";
import { declarations } from "../../bootstrap/declarations.mjs";
import { formats, targetInputs } from "../../bootstrap/target-sources.mjs";
import { host } from "./inventory.ts";

// Both forms come from one list. They differ in where the names of the language come from, and in nothing else.
test("the declarations for the released compiler and for the new one say the same", async () => {
    const platform = await catalog();
    const seed = declarations(platform), next = declarations(platform, false);
    assert.equal(digest(JSON.stringify(seed)), pin.frontendContracts);
    assert.deepEqual(next.map(module => module.source), host);
    assert.deepEqual(next.map(module => module.source), seed.map(module => module.source));
    for (const [index, module] of next.entries()) {
        const old = seed[index];
        assert.equal(module.text.includes('"tsonic/'), false, module.source);
        assert.equal(module.revision, old.revision);
        const own = text => text.replace(/^import [^\n]* from "tsonic\/core";\n/gm, "").replaceAll(/ from "tsonic\/(core|resources)"/g, "");
        assert.equal(module.text, own(old.text), module.source);
        assert.equal(module.operations.length, module.text.split("export declare function ").length - 1, module.source);
        for (const [at, operation] of module.operations.entries()) {
            const before = old.operations[at];
            const line = (text, start) => text.slice(start, text.indexOf("\n", start));
            assert.match(line(module.text, operation.start), /^export declare function /);
            assert.equal(line(module.text, operation.start), line(old.text, before.start));
            assert.deepEqual({ ...operation, start: 0 }, { ...before, start: 0 });
        }
    }
});

test("target format operations use the offsets of the selected header", () => {
    for (const seed of [true, false]) {
        const { text, rules } = formats(seed);
        assert.equal(text.startsWith("import "), seed);
        const [format] = targetInputs(".", seed).contracts;
        assert.equal(format.text, text);
        assert.deepEqual(Object.keys(rules), ["concat", "decimal", "binaryDigits", "integerDigits"]);
        assert.equal(format.operations.length, 4);
        for (const [i, name] of Object.keys(rules).entries()) {
            assert.equal(format.operations[i].start, text.indexOf("export declare function " + name + "("));
            assert.equal(format.operations[i].parameters.length, rules[name].inputs.length);
        }
    }
});
