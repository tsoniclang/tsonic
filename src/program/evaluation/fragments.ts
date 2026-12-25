import { IdList } from "../../base/identity/list.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Declaration, DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type borrow, Error, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { Span } from "../../source/span.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Bodies } from "../search/bodies.js";
import { Execution } from "./constants.js";
import { Demand, demandGroup } from "../applications/demand.js";
import type { Initializers } from "../templates/initializers.js";
import type { Evaluations } from "./outcomes.js";
import { type Asked, PrivateGroup, type Reached } from "./private.js";
import { ProgramRows } from "../rows/program.js";

// One request before the group of the project, with everything that it can reach.
export class Early {
    private readonly bindings: borrow<Bindings, bindings>;
    private readonly reached: borrow<Reached, reached>;
    // Null for the value of a constant.
    private readonly asked: borrow<Asked | null, asked>;
    private readonly constant: DeclarationId | null;
    // False after a finding in the code of the group. The project would find it again.
    sound: boolean;
    // The constant that the machine reached although its initializer is not checked, and the calls that led there.
    missing: DeclarationId | null;
    sites: List<Span>;
    // The constants without a value after a failure.
    failed: IdList<Declaration>;

    constructor(bindings: Bindings, reached: Reached, asked: Asked | null, constant: DeclarationId | null) {
        this.bindings = bindings;
        this.reached = reached;
        this.asked = asked;
        this.constant = constant;
        this.sound = true;
        this.missing = null;
        this.sites = createList<Span>();
        this.failed = new IdList<Declaration>();
    }

    // Null if there is no scalar.
    value(this: mut<Early>, headers: mut<Headers>, bodies: mut<Bodies>, inputs: Initializers, evaluations: mut<Evaluations>,
        reports: mut<Reports>): TypeId | null {
        let demand = new Demand(this.bindings, demandGroup);
        let code = new ProgramRows();
        let group = new PrivateGroup(this.bindings, inputs, this.reached, this.asked);
        if (!group.verify(headers, bodies, demand, code, reports)) {
            this.sound = false;
            return null;
        }
        const position = this.constant === null ? group.end() : headers.module(this.constant);
        if (position === null) throw new Error("Constant without a number");
        let execution = new Execution(this.bindings, group, bodies, demand, move(code));
        const term = execution.ask(headers, evaluations, position, reports);
        this.missing = execution.missing;
        for (let i: uint32 = 0; i < rowCount(execution.sites); i += 1) appendRow(this.sites, rowAt(execution.sites, i));
        for (let i: uint32 = 0; i < this.reached.constants.count(); i += 1) {
            const id = this.reached.constants.at(i);
            const number = headers.module(id);
            if (number !== null && execution.refused(headers, number)) this.failed.append(id);
        }
        return term;
    }
}
