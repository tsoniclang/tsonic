import type { Span } from "../../source/span.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { builtResize } from "../../types/builtins/operations.js";
import { ResourceCall, Transfer, type TypedExpression } from "../../typing/rows/expressions.js";
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { type InstanceId, InstanceKey } from "../../core/storage/key.js";
import { Origin, roleTransfer } from "../../core/storage/origin.js";
import type { Reports } from "../../diagnostics/reports.js";
import { Error, is, type mut, type uint32 } from "../../platform/core.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { Node, type NodeId } from "../../syntax/nodes/node.js";
import { slotClone } from "../../syntax/tokens/operators.js";
import { kindNominal } from "../../types/domains/domains.js";
import { implicitCopy, supportsCopy } from "../../types/relations/relations.js";
import { noArguments, type TypeId } from "../../types/rows/type-rows.js";

// Zero is a representation copy. A missing entry means that nothing asked for this type.
export class Clones {
    private answers: PairIndex;
    private origins: PairIndex;

    constructor() {
        this.answers = new PairIndex();
        this.origins = new PairIndex();
    }

    has(type: TypeId, converting: boolean): boolean {
        return this.answers.lookup(type.position, converting ? 1 : 0) !== null;
    }

    record(this: mut<Clones>, type: TypeId, converting: boolean, target: InstanceId | null, node: NodeId): void {
        this.answers.insert(type.position, converting ? 1 : 0, target === null ? 0 : target.position + 1);
        if (target !== null) {
            this.origins.insert(target.position, 0, node.position);
        }
    }

    at(type: TypeId, converting: boolean): InstanceId | null {
        const entry = this.answers.lookup(type.position, converting ? 1 : 0);
        if (entry === null) {
            throw new Error("Unreserved explicit copy");
        }
        return entry === 0 ? null : new Id<InstanceKey>(entry - 1);
    }

    origin(position: uint32): Origin {
        const node = this.origins.lookup(position, 0);
        if (node === null) {
            throw new Error("Missing copy request");
        }
        return new Origin(new Id<Node>(node), roleTransfer);
    }
}

export function requestedCopy(headers: Headers, row: TypedExpression): TypeId | null {
    const meaning = row.meaning;
    if (is<Transfer>(meaning) && !meaning.moving) {
        return row.type;
    }
    if (is<ResourceCall>(meaning) && meaning.operation.same(builtResize)) {
        return headers.types().argument(meaning.type, 0);
    }
    return null;
}

export function copyKey(
    bindings: Bindings,
    headers: Headers,
    type: TypeId,
    site: Span,
    reports: mut<Reports>,
): InstanceKey | null {
    const types = headers.types();
    if (types.open(type)) {
        throw new Error("Open copy in a closed body");
    }
    if (supportsCopy(types, type, implicitCopy, reports, site)) {
        return null;
    }
    const family = types.kind(type).same(kindNominal)
        ? bindings.operatorFamily(types.nominalOwner(type), slotClone)
        : null;
    return new InstanceKey(family === null ? null : family.first, type, noArguments, null);
}
