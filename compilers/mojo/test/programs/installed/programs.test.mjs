import assert from "node:assert/strict";
import test from "node:test";
import { programs, runInstalledCases } from "./programs.mjs";

function storage(name, text) {
    if (name.startsWith("concurrency/waiting/optional-owners:")) {
        const type = name.split(":")[1].split("-")[1];
        const shapes = {
            text: /^    var (\w+): Keep\[Optional\[String\]\]$/gm,
            position: /^    var (\w+): Keep\[Optional\[Position\]\]$/gm,
            shared: /^    var (\w+): KeepMaybe\[(\w+)\]$/gm,
            list: /^    var (\w+): KeepMaybe\[List\[Token\]\]$/gm,
        };
        const frame = text.match(/^struct ReadFrame\((Suspended|Stepped)\):\n(?:[ \t].*\n|\n)+/m);
        assert.equal(frame?.[1], name.endsWith("-yield") ? "Stepped" : "Suspended", name);
        assert.ok(frame, name);
        const slots = [...frame[0].matchAll(shapes[type])];
        assert.equal(slots.length, 1, name);
        if (type === "shared") {
            const arc = text.match(/\b(ArcToken(?:_\d+)?)(?: as (\w+))?\b/);
            assert.ok(arc, name);
            assert.equal(slots[0][2], arc[2] ?? arc[1], name);
        }
        const slot = "self." + slots[0][1];
        const moves = type === "shared" || type === "list";
        assert.equal(frame[0].split("takeoption(" + slot + ".take())").length - 1, moves ? 1 : 0, name);
        assert.equal(frame[0].split(slot + ".at().value(").length - 1, moves ? 0 : 1, name);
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
