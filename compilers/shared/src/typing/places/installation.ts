import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { issueFIELD06, issueLOAN01 } from "../../diagnostics/codes.js";
import { chargeFlow } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { Facts } from "../../flow/facts.js";
import { type Merge, Paths } from "../../flow/paths.js";
import { type Passage, routeBreak, routeContinue, routeError, routeReturn, Routes } from "../../flow/routes.js";
import type { Declaration, DeclarationId } from "../../names/declarations/declaration.js";
import { Error, is, move, type borrow, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { rowAt, rowCount } from "../../platform/list.js";
import { FieldHeader } from "../../signatures/types/publication.js";
import { kindNever } from "../../types/domains/domains.js";
import { ownedPassing } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { Building, type ExpressionId, Projection } from "../rows/expressions.js";
import {
    Branch,
    SwitchChoice,
    Break,
    Continue,
    Declaration as Local,
    Evaluation,
    Iteration,
    Loop,
    Protect,
    Relaying,
    Return,
    Sequence,
    type StatementId,
    asks,
    Combine,
    Expecting,
    Splitting,
    Settling,
    Store,
    Throw,
    Extend,
    Unpacking,
    UnpackingList,
    type Update,
    Yielding,
} from "../rows/statements.js";
import type { Local as Variable } from "../rows/locals.js";
import { Grant } from "./transfers.js";

// Absence means that no path installed the field. Paths calls merge only on unequal facts.
class Fill implements ImplicitlyCopyable {}

function filled(): Id<Fill> {
    return new Id<Fill>(0);
}
function partial(): Id<Fill> {
    return new Id<Fill>(1);
}

class Join implements Merge<Declaration, Fill>, Passage<Declaration, Fill> {
    // The next statement pays for the joins before it.
    work: uint32;

    constructor() {
        this.work = 0;
    }

    admit(this: mut<Join>, work: uint32): boolean {
        this.work += work;
        return true;
    }

    // Fields are only added. So a finalizer changes only what no waiting path has stored.
    both(this: mut<Join>, _key: DeclarationId, path: Id<Fill>, _end: Id<Fill>): Id<Fill> {
        return path;
    }

    merge(this: mut<Join>, _key: DeclarationId, _left: Id<Fill> | null, _right: Id<Fill> | null): Id<Fill> | null {
        return partial();
    }
}

class Installation {
    private readonly context: borrow<Context, context>;
    private readonly rows: borrow<TypedRows, rows>;
    private cells: mut<PairIndex, cells>;
    // The stores that are refused. Another round of a loop does not report them again.
    private refused: mut<PairIndex, refused>;
    valid: boolean;
    private facts: Facts<Declaration, Fill>;
    private join: Join;
    private exits: Routes<Declaration, Fill>;

    constructor(context: Context, rows: TypedRows, cells: mut<PairIndex>, refused: mut<PairIndex>) {
        this.context = context;
        this.rows = rows;
        this.cells = cells;
        this.refused = refused;
        this.valid = true;
        this.facts = new Facts<Declaration, Fill>();
        this.join = new Join();
        this.exits = new Routes<Declaration, Fill>();
    }

    private store(this: mut<Installation>, action: Store, reports: mut<Reports>): void {
        const rows: borrow<TypedRows> = this.rows;
        const target = rows.expressions.at(action.target);
        const part = target.meaning;
        if (!is<Projection>(part) || !is<Building>(rows.expressions.at(part.base).meaning)) {
            return;
        }
        const declared = part.field;
        if (declared === null) {
            throw new Error("An object under construction has a class");
        }
        const place = action.target.position;
        if (this.refused.lookup(place, 0) !== null) {
            return;
        }
        const access = part.rights;
        if (access.writable && access.content.owned()) {
            return;
        }
        const syntax = this.context.bindings.syntax();
        const previous = this.facts.get(declared);
        if (previous !== null) {
            const field = this.context.headers.at(declared);
            const frozen = is<FieldHeader>(field) && field.frozen;
            if (frozen || previous.same(partial()) || access.content.read()) {
                const uncertain = !frozen && previous.same(partial());
                const code = uncertain ? issueLOAN01 : issueFIELD06;
                if (uncertain) {
                    this.valid = false;
                }
                this.refused.insert(place, 0, place);
                reports.report(Finding.plain(code, syntax.span(target.node), syntax.span(access.site)));
                return;
            }
        }
        const mode = previous === null ? access.content : ownedPassing;
        const grant = Grant.binding(mode, target.type);
        if (!grant.accepts(this.context, rows, rows.expressions.at(action.value), reports)) {
            this.valid = false;
            this.refused.insert(place, 0, place);
            return;
        }
        if (previous !== null) {
            return;
        }
        if (!mode.owned()) {
            this.cells.insert(place, 0, place);
        }
        this.facts.set(declared, filled());
    }

    // Whether the field has had no value before.
    private first(action: Store): boolean {
        const part = this.rows.expressions.at(action.target).meaning;
        return (
            is<Projection>(part) &&
            is<Building>(this.rows.expressions.at(part.base).meaning) &&
            part.field !== null &&
            this.facts.get(part.field) === null
        );
    }

    // An error leaves with the fields stored before the statement.
    private evaluate(this: mut<Installation>, id: ExpressionId): void {
        if (this.rows.fails(id)) {
            this.exits.go(routeError, this.facts, this.join);
        }
        const type = this.rows.expressions.at(id).type;
        if (this.context.headers.types().kind(type).same(kindNever)) {
            this.exits.active = false;
        }
    }

    // All branches of a chain begin with the same facts, because a test stores nothing.
    private branch(this: mut<Installation>, first: Branch, reports: mut<Reports>): void {
        let end = new Paths<Declaration, Fill>(this.facts.mark());
        let current = first;
        while (true) {
            this.evaluate(current.test);
            if (!this.exits.active) {
                break;
            }
            const known = this.rows.known.test(this.rows.expressions, current.test);
            if (known === null || known) {
                this.walk(current.yes, reports);
                if (this.exits.active) {
                    end.collect(this.facts, this.join);
                }
                this.facts.undo(end.mark);
            }
            this.exits.active = known === null || !known;
            const no = current.no;
            if (!this.exits.active || no === null) {
                break;
            }
            const next = this.rows.statements.at(no).action;
            if (!is<Branch>(next)) {
                this.walk(no, reports);
                break;
            }
            current = next;
        }
        if (this.exits.active) {
            end.collect(this.facts, this.join);
        }
        this.exits.active = end.resume(this.facts);
    }

    private choice(this: mut<Installation>, form: SwitchChoice, reports: mut<Reports>): void {
        this.evaluate(form.subject);
        let end = new Paths<Declaration, Fill>(this.facts.mark());
        const count = rowCount(this.rows.switches.at(form.arms));
        for (let i: uint32 = 0; i < count && this.exits.active; i += 1) {
            const arm = rowAt(this.rows.switches.at(form.arms), i);
            const body = arm.body;
            const otherwise = arm.otherwise;
            const keys = rowCount(arm.keys);
            let matches = false;
            for (let k: uint32 = 0; k < keys && this.exits.active; k += 1) {
                const test = rowAt(rowAt(this.rows.switches.at(form.arms), i).keys, k).test;
                this.evaluate(test);
                if (this.exits.active) {
                    const known = this.rows.known.test(this.rows.expressions, test);
                    matches = matches || known === null || known;
                    this.exits.active = known === null || !known;
                }
            }
            const miss = this.exits.active && !otherwise;
            if (matches || (otherwise && this.exits.active)) {
                this.exits.active = true;
                this.walk(body, reports);
                if (this.exits.active) {
                    end.collect(this.facts, this.join);
                }
                this.facts.undo(end.mark);
            }
            this.exits.active = miss;
        }
        this.exits.active = end.resume(this.facts);
    }

    private loop(this: mut<Installation>, action: Loop, reports: mut<Reports>): void {
        this.exits.openScope();
        if (action.initializer !== null) {
            this.walk(action.initializer, reports);
        }
        this.repeated(action, reports);
        this.exits.closeScope(this.facts, this.join);
    }

    // The test of a loop.
    private ends(this: mut<Installation>, test: ExpressionId | null, known: boolean | null): void {
        if (test !== null) {
            this.evaluate(test);
        }
        if (known === null || !known) {
            this.exits.go(routeBreak, this.facts, this.join);
        }
        if (known !== null && !known) {
            this.exits.active = false;
        }
    }

    private repeated(this: mut<Installation>, action: Loop, reports: mut<Reports>): void {
        const test = action.test;
        const known = test === null ? true : this.rows.known.test(this.rows.expressions, test);
        const mark = this.facts.mark();
        let start = new Paths<Declaration, Fill>(mark);
        if (this.exits.active) {
            start.collect(this.facts, this.join);
        }
        // Stores only add fields. A changed header has a possibly repeated first store.
        while (this.exits.active) {
            this.exits.openLoop(mark);
            if (!action.late) {
                this.ends(test, known);
            }
            if (this.exits.active) {
                this.walk(action.body, reports);
            }
            this.exits.step(this.facts, this.join);
            if (action.late && this.exits.active) {
                this.ends(test, known);
            }
            if (this.exits.active && action.step !== null) {
                this.walk(action.step, reports);
            }
            const again = this.exits.active && start.collect(this.facts, this.join);
            this.exits.closeLoop(this.facts, again);
            if (!again) {
                return;
            }
            start.resume(this.facts);
        }
    }

    private iteration(this: mut<Installation>, action: Iteration, reports: mut<Reports>): void {
        this.evaluate(action.source);
        this.exits.openScope();
        if (action.holds) {
            this.exits.hold();
        }
        this.rounds(action, reports);
        this.exits.closeScope(this.facts, this.join);
    }

    private rounds(this: mut<Installation>, action: Iteration, reports: mut<Reports>): void {
        const mark = this.facts.mark();
        let start = new Paths<Declaration, Fill>(mark);
        if (this.exits.active) {
            start.collect(this.facts, this.join);
        }
        while (this.exits.active) {
            this.exits.openLoop(mark);
            this.exits.go(routeBreak, this.facts, this.join);
            if (asks(action.bound)) {
                this.exits.go(routeError, this.facts, this.join);
            }
            this.walk(action.body, reports);
            this.exits.step(this.facts, this.join);
            const again = this.exits.active && start.collect(this.facts, this.join);
            this.exits.closeLoop(this.facts, again);
            if (!again) {
                return;
            }
            start.resume(this.facts);
        }
    }

    private guarded(this: mut<Installation>, action: Protect, reports: mut<Reports>): void {
        const handler = action.handler;
        const finalizer = action.finalizer;
        this.exits.openGuard(this.facts.mark(), handler !== null, finalizer !== null);
        this.walk(action.body, reports);
        if (handler !== null) {
            this.exits.handler(this.facts, this.join);
            if (this.exits.active) {
                this.walk(handler.body, reports);
            }
        }
        if (finalizer !== null) {
            this.exits.finalizer(this.facts, this.join);
            if (this.exits.active) {
                this.walk(finalizer, reports);
            }
        }
        const none = new IdList<Declaration>();
        this.exits.closeGuard(this.facts, this.join, none, 0);
    }

    private simple(
        this: mut<Installation>,
        action:
            | Local
            | Store
            | Settling
            | Update
            | Extend
            | Combine
            | Evaluation
            | Return
            | Throw
            | Yielding
            | Relaying
            | Unpacking
            | UnpackingList
            | Expecting
            | Splitting,
        reports: mut<Reports>,
    ): void {
        if (is<Local>(action)) {
            if (action.initializer !== null) {
                this.evaluate(action.initializer);
            }
        } else if (is<Evaluation>(action)) {
            this.evaluate(action.expression);
        } else if (is<Unpacking>(action)) {
            this.evaluate(action.source);
        } else if (is<UnpackingList>(action)) {
            this.evaluate(action.source);
        } else if (is<Splitting>(action)) {
            this.evaluate(action.call);
        } else if (is<Expecting>(action)) {
            if (is<Id<Variable>>(action.limit)) {
                this.exits.go(routeError, this.facts, this.join);
            }
        } else if (is<Yielding>(action)) {
            this.evaluate(action.value);
        } else if (is<Relaying>(action)) {
            this.evaluate(action.source);
            this.exits.go(routeError, this.facts, this.join);
        } else if (is<Throw>(action)) {
            this.evaluate(action.value);
            this.exits.leave(routeError, this.facts, this.join);
        } else if (is<Return>(action)) {
            if (action.value !== null) {
                this.evaluate(action.value);
            }
            this.exits.leave(routeReturn, this.facts, this.join);
        } else if (is<Store>(action)) {
            this.evaluate(action.target);
            this.evaluate(action.value);
            if (this.exits.active) {
                this.store(action, reports);
            }
        } else if (is<Settling>(action)) {
            this.evaluate(action.store.target);
            const before = this.exits.active;
            this.evaluate(action.store.value);
            // Without the value it goes on.
            this.exits.active = before;
        } else if (is<Combine>(action)) {
            this.evaluate(action.call);
        } else if (is<Extend>(action)) {
            this.evaluate(action.target);
            this.evaluate(action.value);
        } else {
            this.evaluate(action.target);
            this.evaluate(action.value);
        }
    }

    // Only for a statement that control reaches.
    walk(this: mut<Installation>, id: StatementId, reports: mut<Reports>): void {
        const row = this.rows.statements.at(id);
        const action = row.action;
        const work = this.join.work + 1;
        this.join.work = 0;
        if (!reports.admitWork(chargeFlow, work, this.context.bindings.syntax().span(row.node))) {
            this.exits.active = false;
        } else if (is<Branch>(action)) {
            this.branch(action, reports);
        } else if (is<SwitchChoice>(action)) {
            this.choice(action, reports);
        } else if (is<Loop>(action)) {
            this.loop(action, reports);
        } else if (is<Iteration>(action)) {
            this.iteration(action, reports);
        } else if (is<Protect>(action)) {
            this.guarded(action, reports);
        } else if (is<Sequence>(action)) {
            this.exits.openScope();
            for (let i: uint32 = 0; i < action.count && this.exits.active; i += 1) {
                const child = this.rows.child(action, i);
                this.walk(child, reports);
            }
            this.exits.closeScope(this.facts, this.join);
            if (this.rows.holds(id)) {
                this.exits.hold();
            }
        } else if (is<Break>(action)) {
            this.exits.leave(routeBreak.past(action.loops), this.facts, this.join);
        } else if (is<Continue>(action)) {
            this.exits.leave(routeContinue.past(action.loops), this.facts, this.join);
        } else {
            const replaces = this.rows.renews(id) && !(is<Store>(action) && this.first(action));
            this.simple(action, reports);
            if (replaces || this.rows.leaks(id)) {
                this.exits.go(routeError, this.facts, this.join);
            }
            if (this.rows.holds(id)) {
                this.exits.hold();
            }
        }
    }
}

export function installations(
    context: Context,
    rows: mut<TypedRows>,
    root: StatementId,
    reports: mut<Reports>,
): boolean {
    let cells = new PairIndex();
    let refused = new PairIndex();
    let check = new Installation(context, rows, cells, refused);
    check.walk(root, reports);
    const valid = check.valid;
    rows.installations = move(cells);
    rows.refused = move(refused);
    return valid;
}
