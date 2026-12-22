import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

test("closure terminals and scopes stay separate from the named body", () => {
    const text = `function take(action:() => void):void{}
    function run(flag:boolean):void{
        take(() => {
            for(let step:uint32=0;step<2;step+=1){
                if(step>0)return;
            }
            {return;}
        });
        {if(flag)return;}
        {false;}
    }` + good;
    const outcome = check(text);
    assert.equal(outcome.kind(), Accepted);
    const program = outcome.program();
    const { item, child, use } = observe(program);
    const entry = program.entry(use(item(1)).entry()).value();
    const body = entry.body();
    const statement = child(body, 0);
    const call = child(statement, 0);
    const closure = use(call).argumentAt(0);
    const closureBody = child(closure, 0);
    const loop = child(closureBody, 0);
    const loopBody = use(loop).loopBody();
    const closureTail = child(closureBody, 1);
    const branch = child(body, 1);
    const tail = child(body, 2);
    const scopes = [body, branch, tail, closureBody, loopBody, closureTail, loop]
        .map(node => use(node).scope());
    for (const [index, scope] of scopes.entries()) {
        for (const [other, reference] of scopes.entries()) assert.equal(scope.same(reference), index === other);
    }
    assert.equal(scopes[0]?.same(entry.scope()), true);
    const branchReturn = child(child(branch, 0), 1);
    const loopReturn = child(child(loopBody, 0), 1);
    const closureReturn = child(closureTail, 0);
    const streams = [
        [body, [["Return", branchReturn], ["Normal", body]]],
        [branch, [["Return", branchReturn], ["Normal", branch]]],
        [tail, [["Normal", tail]]],
        [closureBody, [["Return", loopReturn], ["Return", closureReturn]]],
        [loopBody, [["Return", loopReturn], ["Normal", loopBody]]],
        [closureTail, [["Return", closureReturn]]],
        [loop, [["Return", loopReturn], ["Normal", loop]]],
    ] as const;
    for (const [node, rows] of streams) {
        const scope = use(node).scope();
        const exits = program.exits(scope, entry.context()).value();
        assert.equal(exits.count(), rows.length);
        for (const [slot, [kind, source]] of rows.entries()) {
            const exit = exits.at(slot);
            assert.equal(exit.kind(), kind);
            assert.equal(exit.source().same(source), true);
            assert.equal(exit.block().same(node), true);
            assert.equal(exit.scope().same(scope), true);
            assert.equal(exit.context().same(entry.context()), true);
        }
    }
});

test("a deferred callback's repeating loop replaces earlier lexical slots without erasing its initializer or later sibling", () => {
    const result = check(`function take(test:()=>boolean):void{}
        function run():void{
            const task:(input:int32|null,flag:boolean)=>int32=(input,flag)=>{
                let x=input;
                if(x===null)return 0;
                for(take(()=>{return flag;});flag;take(()=>{return flag;})){
                    if(x===null)break;
                    x=null;
                }
                return 1;
            };
            {return;}
        }` + good);
    assert.equal(result.kind(), Accepted);
    const program = result.program();
    const { item, child, use } = observe(program);
    const entry = program.entry(use(item(1)).entry()).value();
    const arrow = child(child(entry.body(), 0), 2);
    const loop = child(child(arrow, 2), 2);
    const block = use(loop).loopBody();
    assert.equal(use(child(block, 0)).branchOutcome(), "Either");
    const exits = program.exits(use(block).scope(), entry.context()).value();
    assert.equal(exits.count(), 2);
    assert.equal(exits.at(0).kind(), "Break");
    assert.equal(exits.at(1).kind(), "Normal");
    const sibling = child(entry.body(), 1);
    const initial = child(use(child(child(loop, 0), 0)).argumentAt(0), 0);
    const step = child(use(child(child(loop, 2), 0)).argumentAt(0), 0);
    for (const scope of [initial, step, sibling]) {
        const terminals = program.exits(use(scope).scope(), entry.context()).value();
        assert.equal(terminals.count(), 1);
        assert.equal(terminals.at(0).kind(), "Return");
        assert.equal(terminals.at(0).source().same(child(scope, 0)), true);
    }
});

test("closure diagnostics stay local to inner returns, jumps and dead bodies", () => {
    const missing = "function outer():int32{const inner:() => int32=() => {return 1;};}";
    const fallthrough = "function outer():void{const action:() => int32 = () => {false;};}";
    const jump = "function outer():void{for(let step:uint32=0;step<1;step+=1){const action:() => void = () => {break;};}}";
    const dead = "function outer():void{if(false){const action:() => int32 = () => true;}}";
    for (const [source, code, position] of [
        [missing, "BODY01", missing.lastIndexOf("}")],
        [fallthrough, "BODY01", fallthrough.indexOf("}")],
        [jump, "LOOP01", jump.indexOf("break")],
        [dead, "BODY02", dead.indexOf("true")],
    ] as const) {
        const result = check(source + good);
        assert.equal(result.kind(), Rejected, source);
        assert.equal(result.diagnostics().count(), 1);
        const issue = result.diagnostics().at(0);
        assert.equal(issue.code(), code);
        assert.equal(issue.span().start(), position);
    }
});

test("loop rechecks and a delayed constant demand leave one completed closure", () => {
    const source = `function run(flag:boolean):void {
        let value:int32 = 1;
        while(flag) {
            const task=():int32=>{ for(;;){break;} return comptime(later()); };
            value=2;
            move(value);
            task();
        }
        { true; }
    }
    function later():int32 {return 7;}`;
    const checked = check(source + good);
    assert.equal(checked.kind(), Accepted);
    const program = checked.program();
    const { use, item, child } = observe(program);
    const entry = program.entry(use(item(0)).entry()).value();
    const loop = child(entry.body(), 1);
    const declaration = child(use(loop).loopBody(), 0);
    const arrow = child(declaration, 1);
    assert.equal(use(arrow).kind(), "Closure");
    const body = child(arrow, 1);
    const terminals = program.exits(use(body).scope(), entry.context()).value();
    assert.equal(terminals.count(), 1);
    assert.equal(terminals.at(0).source().same(child(body, 1)), true);
    const wrong = check(source.replace("comptime(later())", "true") + good);
    assert.equal(wrong.kind(), Rejected);
    // A failed initializer leaves the local uninitialized at its later call.
    assert.equal(wrong.diagnostics().count(), 2);
    assert.equal(wrong.diagnostics().at(0).code(), "BODY02");
    assert.equal(wrong.diagnostics().at(1).code(), "LOCAL01");
    assert.equal(wrong.diagnostics().at(1).span().start(), source.replace("comptime(later())", "true").indexOf("task();"));
});
