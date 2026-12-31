import { Circles } from "../../base/order/circles.js";
import { Graph } from "../../base/order/graph.js";
import { Id } from "../../base/identity/id.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { neverFails } from "../../core/bodies/verified.js";
import { type Call, elementUse } from "../../core/operations/call.js";
import { ClosureBuild } from "../../core/operations/build.js";
import type { ClosureId, DeliveryId, DeliveryKey, InstanceId, InstanceKey } from "../../core/storage/key.js";
import { AggregateConstant, type ConstantId, storedType } from "../../core/storage/constant.js";
import { type ClassLayout, type InterfaceLayout, type Requirement } from "../../core/storage/layout.js";
import type { CallSignature } from "../../core/storage/signature.js";
import {
    type owned,
    type borrow,
    type ImplicitlyCopyable,
    is,
    move,
    type mut,
    type uint32,
} from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import {
    kindString,
    kindChar,
    kindBoolean,
    kindNominal,
    kindBlock,
    kindUnsafeCell,
    kindWord,
    kindArray,
    kindCallable,
    kindInterface,
    kindRecord,
    kindUnion,
    kindAbsence,
    kindSlice,
    kindVoid,
    fallibleEnd,
    hasSeparateElements,
    insideAt,
    produces,
} from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import { ownedPassing, type PassingMode, readPassing, type TypeId, type TypeRow } from "../../types/rows/type-rows.js";
import { BodyList } from "../rows/body-list.js";
import type { Program } from "../rows/program.js";

export class FieldPart implements ImplicitlyCopyable {
    readonly position: uint32;

    constructor(position: uint32) {
        this.position = position;
    }
}

export class ArmPart implements ImplicitlyCopyable {
    readonly position: uint32;

    constructor(position: uint32) {
        this.position = position;
    }
}

export class ArgumentPart implements ImplicitlyCopyable {
    readonly position: uint32;

    constructor(position: uint32) {
        this.position = position;
    }
}

export class DeliveryPart implements ImplicitlyCopyable {
    readonly position: uint32;

    constructor(position: uint32) {
        this.position = position;
    }
}

export class InputPart implements ImplicitlyCopyable {
    readonly position: uint32;
    readonly requirement: Id<Requirement> | null;

    constructor(position: uint32, requirement: Id<Requirement> | null) {
        this.position = position;
        this.requirement = requirement;
    }
}

export class ResultPart implements ImplicitlyCopyable {
    readonly requirement: Id<Requirement> | null;

    constructor(requirement: Id<Requirement> | null) {
        this.requirement = requirement;
    }
}

export class ImplementationPart implements ImplicitlyCopyable {
    readonly delivery: DeliveryId;

    constructor(delivery: DeliveryId) {
        this.delivery = delivery;
    }
}

export class CapturePart implements ImplicitlyCopyable {
    readonly closure: ClosureId;
    readonly position: uint32;

    constructor(closure: ClosureId, position: uint32) {
        this.closure = closure;
        this.position = position;
    }
}

export type PartPath =
    FieldPart | ArmPart | ArgumentPart | DeliveryPart | InputPart | ResultPart | ImplementationPart | CapturePart;

export class TypeEdge implements ImplicitlyCopyable {
    readonly path: PartPath;
    readonly type: TypeId;
    readonly owned: boolean;
    readonly inline: boolean;
    readonly support: boolean;
    readonly signature: boolean;
    readonly exposure: boolean;
    readonly access: PassingMode | null;

    constructor(path: owned<PartPath>, type: TypeId, access: PassingMode | null, inline: boolean, signature: boolean) {
        this.path = move(path);
        this.type = type;
        this.access = access;
        this.owned = access !== null && access.owned() && !signature;
        this.inline = inline && this.owned;
        this.support = !signature && access !== null && !access.owned();
        this.signature = signature;
        this.exposure = true;
    }
}

// The same ordered parts determine the graphs for each propagation direction.
class Parts {
    rows: List<TypeEdge>;
    firsts: Uint32Vector;
    tails: Uint32Vector;
    next: Uint32Vector;
    owned: Graph;
    named: Graph;
    expose: Graph;
    reads: Uint32Vector;
    changes: Uint32Vector;
    functions: Uint32Vector;
    interfaces: Uint32Vector;
    restricted: Uint32Vector;
    indirect: Uint32Vector;

    constructor(count: uint32) {
        this.rows = createList<TypeEdge>();
        this.firsts = zeros(count);
        this.tails = zeros(count);
        this.next = new Uint32Vector(0xffff_ffff);
        this.owned = new Graph(count);
        this.named = new Graph(count);
        this.expose = new Graph(count);
        this.reads = zeros(count);
        this.changes = zeros(count);
        this.functions = zeros(count);
        this.interfaces = zeros(count);
        this.restricted = zeros(count);
        this.indirect = zeros(count);
    }

    add(this: mut<Parts>, type: TypeId, edge: TypeEdge): void {
        const at = type.position;
        const index = rowCount(this.rows) + 1;
        appendRow(this.rows, edge);
        this.next.append(0);
        const last = this.tails.at(at);
        if (last === 0) {
            this.firsts.replace(at, index);
        } else {
            this.next.replace(last - 1, index);
        }
        this.tails.replace(at, index);
        const part = edge.type.position;
        if (edge.exposure) {
            this.expose.connect(at, part);
        }
        if (edge.owned) {
            this.owned.connect(part, at);
        }
        if (edge.owned || edge.support) {
            this.named.connect(part, at);
        }
        const access = edge.access;
        if (!edge.support || access === null) {
            return;
        }
        if (access.mutable()) {
            this.changes.replace(at, 1);
        } else {
            this.reads.replace(at, 1);
        }
    }

    private signature(
        this: mut<Parts>,
        program: Program,
        type: TypeId,
        owner: Id<Requirement>,
        signature: CallSignature,
    ): void {
        for (let i: uint32 = 0; i < signature.inputs.count; i += 1) {
            const input = program.input(program.at(signature.inputs, i));
            this.add(type, new TypeEdge(new InputPart(i, owner), input.type, input.content, false, true));
        }
        this.add(type, new TypeEdge(new ResultPart(owner), signature.result, signature.content, false, true));
    }

    private layout(this: mut<Parts>, program: Program, type: TypeId): void {
        const fields = program.fieldsOf(type);
        if (fields !== null) {
            for (let i: uint32 = 0; i < fields.count; i += 1) {
                const field = program.field(program.at(fields, i));
                if (field.restricted) {
                    this.restricted.replace(type.position, 1);
                }
                this.add(type, new TypeEdge(new FieldPart(i), field.type, field.content, true, false));
            }
        }
        const face: borrow<InterfaceLayout | null> = program.interfaceLayout(type);
        if (face === null) {
            return;
        }
        for (let i: uint32 = 0; i < face.requirements.count; i += 1) {
            const id = program.at(face.requirements, i);
            this.signature(program, type, id, program.requirement(id).signature);
        }
    }

    describe(this: mut<Parts>, program: Program, type: TypeId): void {
        const kind = program.types.kind(type);
        const layout: borrow<ClassLayout | null> = program.classLayout(type);
        const plain =
            kind.numeric() ||
            kind.same(kindBoolean) ||
            kind.same(kindChar) ||
            kind.same(kindString) ||
            kind.same(kindAbsence) ||
            kind.same(kindUnion) ||
            kind.same(kindRecord) ||
            (kind.same(kindNominal) &&
                layout !== null &&
                !layout.form.reference &&
                layout.form.category === null &&
                layout.form.external === null);
        if (!plain) {
            this.indirect.replace(type.position, 1);
        }
        if (kind.same(kindCallable)) {
            this.functions.replace(type.position, 1);
            for (let i: uint32 = 0; i < program.types.parameterCount(type); i += 1) {
                const input = program.types.input(type, i);
                this.add(type, new TypeEdge(new InputPart(i, null), input.type, input.access, false, true));
            }
            this.add(type, new TypeEdge(new ResultPart(null), program.types.resultType(type), null, false, true));
            return;
        }
        if (kind.same(kindInterface)) {
            this.interfaces.replace(type.position, 1);
        }
        if (kind.same(kindUnion) || kind.same(kindRecord)) {
            for (let i: uint32 = 0; i < program.types.partCount(type); i += 1) {
                const path: PartPath = kind.same(kindUnion) ? new ArmPart(i) : new FieldPart(i);
                const access = kind.same(kindRecord) ? program.types.fieldAccess(type, i) : ownedPassing;
                this.add(type, new TypeEdge(path, program.types.part(type, i), access, true, false));
            }
            return;
        }
        this.layout(program, type);
        if (!program.types.applied(type)) {
            return;
        }
        for (let i: uint32 = 0; i < program.types.argumentCount(type); i += 1) {
            const part = program.types.argument(type, i);
            const storage = program.types.hiddenArgument(type, i);
            if (storage !== null) {
                if (!storage.present() || program.types.kind(part).same(kindVoid)) {
                    continue;
                }
                const hidden: PartPath = storage.pending() ? new DeliveryPart(i) : new ArgumentPart(i);
                this.add(type, new TypeEdge(hidden, part, storage.holds() ? ownedPassing : null, false, false));
                continue;
            }
            const inline = i === 0 && (kind.same(kindArray) || kind.same(kindUnsafeCell) || kind.same(kindWord));
            const owns = inline || hasSeparateElements(kind);
            const borrows = i === 0 && kind.same(kindSlice);
            const path: PartPath = produces(kind) ? new DeliveryPart(i) : new ArgumentPart(i);
            const mode = owns ? ownedPassing : borrows ? readPassing : null;
            this.add(type, new TypeEdge(path, part, mode, inline, produces(kind)));
        }
    }

    hidden(this: mut<Parts>, program: Program): void {
        for (let i: uint32 = 0; i < program.deliveries(); i += 1) {
            const id = new Id<DeliveryKey>(i);
            const row = program.delivery(id);
            this.add(row.seen, new TypeEdge(new ImplementationPart(id), row.concrete, ownedPassing, false, false));
        }
        const bodies = new BodyList(program);
        for (let i: uint32 = 0; i < bodies.count; i += 1) {
            const code = bodies.code(program, i);
            for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
                const build = code.body.row(id).operation;
                if (!is<ClosureBuild>(build)) {
                    continue;
                }
                const type = code.body.slot(build.result).type;
                for (let j: uint32 = 0; j < build.captures.count; j += 1) {
                    const capture = code.body.capture(code.body.at(build.captures, j));
                    const slot = code.body.slot(capture.value);
                    const path = new CapturePart(build.body, j);
                    this.add(type, new TypeEdge(path, slot.type, slot.content, false, false));
                }
            }
        }
    }

    close(this: mut<Parts>, circles: Circles): void {
        for (let i: uint32 = 0; i < this.indirect.count(); i += 1) {
            if (circles.of(i) !== null) {
                this.indirect.replace(i, 1);
            }
        }
        this.named.spread(this.reads);
        this.named.spread(this.changes);
        this.owned.spread(this.functions);
        this.owned.spread(this.interfaces);
        this.owned.spread(this.restricted);
        this.owned.spread(this.indirect);
    }
}

// The containment graph must still reach stored arguments for escape,
// finish and thread checks. Ending a copied handle cannot end its payload.
export function copiedHandle(program: Program, type: TypeId): boolean {
    const layout: borrow<ClassLayout | null> = program.classLayout(type);
    if (layout === null) {
        return false;
    }
    const category = layout.form.category;
    return category !== null && category.called("handle") && program.copies(type);
}

// Local effects before ownership propagation. Each level includes the previous duty.
const finishOnly: uint32 = 1;
const visibleEnd: uint32 = 2;
const failingEnd: uint32 = 3;

class Duties {
    direct: Uint32Vector;
    finish: Uint32Vector;
    visible: Uint32Vector;
    hooks: Uint32Vector;
    explicit: Uint32Vector;
    failures: Uint32Vector;

    constructor(program: Program, parts: Parts) {
        const count = program.types.count();
        this.direct = zeros(count);
        this.finish = zeros(count);
        this.visible = zeros(count);
        this.hooks = zeros(count);
        this.explicit = zeros(count);
        this.failures = zeros(count);
        let empty = zeros(count);
        for (let i: uint32 = 0; i < count; i += 1) {
            const type = new Id<TypeRow>(i);
            if (program.types.open(type)) {
                continue;
            }
            const layout: borrow<ClassLayout | null> = program.classLayout(type);
            if (layout !== null && layout.requiresFinish) {
                this.finish.replace(i, 1);
            }
            const kind = program.types.kind(type);
            if (kind.same(kindBlock)) {
                empty.replace(i, 1);
            }
            if (fallibleEnd(kind)) {
                this.failures.replace(i, 1);
                this.visible.replace(i, 1);
            }
            // The interner also contains types with no storage in this program. Only a published plan can have a hook.
            const end = program.rows.cleanup(type);
            if (end === null) {
                continue;
            }
            const hook = end.hook;
            if (hook === null) {
                continue;
            }
            this.visible.replace(i, 1);
            this.explicit.replace(i, 1);
            if (program.instance(hook).code.effect().same(neverFails)) {
                continue;
            }
            this.hooks.replace(i, hook.position + 1);
            this.failures.replace(i, 1);
        }
        // Keep the local seeds before unselected implementations or captures can contribute.
        for (let i: uint32 = 0; i < count; i += 1) {
            if (this.failures.at(i) !== 0) {
                this.direct.replace(i, failingEnd);
            } else if (this.visible.at(i) !== 0) {
                this.direct.replace(i, visibleEnd);
            } else if (this.finish.at(i) !== 0) {
                this.direct.replace(i, finishOnly);
            }
        }
        // A block owns its storage, but its implicit release has no live slots.
        // The explicit End call selects the element release at the point of removal.
        parts.owned.spread(this.explicit);
        parts.owned.spreadExcept(this.finish, empty);
        for (let i: uint32 = 0; i < count; i += 1) {
            const type = new Id<TypeRow>(i);
            if (!program.types.open(type) && copiedHandle(program, type)) {
                empty.replace(i, 1);
            }
        }
        parts.owned.spreadExcept(this.visible, empty);
        parts.owned.spreadExcept(this.failures, empty);
    }
}

export class TypeContents {
    private readonly found: Parts;
    private readonly duties: Duties;
    private readonly circles: Circles;

    constructor(program: Program) {
        let parts = new Parts(program.types.count());
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            if (!program.types.open(type)) {
                parts.describe(program, type);
            }
        }
        parts.hidden(program);
        const circles = new Circles(parts.owned);
        parts.close(circles);
        this.duties = new Duties(program, parts);
        this.circles = move(circles);
        this.found = move(parts);
    }

    // Edge cursors start at one. Zero is the end.
    first(type: TypeId): uint32 {
        return this.found.firsts.at(type.position);
    }
    next(cursor: uint32): uint32 {
        return this.found.next.at(cursor - 1);
    }
    edge(cursor: uint32): TypeEdge {
        return rowAt(this.found.rows, cursor - 1);
    }
    reads(type: TypeId): boolean {
        return this.found.reads.at(type.position) !== 0;
    }
    changes(type: TypeId): boolean {
        return this.found.changes.at(type.position) !== 0;
    }
    containsLoan(type: TypeId): boolean {
        return this.reads(type) || this.changes(type);
    }
    valueOnly(type: TypeId): boolean {
        return (
            this.found.indirect.at(type.position) === 0 &&
            !this.containsLoan(type) &&
            !this.directDuty(type) &&
            !this.finish(type) &&
            !this.hasExplicitHook(type)
        );
    }
    functions(type: TypeId): boolean {
        return this.found.functions.at(type.position) !== 0;
    }
    interfaces(type: TypeId): boolean {
        return this.found.interfaces.at(type.position) !== 0;
    }
    hasRestrictedField(type: TypeId): boolean {
        return this.found.restricted.at(type.position) !== 0;
    }
    hasExplicitHook(type: TypeId): boolean {
        return this.duties.explicit.at(type.position) !== 0;
    }
    directDuty(type: TypeId): boolean {
        return this.duties.direct.at(type.position) !== 0;
    }
    directVisible(type: TypeId): boolean {
        return this.duties.direct.at(type.position) >= visibleEnd;
    }
    directFailure(type: TypeId): boolean {
        return this.duties.direct.at(type.position) === failingEnd;
    }
    finish(type: TypeId): boolean {
        return this.duties.finish.at(type.position) !== 0;
    }
    visible(type: TypeId): boolean {
        return this.duties.visible.at(type.position) !== 0;
    }
    fallibleHook(type: TypeId): InstanceId | null {
        const hook = this.duties.hooks.at(type.position);
        return hook === 0 ? null : new Id<InstanceKey>(hook - 1);
    }
    hookThrows(type: TypeId): boolean {
        return this.duties.hooks.at(type.position) !== 0;
    }
    throws(type: TypeId): boolean {
        return this.duties.failures.at(type.position) !== 0;
    }
    group(type: TypeId): uint32 | null {
        return this.circles.of(type.position);
    }
    owned(): borrow<Graph> {
        return this.found.owned;
    }
    named(): borrow<Graph> {
        return this.found.named;
    }
    exposure(): borrow<Graph> {
        return this.found.expose;
    }
}

// A union constant stores one component with the semantic type of its active arm.
export function activeType(program: Program, type: TypeId, value: ConstantId): TypeId | null {
    const types: borrow<Types> = program.types;
    const wrapped = program.value(value);
    const union = types.kind(type).same(kindUnion);
    let part = value;
    if (union && is<AggregateConstant>(wrapped) && wrapped.type.same(type)) {
        if (wrapped.components.count !== 1) {
            return null;
        }
        part = program.at(wrapped.components, 0);
    }
    const stored = storedType(program.value(part));
    let found: TypeId | null = null;
    const count: uint32 = union ? types.alternativeCount(type) : 1;
    for (let i: uint32 = 0; i < count; i += 1) {
        const arm = union ? types.alternative(type, i) : type;
        if (!arm.same(stored)) {
            continue;
        }
        if (found !== null) {
            return null;
        }
        found = arm;
    }
    return found;
}

export function optionalPayload(program: Program, type: TypeId): TypeId | null {
    const types: borrow<Types> = program.types;
    if (!types.kind(type).same(kindUnion) || types.alternativeCount(type) !== 2) {
        return null;
    }
    const left = types.alternative(type, 0);
    const right = types.alternative(type, 1);
    const a = types.kind(left).same(kindAbsence);
    const b = types.kind(right).same(kindAbsence);
    return a === b ? null : a ? right : left;
}

export function bindingType(program: Program, type: TypeId, path: List<uint32>): TypeId | null {
    let current = type;
    for (let i: uint32 = 0; i < rowCount(path); i += 1) {
        const position = rowAt(path, i);
        if (program.types.kind(current).same(kindUnion)) {
            const payload = optionalPayload(program, current);
            if (position !== 0 || payload === null) {
                return null;
            }
            current = payload;
        } else {
            if (!program.types.applied(current) || position >= program.types.argumentCount(current)) {
                return null;
            }
            current = program.types.argument(current, position);
        }
    }
    return current;
}

// The call itself releases these values, even when it only borrows the collection.
export function releasedElement(types: Types, call: Call): TypeId | null {
    const target = elementUse(call.target);
    if (target === null || !target.use.releases) {
        return null;
    }
    const at = insideAt(types.kind(target.type));
    return at === null ? null : types.argument(target.type, at);
}
