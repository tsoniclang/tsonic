import { move, is, Error, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import { classRole } from "../../syntax/tokens/declaration-roles.js";
import { Contract as Aggregate, Field } from "../../syntax/nodes/declaration.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { chargePublication, chargeStorage } from "../../diagnostics/dimensions.js";
import { issueSIG06 } from "../../diagnostics/codes.js";
import {
    kindBlock,
    kindUnsafeCell,
    kindArray,
    kindNominal,
    kindRecord,
    kindUnion,
    kindVariable,
    grows,
    insideAt,
} from "../../types/domains/domains.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type DeclarationId } from "../../names/declarations/declaration.js";
import { type TypeId, type TypeRow } from "../../types/rows/type-rows.js";
import { Finding } from "../../diagnostics/finding.js";
import { type Reports } from "../../diagnostics/reports.js";
import { Withheld } from "../../diagnostics/withheld.js";
import { appendRow, createList, editRow, popRow, rowAt, rowCount, type List } from "../../platform/list.js";
import { editLast } from "../../base/order/stack.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { Substitutions } from "../../types/relations/substitution.js";

import type { Types } from "../../types/formation/formation.js";
import type { SignatureFormation } from "./annotations.js";
import type { Annotations } from "../inputs/type-syntax.js";

class SchemaId implements ImplicitlyCopyable {
    readonly position: uint32;
    constructor(position: uint32) {
        this.position = position;
    }
}

class Schema {
    readonly owner: DeclarationId;
    stored: Uint32Vector;
    readonly instance: TypeId;
    readonly specialized: boolean;
    started: boolean;
    finished: boolean;

    constructor(owner: DeclarationId, instance: TypeId, specialized: boolean) {
        this.stored = new Uint32Vector(0xffff_ffff);
        this.started = false;
        this.finished = false;
        this.owner = owner;
        this.instance = instance;
        this.specialized = specialized;
    }
}

class Projection implements ImplicitlyCopyable {
    readonly field: DeclarationId;
    readonly type: TypeId | null;
    readonly instantiate: boolean;

    constructor(field: DeclarationId, type: TypeId | null, instantiate: boolean) {
        this.instantiate = instantiate;
        this.field = field;
        this.type = type;
    }
}

class Frame {
    readonly schema: SchemaId;
    pending: List<Projection>;
    private next: uint32;

    constructor(schema: SchemaId, owner: DeclarationId) {
        this.pending = createList<Projection>();
        this.schema = schema;
        this.next = owner.position + 1;
    }

    follow(
        this: mut<Frame>,
        types: Types,
        projected: Projection,
        slots: Uint32Vector,
        reports: mut<Reports>,
        site: Span,
    ): boolean {
        const type = projected.type;
        if (type === null) {
            throw new Error("Missing field type");
        }
        const count = slots.count();
        if (!reports.admitWork(chargeStorage, count, site)) {
            return false;
        }
        for (let end = count; end > 0; end -= 1) {
            appendRow(this.pending, new Projection(projected.field, types.argument(type, slots.at(end - 1)), false));
        }
        return true;
    }

    expand(
        this: mut<Frame>,
        types: Types,
        field: DeclarationId,
        type: TypeId,
        reports: mut<Reports>,
        site: Span,
    ): boolean {
        if (types.kind(type).same(kindArray) || types.kind(type).same(kindUnsafeCell)) {
            appendRow(this.pending, new Projection(field, types.argument(type, 0), false));
            return true;
        }
        const count = types.partCount(type);
        if (!reports.admitWork(chargeStorage, count, site)) {
            return false;
        }
        for (let end = count; end > 0; end -= 1) {
            appendRow(this.pending, new Projection(field, types.part(type, end - 1), false));
        }
        return true;
    }

    take(this: mut<Frame>, bindings: Bindings, annotations: Annotations, schema: Schema): Projection | null {
        const syntax = bindings.syntax();
        if (rowCount(this.pending) !== 0) {
            return popRow(this.pending);
        }
        while (this.next < bindings.count() && syntax.belongsTo(this.next, schema.owner.position)) {
            const field = bindings.declarationAt(this.next);
            this.next += 1;
            const node = bindings.definition(field);
            const data = syntax.production(node);
            if (!is<Field>(data)) {
                continue;
            }
            const type = annotations.get(node);
            if (type === null) {
                continue;
            }
            const access = annotations.loans.access(data.annotation.of(node));
            return new Projection(field, access.value() ? type : null, schema.specialized);
        }
        return null;
    }
}

// Whether the types of its fields go into the table: with arguments they are not the written ones, and the paths of loans need them.
function listed(types: Types, type: TypeId): boolean {
    return types.argumentCount(type) !== 0 || !types.layouts.empty(types.nominalOwner(type));
}

function fieldSite(bindings: Bindings, id: DeclarationId): Span {
    const syntax = bindings.syntax();
    const field = bindings.definition(id);
    const data = syntax.production(field);
    if (!is<Field>(data)) {
        throw new Error("Expected stored field");
    }
    return syntax.span(data.annotation.of(field));
}

export class Storage {
    private known: PairIndex;
    private schemas: List<Schema>;
    private visited: PairIndex;
    private substitutions: Substitutions;
    private withheld: Withheld;
    // All fields have a type. From then on a body can bring new instances.
    complete: boolean;

    constructor() {
        this.complete = false;
        this.known = new PairIndex();
        this.schemas = createList<Schema>();
        this.visited = new PairIndex();
        this.substitutions = new Substitutions(null);
        this.withheld = new Withheld();
    }

    private project(
        this: mut<Storage>,
        bindings: Bindings,
        types: mut<Types>,
        annotations: Annotations,
        type: TypeId,
        reports: mut<Reports>,
    ): SchemaId | null {
        const syntax = bindings.syntax();
        const owner = types.nominalOwner(type);
        const definition = bindings.definition(owner);
        const template = annotations.get(definition);
        if (template === null) {
            throw new Error("Missing storage template");
        }
        let instance = template;
        const fixed = types.specializedStorage(type);
        if (fixed) {
            const previous = this.known.lookup(owner.position, type.position);
            if (previous !== null) {
                return new SchemaId(previous);
            }
            const width = types.argumentCount(type);
            if (!reports.admitWork(chargeStorage, width, syntax.span(definition))) {
                return null;
            }
            let argumentsList = new IdList<TypeRow>();
            for (let index: uint32 = 0; index < width; index += 1) {
                const argument = types.argument(type, index);
                argumentsList.append(types.projectsStorage(argument) ? argument : types.argument(template, index));
            }
            instance = types.nominal(owner, argumentsList, kindNominal);
        }
        const next = rowCount(this.schemas);
        const prior = this.known.insert(owner.position, instance.position, next);
        if (fixed && instance.position !== type.position) {
            this.known.insert(owner.position, type.position, prior ?? next);
        }
        if (prior !== null) {
            return new SchemaId(prior);
        }
        if (fixed && !reports.admitWork(chargeStorage, syntax.childCount(definition), syntax.span(definition))) {
            return null;
        }
        appendRow(this.schemas, new Schema(owner, instance, fixed));
        return new SchemaId(next);
    }

    declare(
        this: mut<Storage>,
        bindings: Bindings,
        types: mut<Types>,
        annotations: Annotations,
        reports: mut<Reports>,
    ): boolean {
        const syntax = bindings.syntax();
        for (let index: uint32 = 0; index < bindings.count(); index += 1) {
            const definition = syntax.definition(index);
            const declaration = syntax.production(definition);
            if (!is<Aggregate>(declaration) || !classRole(declaration.role)) {
                continue;
            }
            const instance = annotations.get(definition);
            if (instance === null) {
                throw new Error("Missing class type");
            }
            if (!this.check(bindings, types, annotations, instance, reports)) {
                return false;
            }
        }
        return this.close(bindings, types, annotations, reports);
    }

    // Start with the checked inventory. Follow only inline components of
    // fresh projections, never the open-ended graph behind a reference.
    components(
        bindings: Bindings,
        types: mut<Types>,
        formation: mut<SignatureFormation>,
        reports: mut<Reports>,
    ): boolean {
        const syntax = bindings.syntax();
        const count = types.count();
        const start = types.layouts.components.count();
        if (bindings.count() === 0) {
            return true;
        }
        const origin = syntax.span(syntax.definition(0));
        if (!reports.admitWork(chargePublication, count, origin)) {
            return false;
        }
        let pending = new IdList<TypeRow>();
        let seen = new PairIndex();
        for (let index: uint32 = 0; index < count; index += 1) {
            const type = new Id<TypeRow>(index);
            if (types.kind(type).same(kindNominal) && !types.open(type) && listed(types, type)) {
                pending.append(type);
            }
        }
        while (pending.count() !== 0) {
            const type = pending.pop();
            if (seen.insert(type.position, 0, 0) !== null) {
                continue;
            }
            const kind = types.kind(type);
            if (kind.same(kindArray)) {
                if (!types.emptyExtent(types.extent(type))) {
                    pending.append(types.argument(type, 0));
                }
            } else if (grows(kind) || kind.same(kindUnsafeCell) || kind.same(kindBlock)) {
                const at = insideAt(kind);
                if (at !== null) {
                    pending.append(types.argument(type, at));
                }
            } else if (kind.same(kindUnion) || kind.same(kindRecord)) {
                const width = types.partCount(type);
                if (!reports.admitWork(chargePublication, width, origin)) {
                    return false;
                }
                for (let slot: uint32 = 0; slot < width; slot += 1) {
                    pending.append(types.part(type, slot));
                }
            } else if (kind.same(kindNominal) && listed(types, type)) {
                const owner = types.nominalOwner(type);
                const width = bindings.fieldCount(owner);
                if (!formation.components(bindings, types, type, reports)) {
                    return false;
                }
                for (let slot: uint32 = 0; slot < width; slot += 1) {
                    const field = bindings.fieldAt(owner, slot);
                    const node = bindings.definition(field);
                    const data = syntax.production(node);
                    if (!is<Field>(data)) {
                        throw new Error("Expected stored field");
                    }
                    if (!formation.annotations.loans.access(data.annotation.of(node)).value()) {
                        continue;
                    }
                    const position = types.layouts.components.lookup(type.position, field.position);
                    if (position === null) {
                        throw new Error("Missing storage projection");
                    }
                    const actual = new Id<TypeRow>(position);
                    if (
                        types.kind(actual).same(kindNominal) &&
                        bindings.hasReferenceDecorator(types.nominalOwner(actual))
                    ) {
                        continue;
                    }
                    if (actual.position >= count) {
                        pending.append(actual);
                    }
                }
            }
        }
        return formation.finishComponents(bindings, types, start, reports);
    }

    close(
        this: mut<Storage>,
        bindings: Bindings,
        types: mut<Types>,
        annotations: Annotations,
        reports: mut<Reports>,
    ): boolean {
        const before = reports.findingCount();
        while (true) {
            const instance = types.nextStorageInstance();
            if (instance === null) {
                break;
            }
            if (!this.check(bindings, types, annotations, instance, reports)) {
                return false;
            }
        }
        // Code with such a type has no layout, so a trial cannot run it.
        return this.withheld.settle(before, reports) && this.withheld.none();
    }

    private stored(
        this: mut<Storage>,
        types: mut<Types>,
        current: TypeId,
        item: Projection,
        reports: mut<Reports>,
        origin: Span,
    ): TypeId | null {
        if (item.type === null || !item.instantiate) {
            return item.type;
        }
        return this.substitutions.member(types, current, item.type, reports, origin);
    }

    private begin(
        this: mut<Storage>,
        bindings: Bindings,
        types: mut<Types>,
        annotations: Annotations,
        instance: TypeId,
        reports: mut<Reports>,
    ): Frame | null {
        const initial = this.project(bindings, types, annotations, instance, reports);
        if (initial === null) {
            return null;
        }
        let root = editRow(this.schemas, initial.position);
        if (root.finished) {
            return null;
        }
        root.started = true;
        return new Frame(initial, root.owner);
    }

    private check(
        this: mut<Storage>,
        bindings: Bindings,
        types: mut<Types>,
        annotations: Annotations,
        instance: TypeId,
        reports: mut<Reports>,
    ): boolean {
        const syntax = bindings.syntax();
        if (bindings.hasReferenceDecorator(types.nominalOwner(instance))) {
            return true;
        }
        const first = this.begin(bindings, types, annotations, instance, reports);
        if (first === null) {
            return !reports.stopped();
        }
        let pending = createList<Frame>();
        appendRow(pending, move(first));
        while (rowCount(pending) !== 0) {
            let frame = editLast(pending);
            const position = frame.schema.position;
            const schema = rowAt(this.schemas, position);
            const item = frame.take(bindings, annotations, schema);
            if (item === null) {
                editRow(this.schemas, position).finished = true;
                popRow(pending);
                continue;
            }
            const origin = fieldSite(bindings, item.field);
            if (!reports.admitWork(chargeStorage, 1, origin)) {
                return false;
            }
            const owner = schema.owner;
            const current = schema.instance;
            const type = this.stored(types, current, item, reports, origin);
            if (type === null) {
                if (reports.stopped()) {
                    return false;
                }
                continue;
            }
            const kind = types.kind(type);
            if (kind.same(kindNominal)) {
                const next = types.nominalOwner(type);
                if (bindings.hasReferenceDecorator(next)) {
                    continue;
                }
                const id = this.project(bindings, types, annotations, type, reports);
                if (id === null) {
                    return false;
                }
                let target = editRow(this.schemas, id.position);
                if (!target.started) {
                    target.started = true;
                    appendRow(frame.pending, item.instantiate ? new Projection(item.field, type, false) : item);
                    appendRow(pending, new Frame(id, target.owner));
                    continue;
                }
                if (!target.finished) {
                    if (!reports.report(Finding.plain(issueSIG06, origin, syntax.span(bindings.nameNode(next))))) {
                        return false;
                    }
                    continue;
                }
                if (this.visited.insert(current.position, type.position, 0) !== null) {
                    continue;
                }
                if (!frame.follow(types, new Projection(item.field, type, false), target.stored, reports, origin)) {
                    return false;
                }
            } else if (
                kind.same(kindArray) ||
                kind.same(kindUnsafeCell) ||
                kind.same(kindUnion) ||
                kind.same(kindRecord)
            ) {
                if (kind.same(kindArray) && types.emptyExtent(types.extent(type))) {
                    continue;
                }
                if (this.visited.insert(current.position, type.position, 0) !== null) {
                    continue;
                }
                if (!frame.expand(types, item.field, type, reports, origin)) {
                    return false;
                }
            } else if (kind.same(kindVariable)) {
                const variable = types.variable(type);
                if (!variable.declaration.same(owner)) {
                    throw new Error("Foreign field variable");
                }
                if (this.visited.insert(current.position, type.position, 0) === null) {
                    editRow(this.schemas, position).stored.append(variable.position);
                }
            }
        }
        return true;
    }
}
