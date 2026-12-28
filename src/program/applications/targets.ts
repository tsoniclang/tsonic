import { contractConversion } from "../../types/relations/relations.js";
import { EvaluationTarget, RequirementTarget, SlotTarget, type Target } from "../../core/operations/call.js";
import { CallableConstant, type Constant, type ConstantId, ScalarConstant } from "../../core/storage/constant.js";
import type { DeliveryId, ExternalId, InstanceId, ModuleConstantId } from "../../core/storage/key.js";
import type { Targets } from "../../lowering/frame/frame.js";
import { Error, type borrow, type uint32 } from "../../platform/core.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { Span } from "../../source/span.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { insideAt, type Kind, kindInterface } from "../../types/domains/domains.js";
import { passing } from "../../types/relations/keys.js";
import type { BuiltIn } from "../../types/builtins/operations.js";
import { type Input, PassingMode, type TypeId } from "../../types/rows/type-rows.js";
import type { Selected } from "../../typing/rows/targets.js";
import { selectedKey } from "../projection/applications.js";
import { slotOf } from "../projection/deliveries.js";
import type { Demand } from "./demand.js";

// Lowering can only look up an instance that collection has reserved.
export class ResolvedTargets implements Targets {
    private readonly headers: borrow<Headers, headers>;
    private readonly demand: borrow<Demand, demand>;

    constructor(headers: Headers, demand: Demand) {
        this.headers = headers;
        this.demand = demand;
    }

    required(node: NodeId, made: boolean): Constant | ConstantId | ModuleConstantId | EvaluationTarget {
        if (made) {
            const found = this.demand.answers.made.find(node, null);
            if (found !== null) return new CallableConstant(found.form, this.demand.required(found.key));
            if (!this.demand.asks && !this.demand.early) throw new Error("Missing function of a text");
            return new EvaluationTarget(node, true);
        }
        // An early question has the answer already, also for the code of a generic function.
        const term = this.headers.learned(node);
        const type = term === null ? null : this.headers.types().staticDomain(term);
        if (term !== null && type !== null) return new ScalarConstant(type, this.headers.types().staticValue(term));
        return this.demand.asks ? new EvaluationTarget(node, false) : this.demand.answers.at(node, null);
    }

    call(target: Selected, quotes: NodeId | null): Target {
        const head = target.bound;
        const owner = target.owner;
        if (owner !== null && this.kind(owner).same(kindInterface)) return new SlotTarget(slotOf(this.demand.bindings, target.declaration));
        if (head === null) return this.declared(target, quotes);
        if (owner === null || !this.demand.symbolic) throw new Error("A requirement belongs to an open receiver");
        return new RequirementTarget(owner, target.declaration, target.actuals, head, target.header.signature);
    }

    private declared(target: Selected, quotes: NodeId | null): InstanceId | ExternalId {
        const key = selectedKey(target, quotes);
        return target.header.external === null ? this.demand.required(key) : this.demand.externals.lookup(key);
    }

    // A function with an `ast` parameter is no value.
    target(target: Selected): InstanceId | ExternalId { return this.declared(target, null); }

    delivery(from: TypeId, seen: TypeId): DeliveryId { return this.demand.deliveries.lookup(from, seen); }
    receiver(node: NodeId): NodeId | null { return this.demand.receiver(node); }
    span(node: NodeId): Span { return this.demand.span(node); }

    job(target: Selected, position: uint32): InstanceId | null {
        const external = target.header.external;
        if (external === null) return null;
        const executor = this.headers.rules(external).input(position).executor;
        return executor !== null && executor.fresh ? this.demand.plainJob : null;
    }

    access(target: Selected, position: uint32): PassingMode {
        const header = target.header;
        const mode = header.receiver;
        if (mode !== null && position === 0) return mode;
        const index = mode === null ? position : position - 1;
        return this.headers.types().parameterAccess(header.signature, index);
    }

    parameter(target: Selected, position: uint32): TypeId | null {
        const header = target.header;
        if (header.receiver !== null && position === 0) return null;
        const index = header.receiver === null ? position : position - 1;
        return this.headers.types().parameterType(header.signature, index);
    }

    alternativeCount(type: TypeId): uint32 { return this.headers.types().alternativeCount(type); }
    alternative(type: TypeId, position: uint32): TypeId { return this.headers.types().alternative(type, position); }

    resultAccess(target: Selected): PassingMode {
        const header = target.header;
        return new PassingMode(this.headers.types().resultBinding(header.signature).access);
    }

    primitive(kind: Kind): TypeId { return this.headers.types().existingPrimitive(kind); }

    passing(operation: BuiltIn, type: TypeId, position: uint32): PassingMode {
        return passing(this.headers.types(), operation, type, position);
    }

    convertsContract(from: TypeId, to: TypeId): boolean { return contractConversion(this.headers.types(), to, from); }
    callableOnce(type: TypeId): boolean { return this.headers.types().callableOnce(type); }
    input(type: TypeId, position: uint32): Input { return this.headers.types().input(type, position); }
    output(type: TypeId): PassingMode { return new PassingMode(this.headers.types().resultBinding(type).access); }

    size(extent: TypeId): uint32 {
        const size = this.headers.types().size(extent);
        if (size === null) throw new Error("Missing closed extent");
        return size;
    }

    inside(type: TypeId): TypeId {
        const position = insideAt(this.kind(type));
        if (position === null) throw new Error("Expected a type with values inside");
        return this.headers.types().argument(type, position);
    }

    open(type: TypeId): boolean { return this.headers.types().open(type); }
    kind(type: TypeId): Kind { return this.headers.types().kind(type); }
}
