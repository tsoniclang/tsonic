import { type borrow, is, type uint32 } from "../../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { kindNever } from "../../types/domains/domains.js";
import { Id } from "../../base/identity/id.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import type { ExpressionId } from "../rows/expressions.js";
import type { Local } from "../rows/locals.js";
import {
    Branch,
    SwitchChoice,
    Break,
    Combine,
    Continue,
    Declaration,
    Evaluation,
    Extend,
    Iteration,
    Loop,
    Protect,
    Relaying,
    Return,
    Sequence,
    type StatementId,
    asks,
    Expecting,
    Settling,
    Splitting,
    Store,
    Throw,
    Unpacking,
    UnpackingList,
    Update,
} from "../rows/statements.js";

// The ways out of a statement for one outcome of the open tests.
const next: uint32 = 1;
const breaks: uint32 = 2;
const continues: uint32 = 4;
const fails: uint32 = 8;
const every: uint32 = 16;

// A set has a bit for each combination of the ways.
function only(ways: uint32): uint32 {
    return 1 << ways;
}
function has(set: uint32, ways: uint32): boolean {
    return (set & only(ways)) !== 0;
}
function leads(ways: uint32, way: uint32): boolean {
    return (ways & way) !== 0;
}

// Where the first part ends in this way, the second part follows.
function then(first: uint32, way: uint32, second: uint32): uint32 {
    let result: uint32 = 0;
    for (let i: uint32 = 0; i < every; i += 1) {
        if (!has(first, i)) {
            continue;
        }
        if (!leads(i, way)) {
            result = result | only(i);
            continue;
        }
        for (let k: uint32 = 0; k < every; k += 1) {
            if (has(second, k)) {
                result = result | only((i - way) | k);
            }
        }
    }
    return result;
}

// Any round can be the last one if the test can end the loop.
function repeated(round: uint32, ends: boolean): uint32 {
    let result: uint32 = 0;
    for (let i: uint32 = 0; i < every; i += 1) {
        if (has(round, i)) {
            result = result | only((ends || leads(i, breaks) ? next : 0) | (i & fails));
        }
    }
    return result;
}

// Something that is released on every way out can end each of them with an error.
function released(ways: uint32): uint32 {
    let result: uint32 = 0;
    for (let i: uint32 = 0; i < every; i += 1) {
        if (has(ways, i)) {
            result = result | only(i | fails);
        }
    }
    return result;
}

class Endings {
    private readonly rows: borrow<TypedRows, rows>;
    private readonly headers: borrow<Headers, headers>;

    constructor(rows: TypedRows, headers: Headers) {
        this.rows = rows;
        this.headers = headers;
    }

    private value(id: ExpressionId): uint32 {
        const never = this.headers.types().kind(this.rows.expressions.at(id).type).same(kindNever);
        return only((never ? 0 : next) | (this.rows.fails(id) ? fails : 0));
    }

    private written(target: ExpressionId, value: ExpressionId): uint32 {
        return then(this.value(target), next, this.value(value));
    }

    // The last branch of the chain comes first, because the ones before it need its ways.
    private branch(first: Branch): uint32 {
        let chain = createList<Branch>();
        let current = first;
        while (true) {
            appendRow(chain, current);
            const other = current.no === null ? null : this.rows.statements.at(current.no).action;
            if (other === null || !is<Branch>(other)) {
                break;
            }
            current = other;
        }
        let ways = current.no === null ? only(next) : this.statement(current.no);
        while (rowCount(chain) !== 0) {
            const form = popRow(chain);
            ways = this.decision(form.test, this.statement(form.yes), ways);
        }
        return ways;
    }

    private choice(form: SwitchChoice): uint32 {
        const arms = this.rows.switches.at(form.arms);
        let ways: uint32 = 0;
        for (let i = rowCount(arms); i > 0; i -= 1) {
            const arm = rowAt(arms, i - 1);
            const yes = this.statement(arm.body);
            if (arm.otherwise) {
                ways = yes;
            }
            for (let k = rowCount(arm.keys); k > 0; k -= 1) {
                const key = rowAt(arm.keys, k - 1);
                // The last key still evaluates even when its miss is impossible.
                ways = ways === 0 ? then(this.value(key.test), next, yes) : this.decision(key.test, yes, ways);
            }
        }
        return then(this.value(form.subject), next, ways);
    }

    private decision(id: ExpressionId, yes: uint32, no: uint32): uint32 {
        const test = this.value(id);
        const known = this.rows.known.test(this.rows.expressions, id);
        if (known !== null) {
            return then(test, next, known ? yes : no);
        }
        if (this.rows.known.open(this.rows.expressions, id)) {
            return then(test, next, yes | no);
        }
        let both: uint32 = 0;
        for (let i: uint32 = 0; i < every; i += 1) {
            for (let k: uint32 = 0; k < every; k += 1) {
                if (has(yes, i) && has(no, k)) {
                    both = both | only(i | k);
                }
            }
        }
        return then(test, next, both);
    }

    private loop(form: Loop): uint32 {
        const before = form.initializer === null ? only(next) : this.statement(form.initializer);
        const test = form.test === null ? only(next) : this.value(form.test);
        const body = this.statement(form.body);
        const step = form.step === null ? only(next) : this.statement(form.step);
        const known = form.test === null ? true : this.rows.known.test(this.rows.expressions, form.test);
        const open = form.test !== null && this.rows.known.open(this.rows.expressions, form.test);
        if (form.late) {
            const last = open
                ? only(next) | only(breaks)
                : only(known === null ? next | breaks : known ? next : breaks);
            const ways = then(then(body, continues, only(next)), next, then(test, next, last));
            return then(before, next, repeated(ways, false));
        }
        const round = then(then(body, continues, only(next)), next, step);
        let ways: uint32 = known !== null && !known ? only(next) : repeated(round, known === null && !open);
        if (open) {
            ways = ways | only(next);
        }
        const all = then(before, next, then(test, next, ways));
        return form.initializer !== null && this.rows.holds(form.initializer) ? released(all) : all;
    }

    // Each round begins with a step that can end the loop.
    private iteration(form: Iteration): uint32 {
        const source = this.value(form.source);
        const body = this.statement(form.body);
        const ways = repeated(then(body, continues, only(next)), true);
        const all = asks(form.bound) ? then(only(next | fails), next, ways) : ways;
        return then(source, next, form.holds ? released(all) : all);
    }

    private guarded(form: Protect): uint32 {
        let ways = this.statement(form.body);
        if (form.handler !== null) {
            ways = then(ways, fails, this.statement(form.handler.body));
        }
        return form.finalizer === null ? ways : then(this.statement(form.finalizer), next, ways);
    }

    private sequence(form: Sequence): uint32 {
        let ways = only(next);
        let at = form.count;
        // From the last one, so that what follows a declaration is released with it.
        while (at !== 0) {
            at -= 1;
            const child = this.rows.child(form, at);
            ways = then(this.statement(child), next, this.rows.holds(child) ? released(ways) : ways);
        }
        return ways;
    }

    statement(id: StatementId): uint32 {
        const ways = this.action(id);
        return this.rows.leaks(id) || this.rows.renews(id) ? then(ways, next, only(next | fails)) : ways;
    }

    private action(id: StatementId): uint32 {
        const form = this.rows.statements.at(id).action;
        if (is<Sequence>(form)) {
            return this.sequence(form);
        }
        if (is<Branch>(form)) {
            return this.branch(form);
        }
        if (is<SwitchChoice>(form)) {
            return this.choice(form);
        }
        if (is<Loop>(form)) {
            return this.loop(form);
        }
        if (is<Iteration>(form)) {
            return this.iteration(form);
        }
        if (is<Relaying>(form)) {
            return then(this.value(form.source), next, only(next | fails));
        }
        if (is<Protect>(form)) {
            return this.guarded(form);
        }
        // A jump over a loop counts as a way that does not reach the end.
        if (is<Break>(form)) {
            return only(form.loops === 0 ? breaks : 0);
        }
        if (is<Continue>(form)) {
            return only(form.loops === 0 ? continues : 0);
        }
        if (is<Return>(form)) {
            return form.value === null ? only(0) : then(this.value(form.value), next, only(0));
        }
        if (is<Throw>(form)) {
            return then(this.value(form.value), next, only(fails));
        }
        if (is<Declaration>(form)) {
            return form.initializer === null ? only(next) : this.value(form.initializer);
        }
        if (is<Evaluation>(form)) {
            return this.value(form.expression);
        }
        if (is<Unpacking>(form)) {
            return this.value(form.source);
        }
        if (is<UnpackingList>(form)) {
            return this.value(form.source);
        }
        if (is<Splitting>(form)) {
            return this.value(form.call);
        }
        if (is<Expecting>(form)) {
            return only(is<Id<Local>>(form.limit) ? next | fails : next);
        }
        if (is<Combine>(form)) {
            return this.value(form.call);
        }
        if (is<Store>(form)) {
            return this.written(form.target, form.value);
        }
        if (is<Settling>(form)) {
            const known = this.rows.known.test(this.rows.expressions, form.test);
            const value = this.value(form.store.value);
            const ways = known === null ? only(next) | value : known === form.when ? value : only(next);
            return then(this.value(form.store.target), next, ways);
        }
        if (is<Update>(form)) {
            const ways = this.written(form.target, form.value);
            return form.fails ? then(ways, next, only(next | fails)) : ways;
        }
        if (is<Extend>(form)) {
            return this.written(form.target, form.value);
        }
        return this.value(form.value);
    }
}

// Whether some outcome of the open tests does not reach the end of the body.
export function avoidable(context: Context, rows: TypedRows, root: StatementId): boolean {
    const endings = new Endings(rows, context.headers);
    const ways = endings.statement(root);
    for (let i: uint32 = 0; i < every; i += 1) {
        if (has(ways, i) && !leads(i, next)) {
            return true;
        }
    }
    return false;
}
