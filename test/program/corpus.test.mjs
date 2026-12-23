import assert from "node:assert/strict";
import { test } from "node:test";
import { build } from "../cases/current.mjs";
import { projectOf, readCases } from "../cases/read.mjs";
import { compileClient } from "./build.mjs";

const range = count => Array.from({ length: count }, (_, i) => i);

test("every program of the corpus has a text for each instance and answers about its loans", async () => {
    const api = await compileClient("test/program/loans.tsonic.ts", { roots: ["src/index.ts"] });
    let programs = 0;
    for (const { name, content } of await readCases()) {
        if (content.accepted === undefined) continue;
        const { program } = api.checkSource(build(api, projectOf(content)));
        assert.ok(program, name);
        programs += 1;
        try {
            const flow = api.loanFlow(program);
            assert.equal(api.sound(program, flow), true);
            for (const body of range(api.bodyCount(program))) {
                assert.notEqual(api.bodyText(program, body), "");
                const sources = api.loanSources(program, body);
                api.lastUses(program, sources, body);
                for (const slot of range(api.slotCount(program, body))) api.refers(sources, slot, slot);
            }
            for (const type of range(api.typeCount(program))) assert.notEqual(api.typeText(program, type), "");
        } catch (error) {
            error.message = name + ": " + error.message;
            throw error;
        }
    }
    assert.ok(programs > 1000, String(programs));
});
