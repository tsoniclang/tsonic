import type { Graph } from "./graph.js";
import type { mut, uint32 } from "../../platform/core.js";
import { Uint32Vector, zeros } from "../identity/uint32-vector.js";

// The nodes of a graph from which an edge leads back to them, in groups: all nodes of a group reach each other.
export class Circles {
    // One more than the group of a node, or zero.
    private groups: Uint32Vector;
    private found: uint32;
    // While it searches: when a node was found, the earliest node that it reaches, and its next edge.
    private times: Uint32Vector;
    private lows: Uint32Vector;
    private edges: Uint32Vector;
    private open: Uint32Vector;

    constructor(graph: Graph) {
        const count = graph.count();
        this.groups = zeros(count);
        this.found = 0;
        this.times = zeros(count);
        this.lows = zeros(count);
        this.edges = zeros(count);
        this.open = new Uint32Vector(count);
        let path = new Uint32Vector(count);
        let time: uint32 = 0;
        for (let node: uint32 = 0; node < count; node += 1) {
            if (this.times.at(node) !== 0) {
                continue;
            }
            time += 1;
            this.enter(graph, path, node, time);
            while (path.count() !== 0) {
                const from = path.at(path.count() - 1);
                const edge = this.edges.at(from);
                if (edge === 0) {
                    path.pop();
                    if (path.count() !== 0) {
                        const low = this.lows.at(from);
                        this.lower(path.at(path.count() - 1), low);
                    }
                    this.leave(graph, from);
                    continue;
                }
                this.edges.replace(from, graph.next(edge));
                const to = graph.target(edge);
                if (this.times.at(to) === 0) {
                    time += 1;
                    this.enter(graph, path, to, time);
                } else if (this.lows.at(to) !== 0) {
                    const seen = this.times.at(to);
                    this.lower(from, seen);
                }
            }
        }
    }

    // Null if no edge leads back to the node.
    of(node: uint32): uint32 | null {
        const group = this.groups.at(node);
        return group === 0 ? null : group - 1;
    }

    private enter(this: mut<Circles>, graph: Graph, path: mut<Uint32Vector>, node: uint32, time: uint32): void {
        this.times.replace(node, time);
        this.lows.replace(node, time);
        this.edges.replace(node, graph.first(node));
        this.open.append(node);
        path.append(node);
    }

    private lower(this: mut<Circles>, node: uint32, low: uint32): void {
        if (low < this.lows.at(node)) {
            this.lows.replace(node, low);
        }
    }

    // The node was the first of its group. A low of zero says that a group is complete.
    private leave(this: mut<Circles>, graph: Graph, node: uint32): void {
        if (this.lows.at(node) !== this.times.at(node)) {
            return;
        }
        const last = this.open.at(this.open.count() - 1);
        const circle = last !== node || returns(graph, node);
        if (circle) {
            this.found += 1;
        }
        while (true) {
            const member = this.open.pop();
            this.lows.replace(member, 0);
            if (circle) {
                this.groups.replace(member, this.found);
            }
            if (member === node) {
                return;
            }
        }
    }
}

function returns(graph: Graph, node: uint32): boolean {
    for (let edge = graph.first(node); edge !== 0; edge = graph.next(edge)) {
        if (graph.target(edge) === node) {
            return true;
        }
    }
    return false;
}
