import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Limited, ProjectLimits, Rejected } from "../reader/client.mjs";
import { evaluation, check, good, observe } from "../fixtures/consumer.ts";

function decision(text: string, index = 0) {
    const result = check(text + good);
    assert.equal(result.kind(), Accepted, text);
    const program = result.program();
    const view = observe(program);
    const entry = program.entry(program.entries().at(index)).value();
    const statement = view.child(entry.body(), 0);
    const value = view.use(view.child(statement, 0));
    return { ...view, value, program, entry };
}

test("coalescing removes one absence case without converting the operand or widening the fallback", () => {
    for (const absent of ["null", "undefined", "null|undefined"]) {
        const text = "function count(value:uint32 | " + absent + "):uint32{return value ?? 4;}";
        const { value, program, child, use } = decision(text);
        assert.equal(value.kind(), "Coalesce");
        const left = use(child(value.node(), 0));
        const right = use(child(value.node(), 1));
        assert.equal(left.kind(), "ParameterCopy");
        assert.equal(program.type(left.type()).value().kind(), "Union");
        assert.equal(program.type(left.type()).value().alternativeCount(), 2);
        assert.equal(value.presentType().same(value.type()), true);
        assert.equal(value.type().same(right.type()), true);
        assert.equal(program.type(right.type()).value().kind(), "UInt32");
        assert.equal(right.literalLow(), 4);
        assert.throws(() => left.presentType());
    }
    const { value, program, child, use } = decision(
        "function read(item: int32|string|null):string|int32|boolean{return item ?? false;}");
    assert.equal(program.type(value.type()).value().alternativeCount(), 3);
    const present = program.type(value.presentType()).value();
    assert.equal(present.alternativeCount(), 2);
    assert.deepEqual([0, 1].map(index => program.type(present.alternative(index)).value().kind()).sort(),
        ["Int32", "String"]);
    assert.equal(use(child(value.node(), 1)).kind(), "False");
});

test("a known numeric arm gives context to pending fallback arithmetic but never converts an established value", () => {
    const { value, child, use } = decision(
        "function f(item:uint64|null):void{item ?? (9007199254740993 + 1);}");
    const add = use(child(child(value.node(), 1), 0));
    assert.equal(add.operandDomain(), "UInt64");
    const literal = use(child(add.node(), 0));
    assert.equal(literal.literalHigh(), 2097152);
    assert.equal(literal.literalLow(), 1);
    for (const input of ["item ?? int32(1)", "item ?? true", "item ?? main()", "main() ?? item"]) {
        const result = check("function f(item:uint64|null):void{" + input + ";}" + good);
        assert.equal(result.kind(), Rejected, input);
        assert.equal(result.diagnostics().at(0).code(), "BODY03");
    }
});

test("coalescing binds before the conditional, groups explicitly with logical operators, and associates left", () => {
    const inspect = (expression: string) => decision("function f(input:boolean|null):boolean{return " + expression + ";}");
    const { value, child, use } = inspect("input ?? input ?? false ? true : false");
    assert.equal(value.kind(), "Conditional");
    const test = child(value.node(), 0);
    assert.equal(use(test).kind(), "Coalesce");
    assert.equal(use(child(test, 0)).kind(), "Coalesce");
    for (const operation of ["||", "&&"]) {
        assert.equal(inspect("(input ?? true) " + operation + " false").value.kind(), operation === "||" ? "OrElse" : "AndThen");
        assert.equal(inspect("input ?? (true " + operation + " false)").value.kind(), "Coalesce");
        for (const expression of ["input ?? true " + operation + " false", "true " + operation + " false ?? input"]) {
            const text = "function f(input:boolean|null):boolean{return " + expression + ";}";
            const outcome = check(text + good);
            assert.equal(outcome.kind(), Rejected);
            assert.equal(outcome.diagnostics().at(0).code(), "SYN06");
        }
    }
});

test("constant uses distinguish absence from zero, false and empty text and take only one arm", () => {
    const branch = (condition: string) => {
        const result = check("function f():void{if(" + condition + ")return;}" + good);
        assert.equal(result.kind(), Accepted, condition);
        const program = result.program();
        const { use, child } = observe(program);
        return use(child(program.entry(program.entries().at(0)).value().body(), 0)).branchOutcome();
    };
    for (const expression of ["false ?? true", "(0 ?? 1) !== 0", "(-0.0 ?? 1.0) !== 0.0", "('' ?? 'x') !== ''",
        "false ?? (1 / 0 === 0)"]) assert.equal(branch(expression), "Else", expression);
    for (const expression of ["true ?? false", "null ?? true", "undefined ?? true", "(null ?? 2) === 2"]) {
        assert.equal(branch(expression), "Then", expression);
    }
    for (const value of ["null ?? 8", "8 ?? (1 / 0)"]) {
        const result = check("export function main():void{let item:uint8=1;item <<= (" + value + ");}");
        assert.equal(result.kind(), Rejected, value);
        assert.equal(result.diagnostics().at(0).code(), "NUM04", value);
    }
    const invalid = check("function f():boolean{return true ?? missing;}" + good);
    assert.equal(invalid.diagnostics().at(0).code(), "BIND04");
});

test("a mandatory absent fallback can terminate; the possible fallback cannot excuse a missing return", () => {
    const prefix = "function stop():never{return stop();}function next(input:boolean):boolean{return input;}";
    for (const expression of ["null ?? stop()", "stop() ?? true", "undefined ?? next(stop())"]) {
        const { program, entry } = decision(prefix + "function f():boolean{" + expression + ";}", 2);
        assert.equal(program.exits(entry.scope(), entry.context()).value().at(0).kind(), "NoReturn");
    }
    const text = "function f(input:boolean|null):boolean{input ?? stop();}";
    assert.equal(check(prefix + text + good).diagnostics().at(0).code(), "BODY01");
});

test("a multi-arm subtraction has an exact work frontier and cannot return a partial program", () => {
    const text = "function read(input:boolean|null|string|int32):boolean|string|int32{return input??false;}" + good;
    const copy: number[] = [];
    const relation: number[] = [];
    for (let work = 0; work < 500; work++) {
        const outcome = check(text, new ProjectLimits(1, 200, 100, 0, 100, work, 0xffff_ffff, evaluation));
        if (outcome.kind() === Accepted) {
            assert.deepEqual(copy, [4, 4, 4, 4]);
            assert.deepEqual(relation, [4, 4, 4, 4, 3, 3, 3, 1, 2, 2]);
            return;
        }
        assert.equal(outcome.kind(), Limited, String(work));
        const limit = outcome.limit();
        assert.equal(limit.dimension(), "work");
        if (limit.site().operation() === "relation" && limit.site().span()?.start() === text.indexOf("input??")) {
            const end = limit.site().span()?.end();
            if (end === text.indexOf("??")) copy.push(limit.requested());
            else {
                assert.equal(end, text.indexOf(";"));
                relation.push(limit.requested());
            }
        }
        assert.throws(() => outcome.program());
    }
    assert.fail("missing successful request");
});
