import { Id } from "../../../base/identity/id.js";
import { IdList } from "../../../base/identity/list.js";
import { zeros, type Uint32Vector } from "../../../base/identity/uint32-vector.js";
import type { Verified } from "../../../core/bodies/verified.js";
import { Action, type ActionId, Flag, FlagChange, Start, type StartId } from "../../../core/bodies/release.js";
import type { ScopeId } from "../../../core/storage/marks.js";
import { type borrow, is, type mut, type uint32 } from "../../../platform/core.js";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "../../../platform/list.js";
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

// Arrival order tests presence. Change arrival bits before updating presence,
// including the clear before a failing end.
export class Flags {
    private scopes: Groups<Flag>;
    private starts: Groups<FlagChange>;
    private steps: Groups<FlagChange>;

    constructor(code: Verified, actions: Actions) {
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
        this.collect(code, actions, true);
        this.collect(code, actions, false);
    }

    private collect(this: mut<Flags>, code: Verified, actions: Actions, guarded: boolean): void {
        for (let i: uint32 = 0; i < code.facts.changes.count(); i += 1) {
            const id = new Id<FlagChange>(i);
            const change = code.change(id);
            const at = change.at;
            if (!is<Id<Start>>(at) || !actions.reads(change.flag.position)) {
                continue;
            }
            if ((change.unless !== null) === guarded) {
                this.starts.add(at.position, id);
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
                    this.steps.add(i, id);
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
