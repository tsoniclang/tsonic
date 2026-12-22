import { is, Error, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { contractClass } from "../syntax/declaration-roles.js";
import { Contract as Aggregate, Field } from "../syntax/declaration.js";
import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { chargePublication, chargeStorage } from "../diagnostics/dimensions.js";
import { issueSIG06 } from "../diagnostics/codes.js";
import { kindFixedArray, kindNominal, kindUnion, kindVariable } from "../types/domains.js";
import type { Bindings } from "../names/scopes.js";
import { type DeclarationId } from "../names/declaration.js";
import { type TypeId, type TypeRow } from "../types/type-rows.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import { appendRow, createList, editRow, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { editLast } from "../base/stack.js";
import { PairIndex } from "../base/pair-index.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import type { Syntax } from "../syntax/tree.js";
import { Substitutions } from "../types/substitution.js";

import type { Types } from "../types/formation.js";
import type { Annotations } from "./type-syntax.js";

class SchemaId implements ImplicitlyCopyable {
    readonly position: uint32;
    constructor(position: uint32) { this.position = position; }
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

    take(this: mut<Frame>, syntax: Syntax, bindings: Bindings, annotations: Annotations, schema: Schema): Projection | null {
        if (rowCount(this.pending) !== 0) return popRow(this.pending);
        while (this.next < bindings.count() && syntax.belongsTo(this.next, schema.owner.position)) {
            const field = bindings.declarationAt(this.next);
            this.next += 1;
            const node = bindings.definition(field);
            const data = syntax.production(node);
            if (!is<Field>(data)) continue;
            const type = annotations.get(node);
            if (type === null) continue;
            const access = annotations.loans.access(syntax, bindings, data.annotation.of(node));
            return new Projection(field, access.value() ? type : null, schema.specialized);
        }
        return null;
    }
}

export class Storage {
    private known: PairIndex;
    private schemas: List<Schema>;
    private visited: PairIndex;
    private substitutions: Substitutions;

    constructor() {
        this.known = new PairIndex();
        this.schemas = createList<Schema>();
        this.visited = new PairIndex();
        this.substitutions = new Substitutions(null);
    }

    private project(this: mut<Storage>, syntax: Syntax, bindings: Bindings, types: mut<Types>, annotations: Annotations,
        type: TypeId, reports: mut<Reports>): SchemaId | null {
        const owner = types.nominalOwner(type);
        const definition = bindings.definition(owner);
        const template = annotations.get(definition);
        if (template === null) throw new Error("Missing storage template");
        let instance = template;
        const fixed = types.specializedStorage(type);
        if (fixed) {
            const previous = this.known.lookup(owner.position, type.position);
            if (previous !== null) return new SchemaId(previous);
            const width = types.argumentCount(type);
            if (!reports.admitWork(chargeStorage, width, syntax.span(definition))) return null;
            let argumentsList = new IdList<TypeRow>();
            for (let index: uint32 = 0; index < width; index += 1) {
                const argument = types.argument(type, index);
                argumentsList.append(types.projectsStorage(argument) ? argument : types.argument(template, index));
            }
            instance = types.nominal(owner, argumentsList, kindNominal);
        }
        const next = rowCount(this.schemas);
        const prior = this.known.insert(owner.position, instance.position, next);
        if (fixed && instance.position !== type.position) this.known.insert(owner.position, type.position, prior ?? next);
        if (prior !== null) return new SchemaId(prior);
        if (fixed && !reports.admitWork(chargeStorage, syntax.childCount(definition), syntax.span(definition))) return null;
        appendRow(this.schemas, new Schema(owner, instance, fixed));
        return new SchemaId(next);
    }

    declare(this: mut<Storage>, syntax: Syntax, bindings: Bindings, types: mut<Types>, annotations: Annotations,
        reports: mut<Reports>): boolean {
        for (let index: uint32 = 0; index < bindings.count(); index += 1) {
            const definition = syntax.definition(index);
            const declaration = syntax.production(definition);
            if (!is<Aggregate>(declaration) || !declaration.role.same(contractClass)) continue;
            const instance = annotations.get(definition);
            if (instance === null) throw new Error("Missing class type");
            if (!this.check(syntax, bindings, types, annotations, instance, reports)) return false;
        }
        return this.close(syntax, bindings, types, annotations, reports);
    }

    // Start with the checked inventory. Follow only inline components of
    // fresh projections, never the open-ended graph behind a reference.
    components(this: mut<Storage>, bindings: Bindings, types: mut<Types>, annotations: Annotations,
        output: mut<PairIndex>, reports: mut<Reports>): boolean {
        const syntax = bindings.syntax();
        const count = types.count();
        if (bindings.count() === 0) return true;
        const origin = syntax.span(syntax.definition(0));
        if (!reports.admitWork(chargePublication, count, origin)) return false;
        let pending = new IdList<TypeRow>();
        let seen = new PairIndex();
        for (let index: uint32 = 0; index < count; index += 1) {
            const type = new Id<TypeRow>(index);
            if (types.kind(type).same(kindNominal) && types.argumentCount(type) !== 0 && !types.open(type)) pending.append(type);
        }
        while (pending.count() !== 0) {
            const type = pending.pop();
            if (seen.insert(type.position, 0, 0) !== null) continue;
            const kind = types.kind(type);
            if (kind.same(kindFixedArray)) {
                if (!types.emptyExtent(types.extent(type))) pending.append(types.argument(type, 0));
            } else if (kind.same(kindUnion)) {
                const width = types.alternativeCount(type);
                if (!reports.admitWork(chargePublication, width, origin)) return false;
                for (let slot: uint32 = 0; slot < width; slot += 1) pending.append(types.alternative(type, slot));
            } else if (kind.same(kindNominal) && types.argumentCount(type) !== 0) {
                const owner = types.nominalOwner(type);
                const width = bindings.fieldCount(owner);
                if (!reports.admitWork(chargePublication, width, syntax.span(bindings.definition(owner)))) return false;
                for (let slot: uint32 = 0; slot < width; slot += 1) {
                    const field = bindings.fieldAt(owner, slot);
                    const node = bindings.definition(field);
                    const data = syntax.production(node);
                    if (!is<Field>(data)) throw new Error("Expected stored field");
                    const template = annotations.get(node);
                    if (template === null) throw new Error("Missing declared field type");
                    const actual = this.substitutions.member(types, type, template, reports, syntax.span(node));
                    if (actual === null) {
                        if (reports.stopped()) return false;
                        if (!reports.hasErrors()) throw new Error("Missing storage projection");
                        continue;
                    }
                    output.insert(type.position, field.position, actual.position);
                    if (!annotations.loans.access(syntax, bindings, data.annotation.of(node)).value()) continue;
                    if (types.kind(actual).same(kindNominal) && bindings.hasReferenceDecorator(types.nominalOwner(actual))) continue;
                    if (actual.position >= count) pending.append(actual);
                }
            }
        }
        return true;
    }

    close(this: mut<Storage>, syntax: Syntax, bindings: Bindings, types: mut<Types>, annotations: Annotations,
        reports: mut<Reports>): boolean {
        while (true) {
            const instance = types.nextStorageInstance();
            if (instance === null) return true;
            if (!this.check(syntax, bindings, types, annotations, instance, reports)) return false;
        }
    }

    private check(this: mut<Storage>, syntax: Syntax, bindings: Bindings, types: mut<Types>, annotations: Annotations,
        instance: TypeId, reports: mut<Reports>): boolean {
        if (bindings.hasReferenceDecorator(types.nominalOwner(instance))) return true;
        const initial = this.project(syntax, bindings, types, annotations, instance, reports);
        if (initial === null) return false;
        let root = editRow(this.schemas, initial.position);
        if (root.finished) return true;
        root.started = true;
        let pending = createList<Frame>();
        appendRow(pending, new Frame(initial, root.owner));
        while (rowCount(pending) !== 0) {
            let frame = editLast(pending);
            const position = frame.schema.position;
            const schema = rowAt(this.schemas, position);
            const item = frame.take(syntax, bindings, annotations, schema);
            if (item === null) {
                editRow(this.schemas, position).finished = true;
                popRow(pending);
                continue;
            }
            const field = bindings.definition(item.field);
            const data = syntax.production(field);
            if (!is<Field>(data)) throw new Error("Expected stored field");
            const origin = syntax.span(data.annotation.of(field));
            if (!reports.admitWork(chargeStorage, 1, origin)) return false;
            if (item.type === null) continue;
            const current = schema.instance;
            let type = item.type;
            if (item.instantiate) {
                const projected = this.substitutions.member(types, current, type, reports, origin);
                if (projected === null) {
                    if (reports.stopped()) return false;
                    continue;
                }
                type = projected;
            }
            const kind = types.kind(type);
            if (kind.same(kindNominal)) {
                const next = types.nominalOwner(type);
                if (bindings.hasReferenceDecorator(next)) continue;
                const id = this.project(syntax, bindings, types, annotations, type, reports);
                if (id === null) return false;
                let target = editRow(this.schemas, id.position);
                if (!target.started) {
                    target.started = true;
                    appendRow(frame.pending, item.instantiate ? new Projection(item.field, type, false) : item);
                    appendRow(pending, new Frame(id, target.owner));
                    continue;
                }
                if (!target.finished) {
                    if (!reports.report(Finding.plain(issueSIG06, origin, syntax.span(bindings.nameNode(next))))) return false;
                    continue;
                }
                if (this.visited.insert(current.position, type.position, 0) !== null) continue;
                const count = target.stored.count();
                if (!reports.admitWork(chargeStorage, count, origin)) return false;
                for (let end = count; end > 0; end -= 1) {
                    appendRow(frame.pending, new Projection(item.field, types.argument(type, target.stored.at(end - 1)), false));
                }
            } else if (kind.same(kindFixedArray)) {
                if (types.emptyExtent(types.extent(type)) || this.visited.insert(current.position, type.position, 0) !== null) continue;
                appendRow(frame.pending, new Projection(item.field, types.argument(type, 0), false));
            } else if (kind.same(kindUnion)) {
                if (this.visited.insert(current.position, type.position, 0) !== null) continue;
                const count = types.alternativeCount(type);
                if (!reports.admitWork(chargeStorage, count, origin)) return false;
                for (let end = count; end > 0; end -= 1) {
                    appendRow(frame.pending, new Projection(item.field, types.alternative(type, end - 1), false));
                }
            } else if (kind.same(kindVariable)) {
                const variable = types.variable(type);
                if (variable.declaration.position !== schema.owner.position) throw new Error("Foreign field variable");
                if (this.visited.insert(current.position, type.position, 0) === null) {
                    editRow(this.schemas, position).stored.append(variable.position);
                }
            }
        }
        return true;
    }
}
