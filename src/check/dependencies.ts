import type { NodeId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { Span } from "../model/span.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";

export class InputId {
    readonly slot: uint32;
    constructor(slot: uint32) { this.slot = slot; }
}

export class View {
    readonly kind: "View" = "View";
    readonly type: TypeId;
    readonly test: Span | null;
    readonly inputs: InputId | null;

    constructor(type: TypeId, test: Span | null, inputs: InputId | null) {
        this.type = type;
        this.test = test;
        this.inputs = inputs;
    }
}

class Inputs {
    readonly call: uint32 | null;
    readonly left: InputId | null;
    right: InputId | null;
    seen: uint32 | null = null;

    constructor(call: uint32 | null, left: InputId | null, right: InputId | null) {
        this.call = call;
        this.left = left;
        this.right = right;
    }
}

class Pending {
    readonly node: NodeId;
    readonly site: Span;
    readonly reads: List<View>;
    cause: uint32 | null = null;
    test: Span | null = null;
    entered = false;

    constructor(node: NodeId, site: Span, reads: List<View>) {
        this.node = node;
        this.site = site;
        this.reads = reads;
    }
}

export class Dependencies {
    private readonly settled = new PairIndex();
    private readonly waiting = new List<Pending>();
    private readonly inputs = new List<Inputs>();

    mark(): uint32 { return this.waiting.count(); }
    size(): uint32 { return this.inputs.count(); }

    rewind(this: mut<Dependencies>, mark: uint32, size: uint32): void {
        while (this.waiting.count() > mark) this.waiting.pop();
        while (this.inputs.count() > size) this.inputs.pop();
    }

    private append(this: mut<Dependencies>, inputs: Inputs): InputId {
        const key = new InputId(this.inputs.count());
        this.inputs.append(inputs);
        return key;
    }

    header(this: mut<Dependencies>, previous: InputId | null): InputId {
        return this.append(new Inputs(null, previous, null));
    }

    link(this: mut<Dependencies>, header: InputId, back: InputId | null): void {
        if (back !== null && back.slot !== header.slot) this.inputs.at(header.slot).right = back;
    }

    join(this: mut<Dependencies>, left: InputId | null, right: InputId | null): InputId | null {
        if (left === null || left.slot === right?.slot) return right;
        if (right === null) return left;
        return this.append(new Inputs(null, left, right));
    }

    open(node: NodeId): boolean { return this.settled.lookup(node.index(), 0) === null; }

    defer(this: mut<Dependencies>, node: NodeId, site: Span, reads: List<View>): InputId {
        const ordinal = this.waiting.count();
        this.waiting.append(new Pending(node, site, reads));
        return this.append(new Inputs(ordinal, null, null));
    }

    private resolve(this: mut<Dependencies>, index: uint32, reports: mut<Reports>): boolean {
        const choice = this.waiting.at(index);
        const stack = new List<InputId>();
        for (let slot: uint32 = 0; slot < choice.reads.count(); slot += 1) {
            const read = choice.reads.at(slot);
            if (read.inputs === null || read.test === null) throw new Error("Unqualified flow dependency");
            stack.append(read.inputs);
            while (stack.count() !== 0) {
                if (!reports.admitWork("flow", 1, choice.site)) return false;
                const inputs = this.inputs.at(stack.pop().slot);
                if (inputs.seen === index) continue;
                inputs.seen = index;
                if (inputs.call !== null) {
                    choice.cause = inputs.call;
                    choice.test = read.test;
                    return true;
                }
                if (inputs.left !== null) stack.append(inputs.left);
                if (inputs.right !== null) stack.append(inputs.right);
            }
        }
        return true;
    }

    solve(this: mut<Dependencies>, reports: mut<Reports>): "Ready" | "Repeat" | "Cycle" | null {
        if (this.waiting.count() === 0) return "Ready";
        let released = false;
        for (let index: uint32 = 0; index < this.waiting.count(); index += 1) {
            if (!this.resolve(index, reports)) return null;
            const choice = this.waiting.at(index);
            if (choice.cause !== null) continue;
            this.settled.insert(choice.node.index(), 0, 0);
            released = true;
        }
        return released ? "Repeat" : "Cycle";
    }

    diagnose(this: mut<Dependencies>, reports: mut<Reports>): boolean {
        let index: uint32 = 0;
        while (!this.waiting.at(index).entered) {
            const edge = this.waiting.at(index);
            if (!reports.admitWork("flow", 1, edge.site)) return false;
            edge.entered = true;
            if (edge.cause === null) throw new Error("Missing selection dependency");
            index = edge.cause;
        }
        const first = index;
        do {
            const edge = this.waiting.at(index);
            if (edge.test === null || edge.cause === null) throw new Error("Broken selection cycle");
            if (!reports.report(Finding.selectionCycle(edge.site, this.waiting.at(edge.cause).site, edge.test))) return false;
            index = edge.cause;
        } while (index !== first);
        return true;
    }
}
