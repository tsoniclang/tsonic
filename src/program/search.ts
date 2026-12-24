import { Arena } from "../base/arena.js";
import type { EvaluationTarget } from "../core/call.js";
import type { Constant } from "../core/constant.js";
import type { InstanceKey } from "../core/key.js";
import type { Reports } from "../diagnostics/reports.js";
import type { Bindings } from "../names/scopes.js";
import { type borrow, move, type mut, type origins, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../platform/list.js";
import type { Headers } from "../signatures/completed.js";
import type { NodeId } from "../syntax/node.js";
import { Bonds } from "./bonds.js";
import { Demand, demandSearch } from "./demand.js";
import { Expansion } from "./instantiate.js";
import type { Applied } from "./requests.js";
import type { Templates } from "./templates.js";
import { generic, symbolic } from "./translation.js";
import type { Template } from "../instances/template.js";

// Follows what a group of definitions needs, in a set of instances that nobody keeps. Whatever it finds wrong is found again by
// the group or by the program, so the caller keeps none of its findings.
export class Search {
    demand: origins<Demand, bindings>;
    constants: Arena<Constant>;
    private readonly bindings: borrow<Bindings, bindings>;
    private bonds: Bonds;
    private visited: uint32;
    // Whether the claims of threads are answered too. They can ask for a method that nothing calls.
    private readonly claims: boolean;

    constructor(bindings: Bindings, claims: boolean) {
        this.bindings = bindings;
        this.demand = new Demand(bindings, demandSearch);
        this.constants = new Arena<Constant>();
        this.bonds = new Bonds();
        this.visited = 0;
        this.claims = claims;
    }

    // The next closed instance of a generic function, after all that is not generic. Null at the end, or if the work is refused.
    next(this: mut<Search>, headers: mut<Headers>, templates: mut<Templates>, reports: mut<Reports>): uint32 | null {
        while (!reports.stopped()) {
            if (this.visited === this.demand.count()) {
                if (this.claims && !this.bonds.collect(headers, this.demand, reports)) return null;
                if (this.visited === this.demand.count()) return null;
            }
            const position = this.visited;
            this.visited += 1;
            const key = this.demand.key(position);
            if (!generic(this.bindings, headers, key.declaration)) {
                templates.sources.translate(headers, this.demand, key.declaration, this.constants, reports);
                continue;
            }
            if (!templates.require(this.bindings, headers, key.declaration, reports)) continue;
            if (!symbolic(this.bindings, headers, key)) return position;
            this.bonds.define(headers, this.demand, templates.at(key.declaration), position, reports);
        }
        return null;
    }

    // Reserves what one application needs, or what its required value at this node needs, and gives the requests in it. Null
    // after a finding, or if the work is refused.
    requests(this: mut<Search>, headers: mut<Headers>, templates: Templates, application: Applied, node: NodeId | null,
        reports: mut<Reports>): List<EvaluationTarget> | null {
        const key: InstanceKey = application.key;
        const proof = templates.at(key.declaration);
        const template: borrow<Template> = node === null ? proof.template(key.declaration) : proof.operand(node);
        let expansion = new Expansion(template, proof.shared, application.site);
        if (expansion.reach(headers, key, this.demand, reports) === null) return null;
        const found = expansion.requests();
        let result = createList<EvaluationTarget>();
        for (let i: uint32 = 0; i < rowCount(found); i += 1) appendRow(result, rowAt(found, i));
        return move(result);
    }
}
