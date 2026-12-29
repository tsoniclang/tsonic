import { Arena } from "../../../src/base/identity/arena.js";
import type { Constant } from "../../../src/core/storage/constant.js";
import type { InstanceId } from "../../../src/core/storage/key.js";
import { Error, is, move, type borrow, type owned, type uint32 } from "../../../src/platform/core.js";
import type { InputBytes } from "../../../src/platform/input.js";
import { appendRow, createList, type List } from "../../../src/platform/list.js";
import { Demand, demandCode } from "../../../src/program/applications/demand.js";
import { BodyEvidence } from "../../../src/program/applications/sites.js";
import { resolveHeaders } from "../../../src/signatures/headers/headers.js";
import { CallableHeader, ClassHeader } from "../../../src/signatures/types/publication.js";
import { Constructor } from "../../../src/syntax/nodes/declaration.js";
import type { TypeId } from "../../../src/types/rows/type-rows.js";
import type { Bindings } from "../../../src/names/resolution/scopes.js";
import type { OriginPromise } from "../../../src/verify/state/evidence.js";
import { readSource } from "../typing/expressions.tsonic.js";

class Observation {
    readonly result: uint32;
    readonly input: uint32;
    readonly source: uint32 | null;
    readonly mutable: boolean;
    readonly cleanup: boolean;
    readonly path: List<uint32>;

    // `type` is null if the result is a loan itself.
    constructor(evidence: BodyEvidence, type: TypeId | null, row: OriginPromise) {
        this.result = row.result;
        this.input = row.input;
        this.source = row.source;
        this.mutable = row.access.mutable();
        const slot = row.result;
        let path = createList<uint32>();
        let cleanup = false;
        if (type === null && slot !== 0) {
            throw new Error("A loan has one position");
        }
        if (type !== null) {
            if (slot >= evidence.loanCount(type)) {
                throw new Error("Missing loan");
            }
            const loan = evidence.loan(type, slot);
            cleanup = loan.cleanup;
            for (let i: uint32 = 0; i < loan.depth; i += 1) {
                appendRow(path, evidence.loanField(type, slot, i));
            }
        }
        this.path = move(path);
        this.cleanup = cleanup;
    }
}

function same(left: uint32 | null, right: uint32 | null): boolean {
    return left === null ? right === null : right !== null && left === right;
}

function observe(evidence: BodyEvidence, instance: InstanceId, type: TypeId | null): List<Observation> {
    let observations = createList<Observation>();
    if (evidence.ownPromiseCount() !== evidence.promiseCount(instance, null)) {
        throw new Error("Wrong number of origins");
    }
    for (let i: uint32 = 0; i < evidence.ownPromiseCount(); i += 1) {
        const self = evidence.ownPromise(i);
        const target = evidence.promise(instance, null, i);
        if (
            self.input !== target.input ||
            self.result !== target.result ||
            !same(self.source, target.source) ||
            !self.access.same(target.access)
        ) {
            throw new Error("Body and caller disagree on an origin");
        }
        appendRow(observations, new Observation(evidence, type, self));
    }
    return move(observations);
}

export function promises(bytes: owned<InputBytes>): List<Observation> {
    let source = readSource(move(bytes));
    const bindings: borrow<Bindings> = source.bindings;
    let tasks = resolveHeaders(bindings, source.reports);
    if (
        tasks === null ||
        !tasks.finishDomains(bindings, source.reports) ||
        !tasks.finishStorage(bindings, source.reports) ||
        source.reports.hasErrors()
    ) {
        throw new Error("Bad contract");
    }
    let headers = tasks.publish(source.reports);
    const id = bindings.declarationAt(bindings.count() - 1);
    let demand = new Demand(bindings, demandCode);
    const instance = demand.reserveDefinition(headers, id, source.reports);
    if (instance === null || !demand.contracts(headers, source.reports)) {
        throw new Error("Missing instance");
    }
    const constants = new Arena<Constant>();
    const evidence = new BodyEvidence(constants, demand, headers, instance);
    let type = headers.bodyResult(id);
    if (is<Constructor>(bindings.syntax().production(bindings.definition(id)))) {
        const parent = bindings.parent(id);
        const owner = parent === null ? null : headers.at(parent);
        if (!is<ClassHeader>(owner)) {
            throw new Error("Missing class");
        }
        type = owner.type;
    }
    if (type === null) {
        throw new Error("No result");
    }
    const callable = headers.at(id);
    const lent =
        is<CallableHeader>(callable) &&
        callable.bodyResult !== null &&
        !headers.types().resultBinding(callable.signature).access.value();
    return observe(evidence, instance, lent ? null : type);
}
