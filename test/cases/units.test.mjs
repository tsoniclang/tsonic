import assert from "node:assert/strict";
import { test } from "node:test";
import * as host from "@tsonic/host";
import { inBytes } from "./bytes.mjs";
import { build } from "./current.mjs";
import { projectOf, readCases } from "./read.mjs";

const other = await inBytes();
const wide = /[^\0-\x7f]/;

// Without the prototypes, which are those of two compilers.
const plain = value => structuredClone(value);
const outcome = (api, project) => plain(api.checkSource(build(api, project)));

test("the place of a limit and of a wanted module counts units of UTF-16 too", () => {
    const text = "/* é€😀 */ import { a } from \"./é\"; export const x: int32 = a;", key = ["app", "entry"];
    const project = { ...projectOf({ source: text, library: true }), roots: [key] };
    for (const api of [host, other]) {
        const { rows } = api.wantedModules(build(api, project));
        assert.deepEqual(rows.map(({ start, end }) => text.slice(start, end)), ['"./é"']);
        const { limit } = api.checkSource(build(api, { ...project, limits: { ...project.limits, nodes: 3 } }));
        const [{ start, end }] = limit.trail;
        assert.ok(start > text.indexOf("*/") && end <= text.length && start < end, start + " " + end);
    }
    const [first, second] = [host, other].map(api => outcome(api, { ...project, limits: { ...project.limits, nodes: 3 } }));
    assert.deepEqual(second, first);
});

test("a compiler with texts in UTF-8 gives the same rows and the same program", async () => {
    const wrong = [];
    let count = 0;
    const all = process.env.EVERY_CASE !== undefined;
    for (const { name, content } of await readCases()) {
        const project = projectOf(content);
        if (!all && !project.modules.some(row => wide.test(row.text)) && !wide.test(JSON.stringify(content.libraries ?? null))) continue;
        count += 1;
        try {
            assert.deepEqual(outcome(other, project), outcome(host, project));
        } catch (error) {
            wrong.push(name + " " + error.message.split("\n").slice(0, 12).join("\n"));
        }
    }
    assert.ok(count > 30, String(count));
    assert.deepEqual(wrong, []);
});
