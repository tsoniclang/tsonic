import type { mut, uint32 } from "../platform/core.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
import { DeclarationId, NodeId } from "./ids.js";

export class NodeList {
    private slots: Uint32Vector;

    constructor() { this.slots = new Uint32Vector(0xffff_ffff); }

    count(): uint32 { return this.slots.count(); }
    at(position: uint32): NodeId { return new NodeId(this.slots.at(position)); }
    append(this: mut<NodeList>, node: NodeId): void { this.slots.append(node.index()); }
    truncate(this: mut<NodeList>, count: uint32): void { this.slots.truncate(count); }
    pop(this: mut<NodeList>): NodeId { return new NodeId(this.slots.pop()); }
}

export class DeclarationList {
    private slots: Uint32Vector;

    constructor() { this.slots = new Uint32Vector(0xffff_ffff); }

    count(): uint32 { return this.slots.count(); }
    at(position: uint32): DeclarationId { return new DeclarationId(this.slots.at(position)); }
    append(this: mut<DeclarationList>, declaration: DeclarationId): void { this.slots.append(declaration.index()); }
    clear(this: mut<DeclarationList>): void { this.slots.clear(); }

    truncate(this: mut<DeclarationList>, count: uint32): void { this.slots.truncate(count); }

    reverse(this: mut<DeclarationList>): void { this.reverseFrom(0); }

    reverseFrom(this: mut<DeclarationList>, start: uint32): void {
        let first = start;
        let end = this.slots.count();
        while (end - first > 1) {
            end -= 1;
            const left = this.slots.at(first);
            const right = this.slots.at(end);
            this.slots.replace(first, right);
            this.slots.replace(end, left);
            first += 1;
        }
    }
}
