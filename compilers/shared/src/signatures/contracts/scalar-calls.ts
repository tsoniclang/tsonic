// LLD 5 §9. A proof is local to the lexical call and the open signature
// checked there. Only the compiler holds this table.
import { PairIndex } from "../../base/identity/pair-index.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import {
    Error,
    type borrow,
    type ImplicitlyCopyable,
    move,
    type mut,
    type owned,
    type uint32,
} from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypeId, TypeRange } from "../../types/rows/type-rows.js";

export class ScalarWinner implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly members: TypeRange;
    readonly owner: TypeId | null;
    readonly actuals: TypeRange;
    readonly signature: TypeId;

    constructor(
        members: TypeRange,
        declaration: DeclarationId,
        owner: TypeId | null,
        actuals: TypeRange,
        signature: TypeId,
    ) {
        this.members = members;
        this.declaration = declaration;
        this.owner = owner;
        this.actuals = actuals;
        this.signature = signature;
    }
}

export class Coverage {
    readonly parameters: TypeRange;
    private cases: PairIndex;
    private winners: List<ScalarWinner>;

    constructor(parameters: TypeRange) {
        this.parameters = parameters;
        this.cases = new PairIndex();
        this.winners = createList<ScalarWinner>();
    }

    record(this: mut<Coverage>, winner: ScalarWinner): void {
        if (this.cases.insert(winner.members.domain, 0, rowCount(this.winners)) !== null) {
            throw new Error("Repeated scalar substitution");
        }
        appendRow(this.winners, winner);
    }

    count(): uint32 {
        return rowCount(this.winners);
    }
    at(index: uint32): ScalarWinner {
        return rowAt(this.winners, index);
    }

    winner(domain: uint32): ScalarWinner {
        const found = this.cases.lookup(domain, 0);
        if (found === null) {
            throw new Error("Scalar substitution outside the checked domain");
        }
        return this.at(found);
    }
}

export class ScalarCalls {
    private calls: PairIndex;
    private proofs: List<Coverage>;

    constructor() {
        this.calls = new PairIndex();
        this.proofs = createList<Coverage>();
    }

    publish(this: mut<ScalarCalls>, site: NodeId, signature: TypeId, proof: owned<Coverage>): void {
        if (this.calls.insert(site.position, signature.position, rowCount(this.proofs)) === null) {
            appendRow(this.proofs, move(proof));
        }
    }

    count(): uint32 {
        return this.calls.count();
    }
    site(position: uint32): uint32 {
        return this.calls.leftAt(position);
    }
    signature(position: uint32): uint32 {
        return this.calls.rightAt(position);
    }
    proof(position: uint32): borrow<Coverage, this> {
        return rowAt(this.proofs, this.calls.valueAt(position));
    }

    parameters(site: NodeId, signature: TypeId): TypeRange | null {
        const index = this.calls.lookup(site.position, signature.position);
        return index === null ? null : rowAt(this.proofs, index).parameters;
    }

    selected(site: NodeId, signature: TypeId, domain: uint32): ScalarWinner {
        const index = this.calls.lookup(site.position, signature.position);
        if (index === null) {
            throw new Error("Missing scalar coverage");
        }
        return rowAt(this.proofs, index).winner(domain);
    }
}
