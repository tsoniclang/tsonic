import assert from "node:assert/strict";
import test from "node:test";
import { programs, runInstalledCases } from "./programs.mjs";

function storage(name, text) {
    if (name.startsWith("concurrency/waiting/optional-owners:")) {
        const type = name.split(":")[1].split("-")[1];
        const shapes = {
            text: /^    var (\w+): Keep\[Optional\[String\]\]$/gm,
            position: /^    var (\w+): Keep\[Optional\[Position\]\]$/gm,
            shared: /^    var (\w+): KeepMaybe\[Arc_[a-f0-9]+\]$/gm,
            list: /^    var (\w+): KeepMaybe\[List\[Token\]\]$/gm,
        };
        const frame = text.match(/^struct read_frame\(Suspended\):\n(?:[ \t].*\n|\n)+/m)?.[0];
        assert.ok(frame, name);
        const slots = [...frame.matchAll(shapes[type])];
        assert.equal(slots.length, 1, name);
        const slot = "self." + slots[0][1];
        const moves = type === "shared" || type === "list";
        assert.equal(frame.split("takeoption(" + slot + ".take())").length - 1, moves ? 1 : 0, name);
        assert.equal(frame.split(slot + ".at().value(").length - 1, moves ? 0 : 1, name);
    }
    if (name.startsWith("ownership/transfers/spare-text:")) {
        const copy = /\bvar\s+\w+\s*:\s*String\s*=\s*self\.source\.copy\(\)/;
        if (name.endsWith(":unchanged-fields")) {
            assert.equal([...text.matchAll(/\bmeasure\([^\n]*\bself\.source\b/g)].length, 4);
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
        await runInstalledCases("lifetimes", group, { inspect: storage, autoImport: ["lang:all"] });
    });
}
