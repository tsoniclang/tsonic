import { Id } from "../../src/base/id.js";
import { Finalizer, Handler, Leave, Protect, Scope, ThrowExit } from "../../src/core/control.js";
import { Edge, type EdgeWay, wayClosed, wayCompleted, wayFailed, wayLeft, wayNo, wayReleased, wayYes } from "../../src/core/edge.js";
import { ScopeMark } from "../../src/core/marks.js";
import { OperationRow } from "../../src/core/operation.js";
import { SlotUse } from "../../src/core/slot.js";
import { always, ByArm, ByFlag, Either, Flag, FlagChange, Release, type ReleaseStep, ScopeExit } from "../../src/core/release.js";
import { appendRow, rowAt, rowCount } from "../../src/platform/list.js";
import type { mut, uint32 } from "../../src/platform/core.js";
import { placeAt, slotAt, typeAt } from "./builder.tsonic.js";
import { addSlot, type Draft } from "./bodies.tsonic.js";
import { add, lastBlock } from "./operations.tsonic.js";

// Scopes, and what they release.
export function scope(draft: mut<Draft>): uint32 {
    const mark = draft.code.scopes.add(new ScopeMark());
    draft.scopes.append(mark);
    return mark.position;
}
export function scoped(draft: mut<Draft>, mark: uint32): void {
    const body = lastBlock(draft);
    const outside = draft.scopes.count() - 1;
    draft.scopes.truncate(outside);
    add(draft, new Scope(new Id<ScopeMark>(mark), body));
}
export function protects(draft: mut<Draft>, error: uint32, pending: uint32): void {
    let finalizer: Finalizer | null = null;
    if (pending !== 0) finalizer = new Finalizer(slotAt(pending - 1), lastBlock(draft));
    let handler: Handler | null = null;
    if (error !== 0) handler = new Handler(slotAt(error - 1), lastBlock(draft));
    const body = lastBlock(draft);
    add(draft, new Protect(body, handler, finalizer));
    draft.byHand = true;
}
export function raises(draft: mut<Draft>, error: uint32): void { add(draft, new Leave(new ThrowExit(slotAt(error)))); }
export function errorSlot(draft: mut<Draft>, type: uint32): uint32 { return addSlot(draft, new SlotUse("error"), type, 2).position; }
export function operationCount(draft: Draft): uint32 { return draft.code.operations.count(); }
export function lastOperation(draft: Draft): uint32 { return draft.code.operations.count() - 1; }

// `flag` is one more than a flag, or zero. An arm is one more than a type, and `union` the place that has it.
// The arms were given to `testedArm`. Without them `union` is not used.
export function release(draft: mut<Draft>, source: uint32, type: uint32, flag: uint32, union: uint32): uint32 {
    if (draft.arms.count() !== 0) {
        const run = draft.facts.pool.run(draft.arms);
        draft.arms.clear();
        return draft.facts.releases.add(new Release(placeAt(source), typeAt(type), new ByArm(placeAt(union), run), false)).position;
    }
    if (flag !== 0) return draft.facts.releases.add(new Release(placeAt(source), typeAt(type), new ByFlag(new Id<Flag>(flag - 1)), false)).position;
    return draft.facts.releases.add(new Release(placeAt(source), typeAt(type), always, false)).position;
}
export function plainRelease(draft: mut<Draft>, source: uint32, type: uint32): uint32 {
    return draft.facts.releases.add(new Release(placeAt(source), typeAt(type), always, true)).position;
}
export function either(draft: mut<Draft>, flag: uint32, first: uint32, second: uint32): uint32 {
    const yes = rowAt(draft.runs, first);
    const no = rowAt(draft.runs, second);
    return draft.facts.releases.add(new Either(new Id<Flag>(flag), yes, no)).position;
}
export function step(draft: mut<Draft>, release: uint32): void { draft.released.append(new Id<ReleaseStep>(release)); }
export function steps(draft: mut<Draft>): uint32 {
    const run = draft.facts.pool.run(draft.released);
    draft.released.clear();
    appendRow(draft.runs, run);
    return rowCount(draft.runs) - 1;
}
function way(name: string): EdgeWay {
    if (name === "completed") return wayCompleted;
    if (name === "failed") return wayFailed;
    if (name === "closed") return wayClosed;
    if (name === "left") return wayLeft;
    if (name === "yes") return wayYes;
    return name === "no" ? wayNo : wayReleased;
}
export function exit(draft: mut<Draft>, mark: uint32, operation: uint32, name: string, run: uint32): void {
    const edge = new Edge(new Id<OperationRow>(operation), way(name));
    const list = rowAt(draft.runs, run);
    draft.exits.append(draft.facts.exits.add(new ScopeExit(new Id<ScopeMark>(mark), edge, list)));
}
// All exits of the next scope are there.
export function exits(draft: mut<Draft>): void {
    const run = draft.facts.pool.run(draft.exits);
    draft.exits.clear();
    draft.facts.scopes.append(run);
}
// `unless` is one more than the number of a flag, or zero.
export function change(draft: mut<Draft>, operation: uint32, name: string, unless: uint32): void {
    const edge = new Edge(new Id<OperationRow>(operation), way(name));
    draft.changes.append(draft.facts.changes.add(new FlagChange(edge, unless === 0 ? null : new Id<Flag>(unless - 1))));
}
export function flagSet(draft: mut<Draft>): void {
    draft.set = draft.facts.pool.run(draft.changes);
    draft.changes.clear();
}
export function flagClear(draft: mut<Draft>, scope: uint32, start: boolean): void {
    const clear = draft.facts.pool.run(draft.changes);
    draft.changes.clear();
    const set = draft.set;
    if (set === null) return;
    draft.facts.flags.add(new Flag(new Id<ScopeMark>(scope), start, set, clear));
}
export function operationFacts(draft: mut<Draft>, previous: uint32, completes: boolean): void {
    draft.byHand = true;
    draft.previous.append(previous);
    draft.completes.append(completes ? 1 : 0);
}
