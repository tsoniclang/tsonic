import assert from "node:assert/strict";
import test from "node:test";
import { buildInstalled, emitInstalled, generated } from "../../command/installed.mjs";
import { limited } from "../../support/build.mjs";
import { application, programs } from "./programs.mjs";

function storage(name, text) {
    if (name.startsWith("concurrency/waiting/optional-owners:")) {
        const type = name.split(":")[1].split("-")[1];
        const slot = type === "text" || type === "position" ? "Keep" : "Space";
        assert.ok(text.includes("var next: " + slot + "[Optional["), name);
        const moves = type === "shared" || type === "list";
        assert.equal(text.match(/takeoption\(frame\.next\.take\(\)\)/g)?.length ?? 0, moves ? 1 : 0, name);
        assert.equal(text.match(/frame\.next\.at\(\)\.value\(/g)?.length ?? 0, moves ? 0 : 1, name);
    }
    if (name.startsWith("ownership/transfers/spare-text:")) {
        const copy = /\bvar\s+\w+\s*:\s*String\s*=\s*this\.source\b/;
        if (name.endsWith(":unchanged-fields")) {
            assert.equal([...text.matchAll(/\bthis\.source\b/g)].length, 4);
            assert.doesNotMatch(text, copy);
        } else {
            assert.match(text, copy);
        }
    }
}

const rows = programs();
assert.equal(rows.filter(row => row.name.startsWith("concurrency/waiting/optional-owners:")).length, 8);
assert.equal(rows.filter(row => row.name.startsWith("ownership/transfers/spare-text:")).length, 2);

const size = 16;
for (let offset = 0; offset < rows.length; offset += size) {
    const group = rows.slice(offset, offset + size);
    test("installed releases and argument storage from " + group[0].name, async () => {
        const app = await emitInstalled("lifetimes", application(group), undefined, ["lang:all"]);
        for (const [index, row] of group.entries()) {
            storage(row.name, generated(app, "tsonic_program/project/unit" + index));
        }
        const program = await buildInstalled(app, ["-O3"]);
        const result = limited(program, []);
        assert.equal(result.code, 0, result.errors);
        assert.equal(result.out, "");
    });
}
