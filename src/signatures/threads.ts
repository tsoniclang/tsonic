import { type borrow, is, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { routineMethod } from "../syntax/declaration-roles.js";
import { Routine, Field } from "../syntax/declaration.js";
import { chargeRelation } from "../diagnostics/dimensions.js";
import { kindApplication, kindCallable, kindFixedArray, kindGuard, kindInterface, kindMutex, kindNominal,
    kindSelf, kindSequence, kindShared, kindStaticValue, kindTask, kindTypeConstructor, kindUnion,
    kindVariable, kindVoid, kindWeak, kindWildcard } from "../types/domains.js";
import { sendable, shareable, type ThreadCapability } from "../names/standard.js";
import { type DeclarationId } from "../names/declaration.js";
import { type TypeId } from "../types/type-rows.js";
import { type NodeId } from "../syntax/node.js";
import type { Reports } from "../diagnostics/reports.js";
import type { Span } from "../source/span.js";
import { appendRow, createList, editRow, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../base/pair-index.js";
import type { Syntax } from "../syntax/tree.js";
import type { Types } from "../types/formation.js";
import type { Annotations } from "./type-syntax.js";
import { conventionRoot } from "./origins.js";

export class ThreadUse implements ImplicitlyCopyable {
    readonly site: Span;
    readonly definition: NodeId;

    constructor(site: Span, definition: NodeId) {
        this.site = site;
        this.definition = definition;
    }
}

class Input implements ImplicitlyCopyable {
    readonly position: uint32;
    readonly capability: ThreadCapability;

    constructor(position: uint32, capability: ThreadCapability) {
        this.position = position;
        this.capability = capability;
    }
}

class ReceiverId implements ImplicitlyCopyable {
    readonly position: uint32;
    constructor(position: uint32) { this.position = position; }
}

class Requirements {
    readonly declaration: DeclarationId | null;
    callers: List<Demand>;
    inputs: List<Input>;
    required: PairIndex;
    visited: PairIndex;

    constructor(declaration: DeclarationId | null) {
        this.callers = createList<Demand>();
        this.inputs = createList<Input>();
        this.required = new PairIndex();
        this.visited = new PairIndex();
        this.declaration = declaration;
    }
}

class Demand implements ImplicitlyCopyable {
    readonly receiver: ReceiverId;
    readonly type: TypeId;
    readonly capability: ThreadCapability;

    constructor(receiver: ReceiverId, type: TypeId, capability: ThreadCapability) {
        this.receiver = receiver;
        this.type = type;
        this.capability = capability;
    }
}

function key(capability: ThreadCapability): uint32 {
    return capability.send ? 0 : 1;
}

export class ThreadBounds {
    readonly syntax: borrow<Syntax, syntax>;
    readonly types: borrow<Types, types>;
    readonly annotations: borrow<Annotations, annotations>;

    constructor(syntax: Syntax, types: Types, annotations: Annotations) {
        this.syntax = syntax;
        this.types = types;
        this.annotations = annotations;
    }

    supports(type: TypeId, requirement: ThreadCapability, uses: mut<List<ThreadUse>>,
        reports: mut<Reports>, site: Span): boolean {
        let derivation = new Derivation();
        const root = new Demand(new ReceiverId(0), type, requirement);
        return derivation.derive(this, root, uses, reports, site);
    }
}

class Derivation {
    constructor() {
        this.known = new PairIndex();
        this.classes = createList<Requirements>();
        this.pending = createList<Demand>();
    }

    private known: PairIndex;
    private classes: List<Requirements>;
    private pending: List<Demand>;

    private demand(this: mut<Derivation>, receiver: ReceiverId, type: TypeId, capability: ThreadCapability): void {
        let owner = editRow(this.classes, receiver.position);
        if (owner.visited.insert(type.position, key(capability), 0) === null) {
            appendRow(this.pending, new Demand(receiver, type, capability));
        }
    }

    private supply(this: mut<Derivation>, types: Types, caller: Demand, input: Input): void {
        this.demand(caller.receiver, types.argument(caller.type, input.position), input.capability);
    }

    private project(this: mut<Derivation>, bounds: ThreadBounds, demand: Demand,
        uses: mut<List<ThreadUse>>, reports: mut<Reports>, site: Span): boolean {
        const types: borrow<Types> = bounds.types;
        const syntax: borrow<Syntax> = bounds.syntax;
        const annotations: borrow<Annotations> = bounds.annotations;
        const target = types.nominalOwner(demand.type);
        const slot = rowCount(this.classes);
        const previous = this.known.insert(target.position, key(demand.capability), slot);
        if (previous === null) {
            const next = new ReceiverId(slot);
            appendRow(this.classes, new Requirements(target));
            for (let member = target.position + 1; member < syntax.definitionCount()
                && syntax.belongsTo(member, target.position); member += 1) {
                if (!reports.admitWork(chargeRelation, 1, site)) return false;
                const field = syntax.definition(member);
                const data = syntax.production(field);
                if (is<Routine>(data) && data.modifiers.role.same(routineMethod) && (demand.capability.send
                    || annotations.receiverAccess(syntax, field).read())) {
                    appendRow(uses, new ThreadUse(site, field));
                }
                if (!is<Field>(data)) continue;
                const type = annotations.get(field);
                if (type === null || annotations.loans.permits(syntax, conventionRoot(syntax, data.annotation.of(field)))) return false;
                this.demand(next, type, demand.capability);
            }
        }
        const position = previous ?? slot;
        let schema = editRow(this.classes, position);
        const count = rowCount(schema.inputs);
        if (!reports.admitWork(chargeRelation, count, site)) return false;
        appendRow(schema.callers, demand);
        for (let index: uint32 = 0; index < count; index += 1) {
            const input: Input = rowAt(rowAt(this.classes, position).inputs, index);
            this.supply(types, demand, input);
        }
        return true;
    }

    private need(this: mut<Derivation>, types: Types, demand: Demand, reports: mut<Reports>, site: Span): boolean {
        let owner = editRow(this.classes, demand.receiver.position);
        const variable = types.variable(demand.type);
        if (owner.declaration === null || owner.declaration.position !== variable.declaration.position) {
            return types.bounds.threadBound(variable.declaration, variable.position, demand.capability);
        }
        if (owner.required.insert(variable.position, key(demand.capability), 0) !== null) return true;
        const count = rowCount(owner.callers);
        if (!reports.admitWork(chargeRelation, count, site)) return false;
        const input = new Input(variable.position, demand.capability);
        appendRow(owner.inputs, input);
        for (let index: uint32 = 0; index < count; index += 1) {
            const caller: Demand = rowAt(rowAt(this.classes, demand.receiver.position).callers, index);
            this.supply(types, caller, input);
        }
        return true;
    }

    derive(this: mut<Derivation>, bounds: ThreadBounds, root: Demand, uses: mut<List<ThreadUse>>,
        reports: mut<Reports>, site: Span): boolean {
        const types: borrow<Types> = bounds.types;
        appendRow(this.classes, new Requirements(null));
        this.demand(root.receiver, root.type, root.capability);
        while (rowCount(this.pending) !== 0) {
            if (!reports.admitWork(chargeRelation, 1, site)) return false;
            const demand = popRow(this.pending);
            const type = demand.type;
            const receiver = demand.receiver;
            const capability = demand.capability;
            const kind = types.kind(type);
            if (kind.same(kindNominal)) {
                if (!this.project(bounds, demand, uses, reports, site)) return false;
            } else if (kind.same(kindVariable)) {
                if (!this.need(types, demand, reports, site)) return false;
            } else if (kind.same(kindUnion)) {
                const count = types.alternativeCount(type);
                if (!reports.admitWork(chargeRelation, count, site)) return false;
                for (let index: uint32 = 0; index < count; index += 1) {
                    this.demand(receiver, types.alternative(type, index), capability);
                }
            } else if (kind.same(kindFixedArray)) {
                if (!types.emptyExtent(types.extent(type))) this.demand(receiver, types.argument(type, 0), capability);
            } else if (kind.same(kindShared) || kind.same(kindWeak)) {
                this.demand(receiver, types.argument(type, 0), sendable);
                this.demand(receiver, types.argument(type, 0), shareable);
            } else if (kind.same(kindMutex)) {
                this.demand(receiver, types.argument(type, 0), sendable);
            } else if (kind.same(kindSequence) || kind.same(kindTask)) {
                if (!capability.send) return false;
                if (!types.kind(types.argument(type, 0)).same(kindVoid)) this.demand(receiver, types.argument(type, 0), capability);
            } else if (kind.same(kindGuard) || kind.same(kindCallable) || kind.same(kindInterface) || kind.same(kindSelf) || kind.same(kindWildcard)
                || kind.same(kindStaticValue) || kind.same(kindTypeConstructor) || kind.same(kindApplication) || kind.same(kindVoid)) {
                return false;
            }
        }
        return true;
    }
}
