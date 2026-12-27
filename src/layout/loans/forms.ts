import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { move, type mut, type uint32 } from "@platform/core";
import type { BodyList } from "@program/rows/body-list";
import type { LoanFlow } from "@program/loans/flow";
import { inputCount } from "@program/loans/nodes";
import type { Program } from "@program/rows/program";
import { joinKeys, keyUnknown, keyVaries } from "./key.js";
import { type LoanEdges, loanCapture, loanName, loanTemporary } from "./edges.js";

// Code outside the program gives a base and a key, and gets them.
function keysOutside(program: Program, bodies: BodyList, flow: LoanFlow, edges: mut<LoanEdges>): void {
    edges.begin(flow.nodes.outside, keyVaries);
    for (let position: uint32 = 0; position < program.entries(); position += 1) {
        const instance = program.entry(position).instance;
        const body = bodies.instance(instance);
        for (let input: uint32 = 0; input < inputCount(program, instance); input += 1) {
            const node = flow.nodes.slots.listed(program, bodies, body, false, input);
            edges.begin(node, keyVaries);
        }
        const result = flow.nodes.slots.result(program, bodies, body);
        edges.begin(result, keyVaries);
    }
}

// Follows a loan that stands for its place to where it comes from. A loan that a slot holds needs an address there.
function assign(flow: LoanFlow, edges: LoanEdges, assigned: mut<Uint32Vector>, addressed: mut<Uint32Vector>): void {
    let pending = new Uint32Vector(0xffff_ffff);
    for (let node: uint32 = 0; node < assigned.count(); node += 1) if (assigned.at(node) !== 0) pending.append(node);
    while (pending.count() !== 0) {
        const node = pending.pop();
        const captured = edges.roles.at(node) === loanCapture;
        for (let edge = flow.firstTo(node); edge !== 0; edge = flow.nextTo(edge)) {
            if (edges.stops.at(edge - 1) !== 0) continue;
            const source = flow.edge(edge - 1).from;
            const role = edges.roles.at(source);
            if (role !== loanCapture && !(captured && role === loanTemporary)) addressed.replace(source, 1);
            else if (assigned.at(source) === 0) {
                assigned.replace(source, 1);
                pending.append(source);
            }
        }
    }
}

// The key of each node. A node changes at most twice: to one constant, and to a key that varies.
function spreadKeys(flow: LoanFlow, edges: LoanEdges): Uint32Vector {
    let keys = zeros(flow.nodes.count());
    let pending = new Uint32Vector(0xffff_ffff);
    for (let node: uint32 = 0; node < keys.count(); node += 1) {
        const key = edges.begins.at(node);
        keys.replace(node, key);
        if (key !== keyUnknown) pending.append(node);
    }
    while (pending.count() !== 0) {
        const node = pending.pop();
        const key = keys.at(node);
        for (let edge = flow.firstFrom(node); edge !== 0; edge = flow.nextFrom(edge)) {
            if (edges.stops.at(edge - 1) !== 0) continue;
            const reached = flow.edge(edge - 1).to;
            const prior = keys.at(reached);
            const joined = joinKeys(prior, key);
            if (joined === prior) continue;
            keys.replace(reached, joined);
            pending.append(reached);
        }
    }
    return move(keys);
}

// The form of each loan.
export class LoanForms {
    // One for a loan with a base and a key.
    readonly addressed: Uint32Vector;
    // One for a capture, or a loan that only names a place, whose place is assigned as a whole.
    readonly assigned: Uint32Vector;
    // By node. It is known for each loan with an address.
    readonly keys: Uint32Vector;

    constructor(program: Program, bodies: BodyList, flow: LoanFlow, edges: mut<LoanEdges>) {
        keysOutside(program, bodies, flow, edges);
        let addressed = zeros(flow.nodes.count());
        let assigned = zeros(flow.nodes.count());
        addressed.replace(flow.nodes.outside, 1);
        for (let node: uint32 = 0; node < flow.nodes.count(); node += 1) {
            if (!flow.replaced(node)) continue;
            const role = edges.roles.at(node);
            if (role === loanCapture || role === loanName) assigned.replace(node, 1);
            else addressed.replace(node, 1);
        }
        assign(flow, edges, assigned, addressed);
        flow.towardsOrigins(addressed, edges.stops);
        this.keys = spreadKeys(flow, edges);
        this.addressed = move(addressed);
        this.assigned = move(assigned);
    }
}
