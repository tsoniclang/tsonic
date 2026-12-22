import type { InstanceId } from "../core/key.js";
import type { Targets } from "../lowering/frame.js";
import type { DeclarationId } from "../names/declaration.js";
import { Error, is, type borrow, type uint32 } from "../platform/core.js";
import { CallableHeader, type Headers } from "../signatures/publication.js";
import type { Span } from "../source/span.js";
import type { NodeId } from "../syntax/node.js";
import type { Kind } from "../types/domains.js";
import { PassingMode, type TypeId } from "../types/type-rows.js";
import type { Demand } from "./demand.js";

// Lowering can only look up an instance that collection has reserved.
export class ResolvedTargets implements Targets {
    private readonly headers: borrow<Headers, headers>;
    private readonly demand: borrow<Demand, demand>;

    constructor(headers: Headers, demand: Demand) {
        this.headers = headers;
        this.demand = demand;
    }

    instance(declaration: DeclarationId): InstanceId { return this.demand.instance(declaration); }
    span(node: NodeId): Span { return this.demand.span(node); }

    access(declaration: DeclarationId, position: uint32): PassingMode {
        const header = this.headers.at(declaration);
        if (!is<CallableHeader>(header)) throw new Error("No callable signature for target");
        const mode = header.receiver;
        if (mode !== null && position === 0) return mode;
        const index = mode === null ? position : position - 1;
        return this.headers.types().parameterAccess(header.signature, index);
    }

    resultAccess(declaration: DeclarationId): PassingMode {
        const header = this.headers.at(declaration);
        if (!is<CallableHeader>(header)) throw new Error("Missing callable result");
        return new PassingMode(this.headers.types().resultBinding(header.signature).access);
    }

    kind(type: TypeId): Kind { return this.headers.types().kind(type); }
}
