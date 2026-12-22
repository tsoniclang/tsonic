import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Limited, ProjectLimits, Rejected } from "../reader/client.mjs";
import { evaluation, check, good, observe } from "../fixtures/consumer.ts";

const effects = `function clear(x:mut<int32|null>):boolean{x=null;return true;}
    function reset(x:mut<int32|null>):int32{x=null;return 0;}
    function abort(x:mut<int32|null>):never{x=null;return abort(x);}`;

function sample(body: string): string {
    return effects + "function choose(x:mut<int32|null>,y:mut<int32|null>,flag:boolean):int32{" + body + "}" + good;
}

function expect(body: string, error?: string): void {
    const outcome = check(sample(body));
    assert.equal(outcome.kind(), error === undefined ? Accepted : Rejected, body);
    if (error === undefined) return;
    assert.equal(outcome.diagnostics().at(0).code(), error, body);
    assert.throws(() => outcome.program());
}

test("the checked expression retains original source order and each operand's active alternatives", () => {
    const program = check(sample("return is<int32>(x) && y!==null ? x+y : 0;")).program();
    const { child, use, item } = observe(program);
    const entry = program.entry(use(item(3)).entry()).value();
    const choice = child(child(entry.body(), 0), 0);
    const test = child(choice, 0);
    const sum = child(choice, 1);
    assert.equal(use(choice).kind(), "Conditional");
    assert.equal(use(test).kind(), "AndThen");
    assert.equal(use(child(test, 0)).kind(), "TypeTest");
    assert.equal(use(child(test, 1)).kind(), "NotEqual");
    for (const slot of [0, 1]) {
        const read = use(child(sum, slot));
        assert.equal(read.type().same(entry.resultType()), true);
        assert.equal(program.type(read.storageType()).value().kind(), "Union");
    }
    assert.equal(use(child(choice, 2)).type().same(entry.resultType()), true);
});

test("both edges of every two-test conjunction and disjunction agree with the four possible presence combinations", () => {
    const predicates: [string, number][] = [
        ["x!==null", 0b1010], ["y!==null", 0b1100], ["!(x!==null)", 0b0101], ["!(y!==null)", 0b0011],
    ];
    const subjects: [string, number][] = [["x", 0b1010], ["y", 0b1100]];
    for (const [left, first] of predicates) {
        for (const [right, second] of predicates) {
            for (const operator of ["&&", "||"]) {
                const truth = operator === "&&" ? first & second : first | second;
                for (const positive of [true, false]) {
                    const possible = positive ? truth : 0b1111 ^ truth;
                    if (possible === 0) continue;
                    for (const [value, present] of subjects) {
                        const body = "function choose(x:int32|null,y:int32|null):int32{if(" + left + operator + right +
                            ")return " + (positive ? value : "0") + ";return " + (positive ? "0" : value) + ";}";
                        const expected = (possible & ~present) === 0 ? Accepted : Rejected;
                        const outcome = check(body + good);
                        assert.equal(outcome.kind(), expected, body);
                        if (expected === Rejected) assert.equal(outcome.diagnostics().at(0).code(), "BODY02", body);
                    }
                }
            }
        }
    }
});

test("an executed whole-slot grant invalidates earlier tests until a new test establishes the case", () => {
    expect("if(x!==null && clear(x))return x;return 0;", "BODY02");
    expect("if(x===null || clear(x))return 0;return x;", "BODY02");
    expect("if(x!==null && clear(x) && x>0)return x;return 0;", "BODY03");
    expect("if(x!==null && clear(y))return x;return 0;");
    expect("if(x!==null && clear(x) && is<int32>(x))return x;return 0;");
    expect("if(x!==null){x+=reset(x);return x;}return 0;", "ACCESS03");
    expect("if(!(x!==null && y!==null))return 0;return x+y;");
    expect("if(x===null || y===null)return 0;return x+y;");
});

test("a sibling, skipped expression or terminating arm cannot erase a fact on the continuing path", () => {
    const narrowed = "if(x===null)return 0;";
    expect(narrowed + "return flag?reset(x):x;");
    expect(narrowed + "return flag?x:reset(x);");
    for (const statement of ["const off=false;off&&clear(x)", "true||clear(x)", "false?reset(x):x", "flag?abort(x):0", "x??reset(x)"]) {
        expect(narrowed + statement + ";return x;");
    }
    for (const statement of ["flag?reset(x):x", "flag?x:reset(x)", "flag&&clear(x)", "flag||clear(x)", "y??reset(x)"]) {
        expect(narrowed + statement + ";return x;", "BODY02");
    }
    expect("x??abort(x);return x;");
});

test("skipped arms still require types and permissions but have no incoming initialization obligation", () => {
    expect("let item:int32; false && item>0; return 0;");
    expect("let item:int32; flag||true?0:item; return 0;");
    expect("let item:int32; return abort(x)>0 ? item : item;");
    expect("let item:int32; true && item>0; return 0;", "LOCAL01");
    expect("let item:int32; false && item; return 0;", "BODY03");
    expect("const item:int32|null=null; false && clear(item); return 0;", "ACCESS01");
});

test("every work cut through a nested short circuit, grant and alternative stops publication", () => {
    const text = sample("if(x!==null && (y===null || clear(y)))return flag?x:reset(y);return 0;");
    const steps = new Set<string>();
    for (let work = 0; work <= 4000; work += 1) {
        const outcome = check(text, new ProjectLimits(1, text.length, 300, 10, 100, work, 0xffff_ffff, evaluation));
        if (outcome.kind() === Accepted) {
            for (const step of ["access", "flow", "relation", "publication"]) assert.equal(steps.has(step), true, step);
            return;
        }
        assert.equal(outcome.kind(), Limited);
        steps.add(outcome.limit().site().operation());
        assert.throws(() => outcome.program());
    }
    assert.fail("missing successful check");
});
