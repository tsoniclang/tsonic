import { Components, ModuleKey } from "../owners/client.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { discovered } from "../fixtures/declarations.ts";
import { projectOf } from "../fixtures/project.ts";

test("all three-unit dependency graphs group exactly the mutually reachable modules, prerequisites first", () => {
    const keys = ["a", "b", "c"].map(name => new ModuleKey("app", name, 0));
    for (let mask = 0; mask < 512; mask += 1) {
        const edge = (from: number, to: number) => (mask & (1 << (from * 3 + to))) !== 0;
        const reaches = (from: number, to: number) =>
            from === to || edge(from, to) || keys.some((_, via) => edge(from, via) && edge(via, to));
        const rows = keys.map((key, from) => {
            const lines = ["export type Flag = boolean;"];
            for (const [to, dependency] of keys.entries()) {
                if (!edge(from, to)) {
                    continue;
                }
                lines.push("import type { Flag as Flag" + to + ' } from "./' + dependency.module + '.js";');
            }
            return { key, bytes: lines.join("\n"), logical: key.module + ".ts" };
        });
        const project = projectOf(keys, rows.reverse());
        const { closure, reports, syntax } = discovered(project);
        assert.equal(reports.hasErrors(), false);
        const groups = new Components(syntax, closure);
        const order = new Map<number, number>();
        for (let group = 0; group < groups.count(); group += 1) {
            assert.ok(groups.start(group) < groups.end(group));
            for (let index = groups.start(group); index < groups.end(group); index += 1) {
                const file = groups.file(index);
                assert.equal(order.has(file), false);
                order.set(file, group);
            }
        }
        assert.equal(order.size, keys.length + 1);
        const defaults = keys.length;
        assert.equal(syntax.file(defaults).parsed.unit().key().module, "lang:defaults");
        assert.equal(order.get(defaults), 0);
        for (const [from, source] of order) {
            if (from === defaults) {
                continue;
            }
            assert.ok(source > 0);
            for (const [to, target] of order) {
                if (to === defaults) {
                    continue;
                }
                assert.equal(source === target, reaches(from, to) && reaches(to, from), "cycle " + mask);
                if (edge(from, to)) {
                    assert.ok(target <= source, "order " + mask);
                }
            }
        }
    }
});
