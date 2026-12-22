import { Id } from "../base/id.js";
import { PairIndex } from "../base/pair-index.js";
import { issueFIELD06, issueLOAN01 } from "../diagnostics/codes.js";
import { chargeFlow } from "../diagnostics/dimensions.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { Facts } from "../flow/facts.js";
import { type Merge, Paths } from "../flow/paths.js";
import type { Declaration, DeclarationId } from "../names/declaration.js";
import { is, move, type borrow, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { Field } from "../syntax/declaration.js";
import { kindNever } from "../types/domains.js";
import { ownedPassing } from "../types/type-rows.js";
import type { TypedRows } from "./body.js";
import type { Context } from "./context.js";
import { Building, type ExpressionId, Projection } from "./expressions.js";
import { Branch, Break, Continue, Declaration as Local, Evaluation, Loop, Return, Sequence, type StatementId,
    Store, Update } from "./statements.js";
import { Grant } from "./transfers.js";

// Absence means that no path installed the field. Paths calls merge only on unequal facts.
class Fill implements ImplicitlyCopyable {}

function filled(): Id<Fill> { return new Id<Fill>(0); }
function partial(): Id<Fill> { return new Id<Fill>(1); }

class Join implements Merge<Declaration, Fill> {
    merge(this: mut<Join>, _key: DeclarationId, _left: Id<Fill> | null, _right: Id<Fill> | null): Id<Fill> | null {
        return partial();
    }
}

class Exits {
    next: Paths<Declaration, Fill>;
    done: Paths<Declaration, Fill>;

    constructor(mark: uint32) {
        this.next = new Paths<Declaration, Fill>(mark);
        this.done = new Paths<Declaration, Fill>(mark);
    }
}

class Installation {
    private readonly context: borrow<Context, context>;
    private readonly rows: borrow<TypedRows, rows>;
    private cells: mut<PairIndex, cells>;
    private facts: Facts<Declaration, Fill>;
    private join: Join;

    constructor(context: Context, rows: TypedRows, cells: mut<PairIndex>) {
        this.context = context;
        this.rows = rows;
        this.cells = cells;
        this.facts = new Facts<Declaration, Fill>();
        this.join = new Join();
    }

    private store(this: mut<Installation>, action: Store, reports: mut<Reports>): void {
        const rows: borrow<TypedRows> = this.rows;
        const target = rows.expressions.at(action.target);
        const part = target.meaning;
        if (!is<Projection>(part) || !is<Building>(rows.expressions.at(part.base).meaning)) return;
        const access = part.rights;
        if (access.writable && access.content.owned()) return;
        const syntax = this.context.bindings.syntax();
        const previous = this.facts.get(part.field);
        if (previous !== null) {
            const field = syntax.production(this.context.bindings.definition(part.field));
            const frozen = is<Field>(field) && field.frozen;
            if (frozen || previous.same(partial()) || access.content.read()) {
                const code = !frozen && previous.same(partial()) ? issueLOAN01 : issueFIELD06;
                reports.report(Finding.plain(code, syntax.span(target.node), syntax.span(access.site)));
                return;
            }
        }
        const mode = previous === null ? access.content : ownedPassing;
        const grant = new Grant(mode, target.type, null);
        if (!grant.accepts(this.context, rows, rows.expressions.at(action.value), reports)) return;
        if (previous !== null) return;
        if (!mode.owned()) this.cells.insert(action.target.position, 0, action.target.position);
        this.facts.set(part.field, filled());
    }

    private completes(id: ExpressionId): boolean {
        return !this.context.headers.types().kind(this.rows.expressions.at(id).type).same(kindNever);
    }

    private branch(this: mut<Installation>, action: Branch, exits: mut<Exits>, reports: mut<Reports>): boolean {
        if (!this.completes(action.test)) return false;
        const known = this.rows.known.test(this.rows.expressions, action.test);
        let end = new Paths<Declaration, Fill>(this.facts.mark());
        if ((known === null || known) && this.walk(action.yes, exits, reports)) end.collect(this.facts, this.join);
        this.facts.undo(end.mark);
        if ((known === null || !known) && (action.no === null || this.walk(action.no, exits, reports))) {
            end.collect(this.facts, this.join);
        }
        return end.resume(this.facts);
    }

    private loop(this: mut<Installation>, action: Loop, outer: mut<Exits>, reports: mut<Reports>): boolean {
        if (action.initializer !== null && !this.walk(action.initializer, outer, reports)) return false;
        const test = action.test;
        if (test !== null && !this.completes(test)) return false;
        const known = test === null ? true : this.rows.known.test(this.rows.expressions, test);
        if (known !== null && !known) return true;
        const mark = this.facts.mark();
        let start = new Paths<Declaration, Fill>(mark);
        start.collect(this.facts, this.join);
        // Stores only add fields. A changed header has a possibly repeated first store.
        while (true) {
            let exits = new Exits(mark);
            if (known === null) exits.done.collect(this.facts, this.join);
            if (this.walk(action.body, exits, reports)) exits.next.collect(this.facts, this.join);
            if (reports.hasErrors() || reports.stopped()) return false;
            const again = exits.next.resume(this.facts)
                && (action.step === null || this.walk(action.step, exits, reports));
            if (!again || !start.collect(this.facts, this.join)) return exits.done.resume(this.facts);
            start.resume(this.facts);
        }
    }

    walk(this: mut<Installation>, id: StatementId, exits: mut<Exits>, reports: mut<Reports>): boolean {
        const row = this.rows.statements.at(id);
        const action = row.action;
        if (!reports.admitWork(chargeFlow, 1, this.context.bindings.syntax().span(row.node))) return false;
        if (is<Branch>(action)) return this.branch(action, exits, reports);
        if (is<Loop>(action)) return this.loop(action, exits, reports);
        if (is<Sequence>(action)) {
            for (let i: uint32 = 0; i < action.count; i += 1) {
                const child = this.rows.child(action, i);
                if (!this.walk(child, exits, reports)) return false;
            }
        } else if (is<Break>(action)) {
            exits.done.collect(this.facts, this.join);
            return false;
        } else if (is<Continue>(action)) {
            exits.next.collect(this.facts, this.join);
            return false;
        } else if (is<Return>(action)) return false;
        else if (is<Store>(action)) {
            if (!this.completes(action.value)) return false;
            this.store(action, reports);
        } else if (is<Update>(action)) return this.completes(action.value);
        else if (is<Evaluation>(action)) return this.completes(action.expression);
        else if (is<Local>(action) && action.initializer !== null) return this.completes(action.initializer);
        return !reports.stopped();
    }
}

export function installations(context: Context, rows: mut<TypedRows>, root: StatementId, reports: mut<Reports>): void {
    let cells = new PairIndex();
    let exits = new Exits(0);
    let check = new Installation(context, rows, cells);
    check.walk(root, exits, reports);
    rows.installations = move(cells);
}
