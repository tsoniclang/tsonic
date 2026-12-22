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

    parameter(declaration: DeclarationId, position: uint32): TypeId | null {
        const header = this.headers.at(declaration);
        if (!is<CallableHeader>(header)) throw new Error("Missing callable input");
        if (header.receiver !== null && position === 0) return null;
        const index = header.receiver === null ? position : position - 1;
        return this.headers.types().parameterType(header.signature, index);
    }

    alternativeCount(type: TypeId): uint32 { return this.headers.types().alternativeCount(type); }
    alternative(type: TypeId, position: uint32): TypeId { return this.headers.types().alternative(type, position); }

    resultAccess(declaration: DeclarationId): PassingMode {
        const header = this.headers.at(declaration);
        if (!is<CallableHeader>(header)) throw new Error("Missing callable result");
        return new PassingMode(this.headers.types().resultBinding(header.signature).access);
    }

    primitive(kind: Kind): TypeId { return this.headers.types().existingPrimitive(kind); }

    size(extent: TypeId): uint32 {
        const size = this.headers.types().size(extent);
        if (size === null) throw new Error("Missing closed extent");
        return size;
    }

    kind(type: TypeId): Kind { return this.headers.types().kind(type); }
}
