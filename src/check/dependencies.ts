import { issueLOOP02 } from "../diagnostics/codes.js";
import { chargeFlow } from "../diagnostics/dimensions.js";
import { type NodeId } from "../syntax/node.js";
import { type TypeId } from "../types/type-rows.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import type { Span } from "../source/span.js";
import { move, Error, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../base/pair-index.js";

class Feedback implements ImplicitlyCopyable {
    private readonly code: uint32;

    constructor(code: uint32) {
        if (code > 2) throw new Error("Invalid iteration feedback");
        this.code = code;
    }

    stable(): boolean { return this.code === 0; }
    repeat(): boolean { return this.code === 1; }
    cycle(): boolean { return this.code === 2; }
}

export type { Feedback };
export const stableRound = new Feedback(0);
export const repeatRound = new Feedback(1);
const choiceCycle = new Feedback(2);

export class InputId implements ImplicitlyCopyable {
    readonly slot: uint32;
    constructor(slot: uint32) { this.slot = slot; }
}

export class View implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly test: Span | null;
    readonly inputs: InputId | null;

    constructor(type: TypeId, test: Span | null, inputs: InputId | null) {
        this.type = type;
        this.test = test;
        this.inputs = inputs;
    }

    sameInputs(other: View): boolean {
        if (this.type.position !== other.type.position) return false;
        if (this.inputs === null) return other.inputs === null;
        return other.inputs !== null && this.inputs.slot === other.inputs.slot;
    }
}

class Inputs {
    readonly call: uint32 | null;
    readonly left: InputId | null;
    right: InputId | null;
    seen: uint32 | null;

    constructor(call: uint32 | null, left: InputId | null, right: InputId | null) {
        this.seen = null;
        this.call = call;
        this.left = left;
        this.right = right;
    }
}

class Pending {
    readonly node: NodeId;
    readonly site: Span;
    readonly reads: List<View>;
    cause: uint32 | null;
    test: Span | null;
    entered: boolean;

    constructor(node: NodeId, site: Span, reads: owned<List<View>>) {
        this.cause = null;
        this.test = null;
        this.entered = false;
        this.node = node;
        this.site = site;
        this.reads = move(reads);
    }
}

export class Dependencies {
    private settled: PairIndex;
    private waiting: List<Pending>;
    private inputs: List<Inputs>;

    constructor() {
        this.settled = new PairIndex();
        this.waiting = createList<Pending>();
        this.inputs = createList<Inputs>();
    }

    mark(): uint32 { return rowCount(this.waiting); }
    size(): uint32 { return rowCount(this.inputs); }

    rewind(this: mut<Dependencies>, mark: uint32, size: uint32): void {
        while (rowCount(this.waiting) > mark) popRow(this.waiting);
        while (rowCount(this.inputs) > size) popRow(this.inputs);
    }

    private append(this: mut<Dependencies>, inputs: owned<Inputs>): InputId {
        const key = new InputId(rowCount(this.inputs));
        appendRow(this.inputs, move(inputs));
        return key;
    }

    header(this: mut<Dependencies>, previous: InputId | null): InputId {
        return this.append(new Inputs(null, previous, null));
    }

    link(this: mut<Dependencies>, header: InputId, back: InputId | null): void {
        if (back !== null && back.slot !== header.slot) editRow(this.inputs, header.slot).right = back;
    }

    join(this: mut<Dependencies>, left: InputId | null, right: InputId | null): InputId | null {
        if (left === null) return right;
        if (right === null) return left;
        if (left.slot === right.slot) return right;
        return this.append(new Inputs(null, left, right));
    }

    open(node: NodeId): boolean { return this.settled.lookup(node.position, 0) === null; }

    defer(this: mut<Dependencies>, node: NodeId, site: Span, reads: owned<List<View>>): InputId {
        const ordinal = rowCount(this.waiting);
        appendRow(this.waiting, new Pending(node, site, move(reads)));
        return this.append(new Inputs(ordinal, null, null));
    }

    private resolve(this: mut<Dependencies>, index: uint32, reports: mut<Reports>): boolean {
        let choice = editRow(this.waiting, index);
        let stack = createList<InputId>();
        for (let slot: uint32 = 0; slot < rowCount(choice.reads); slot += 1) {
            const read = rowAt(choice.reads, slot);
            if (read.inputs === null || read.test === null) throw new Error("Unqualified flow dependency");
            appendRow(stack, read.inputs);
            while (rowCount(stack) !== 0) {
                if (!reports.admitWork(chargeFlow, 1, choice.site)) return false;
                let inputs = editRow(this.inputs, popRow(stack).slot);
                if (inputs.seen !== null && inputs.seen === index) continue;
                inputs.seen = index;
                if (inputs.call !== null) {
                    choice.cause = inputs.call;
                    choice.test = read.test;
                    return true;
                }
                if (inputs.left !== null) appendRow(stack, inputs.left);
                if (inputs.right !== null) appendRow(stack, inputs.right);
            }
        }
        return true;
    }

    solve(this: mut<Dependencies>, reports: mut<Reports>): Feedback | null {
        if (rowCount(this.waiting) === 0) return stableRound;
        let released = false;
        for (let index: uint32 = 0; index < rowCount(this.waiting); index += 1) {
            if (!this.resolve(index, reports)) return null;
            const choice = rowAt(this.waiting, index);
            if (choice.cause !== null) continue;
            this.settled.insert(choice.node.position, 0, 0);
            released = true;
        }
        return released ? repeatRound : choiceCycle;
    }

    diagnose(this: mut<Dependencies>, reports: mut<Reports>): boolean {
        let index: uint32 = 0;
        while (!rowAt(this.waiting, index).entered) {
            let edge = editRow(this.waiting, index);
            if (!reports.admitWork(chargeFlow, 1, edge.site)) return false;
            edge.entered = true;
            if (edge.cause === null) throw new Error("Missing selection dependency");
            index = edge.cause;
        }
        const first = index;
        while (true) {
            const edge = rowAt(this.waiting, index);
            if (edge.test === null || edge.cause === null) throw new Error("Broken selection cycle");
            let trail = createList<Span>();
            appendRow(trail, edge.test);
            if (!reports.report(Finding.traced(issueLOOP02, edge.site, rowAt(this.waiting, edge.cause).site, move(trail)))) return false;
            index = edge.cause;
            if (index === first) return true;
        }
    }
}
