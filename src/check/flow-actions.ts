import { actBreak, actContinue, type ActionKind } from "./action-kinds.js";
import { type BranchOutcome, type ExitReason, exitBreak, exitContinue } from "./control.js";
import type { Holding } from "./continuations.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../platform/list.js";
import type { Span } from "../source/span.js";
import type { Place } from "./places.js";
import { type NodeId } from "../syntax/node.js";
import { type TypeId } from "../types/type-rows.js";
import { Error, type borrow, type ImplicitlyCopyable, invalidRange, move, type mut, type owned, type uint32 } from "../platform/core.js";

export function jumpKind(exit: ExitReason): ActionKind {
    if (exit.same(exitBreak)) return actBreak;
    if (exit.same(exitContinue)) return actContinue;
    throw new Error("Expected loop transfer");
}

export class Suspension {
    private active: boolean;
    private live: List<Holding> | null;

    constructor() {
        this.active = false;
        this.live = null;
    }

    reach(this: mut<Suspension>): void {
        if (this.active) throw new Error("Repeated suspension");
        this.active = true;
    }
    reached(): boolean { return this.active; }

    keep(this: mut<Suspension>, holding: Holding): void {
        if (!this.active) throw new Error("Holding on an unreachable suspension");
        if (this.live === null) this.live = createList<Holding>();
        appendRow(this.live, holding);
    }

    count(): uint32 { return this.live === null ? 0 : rowCount(this.live); }

    at(index: uint32): Holding {
        if (this.live === null) invalidRange("Invalid suspension holding");
        return rowAt(this.live, index);
    }
}

export class Jump implements ImplicitlyCopyable {
    readonly target: NodeId;

    constructor(target: NodeId) {
        this.target = target;
    }
}

export class Conditional {
    readonly outcome: BranchOutcome;

    constructor(outcome: BranchOutcome) {
        this.outcome = outcome;
    }
}

export class Coalesce {
    readonly present: TypeId;

    readonly outcome: BranchOutcome;

    constructor(present: TypeId, outcome: BranchOutcome) {
        this.outcome = outcome;
        this.present = present;
    }
}

export class Refinement {
    readonly place: Place;
    readonly whenTrue: TypeId;
    readonly whenFalse: TypeId;
    readonly trueProof: Span | null;
    readonly falseProof: Span | null;

    constructor(place: Place, whenTrue: TypeId, whenFalse: TypeId, trueProof: Span | null,
        falseProof: Span | null) {
        this.trueProof = trueProof;
        this.falseProof = falseProof;
        this.place = place;
        this.whenTrue = whenTrue;
        this.whenFalse = whenFalse;
    }
}

export class Refinements {
    private readonly first: Refinement;
    private additional: List<Refinement> | null;

    constructor(first: owned<Refinement>) {
        this.first = move(first);
        this.additional = null;
    }

    prepend(this: mut<Refinements>, fact: owned<Refinement>): void {
        if (this.additional === null) this.additional = createList<Refinement>();
        appendRow(this.additional, move(fact));
    }

    count(): uint32 { return this.additional === null ? 1 : rowCount(this.additional) + 1; }

    at(index: owned<uint32>): borrow<Refinement> {
        const extra: uint32 = this.additional === null ? 0 : rowCount(this.additional);
        if (index === extra) return this.first;
        if (this.additional === null || index > extra) invalidRange("Invalid branch fact");
        return rowAt(this.additional, extra - index - 1);
    }
}

export class Protection {
    readonly catches: boolean;
    readonly finalizes: boolean;
    readonly resumes: boolean;
    readonly continues: boolean;

    constructor(catches: boolean, finalizes: boolean, resumes: boolean, continues: boolean) {
        this.resumes = resumes;
        this.catches = catches;
        this.finalizes = finalizes;
        this.continues = continues;
    }
}

export class Branch {
    readonly outcome: BranchOutcome;
    readonly refinement: Refinements | null;

    constructor(outcome: BranchOutcome, refinement: owned<Refinements | null>) {
        this.refinement = move(refinement);
        this.outcome = outcome;
    }
}
