import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

test("a later enclosing declaration is not a duplicate in an earlier nested block or loop", () => {
    const read = `function inspect<Count extends comptime<uint32>>():uint32 {
        let total:uint32=0;
        {
            {const Count:uint32=1;total+=Count;}
            for(let Count:uint32=1; Count<3; Count+=1){total+=Count;}
            const Count:uint32=2;
            total+=Count;
        }
        return total+Count;
    }`;
    const outcome = check("const answer=inspect<4>();" + read + good);
    assert.equal(outcome.kind(), Accepted);
    const { use, item } = observe(outcome.program());
    assert.equal(use(item(0)).constant().low(), 10);

    const nested = "function inspect():void{{const size=1;const size=2;}const size=3;}";
    const duplicate = check(nested + good);
    assert.equal(duplicate.kind(), Rejected);
    assert.equal(duplicate.diagnostics().count(), 1);
    const issue = duplicate.diagnostics().at(0);
    assert.equal(issue.code(), "BIND01");
    assert.equal(issue.span().start(), nested.indexOf("size=2"));
    assert.equal(issue.related().at(0).span().start(), nested.indexOf("size=1"));
    const early = check("function inspect():void{{size;}const size=3;}" + good);
    assert.equal(early.kind(), Rejected);
    assert.equal(early.diagnostics().at(0).code(), "LOCAL01");
});

test("two sibling lexical blocks have different fallthroughs, terminals and checked scope identities", () => {
    const text = "function read(flag:boolean):void{{if(flag)return;} {return;} {false;}}" + good;
    const program = check(text).program();
    const { item, child, use } = observe(program);
    const entry = program.entry(use(item(0)).entry()).value();
    const block = entry.body();
    const scopes = [block, child(block, 0), child(block, 1), child(block, 2)].map(node => use(node).scope());
    assert.equal(scopes[0]?.same(entry.scope()), true);
    for (const [index, scope] of scopes.entries()) {
        for (const [other, ref] of scopes.entries()) assert.equal(scope.same(ref), index === other);
        const node = index === 0 ? block : child(block, index - 1);
        const exits = program.exits(scope, entry.context()).value();
        const wanted = [
            [["Return", child(child(child(block, 0), 0), 1)], ["Return", child(child(block, 1), 0)]],
            [["Return", child(child(child(block, 0), 0), 1)], ["Normal", child(block, 0)]],
            [["Return", child(child(block, 1), 0)]],
            [],
        ] as const;
        const rows = wanted[index];
        assert.ok(rows);
        assert.equal(exits.count(), rows.length);
        for (const [slot, [kind, source]] of rows.entries()) {
            const exit = exits.at(slot);
            assert.equal(exit.kind(), kind);
            assert.equal(exit.scope().same(scope), true);
            assert.equal(exit.block().same(node), true);
            assert.equal(exit.source().same(source), true);
            assert.equal(exit.context().same(entry.context()), true);
        }
        for (const bad of [-1, rows.length, 0.2, NaN]) assert.throws(() => exits.at(bad), RangeError);
        const main = program.entry(program.root().entry()).value();
        assert.equal(program.exits(scope, main.context()).ok(), false);
        const foreign = check(text).program();
        assert.equal(foreign.exits(scope, entry.context()).issue().code(), "REF02");
    }
});

test("branches close before their enclosing block, and child blocks before the next branch", () => {
    const program = check("function choose(flag:boolean):void{{if(flag){{return;}}else{}}if(false){}else{{}}}" + good).program();
    const { child, use } = observe(program);
    const entry = program.entry(program.entries().at(0)).value();
    const outer = entry.body();
    const first = child(outer, 0);
    const then = child(child(first, 0), 1);
    const otherwise = child(child(first, 0), 2);
    const cold = child(child(outer, 1), 1);
    const live = child(child(outer, 1), 2);
    for (const [block, kinds] of [
        [outer, ["Return", "Normal"]], [first, ["Return", "Normal"]],
        [then, ["Return"]], [child(then, 0), ["Return"]], [otherwise, ["Normal"]],
        [cold, []], [live, ["Normal"]], [child(live, 0), ["Normal"]],
    ] as const) {
        const exits = program.exits(use(block).scope(), entry.context()).value();
        assert.equal(exits.count(), kinds.length);
        for (const [index, kind] of kinds.entries()) {
            const exit = exits.at(index);
            assert.equal(exit.kind(), kind);
            assert.equal(exit.block().same(block), true);
            if (kind === "Normal") assert.equal(exit.source().same(block), true);
        }
    }
});

test("one terminal shared by deep lexical scopes is observable on each, with no native recursion", () => {
    const count = 8000;
    const outcome = check("export function main():void{" + "{".repeat(count) + "return;" + "}".repeat(count + 1));
    assert.equal(outcome.kind(), Accepted);
    const program = outcome.program();
    const { use, child } = observe(program);
    const entry = program.entry(program.root().entry()).value();
    let block = entry.body();
    const source = program.exits(entry.scope(), entry.context()).value().at(0).source();
    for (let index = 0; index < count; index++) {
        const next = child(block, 0);
        const scope = use(next).scope();
        assert.equal(scope.same(use(block).scope()), false);
        const exits = program.exits(scope, entry.context()).value();
        assert.equal(exits.count(), 1);
        assert.equal(exits.at(0).source().same(source), true);
        block = next;
    }
    assert.equal(child(block, 0).same(source), true);
});

test("nested scopes see a contiguous suffix of return sites, not copies of each child fallthrough", () => {
    const depth = 2000;
    const text = "function choose(flag:boolean):void{" + "{if(flag)return;".repeat(depth) + "}".repeat(depth + 1);
    const program = check(text + good).program();
    const { child, use } = observe(program);
    const entry = program.entry(program.entries().at(0)).value();
    const all = program.exits(entry.scope(), entry.context()).value();
    assert.equal(all.count(), depth + 1);
    let current = child(entry.body(), 0);
    for (let index = 0; index < depth; index++) {
        const exits = program.exits(use(current).scope(), entry.context()).value();
        assert.equal(exits.count(), depth - index + 1);
        assert.equal(exits.at(0).source().same(all.at(index).source()), true);
        assert.equal(exits.at(depth - index - 1).source().same(all.at(depth - 1).source()), true);
        const normal = exits.at(depth - index);
        assert.equal(normal.kind(), "Normal");
        assert.equal(normal.source().same(current), true);
        if (index + 1 < depth) current = child(current, 1);
    }
});
