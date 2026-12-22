import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good } from "../fixtures/consumer.ts";

const library = 'import {FixedArray,Fin} from "tsonic/collections";';
const box = "class Box<T,N extends comptime<uint32>>{items:FixedArray<T,N>|null;constructor(){this.items=null;}}";

function containing(name: string, stored: string) {
    return "class " + name + "{field:" + stored + "|null;constructor(){this.field=null;}}";
}

test("zero-length array storage cuts a recursive path; every positive extent retains it", () => {
    for (const field of ["FixedArray", "Box"]) {
        const element = (extent: number) => field + "<Node," + extent + ">";
        const prefix = library + (field === "Box" ? box : "");
        assert.equal(check(prefix + containing("Node", element(0)) + good).kind(), Accepted);
        for (const count of [1, 65536]) {
            const text = prefix + containing("Node", element(count)) + good;
            const outcome = check(text);
            assert.equal(outcome.kind(), Rejected, text);
            const issue = outcome.diagnostics().at(0);
            assert.equal(issue.code(), "SIG06");
            assert.equal(issue.related().count(), 1);
            assert.equal(issue.related().at(0).span().start(), text.indexOf("class Node") + "class ".length);
        }
    }
});

test("a generic storage decision cannot be reused at another extent in either discovery order", () => {
    for (const extent of [1, 65536]) {
        const empty = containing("Empty", "Box<Empty,0>");
        const finite = containing("Finite", "Box<Fin<4>," + extent + ">");
        const cycle = containing("Cycle", "Box<Cycle," + extent + ">");
        for (const reverse of [false, true]) {
            const run = (other: string) => check(library + box + (reverse ? other + empty : empty + other) + good);
            assert.equal(run(finite).kind(), Accepted);
            const result = run(cycle);
            assert.equal(result.kind(), Rejected);
            assert.equal(result.diagnostics().at(0).code(), "SIG06");
        }
    }
});
