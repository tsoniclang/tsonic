import type { mut, uint32 } from "../../platform/core.js";
import { Uint32Vector } from "../identity/uint32-vector.js";

// Edges between numbered nodes. A mark spreads along them until nothing changes.
export class Graph {
    private heads: Uint32Vector;
    private targets: Uint32Vector;
    private rest: Uint32Vector;

    constructor(count: uint32) {
        this.heads = new Uint32Vector(0xffff_ffff);
        this.heads.extend(count);
        this.targets = new Uint32Vector(0xffff_ffff);
        this.rest = new Uint32Vector(0xffff_ffff);
    }

    // Append an isolated node without changing any previous number.
    addNode(this: mut<Graph>): void {
        this.heads.append(0);
    }

    count(): uint32 {
        return this.heads.count();
    }

    connect(this: mut<Graph>, from: uint32, to: uint32): void {
        const prior = this.heads.at(from);
        this.targets.append(to);
        this.rest.append(prior);
        const edge = this.targets.count();
        this.heads.replace(from, edge);
    }

    // The first edge of a node, and the edge after another one. Zero is the end.
    first(node: uint32): uint32 {
        return this.heads.at(node);
    }
    next(edge: uint32): uint32 {
        return this.rest.at(edge - 1);
    }
    target(edge: uint32): uint32 {
        return this.targets.at(edge - 1);
    }

    // Marks with one everything that can be reached from what is marked already. There is one mark for each node.
    spread(marks: mut<Uint32Vector>): void {
        this.spreadExcept(marks, null);
    }

    // Do not enter a blocked node. Its own seed can still reach its successors.
    spreadExcept(marks: mut<Uint32Vector>, blocked: Uint32Vector | null): void {
        let pending = new Uint32Vector(0xffff_ffff);
        for (let node: uint32 = 0; node < this.count(); node += 1) {
            if (marks.at(node) !== 0) {
                pending.append(node);
            }
        }
        while (pending.count() !== 0) {
            const node = pending.pop();
            for (let edge = this.first(node); edge !== 0; edge = this.next(edge)) {
                const reached = this.target(edge);
                if (marks.at(reached) !== 0 || (blocked !== null && blocked.at(reached) !== 0)) {
                    continue;
                }
                marks.replace(reached, 1);
                pending.append(reached);
            }
        }
    }
}
