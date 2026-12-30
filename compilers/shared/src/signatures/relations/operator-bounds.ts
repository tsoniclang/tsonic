import { kindNominal } from "../../types/domains/domains.js";
import { CallableHeader } from "../types/publication.js";
import { chargeConformance } from "../../diagnostics/dimensions.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { is, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { rowCount } from "../../platform/list.js";
import type { Headers } from "../contracts/completed.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { expandOrigins } from "../../types/relations/origin-projection.js";
import { OperatorUse } from "../contracts/contracts.js";

// Project the two operand types and the required result through the
// interface substitution. Selection sees only the operands. A result
// check also requires a value unable to carry loans.
export class BinarySlot implements ImplicitlyCopyable {
    readonly use: OperatorUse;
    readonly result: TypeId;
    readonly method: DeclarationId;
    constructor(use: OperatorUse, result: TypeId, method: DeclarationId) {
        this.use = use;
        this.result = result;
        this.method = method;
    }
}

export function binarySlot(
    bindings: Bindings,
    headers: Headers,
    method: DeclarationId,
    signature: TypeId,
    site: NodeId,
): BinarySlot | null {
    const group = bindings.operatorMethod(method);
    const types = headers.types();
    if (group === null || group.slot.operation === null || types.parameterCount(signature) !== 2) {
        return null;
    }
    const left = types.parameterType(signature, 0);
    const right = types.parameterType(signature, 1);
    const use = new OperatorUse(group.slot.operation, left, right, site);
    return new BinarySlot(use, types.resultType(signature), method);
}

// Select by projected key and receiver. Check the complete signature,
// including returned access and origins, after finding one supplier.
export function accessSupplier(
    bindings: Bindings,
    headers: mut<Headers>,
    subject: TypeId,
    slot: AccessSlot,
    reports: mut<Reports>,
): DeclarationId | null {
    const group = bindings.operatorMethod(slot.method);
    const requirement = headers.at(slot.method);
    if (
        group === null ||
        group.slot.operation !== null ||
        !is<CallableHeader>(requirement) ||
        requirement.receiver === null ||
        !headers.types().kind(subject).same(kindNominal)
    ) {
        return null;
    }
    const family = bindings.operatorFamily(headers.types().nominalOwner(subject), group.slot);
    const at = bindings.syntax().span(slot.site);
    if (family === null || !reports.admitWork(chargeConformance, family.count(), at)) {
        return null;
    }
    const receiver = headers.receiver(subject, reports, at);
    if (receiver === null) {
        return null;
    }
    const count = headers.types().parameterCount(slot.signature);
    let chosen: DeclarationId | null = null;
    let complete = false;
    for (let i: uint32 = 0; i < family.count(); i += 1) {
        const method = bindings.overload(family, i);
        const candidate = headers.at(method);
        if (
            !is<CallableHeader>(candidate) ||
            candidate.receiver === null ||
            !candidate.receiver.same(requirement.receiver)
        ) {
            continue;
        }
        const projected = headers.project(receiver, candidate.signature, reports, at);
        if (projected === null || headers.types().parameterCount(projected) !== count) {
            continue;
        }
        let same = true;
        for (let j: uint32 = 0; j < count; j += 1) {
            if (!headers.types().parameterType(slot.signature, j).same(headers.types().parameterType(projected, j))) {
                same = false;
            }
        }
        if (same) {
            if (chosen !== null) {
                return null;
            }
            chosen = method;
            complete = projected.same(slot.signature);
        }
    }
    return complete ? chosen : null;
}

export class AccessSlot implements ImplicitlyCopyable {
    readonly method: DeclarationId;
    readonly signature: TypeId;
    readonly site: NodeId;
    constructor(method: DeclarationId, signature: TypeId, site: NodeId) {
        this.method = method;
        this.signature = signature;
        this.site = site;
    }
}

export function independentResult(
    headers: Headers,
    type: TypeId,
    site: NodeId,
    bindings: Bindings,
    reports: mut<Reports>,
): boolean {
    const paths = expandOrigins(headers.types(), type, true, reports, bindings.syntax().span(site));
    return paths !== null && rowCount(paths) === 0;
}
