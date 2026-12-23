import { Execution } from "./constants.js";
import { Initializers } from "./initializers.js";
import { request } from "./translation.js";
import type { Reports } from "../diagnostics/reports.js";
import type { DeclarationId } from "../names/declaration.js";
import type { Bindings } from "../names/scopes.js";
import { type borrow, move, type mut } from "../platform/core.js";
import type { Headers } from "../signatures/completed.js";
import type { TypeId } from "../types/type-rows.js";
import { unwritten } from "../typing/context.js";
import type { Bodies } from "./bodies.js";
import { Demand } from "./demand.js";
import type { Evaluations } from "./outcomes.js";
import { ProgramRows } from "./program.js";

export class Answer {
    readonly type: TypeId;
    readonly term: TypeId;

    constructor(type: TypeId, term: TypeId) {
        this.type = type;
        this.term = term;
    }
}

export class Early {
    private readonly bindings: borrow<Bindings, bindings>;
    private readonly id: DeclarationId;

    constructor(bindings: Bindings, id: DeclarationId) {
        this.bindings = bindings;
        this.id = id;
    }

    evaluate(headers: mut<Headers>, bodies: mut<Bodies>, evaluations: mut<Evaluations>, reports: mut<Reports>): Answer | null {
        const source = request(this.bindings, headers, this.id, reports);
        if (source === null) return null;
        const result = source.result();
        let rows = new ProgramRows();
        let demand = new Demand(this.bindings, false);
        let inputs = new Initializers();
        inputs.early(this.id, move(source));
        if (!inputs.verify(headers, bodies, demand, rows, reports)) return null;
        let execution = new Execution(this.bindings, inputs, move(rows));
        if (!execution.evaluate(headers, evaluations, reports)) return null;
        const term = execution.early;
        if (term === null) return unwritten(this.bindings.nameNode(this.id));
        return new Answer(result, term);
    }
}
