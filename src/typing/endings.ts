import { type borrow, is, type mut, type uint32 } from "../platform/core.js";
import type { Headers } from "../signatures/completed.js";
import type { Syntax } from "../syntax/tree.js";
import { kindNever } from "../types/domains.js";
import type { TypedRows } from "./body.js";
import type { Context } from "./context.js";
import { canFail } from "./errors.js";
import { DirectCall, type ExpressionId, type Meaning, Required } from "./expressions.js";
import { Branch, Break, Combine, Continue, Declaration, Evaluation, Extend, Iteration, Loop, Protect, Relaying, Return, Sequence,
    type StatementId, Store, Throw, Update } from "./statements.js";

// The ways out of a statement for one outcome of the open tests.
const next: uint32 = 1;
const breaks: uint32 = 2;
const continues: uint32 = 4;
const fails: uint32 = 8;
const every: uint32 = 16;

// A set has a bit for each combination of the ways.
function only(ways: uint32): uint32 { return 1 << ways; }
function has(set: uint32, ways: uint32): boolean { return (set & only(ways)) !== 0; }
function leads(ways: uint32, way: uint32): boolean { return (ways & way) !== 0; }

// Where the first part ends in this way, the second part follows.
function then(first: uint32, way: uint32, second: uint32): uint32 {
    let result: uint32 = 0;
    for (let i: uint32 = 0; i < every; i += 1) {
        if (!has(first, i)) continue;
        if (!leads(i, way)) {
            result = result | only(i);
            continue;
        }
        for (let k: uint32 = 0; k < every; k += 1) if (has(second, k)) result = result | only((i - way) | k);
    }
    return result;
}

// Any round can be the last one if the test can end the loop.
function repeated(round: uint32, ends: boolean): uint32 {
    let result: uint32 = 0;
    for (let i: uint32 = 0; i < every; i += 1) {
        if (has(round, i)) result = result | only((ends || leads(i, breaks) ? next : 0) | (i & fails));
    }
    return result;
}

class Endings {
    private readonly rows: borrow<TypedRows, rows>;
    private readonly headers: borrow<Headers, headers>;
    private readonly syntax: borrow<Syntax, syntax>;
    // The first expression of the next statement. Expressions and statements have the same order.
    private first: uint32;

    constructor(rows: TypedRows, headers: Headers, syntax: Syntax) {
        this.rows = rows;
        this.headers = headers;
        this.syntax = syntax;
        this.first = 0;
    }

    private failing(meaning: Meaning): boolean {
        if (canFail(meaning)) return true;
        const slot = is<DirectCall>(meaning) ? meaning.target.header.external : null;
        return slot !== null && this.syntax.external(slot).effects.mayFail;
    }

    // The operand of a request does not run with the body.
    private value(this: mut<Endings>, id: ExpressionId): uint32 {
        let failing = false;
        let end = id.position + 1;
        while (end > this.first) {
            end -= 1;
            const meaning = this.rows.expressions.at(this.rows.expressionAt(end)).meaning;
            if (is<Required>(meaning)) end = meaning.first;
            else if (this.failing(meaning)) failing = true;
        }
        this.first = id.position + 1;
        const never = this.headers.types().kind(this.rows.expressions.at(id).type).same(kindNever);
        return only((never ? 0 : next) | (failing ? fails : 0));
    }

    private branch(this: mut<Endings>, form: Branch): uint32 {
        const test = this.value(form.test);
        const yes = this.statement(form.yes);
        const no = form.no === null ? only(next) : this.statement(form.no);
        const known = this.rows.known.test(this.rows.expressions, form.test);
        if (known !== null) return then(test, next, known ? yes : no);
        if (this.rows.known.open(this.rows.expressions, form.test)) return then(test, next, yes | no);
        let both: uint32 = 0;
        for (let i: uint32 = 0; i < every; i += 1) {
            for (let k: uint32 = 0; k < every; k += 1) if (has(yes, i) && has(no, k)) both = both | only(i | k);
        }
        return then(test, next, both);
    }

    private loop(this: mut<Endings>, form: Loop): uint32 {
        const before = form.initializer === null ? only(next) : this.statement(form.initializer);
        const test = form.test === null ? only(next) : this.value(form.test);
        const body = this.statement(form.body);
        const step = form.step === null ? only(next) : this.statement(form.step);
        const known = form.test === null ? true : this.rows.known.test(this.rows.expressions, form.test);
        const open = form.test !== null && this.rows.known.open(this.rows.expressions, form.test);
        const round = then(then(body, continues, only(next)), next, step);
        let ways: uint32 = known !== null && !known ? only(next) : repeated(round, known === null && !open);
        if (open) ways = ways | only(next);
        return then(before, next, then(test, next, ways));
    }

    // Each round begins with a step that can end the loop. That of a sequence can also fail.
    private iteration(this: mut<Endings>, form: Iteration): uint32 {
        const source = this.value(form.source);
        const body = this.statement(form.body);
        const ways = repeated(then(body, continues, only(next)), true);
        return then(source, next, form.bound === null ? then(only(next | fails), next, ways) : ways);
    }

    private guarded(this: mut<Endings>, form: Protect): uint32 {
        let ways = this.statement(form.body);
        if (form.handler !== null) ways = then(ways, fails, this.statement(form.handler.body));
        return form.finalizer === null ? ways : then(this.statement(form.finalizer), next, ways);
    }

    private sequence(this: mut<Endings>, form: Sequence): uint32 {
        let ways = only(next);
        for (let i: uint32 = 0; i < form.count; i += 1) {
            const child = this.rows.child(form, i);
            ways = then(ways, next, this.statement(child));
        }
        return ways;
    }

    statement(this: mut<Endings>, id: StatementId): uint32 {
        const form = this.rows.statements.at(id).action;
        if (is<Sequence>(form)) return this.sequence(form);
        if (is<Branch>(form)) return this.branch(form);
        if (is<Loop>(form)) return this.loop(form);
        if (is<Iteration>(form)) return this.iteration(form);
        if (is<Relaying>(form)) return then(this.value(form.source), next, only(next | fails));
        if (is<Protect>(form)) return this.guarded(form);
        if (is<Break>(form)) return only(breaks);
        if (is<Continue>(form)) return only(continues);
        if (is<Return>(form)) return form.value === null ? only(0) : then(this.value(form.value), next, only(0));
        if (is<Throw>(form)) return then(this.value(form.value), next, only(fails));
        if (is<Declaration>(form)) return form.initializer === null ? only(next) : this.value(form.initializer);
        if (is<Evaluation>(form)) return this.value(form.expression);
        if (is<Combine>(form)) return this.value(form.call);
        if (is<Store>(form)) return this.value(form.target.position > form.value.position ? form.target : form.value);
        if (is<Update>(form)) {
            const ways = this.value(form.target.position > form.value.position ? form.target : form.value);
            return form.fails ? then(ways, next, only(next | fails)) : ways;
        }
        if (is<Extend>(form)) return this.value(form.target.position > form.value.position ? form.target : form.value);
        return this.value(form.value);
    }
}

// Whether some outcome of the open tests does not reach the end of the body.
export function avoidable(context: Context, rows: TypedRows, root: StatementId): boolean {
    let endings = new Endings(rows, context.headers, context.bindings.syntax());
    const ways = endings.statement(root);
    for (let i: uint32 = 0; i < every; i += 1) if (has(ways, i) && !leads(i, next)) return true;
    return false;
}
