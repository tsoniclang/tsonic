import { PairIndex } from "../base/pair-index.js";
import type { Reports } from "../diagnostics/reports.js";
import { Machine } from "../evaluate/machine.js";
import { NeededConstant, NeededInstance, Produced } from "../evaluate/outcome.js";
import { run } from "../evaluate/run.js";
import type { DeclarationId } from "../names/declaration.js";
import type { Bindings } from "../names/scopes.js";
import { type borrow, Error, is, move, type mut } from "../platform/core.js";
import type { Headers } from "../signatures/completed.js";
import { ModuleConstant } from "../syntax/declaration.js";
import { kindBoolean, kindVoid } from "../types/domains.js";
import type { TypeId } from "../types/type-rows.js";
import { Scalar } from "../types/value.js";
import { ArrowBodies } from "../typing/check.js";
import { Context, Unit, unwritten } from "../typing/context.js";
import { initializer } from "../typing/fragment.js";
import type { Bodies } from "./bodies.js";
import { Demand } from "./demand.js";
import { Evaluation } from "./evaluation.js";
import type { Evaluations } from "./outcomes.js";
import { ProgramRows } from "./program.js";
import { Source } from "./translation.js";

export class Answer {
    readonly type: TypeId;
    readonly term: TypeId;

    constructor(type: TypeId, term: TypeId) {
        this.type = type;
        this.term = term;
    }
}

// First check the exact initializer expression. No return statement in the surrounding source can supply evidence.
export function request(bindings: Bindings, headers: mut<Headers>, id: DeclarationId, reports: mut<Reports>): Source | null {
    const node = bindings.definition(id);
    const data = bindings.syntax().production(node);
    if (!is<ModuleConstant>(data)) throw new Error("Expected a module initializer");
    const unit = new Unit(id, null, headers.types().existingPrimitive(kindVoid));
    const bodies = new ArrowBodies();
    let context = new Context(bindings, headers, bodies, unit);
    const body = initializer(context, node, data, reports);
    if (body === null) return null;
    return new Source(id, move(body));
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
        const root = demand.fragment(headers, this.id, result, reports);
        if (root === null) return null;
        if (!bodies.fragment(headers, demand, source, rows, reports)) return null;
        if (!bodies.verifyRequests(headers, demand, rows, reports)) return null;
        const ready = new PairIndex();
        const input = new Evaluation(rows, headers.types(), root, ready);
        let machine = new Machine();
        const outcome = run(machine, input, evaluations.account);
        const site = this.bindings.nameNode(this.id);
        if (is<NeededConstant | NeededInstance>(outcome)) return unwritten(site);
        if (!is<Produced>(outcome)) {
            evaluations.failed(this.bindings.syntax(), this.bindings.syntax().span(site), machine, outcome, reports);
            return null;
        }
        const value = outcome.value.value;
        if (!is<Scalar>(value) || (!value.kind.numeric() && !value.kind.same(kindBoolean))) return unwritten(site);
        return new Answer(result, headers.editTypes().constant(value));
    }
}
