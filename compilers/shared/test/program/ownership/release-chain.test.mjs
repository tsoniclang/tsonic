import assert from "node:assert/strict";
import { test } from "node:test";
import * as api from "@tsonic/host";
import { build } from "../../cases/current.mjs";
import { projectOf } from "../../cases/read.mjs";

// Each class owns the one before it.
function chain(count) {
    const classes = [],
        uses = [];
    for (let i = 0; i < count; i += 1) {
        const inner = i === 0 ? "int32" : "C" + (i - 1);
        classes.push(
            "class C" + i + " { a: string; b: " + inner + ' | null; constructor() { this.a = ""; this.b = null; } }',
        );
        uses.push("new C" + i + "();");
    }
    return projectOf({
        source: classes.join("\n") + "\nexport function run(): void { " + uses.join(" ") + " }",
        library: true,
    });
}

// The smallest limit with which the project is checked. Nothing but this limit may refuse it.
function workOf(project) {
    const passes = work => {
        const { assembly, limit } = api.checkSource(build(api, { ...project, limits: { ...project.limits, work } }));
        const program = assembly?.program ?? null;
        if (program === null) {
            assert.equal(limit?.dimension, "work");
        }
        return program !== null;
    };
    let low = 0,
        high = 1 << 24;
    assert.ok(passes(high));
    while (low < high) {
        const work = (low + high) >>> 1;
        if (passes(work)) {
            high = work;
        } else {
            low = work + 1;
        }
    }
    return low;
}

test("the releases of a chain of classes cost the same for each class", () => {
    const [first, second, third] = [20, 40, 80].map(count => workOf(chain(count)));
    assert.ok(third - second <= 2.2 * (second - first), [first, second, third].join(" "));
});
