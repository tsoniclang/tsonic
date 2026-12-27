import { Id } from "../../../base/identity/id.js";
import { IdList } from "../../../base/identity/list.js";
import type { Verified } from "../../../core/bodies/verified.js";
import { Action, type ActionId, Flag, FlagChange } from "../../../core/bodies/release.js";
import { Start, type StartId } from "../../../core/bodies/ways.js";
import type { ScopeId } from "../../../core/storage/marks.js";
import { type borrow, is, move, type uint32 } from "../../../platform/core.js";
import { appendRow, createList, editRow, type List, rowAt } from "../../../platform/list.js";
import type { Actions } from "./exits.js";

function groups<T>(count: uint32): List<IdList<T>> {
    let result = createList<IdList<T>>();
    for (let i: uint32 = 0; i < count; i += 1) appendRow(result, new IdList<T>());
    return move(result);
}

// Sample guards on entry. A retained bit keeps its ordered changes,
// including the clear before a failing end and every read of unless.
export class Flags {
    private scopes: List<IdList<Flag>>;
    private starts: List<IdList<FlagChange>>;
    private steps: List<IdList<FlagChange>>;

    constructor(code: Verified, actions: Actions) {
        this.scopes = groups<Flag>(code.body.rows.scopes.count());
        this.starts = groups<FlagChange>(code.facts.starts.count());
        this.steps = groups<FlagChange>(code.facts.actions.count());
        for (let i: uint32 = 0; i < code.facts.flags.count(); i += 1) {
            if (!actions.reads(i)) continue;
            const id = new Id<Flag>(i);
            editRow(this.scopes, code.flag(id).scope.position).append(id);
        }
        for (let pass: uint32 = 0; pass < 2; pass += 1) {
            for (let i: uint32 = 0; i < code.facts.changes.count(); i += 1) {
                const id = new Id<FlagChange>(i);
                const change = code.change(id);
                const at = change.at;
                if (!is<Id<Start>>(at) || !actions.reads(change.flag.position)) continue;
                if ((change.unless === null) === (pass === 1)) editRow(this.starts, at.position).append(id);
            }
            for (let i: uint32 = 0; i < code.facts.actions.count(); i += 1) {
                const run = code.action(new Id<Action>(i)).changes;
                for (let j: uint32 = 0; j < run.count; j += 1) {
                    const id = code.at(run, j);
                    const change = code.change(id);
                    if (!actions.reads(change.flag.position)) continue;
                    if ((change.unless === null) === (pass === 1)) editRow(this.steps, i).append(id);
                }
            }
        }
    }

    flags(scope: ScopeId): borrow<IdList<Flag>, this> { return rowAt(this.scopes, scope.position); }

    changes(at: StartId | ActionId): borrow<IdList<FlagChange>, this> {
        if (is<Id<Action>>(at)) return rowAt(this.steps, at.position);
        return rowAt(this.starts, at.position);
    }
}
