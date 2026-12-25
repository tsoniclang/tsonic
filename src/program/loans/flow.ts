import { Graph } from "../../base/order/graph.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { move, type mut, type uint32 } from "../../platform/core.js";
import { rowAt, rowCount } from "../../platform/list.js";
import type { BodyList } from "../rows/body-list.js";
import { LoanNodes } from "./nodes.js";
import { scanLoans } from "./scan.js";
import type { LoanEdge, LoanTable } from "./table.js";
import type { Program } from "../rows/program.js";

// Where every loan of a program comes from, where it goes, and what is done through it.
export class LoanFlow {
    readonly nodes: LoanNodes;
    private readonly table: LoanTable;
    // An edge has the same number in both.
    private readonly forward: Graph;
    private readonly backward: Graph;

    constructor(program: Program, bodies: BodyList) {
        const nodes = new LoanNodes(program, bodies);
        const table = scanLoans(program, bodies, nodes);
        let forward = new Graph(nodes.count());
        let backward = new Graph(nodes.count());
        for (let position: uint32 = 0; position < rowCount(table.edges); position += 1) {
            const edge = rowAt(table.edges, position);
            forward.connect(edge.from, edge.to);
            backward.connect(edge.to, edge.from);
        }
        this.forward = move(forward);
        this.backward = move(backward);
        this.table = move(table);
        this.nodes = move(nodes);
    }

    // Something puts another value in the place of everything that the loan of the node refers to.
    replaced(node: uint32): boolean { return this.table.replaced.at(node) !== 0; }
    // Something changes or takes a part of it.
    changed(node: uint32): boolean { return this.table.changed.at(node) !== 0; }
    // Something asks whether it is the same object as another one.
    compared(node: uint32): boolean { return this.table.compared.at(node) !== 0; }
    // For the view of an interface: a value of it has the object itself. No edge says that there is one. Other values can be loans,
    // so the view can have edges too.
    owned(node: uint32): boolean { return this.table.owned.at(node) !== 0; }

    edgeCount(): uint32 { return rowCount(this.table.edges); }
    edge(position: uint32): LoanEdge { return rowAt(this.table.edges, position); }

    // The edges that begin or end at a node, each by one more than its position. Zero is the end.
    firstFrom(node: uint32): uint32 { return this.forward.first(node); }
    nextFrom(edge: uint32): uint32 { return this.forward.next(edge); }
    firstTo(node: uint32): uint32 { return this.backward.first(node); }
    nextTo(edge: uint32): uint32 { return this.backward.next(edge); }

    // One for each edge that goes into another object. A backend adds the edges that do so on its platform only.
    crossings(): Uint32Vector {
        let result = zeros(this.edgeCount());
        for (let position: uint32 = 0; position < this.edgeCount(); position += 1) if (this.edge(position).crosses) result.replace(position, 1);
        return move(result);
    }

    // Marks what the marked loans come from, and what comes from them. An edge with a mark in `stops` is not followed.
    towardsOrigins(marks: mut<Uint32Vector>, stops: Uint32Vector): void { spread(this.backward, marks, stops); }
    towardsUses(marks: mut<Uint32Vector>, stops: Uint32Vector): void { spread(this.forward, marks, stops); }
}

function spread(graph: Graph, marks: mut<Uint32Vector>, stops: Uint32Vector): void {
    let pending = new Uint32Vector(0xffff_ffff);
    for (let node: uint32 = 0; node < graph.count(); node += 1) if (marks.at(node) !== 0) pending.append(node);
    while (pending.count() !== 0) {
        const node = pending.pop();
        for (let edge = graph.first(node); edge !== 0; edge = graph.next(edge)) {
            const reached = graph.target(edge);
            if (marks.at(reached) !== 0 || stops.at(edge - 1) !== 0) continue;
            marks.replace(reached, 1);
            pending.append(reached);
        }
    }
}
