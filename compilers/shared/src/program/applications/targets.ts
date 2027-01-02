import { StaticConstant, TextConstant } from "../../core/storage/constant.js";
import { rowAt, rowCount } from "../../platform/list.js";
import {
    type Quotes,
    conditionTerms,
    BaseSet,
    Fields,
    Capability,
    Claim,
    InterfaceType,
    Equal,
    Either,
    Together,
} from "../../types/rows/type-rows.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { IdList } from "../../base/identity/list.js";
import { contractConversion, implicitCopy, offersCopy } from "../../types/relations/relations.js";
import {
    CopyTarget,
    EvaluationTarget,
    RequirementTarget,
    SlotTarget,
    type Target,
} from "../../core/operations/call.js";
import { CallableConstant, type Constant, type ConstantId, ScalarConstant } from "../../core/storage/constant.js";
import type { DeliveryId, ExternalId, InstanceId, ModuleConstantId } from "../../core/storage/key.js";
import type { Targets } from "../../lowering/frame/frame.js";
import { Error, is, type borrow, type mut, type uint32 } from "../../platform/core.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { roleTaskSuspend } from "../../source/facts.js";
import type { Span } from "../../source/span.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import {
    type Kind,
    kindCallable,
    kindInterface,
    kindNominal,
    kindVariable,
    kindTask,
    kindApplication,
} from "../../types/domains/domains.js";
import { type TypeRow, type Input, PassingMode, type TypeId } from "../../types/rows/type-rows.js";
import type { Selected } from "../../typing/rows/targets.js";
import { selectedKey } from "../projection/applications.js";
import { inside } from "../types/contents.js";
import { requirements, slotOf } from "../projection/deliveries.js";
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
            if (found !== null) {
                return new CallableConstant(found.form, this.demand.required(found.key));
            }
            if (!this.demand.asks && !this.demand.early) {
                throw new Error("Missing function of a text");
            }
            return new EvaluationTarget(node, true);
        }
        // An early question has the answer already, also for the code of a generic function.
        const term = this.headers.learned(node);
        const type = term === null ? null : this.headers.types().staticDomain(term);
        if (term !== null && type !== null) {
            const value = this.headers.types().staticValue(term);
            return is<string>(value) ? new TextConstant(type, value) : new ScalarConstant(type, value);
        }
        if (this.demand.symbolic && this.demand.bindings.inputLocal(node)) {
            const types = this.headers.types();
            const input = types.calculations.input(node);
            if (input !== null && types.open(input)) {
                const domain = types.staticDomain(input);
                if (domain !== null) {
                    return new StaticConstant(domain, input);
                }
            }
        }
        return this.demand.asks ? new EvaluationTarget(node, false) : this.demand.answers.at(node, null);
    }

    copy(type: TypeId, converting: boolean): InstanceId | CopyTarget | null {
        if (!this.demand.symbolic) {
            return this.demand.followed.clones.at(type, converting);
        }
        // A Copy grant already proves the same transfer in every application.
        // Do not introduce a call that no substitution will ever make.
        return !converting && offersCopy(this.headers.types(), type, implicitCopy)
            ? null
            : new CopyTarget(type, converting);
    }

    resize(list: TypeId): InstanceId | null {
        if (this.demand.symbolic) {
            return null;
        }
        return this.demand.followed.clones.at(this.headers.types().argument(list, 0), false);
    }

    call(target: Selected, quotes: Quotes | null): Target {
        const head = target.bound;
        const owner = target.owner;
        if (owner !== null && this.kind(owner).same(kindInterface)) {
            return new SlotTarget(slotOf(this.demand.bindings, target.declaration));
        }
        if (head === null) {
            return this.declared(target, quotes);
        }
        if (owner === null || !this.demand.symbolic) {
            throw new Error("A requirement belongs to an open receiver");
        }
        return new RequirementTarget(owner, target.declaration, target.actuals, head, target.header.signature);
    }

    private declared(target: Selected, quotes: Quotes | null): InstanceId | ExternalId {
        const key = selectedKey(target, quotes);
        return target.header.external === null ? this.demand.required(key) : this.demand.externals.lookup(key);
    }

    // A function with an `ast` parameter is no value.
    target(target: Selected): InstanceId | ExternalId {
        return this.declared(target, null);
    }

    delivery(from: TypeId, seen: TypeId): DeliveryId {
        return this.demand.deliveries.lookup(from, seen);
    }
    receiver(node: NodeId): NodeId | null {
        return this.demand.receiver(node);
    }
    span(node: NodeId): Span {
        return this.demand.span(node);
    }

    job(target: Selected, position: uint32): InstanceId | null {
        const external = target.header.external;
        if (external === null) {
            return null;
        }
        const executor = this.headers.rules(external).input(position).executor;
        return executor !== null && executor.fresh ? this.demand.plainJob : null;
    }

    access(target: Selected, position: uint32): PassingMode {
        const header = target.header;
        const mode = header.receiver;
        if (mode !== null && position === 0) {
            return mode;
        }
        const index = mode === null ? position : position - 1;
        return this.headers.types().parameterAccess(header.signature, index);
    }

    parameter(target: Selected, position: uint32): TypeId | null {
        const header = target.header;
        if (header.receiver !== null && position === 0) {
            return null;
        }
        const index = header.receiver === null ? position : position - 1;
        return this.headers.types().parameterType(header.signature, index);
    }

    alternativeCount(type: TypeId): uint32 {
        return this.headers.types().alternativeCount(type);
    }
    alternative(type: TypeId, position: uint32): TypeId {
        return this.headers.types().alternative(type, position);
    }

    resultAccess(target: Selected): PassingMode {
        const header = target.header;
        return new PassingMode(this.headers.types().resultBinding(header.signature).access);
    }

    primitive(kind: Kind): TypeId {
        return this.headers.types().existingPrimitive(kind);
    }

    convertsContract(from: TypeId, to: TypeId): boolean {
        return contractConversion(this.headers.types(), to, from);
    }
    input(type: TypeId, position: uint32): Input {
        return this.headers.types().input(type, position);
    }
    output(type: TypeId): PassingMode {
        return new PassingMode(this.headers.types().resultBinding(type).access);
    }

    size(extent: TypeId): uint32 {
        const size = this.headers.types().size(extent);
        if (size === null) {
            throw new Error("Missing closed extent");
        }
        return size;
    }

    open(type: TypeId): boolean {
        return this.headers.types().open(type);
    }
    disposal(type: TypeId): boolean | null {
        const kind = this.kind(type);
        if (!kind.same(kindVariable) && !kind.same(kindApplication)) {
            return kind.same(kindTask);
        }
        const facts = this.headers.types().bounds.conditions(type);
        for (let i: uint32 = 0; i < rowCount(facts); i += 1) {
            const result = this.taskCondition(rowAt(facts, i).predicate);
            if (result !== null) {
                return result;
            }
        }
        return null;
    }

    private taskCondition(predicate: TypeId): boolean | null {
        const types = this.headers.types();
        const shape = types.at(predicate).shape;
        if (is<Equal>(shape)) {
            const kind = types.kind(shape.expected);
            return kind.open() ? null : kind.same(kindTask);
        }
        if (is<BaseSet | Fields | Claim | InterfaceType>(shape)) {
            return false;
        }
        if (is<Capability>(shape)) {
            return shape.declaration.transferRequirement() !== null ? false : null;
        }
        if (!is<Either | Together>(shape)) {
            return null;
        }
        const terms = conditionTerms(shape);
        let result: boolean | null = null;
        for (let i: uint32 = 0; i < terms.count; i += 1) {
            const arm = this.taskCondition(types.argument(terms, i));
            if (is<Together>(shape)) {
                if (arm !== null) {
                    return arm;
                }
            } else {
                if (arm === null || (result !== null && arm !== result)) {
                    return null;
                }
                result = arm;
            }
        }
        return result;
    }
    kind(type: TypeId): Kind {
        return this.headers.types().kind(type);
    }
}

// Values entering a library may themselves be callbacks. Their inputs
// come back to the program and their results go to the library. Visit
// each type once in each direction, including recursive interfaces.
class Crossing {
    private seen: PairIndex;
    private sent: IdList<TypeRow>;
    private received: IdList<TypeRow>;

    constructor() {
        this.seen = new PairIndex();
        this.sent = new IdList<TypeRow>();
        this.received = new IdList<TypeRow>();
    }

    add(this: mut<Crossing>, type: TypeId, incoming: boolean): void {
        if (this.seen.insert(type.position, incoming ? 1 : 0, 0) !== null) {
            return;
        }
        if (incoming) {
            this.received.append(type);
        } else {
            this.sent.append(type);
        }
    }

    private callback(this: mut<Crossing>, headers: Headers, signature: TypeId, incoming: boolean): void {
        const types = headers.types();
        for (let i: uint32 = 0; i < types.parameterCount(signature); i += 1) {
            const input = types.input(signature, i);
            this.add(input.type, !incoming);
            if (input.access.mutable()) {
                this.add(input.type, incoming);
            }
        }
        this.add(types.resultType(signature), incoming);
    }

    supplies(this: mut<Crossing>, headers: Headers, demand: Demand): boolean {
        const types = headers.types();
        while (this.received.count() !== 0 || this.sent.count() !== 0) {
            const incoming = this.received.count() !== 0;
            const type = incoming ? this.received.pop() : this.sent.pop();
            const kind = types.kind(type);
            if (kind.same(kindCallable) || kind.same(kindInterface)) {
                const contract = types.at(type).contract;
                if (incoming && (contract === null || !contract.sends)) {
                    return true;
                }
                if (kind.same(kindCallable)) {
                    this.callback(headers, type, incoming);
                } else if (!demand.symbolic) {
                    const slots = requirements(demand.bindings, types.nominalOwner(type));
                    for (let i: uint32 = 0; i < slots.count(); i += 1) {
                        this.callback(headers, demand.promises.signatureOfSlot(type, i), incoming);
                    }
                }
            } else {
                const parts = inside(headers, demand.layouts, type, false);
                for (let i: uint32 = 0; i < parts.count(); i += 1) {
                    this.add(parts.at(i), incoming);
                }
            }
        }
        return false;
    }
}

function storedResult(headers: Headers, demand: Demand, external: ExternalId): boolean {
    const key = demand.externals.at(external);
    const owner = key.owner;
    const types = headers.types();
    if (owner === null || !types.kind(owner).same(kindNominal) || demand.externals.rules(external).receiver === null) {
        return false;
    }
    const result = headers.bodyResult(key.declaration());
    if (result === null || !types.kind(result).same(kindVariable)) {
        return false;
    }
    const variable = types.variable(result);
    if (!variable.declaration.same(types.nominalOwner(owner))) {
        return false;
    }
    const storage = types.hiddenArgument(owner, variable.position);
    return storage !== null && storage.stored();
}

// A stored receiver parameter returned as itself is data from the program.
// A concrete callback in the declaration still comes from the host, even at the same closed type.
export function supplies(headers: Headers, demand: Demand, external: ExternalId): boolean {
    const header = demand.externals.header(external);
    const signature = header.signature;
    const rules = demand.externals.rules(external);
    const types = headers.types();
    let crossing = new Crossing();
    if (!storedResult(headers, demand, external)) {
        crossing.add(types.resultType(signature), true);
    }
    const owner = demand.externals.at(external).owner;
    if (rules.receiver !== null && owner !== null) {
        const receiver = rules.input(0);
        crossing.add(owner, false);
        if (receiver.normal.changes() || receiver.failure.changes()) {
            crossing.add(owner, true);
        }
    }
    // The checked installation supplies resume on this executor. The
    // registration parameter therefore brings no foreign operation in.
    const first: uint32 = roleTaskSuspend.same(rules.effects.runtime) ? 1 : 0;
    for (let i: uint32 = first; i < types.parameterCount(signature); i += 1) {
        const rule = rules.parameter(i);
        const type = types.parameterType(signature, i);
        crossing.add(type, false);
        if (rule.normal.changes() || rule.failure.changes()) {
            crossing.add(type, true);
        }
    }
    return crossing.supplies(headers, demand);
}
