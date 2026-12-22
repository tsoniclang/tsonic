import assert from "node:assert/strict";
import { test } from "node:test";
import { ModuleKey, ProjectRoot, SourceInput, SourceProject } from "@tsonic/host";
import { Components } from "../../dist/binding/components.js";
import { generous } from "../fixtures/consumer.ts";
import { discovered } from "../fixtures/declarations.ts";

test("all three-unit dependency graphs group exactly the mutually reachable modules, prerequisites first", () => {
    const keys = ["a", "b", "c"].map(name => new ModuleKey("app", name));
    const encoder = new TextEncoder();
    for (let mask = 0; mask < 512; mask += 1) {
        const edge = (from: number, to: number) => (mask & (1 << (from * 3 + to))) !== 0;
        const reaches = (from: number, to: number) =>
            from === to || edge(from, to) || keys.some((_, via) => edge(from, via) && edge(via, to));
        const rows = keys.map((key, from) => {
            const lines = ["export type Flag = boolean;"];
            for (const [to, dependency] of keys.entries()) {
                if (!edge(from, to)) continue;
                lines.push('import type { Flag as Flag' + to + ' } from "./' + dependency.module() + '.js";');
            }
            const path = key.module() + ".ts";
            return new SourceInput(key, path, path, encoder.encode(lines.join("\n")));
        });
        const project = new SourceProject(ProjectRoot.library(keys), rows.reverse(), [], generous);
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
        assert.equal(order.size, keys.length);
        for (const [from, source] of order) {
            for (const [to, target] of order) {
                assert.equal(source === target, reaches(from, to) && reaches(to, from), "cycle " + mask);
                if (edge(from, to)) assert.ok(target <= source, "order " + mask);
            }
        }
    }
});
