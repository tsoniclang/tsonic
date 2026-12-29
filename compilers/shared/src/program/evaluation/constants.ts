import { IdList } from "../../base/identity/list.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ComputedText } from "../../evaluate/operations/computed.js";
import { type Declaration } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { move, type mut, type owned, type uint32 } from "../../platform/core.js";
import { createList, type List } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { Bodies } from "../search/bodies.js";
import { Demand, demandGroup } from "../applications/demand.js";
import { Initializers } from "../templates/initializers.js";
import { type Asked, groupCallsAndClaims, groupOnlyCalls, PrivateGroup, Reached, requestsIn } from "./private.js";
import { type Evaluations } from "./outcomes.js";
import { ProgramRows } from "../rows/program.js";
import type { Waiting } from "../search/waiting.js";
import { Execution } from "./execution.js";

// What a refused project still has: the functions that its constants can run, and whether the forms of its modules were compared.
export class Remains {
    readonly helpers: IdList<Declaration>;
    readonly formed: boolean;

    constructor(helpers: owned<IdList<Declaration>>, formed: boolean) {
        this.helpers = move(helpers);
        this.formed = formed;
    }
}

export class Constants {
    requests: Initializers;
    evaluations: Evaluations;

    constructor(evaluations: owned<Evaluations>) {
        this.requests = new Initializers();
        this.evaluations = move(evaluations);
    }

    // The texts of one round of `code`, each null after a finding. Null if none of them can run.
    texts(
        this: mut<Constants>,
        bindings: Bindings,
        headers: mut<Headers>,
        bodies: mut<Bodies>,
        reached: Reached,
        reports: mut<Reports>,
    ): List<ComputedText | null> | null {
        let demand = new Demand(bindings, demandGroup);
        let code = new ProgramRows();
        const nothing: Asked | null = null;
        let group = new PrivateGroup(bindings, this.requests, reached, nothing);
        if (!group.verify(headers, bodies, demand, code, reports)) {
            return null;
        }
        let execution = new Execution(bindings, group, bodies, demand, move(code));
        return execution.texts(headers, this.evaluations, group.textCount(), reports)
            ? move(execution).takeTexts()
            : null;
    }

    // What the constants of a refused project say for themselves.
    independent(
        this: mut<Constants>,
        bindings: Bindings,
        headers: mut<Headers>,
        bodies: mut<Bodies>,
        left: Remains,
        reports: mut<Reports>,
    ): void {
        let demand = new Demand(bindings, demandGroup);
        let code = new ProgramRows();
        let helpers = new IdList<Declaration>();
        for (let i: uint32 = 0; i < left.helpers.count(); i += 1) {
            helpers.append(left.helpers.at(i));
        }
        const applied = requestsIn(bindings, headers, helpers);
        const reached = new Reached(
            this.requests.ready(),
            move(helpers),
            applied,
            createList<Waiting>(),
            groupOnlyCalls,
        );
        const nothing: Asked | null = null;
        let group = new PrivateGroup(bindings, this.requests, reached, nothing);
        if (!group.verify(headers, bodies, demand, code, reports)) {
            return;
        }
        let execution = new Execution(bindings, group, bodies, demand, move(code));
        execution.evaluate(headers, this.evaluations, reports);
        if (left.formed && !reports.stopped()) {
            execution.forms(headers, reports);
        }
    }

    finish(
        this: mut<Constants>,
        demand: mut<Demand>,
        headers: mut<Headers>,
        bodies: mut<Bodies>,
        rows: mut<ProgramRows>,
        reports: mut<Reports>,
    ): boolean {
        let calls = new Demand(demand.bindings, demandGroup);
        let code = new ProgramRows();
        const reached = new Reached(
            this.requests.ready(),
            bodies.selected(),
            bodies.applied(),
            createList<Waiting>(),
            groupCallsAndClaims,
        );
        const nothing: Asked | null = null;
        let group = new PrivateGroup(demand.bindings, this.requests, reached, nothing);
        if (!group.verify(headers, bodies, calls, code, reports)) {
            return false;
        }
        if (group.end() === 0) {
            bodies.settle();
            return true;
        }
        let execution = new Execution(demand.bindings, group, bodies, calls, move(code));
        if (!execution.evaluate(headers, this.evaluations, reports)) {
            return false;
        }
        if (!execution.forms(headers, reports)) {
            return false;
        }
        execution.publish(headers, rows);
        demand.answers = execution.answers(headers);
        if (!this.requests.review(demand.bindings, headers, reports)) {
            return false;
        }
        bodies.settle();
        return true;
    }
}
