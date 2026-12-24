import assert from "node:assert/strict";
import { test } from "node:test";
import * as api from "@tsonic/host";
import { build } from "../cases/current.mjs";
import { projectOf } from "../cases/read.mjs";

// Each class owns the one before it.
function chain(count) {
    const classes = [], uses = [];
    for (let i = 0; i < count; i += 1) {
        const inner = i === 0 ? "int32" : "C" + (i - 1);
        classes.push("class C" + i + " { a: string; b: " + inner + " | null; constructor() { this.a = \"\"; this.b = null; } }");
        uses.push("new C" + i + "();");
    }
    return projectOf({ source: classes.join("\n") + "\nexport function run(): void { " + uses.join(" ") + " }", library: true });
}

// The smallest limit with which the project is checked.
function workOf(project) {
    let low = 0, high = 1 << 24;
    while (low < high) {
        const work = (low + high) >>> 1;
        const { program } = api.checkSource(build(api, { ...project, limits: { ...project.limits, work } }));
        if (program === null) low = work + 1; else high = work;
    }
    return low;
}

test("the releases of a chain of classes cost the same for each class", () => {
    const [first, second, third] = [20, 40, 80].map(count => workOf(chain(count)));
    assert.ok(third - second <= 2.2 * (second - first), [first, second, third].join(" "));
});
