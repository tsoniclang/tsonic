import { Id } from "../../../base/identity/id.js";
import { IdList } from "../../../base/identity/list.js";
import { zeros, type Uint32Vector } from "../../../base/identity/uint32-vector.js";
import type { Verified } from "../../../core/bodies/verified.js";
import {
    Action,
    type ActionId,
    Context,
    FirstStore,
    Install,
    Possible,
    Replace,
    Flag,
    FlagChange,
    Start,
    type StartId,
} from "../../../core/bodies/release.js";
import type { ScopeId } from "../../../core/storage/marks.js";
import { type borrow, is, move, type mut, type uint32 } from "../../../platform/core.js";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "../../../platform/list.js";
import { Store, Update } from "../../../core/bodies/statements.js";
import type { Child } from "../../../core/bodies/links.js";
import { StatementRef } from "../../../core/bodies/structure.js";
import { completed } from "./signals.js";
import type { Actions } from "./exits.js";

// Most points have no changes. They share the empty run at index zero.
class Groups<T> {
    private index: Uint32Vector;
    private rows: List<IdList<T>>;

    constructor(count: uint32) {
        this.index = zeros(count);
        this.rows = createList<IdList<T>>();
        appendRow(this.rows, new IdList<T>());
    }

    add(this: mut<Groups<T>>, at: uint32, id: Id<T>): void {
        let position = this.index.at(at);
        if (position === 0) {
            position = rowCount(this.rows);
            this.index.replace(at, position);
            appendRow(this.rows, new IdList<T>());
        }
        editRow(this.rows, position).append(id);
    }

    at(position: uint32): borrow<IdList<T>, this> {
        return rowAt(this.rows, this.index.at(position));
    }
}

// A plain initialization commits at its own write. There is no displaced
// owner and no separate replacement operation for a writer to perform.
function initializations(code: Verified, completions: mut<Uint32Vector>): Uint32Vector {
    let direct = zeros(code.startCount());
    const tree = code.body.structure();
    for (let i: uint32 = 0; i < code.startCount(); i += 1) {
        const id = new Id<Start>(i);
        const start = code.start(id);
        const at = start.site;
        const answer = code.answer(id);
        if (!is<Replace>(at) || !is<Possible>(answer) || !is<FirstStore>(code.replaced(id))) {
            continue;
        }
        const node = tree.link(at.write).point.node;
        if (is<StatementRef>(node)) {
            const row = rowAt(tree.statements, node.position);
            if (is<Store<Child> | Update<Child>>(row.kind)) {
                continue;
            }
        }
        const first = code.route(answer.route).first;
        if (first === null || code.exits(id).count !== 0) {
            continue;
        }
        const action = code.action(first);
        const work = action.work;
        if (!is<Install>(work) || !work.write.same(at.write) || action.then !== null || is<Possible>(action.failure)) {
            continue;
        }
        const owner = completed(code, at.write, new Context(start.waiting, start.closing));
        if (owner !== null && is<Possible>(code.answer(owner))) {
            direct.replace(i, owner.position + 1);
            completions.replace(first.position, owner.position + 1);
        }
    }
    return move(direct);
}

export class Initializations {
    private readonly direct: Uint32Vector;
    private readonly completions: Uint32Vector;

    constructor(code: Verified) {
        let completions = zeros(code.actionCount());
        this.direct = initializations(code, completions);
        this.completions = move(completions);
    }

    owner(at: StartId | ActionId): StartId | null {
        const to = is<Id<Start>>(at) ? this.direct.at(at.position) : this.completions.at(at.position);
        return to === 0 ? null : new Id<Start>(to - 1);
    }
}

// Arrival order tests presence. Change arrival bits before updating presence,
// including the clear before a failing end.
export class Flags {
    private scopes: Groups<Flag>;
    private starts: Groups<FlagChange>;
    private steps: Groups<FlagChange>;

    constructor(code: Verified, actions: Actions, initial: Initializations) {
        this.scopes = new Groups<Flag>(code.body.scopeCount());
        this.starts = new Groups<FlagChange>(code.facts.starts.count());
        this.steps = new Groups<FlagChange>(code.facts.actions.count());
        for (let i: uint32 = 0; i < code.facts.flags.count(); i += 1) {
            if (!actions.reads(i)) {
                continue;
            }
            const id = new Id<Flag>(i);
            this.scopes.add(code.flag(id).scope.position, id);
        }
        this.collect(code, actions, initial, true);
        this.collect(code, actions, initial, false);
    }

    private collect(
        this: mut<Flags>,
        code: Verified,
        actions: Actions,
        initial: Initializations,
        guarded: boolean,
    ): void {
        for (let i: uint32 = 0; i < code.facts.changes.count(); i += 1) {
            const id = new Id<FlagChange>(i);
            const change = code.change(id);
            const at = change.at;
            if (!is<Id<Start>>(at) || !actions.reads(change.flag.position)) {
                continue;
            }
            if ((change.unless !== null) === guarded) {
                const to = initial.owner(at);
                this.starts.add(to === null ? at.position : to.position, id);
            }
        }
        for (let i: uint32 = 0; i < code.facts.actions.count(); i += 1) {
            const run = code.action(new Id<Action>(i)).changes;
            for (let j: uint32 = 0; j < run.count; j += 1) {
                const id = code.at(run, j);
                const change = code.change(id);
                if (!actions.reads(change.flag.position)) {
                    continue;
                }
                if ((change.unless !== null) === guarded) {
                    const to = initial.owner(new Id<Action>(i));
                    if (to === null) {
                        this.steps.add(i, id);
                    } else {
                        this.starts.add(to.position, id);
                    }
                }
            }
        }
    }

    flags(scope: ScopeId): borrow<IdList<Flag>, this> {
        return this.scopes.at(scope.position);
    }

    changes(at: StartId | ActionId): borrow<IdList<FlagChange>, this> {
        if (is<Id<Action>>(at)) {
            return this.steps.at(at.position);
        }
        return this.starts.at(at.position);
    }
}
