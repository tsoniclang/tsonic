import type { BodyStamps } from "../../core/bodies/structure.js";
import { Arena } from "../../base/identity/arena.js";
import type { EvaluationTarget } from "../../core/operations/call.js";
import type { Constant } from "../../core/storage/constant.js";
import type { InstanceKey } from "../../core/storage/key.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type borrow, move, type mut, type origins, type owned, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { Bonds } from "../templates/bonds.js";
import { Demand, demandSearch, Followed } from "../applications/demand.js";
import { Expansion } from "../applications/instantiate.js";
import type { Applied } from "../templates/requests.js";
import type { Templates } from "../templates/templates.js";
import { BodyOutput, components, generic, symbolic } from "../applications/translation.js";
import type { Template } from "../../instances/template.js";

export class SearchInputs {
    templates: mut<Templates, templates>;
    stamps: mut<BodyStamps, stamps>;

    constructor(templates: mut<Templates>, stamps: mut<BodyStamps>) {
        this.templates = templates;
        this.stamps = stamps;
    }
}

// Follows what a group of definitions needs, in a set of instances that nobody keeps. Whatever it finds wrong is found again by
// the group or by the program, so the caller keeps none of its findings.
export class Search {
    demand: origins<Demand, bindings>;
    constants: Arena<Constant>;
    private readonly bindings: borrow<Bindings, bindings>;
    private bonds: Bonds;
    private visited: uint32;

    constructor(bindings: Bindings) {
        this.bindings = bindings;
        this.demand = new Demand(bindings, demandSearch);
        this.constants = new Arena<Constant>();
        this.bonds = new Bonds();
        this.visited = 0;
    }

    // Goes on after an earlier search, which has followed all of these and answered so many claims.
    resume(this: mut<Search>, followed: owned<Followed>, claimed: uint32): void {
        this.demand.followed = move(followed);
        this.visited = this.demand.count();
        this.bonds.claimed = claimed;
    }

    claimed(): uint32 {
        return this.bonds.claimed;
    }

    leave(this: owned<Search>): Followed {
        const empty = new Followed();
        const followed = move(this.demand.followed);
        this.demand.followed = move(empty);
        return move(followed);
    }

    // The next closed instance of a generic function, after all that is not generic. Null at the end of what is known, or if the work is refused.
    next(this: mut<Search>, headers: mut<Headers>, inputs: mut<SearchInputs>, reports: mut<Reports>): uint32 | null {
        while (!reports.stopped() && this.visited !== this.demand.count()) {
            const position = this.visited;
            this.visited += 1;
            this.demand.asker = position;
            const key = this.demand.key(position);
            if (key.made()) {
                if (!components(headers, this.demand, position, reports)) {
                    return null;
                }
                continue;
            }
            if (!generic(this.bindings, headers, key.declaration())) {
                let output = new BodyOutput(this.constants, inputs.stamps);
                inputs.templates.sources.translate(headers, this.demand, key.declaration(), output, reports);
                continue;
            }
            if (!inputs.templates.require(this.bindings, headers, key.declaration(), reports, inputs.stamps)) {
                continue;
            }
            if (!symbolic(this.bindings, headers, key)) {
                return position;
            }
            this.bonds.define(headers, this.demand, inputs.templates.at(key.declaration()), position, reports);
        }
        return null;
    }

    // Answers the claims of threads that are new. They can ask for a method that nothing calls. False if the search is over.
    answer(this: mut<Search>, headers: mut<Headers>, reports: mut<Reports>): boolean {
        this.demand.asker = null;
        return (
            !reports.stopped() &&
            this.bonds.collect(headers, this.demand, reports) &&
            this.visited !== this.demand.count()
        );
    }

    // Reserves what one application needs, or what its required value at this node needs, and gives the requests in it. Null
    // after a finding, or if the work is refused.
    requests(
        this: mut<Search>,
        headers: mut<Headers>,
        inputs: mut<SearchInputs>,
        application: Applied,
        node: NodeId | null,
        reports: mut<Reports>,
    ): List<EvaluationTarget> | null {
        const key: InstanceKey = application.key;
        const proof = inputs.templates.at(key.declaration());
        const template: borrow<Template> = node === null ? proof.template(key.declaration()) : proof.operand(node);
        let expansion = new Expansion(template, proof.shared, application.site, inputs.stamps);
        if (expansion.reach(headers, key, this.demand, reports) === null) {
            return null;
        }
        const found = expansion.requests();
        let result = createList<EvaluationTarget>();
        for (let i: uint32 = 0; i < rowCount(found); i += 1) {
            appendRow(result, rowAt(found, i));
        }
        return move(result);
    }
}
