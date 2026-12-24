import assert from "node:assert/strict";
import test from "node:test";
import { digest, pin } from "../../bootstrap/archive.mjs";
import { catalog } from "../../bootstrap/catalog.mjs";
import { declarations } from "../../bootstrap/declarations.mjs";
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
