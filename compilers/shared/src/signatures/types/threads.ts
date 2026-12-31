import { assumes } from "../../types/relations/relations.js";
import {
    type ScopeId,
    type Subject,
    subjectOf,
    subjectType,
    subjectScope,
    type ThreadPromise,
} from "../../types/formation/bounds.js";
import {
    type borrow,
    Error,
    is,
    move,
    type ImplicitlyCopyable,
    type mut,
    type owned,
    type uint32,
} from "../../platform/core.js";
import { routineMethod } from "../../syntax/tokens/declaration-roles.js";
import { Contract, Routine, Field } from "../../syntax/nodes/declaration.js";
import { chargeRelation } from "../../diagnostics/dimensions.js";
import {
    kindChar,
    kindRefined,
    kindBaseProjection,
    kindApplication,
    kindCallable,
    kindArray,
    kindInterface,
    kindNominal,
    kindSelf,
    kindStaticValue,
    kindTypeConstructor,
    kindRecord,
    kindUnion,
    kindVariable,
    kindVoid,
    kindWildcard,
    lengthVaries,
    kindBlock,
    kindUnsafeCell,
    kindWord,
    produces,
    type Kind,
    kindAbsence,
    kindBoolean,
    kindError,
    kindNever,
    kindString,
    numeric,
} from "../../types/domains/domains.js";
import { shareable, type ThreadCapability } from "../../names/declarations/standard.js";
import type { Declaration, DeclarationId } from "../../names/declarations/declaration.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Span } from "../../source/span.js";
import { appendRow, createList, editRow, popRow, rowAt, rowCount, type List } from "../../platform/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { externalClass } from "../../syntax/nodes/production.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { Types } from "../../types/formation/formation.js";
import type { Annotations } from "../inputs/type-syntax.js";
import { crosses } from "../inputs/categories.js";
import { conventionRoot } from "../inputs/origins.js";

// An accepted type argument that must be able to go to other threads. What its methods do is not known yet.
export class ThreadClaim implements ImplicitlyCopyable {
    readonly site: Span;
    readonly subject: Subject;
    readonly capability: ThreadCapability;

    constructor(site: Span, subject: Subject, capability: ThreadCapability) {
        this.site = site;
        this.subject = subject;
        this.capability = capability;
    }
}

export class ThreadParts {
    readonly count: uint32 | null;
    private readonly types: borrow<Types, types>;
    private readonly type: TypeId;
    private readonly capability: ThreadCapability;
    private readonly promise: borrow<ThreadPromise | null, types>;

    constructor(types: Types, type: TypeId, capability: ThreadCapability) {
        this.types = types;
        this.type = type;
        this.capability = capability;
        const kind = types.kind(type);
        const owner = kind.same(kindNominal) ? types.nominalOwner(type) : null;
        const promise: borrow<ThreadPromise | null> = types.bounds.promise(owner, capability);
        this.promise = promise;
        if (promise !== null) {
            this.count = promise.count();
        } else if (kind.same(kindUnion) || kind.same(kindRecord)) {
            this.count = types.partCount(type);
        } else if (kind.same(kindArray)) {
            this.count = types.emptyExtent(types.extent(type)) ? 0 : 1;
        } else if (lengthVaries(kind) || kind.same(kindBlock) || kind.same(kindUnsafeCell)) {
            this.count = 1;
        } else {
            this.count = null;
        }
    }

    part(index: uint32): TypeId {
        const types: borrow<Types> = this.types;
        const promise: borrow<ThreadPromise | null> = this.promise;
        if (promise !== null) {
            return types.argument(this.type, promise.parameter(index));
        }
        const kind = types.kind(this.type);
        return kind.same(kindUnion) || kind.same(kindRecord)
            ? types.part(this.type, index)
            : types.argument(this.type, index);
    }

    requires(index: uint32): ThreadCapability {
        const promise: borrow<ThreadPromise | null> = this.promise;
        if (promise !== null) {
            return promise.capability(index);
        }
        const read = this.types.kind(this.type).same(kindRecord) && this.types.fieldAccess(this.type, index).read();
        return read ? shareable : this.capability;
    }
}

// What a class needs of its type arguments before another thread can have a value of it, or read one.
export class ThreadNeeds {
    readonly possible: boolean;
    // False if it depends on a class about which nothing is stated.
    readonly stated: boolean;
    private readonly required: PairIndex;

    constructor(possible: boolean, stated: boolean, required: owned<PairIndex>) {
        this.possible = possible;
        this.stated = stated;
        this.required = move(required);
    }

    same(other: ThreadNeeds): boolean {
        if (!this.stated || !other.stated) {
            return true;
        }
        if (this.possible !== other.possible) {
            return false;
        }
        if (!this.possible) {
            return true;
        }
        if (this.required.count() !== other.required.count()) {
            return false;
        }
        for (let row: uint32 = 0; row < this.required.count(); row += 1) {
            if (other.required.lookup(this.required.leftAt(row), this.required.rightAt(row)) === null) {
                return false;
            }
        }
        return true;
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
    constructor(position: uint32) {
        this.position = position;
    }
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

function free(kind: Kind): boolean {
    return (
        numeric(kind) !== null ||
        kind.same(kindRefined) ||
        kind.same(kindBaseProjection) ||
        kind.same(kindBoolean) ||
        kind.same(kindChar) ||
        kind.same(kindString) ||
        kind.same(kindAbsence) ||
        kind.same(kindNever) ||
        kind.same(kindError) ||
        kind.same(kindWord)
    );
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

    supports(claim: ThreadClaim, reports: mut<Reports>): boolean {
        let methods = new IdList<Declaration>();
        return this.derive(claim, methods, reports);
    }

    // The definitions of the methods that an accepted claim relies on. An open type has no closed ones.
    methods(claim: ThreadClaim, reports: mut<Reports>): IdList<Declaration> {
        let methods = new IdList<Declaration>();
        this.derive(claim, methods, reports);
        return move(methods);
    }

    // A displaced class with omitted storage promises only the thread capabilities it states.
    // Preserve each such promise. A target can offer a capability left unstated by that class.
    // When storage is known the fields still determine the requirements on generic arguments.
    needs(claim: ThreadClaim, reports: mut<Reports>): ThreadNeeds {
        let methods = new IdList<Declaration>();
        let derivation = new Derivation(
            this.types.nominalOwner(subjectType(claim.subject)),
            subjectScope(claim.subject),
        );
        const root = new Demand(new ReceiverId(0), subjectType(claim.subject), claim.capability);
        const possible = derivation.derive(this, root, methods, reports, claim.site);
        return new ThreadNeeds(possible, derivation.stated, derivation.required());
    }

    private derive(claim: ThreadClaim, methods: mut<IdList<Declaration>>, reports: mut<Reports>): boolean {
        let derivation = new Derivation(null, subjectScope(claim.subject));
        const root = new Demand(new ReceiverId(0), subjectType(claim.subject), claim.capability);
        return derivation.derive(this, root, methods, reports, claim.site);
    }
}

class Derivation {
    // The class whose parameters stay open.
    private readonly open: DeclarationId | null;
    stated: boolean;

    private readonly scope: ScopeId | null;

    constructor(open: DeclarationId | null, scope: ScopeId | null) {
        this.scope = scope;
        this.open = open;
        this.stated = true;
        this.known = new PairIndex();
        this.classes = createList<Requirements>();
        this.pending = createList<Demand>();
    }

    private known: PairIndex;
    private classes: List<Requirements>;
    private pending: List<Demand>;

    required(): PairIndex {
        let result = new PairIndex();
        const inputs: borrow<List<Input>> = rowAt(this.classes, 0).inputs;
        for (let index: uint32 = 0; index < rowCount(inputs); index += 1) {
            const input: Input = rowAt(inputs, index);
            result.insert(input.position, key(input.capability), 0);
        }
        return move(result);
    }

    private demand(this: mut<Derivation>, receiver: ReceiverId, type: TypeId, capability: ThreadCapability): void {
        let owner = editRow(this.classes, receiver.position);
        if (owner.visited.insert(type.position, key(capability), 0) === null) {
            appendRow(this.pending, new Demand(receiver, type, capability));
        }
    }

    private supply(this: mut<Derivation>, types: Types, caller: Demand, input: Input): void {
        this.demand(caller.receiver, types.argument(caller.type, input.position), input.capability);
    }

    // Structural claims include hidden native content even when no field names it.
    private hidden(this: mut<Derivation>, types: Types, demand: Demand, reports: mut<Reports>, site: Span): boolean {
        const count = types.argumentCount(demand.type);
        if (!reports.admitWork(chargeRelation, count, site)) {
            return false;
        }
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            const storage = types.hiddenArgument(demand.type, slot);
            if (storage === null || !storage.present()) {
                continue;
            }
            const part = types.argument(demand.type, slot);
            if (!types.kind(part).same(kindVoid)) {
                this.demand(demand.receiver, part, demand.capability);
            }
        }
        return true;
    }

    private project(
        this: mut<Derivation>,
        bounds: ThreadBounds,
        demand: Demand,
        methods: mut<IdList<Declaration>>,
        reports: mut<Reports>,
        site: Span,
    ): boolean {
        const types: borrow<Types> = bounds.types;
        const syntax: borrow<Syntax> = bounds.syntax;
        const annotations: borrow<Annotations> = bounds.annotations;
        const target = types.nominalOwner(demand.type);
        const declared = syntax.definition(target.position);
        const contract = syntax.production(declared);
        if (syntax.outlined(declared)) {
            if (types.bounds.statesThread(target, demand.capability)) {
                return true;
            }
            if (externalClass(contract) || (is<Contract>(contract) && contract.hiddenStorage)) {
                this.stated = false;
                return true;
            }
        }
        const stated = crosses(syntax, syntax.definition(target.position), demand.capability);
        if (stated !== null) {
            return stated;
        }
        if (externalClass(contract) && !this.hidden(types, demand, reports, site)) {
            return false;
        }
        const slot = rowCount(this.classes);
        const previous = this.known.insert(target.position, key(demand.capability), slot);
        if (previous === null) {
            const next = new ReceiverId(slot);
            appendRow(this.classes, new Requirements(target));
            for (
                let member = target.position + 1;
                member < syntax.definitionCount() && syntax.belongsTo(member, target.position);
                member += 1
            ) {
                if (!reports.admitWork(chargeRelation, 1, site)) {
                    return false;
                }
                const field = syntax.definition(member);
                const data = syntax.production(field);
                if (
                    is<Routine>(data) &&
                    data.modifiers.role.same(routineMethod) &&
                    (demand.capability.send || annotations.receiverAccess(syntax, field).read())
                ) {
                    methods.append(new Id<Declaration>(member));
                }
                if (!is<Field>(data)) {
                    continue;
                }
                const type = annotations.get(field);
                if (
                    type === null ||
                    annotations.loans.permits(syntax, conventionRoot(syntax, data.annotation.of(field)))
                ) {
                    return false;
                }
                this.demand(next, type, demand.capability);
            }
        }
        const position = previous ?? slot;
        let schema = editRow(this.classes, position);
        const count = rowCount(schema.inputs);
        if (!reports.admitWork(chargeRelation, count, site)) {
            return false;
        }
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
            return assumes(types, subjectOf(this.scope, demand.type), demand.capability);
        }
        // A legal argument of the open root already satisfies its declared bounds.
        if (demand.receiver.position === 0 && assumes(types, subjectOf(this.scope, demand.type), demand.capability)) {
            return true;
        }
        if (owner.required.insert(variable.position, key(demand.capability), 0) !== null) {
            return true;
        }
        const count = rowCount(owner.callers);
        if (!reports.admitWork(chargeRelation, count, site)) {
            return false;
        }
        const input = new Input(variable.position, demand.capability);
        appendRow(owner.inputs, input);
        for (let index: uint32 = 0; index < count; index += 1) {
            const caller: Demand = rowAt(rowAt(this.classes, demand.receiver.position).callers, index);
            this.supply(types, caller, input);
        }
        return true;
    }

    derive(
        this: mut<Derivation>,
        bounds: ThreadBounds,
        root: Demand,
        methods: mut<IdList<Declaration>>,
        reports: mut<Reports>,
        site: Span,
    ): boolean {
        const types: borrow<Types> = bounds.types;
        appendRow(this.classes, new Requirements(this.open));
        this.demand(root.receiver, root.type, root.capability);
        while (rowCount(this.pending) !== 0) {
            if (!reports.admitWork(chargeRelation, 1, site)) {
                return false;
            }
            const demand = popRow(this.pending);
            const type = demand.type;
            const receiver = demand.receiver;
            const capability = demand.capability;
            const kind = types.kind(type);
            if (kind.same(kindNominal) && types.bounds.threadBoundClass(types.nominalOwner(type))) {
                return false;
            }
            if (kind.same(kindUnsafeCell) && !capability.send) {
                return false;
            }
            const parts = new ThreadParts(types, type, capability);
            const count = parts.count;
            if (count !== null) {
                if (
                    (kind.same(kindNominal) || kind.same(kindUnion) || kind.same(kindRecord)) &&
                    !reports.admitWork(chargeRelation, count, site)
                ) {
                    return false;
                }
                for (let index: uint32 = 0; index < count; index += 1) {
                    this.demand(receiver, parts.part(index), parts.requires(index));
                }
            } else if (kind.same(kindNominal)) {
                if (!this.project(bounds, demand, methods, reports, site)) {
                    return false;
                }
            } else if (kind.same(kindVariable)) {
                if (!this.need(types, demand, reports, site)) {
                    return false;
                }
            } else if (kind.same(kindCallable) || kind.same(kindInterface)) {
                if (!types.threadQualified(type, capability)) {
                    return false;
                }
            } else if (
                produces(kind) ||
                kind.same(kindSelf) ||
                kind.same(kindWildcard) ||
                kind.same(kindStaticValue) ||
                kind.same(kindTypeConstructor) ||
                kind.same(kindApplication) ||
                kind.same(kindVoid)
            ) {
                return false;
            } else if (!free(kind)) {
                throw new Error("Missing thread transfer rule for this kind of type");
            }
        }
        return true;
    }
}
