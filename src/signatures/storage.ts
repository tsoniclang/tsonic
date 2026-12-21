import type { Bindings } from "../binding/scopes.js";
import type { DeclarationId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { editLast } from "../platform/stack.js";
import { PairIndex } from "../platform/pair-index.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
import type { Syntax } from "../syntax/tree.js";
import { Substitutions } from "../types/substitution.js";
import { TypeList, type Types } from "../types/formation.js";
import type { Annotations } from "./annotations.js";

class Schema {
    readonly owner: DeclarationId;
    readonly stored: Uint32Vector;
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

class Projection {
    readonly field: DeclarationId;
    readonly type: TypeId;

    readonly instantiate: boolean;

    constructor(field: DeclarationId, type: TypeId, instantiate: boolean) {
        this.instantiate = instantiate;
        this.field = field;
        this.type = type;
    }
}

class Frame {
    readonly schema: Schema;
    pending: List<Projection>;
    private next: uint32;

    constructor(schema: Schema) {
        this.pending = createList<Projection>();
        this.schema = schema;
        this.next = schema.owner.index() + 1;
    }

    take(this: mut<Frame>, syntax: Syntax, bindings: Bindings, annotations: Annotations): Projection | null {
        if (rowCount(this.pending) !== 0) return popRow(this.pending);
        while (this.next < bindings.count() && syntax.containingDeclaration(this.next) === this.schema.owner.index()) {
            const field = bindings.declarationAt(this.next);
            this.next += 1;
            const node = bindings.definition(field);
            if (syntax.kind(node) !== "Field") continue;
            const type = annotations.get(node);
            if (type !== null) return new Projection(field, type, this.schema.specialized);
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
        type: TypeId, reports: mut<Reports>): Schema | null {
        const owner = types.nominalOwner(type);
        const definition = bindings.definition(owner);
        const template = annotations.get(definition);
        if (template === null) throw new Error("Missing storage template");
        let instance = template;
        const fixed = types.specializedStorage(type);
        if (fixed) {
            const previous = this.known.lookup(owner.index(), type.index());
            if (previous !== null) return rowAt(this.schemas, previous);
            const width = types.argumentCount(type);
            if (!reports.admitWork("storage", width, syntax.span(definition))) return null;
            const argumentsList = new TypeList();
            for (let index: uint32 = 0; index < width; index += 1) {
                const argument = types.argument(type, index);
                argumentsList.append(types.projectsStorage(argument) ? argument : types.argument(template, index));
            }
            instance = types.nominal(owner, argumentsList, "Nominal");
        }
        const next = rowCount(this.schemas);
        const prior = this.known.insert(owner.index(), instance.index(), next);
        if (fixed && instance.index() !== type.index()) this.known.insert(owner.index(), type.index(), prior ?? next);
        if (prior !== null) return rowAt(this.schemas, prior);
        if (fixed && !reports.admitWork("storage", syntax.childCount(definition), syntax.span(definition))) return null;
        const schema = new Schema(owner, instance, fixed);
        appendRow(this.schemas, schema);
        return schema;
    }

    declare(this: mut<Storage>, syntax: Syntax, bindings: Bindings, types: mut<Types>, annotations: Annotations,
        reports: mut<Reports>): boolean {
        for (let index: uint32 = 0; index < bindings.count(); index += 1) {
            const definition = syntax.definition(index);
            if (syntax.kind(definition) !== "Class") continue;
            const instance = annotations.get(definition);
            if (instance === null) throw new Error("Missing class type");
            if (!this.check(syntax, bindings, types, annotations, instance, reports)) return false;
        }
        return this.close(syntax, bindings, types, annotations, reports);
    }

    close(this: mut<Storage>, syntax: Syntax, bindings: Bindings, types: mut<Types>, annotations: Annotations,
        reports: mut<Reports>): boolean {
        while (true) {
            const instances = types.takeStorageInstances();
            if (instances.count() === 0) return true;
            for (let index: uint32 = 0; index < instances.count(); index += 1) {
                if (!this.check(syntax, bindings, types, annotations, instances.at(index), reports)) return false;
            }
        }
    }

    private check(this: mut<Storage>, syntax: Syntax, bindings: Bindings, types: mut<Types>, annotations: Annotations,
        instance: TypeId, reports: mut<Reports>): boolean {
        if (bindings.decorator(types.nominalOwner(instance))?.kind === "ReferenceDecorator") return true;
        const initial = this.project(syntax, bindings, types, annotations, instance, reports);
        if (initial === null) return false;
        if (initial.finished) return true;
        initial.started = true;
        let pending = createList<Frame>();
        appendRow(pending, new Frame(initial));
        while (rowCount(pending) !== 0) {
            let frame = editLast(pending);
            const item = frame.take(syntax, bindings, annotations);
            if (item === null) {
                frame.schema.finished = true;
                popRow(pending);
                continue;
            }
            const origin = syntax.span(syntax.fieldType(bindings.definition(item.field)));
            if (!reports.admitWork("storage", 1, origin)) return false;
            const schema = frame.schema;
            let type = item.type;
            if (item.instantiate) {
                const projected = this.substitutions.member(types, schema.instance, type, reports, origin);
                if (projected === null) {
                    if (reports.stopped()) return false;
                    continue;
                }
                type = projected;
            }
            const kind = types.kind(type);
            if (kind === "Nominal") {
                const next = types.nominalOwner(type);
                if (bindings.decorator(next)?.kind === "ReferenceDecorator") continue;
                const target = this.project(syntax, bindings, types, annotations, type, reports);
                if (target === null) return false;
                if (!target.started) {
                    target.started = true;
                    appendRow(frame.pending, item.instantiate ? new Projection(item.field, type, false) : item);
                    appendRow(pending, new Frame(target));
                    continue;
                }
                if (!target.finished) {
                    if (!reports.report(Finding.member("SIG06", origin, syntax.span(bindings.nameNode(next))))) return false;
                    continue;
                }
                if (this.visited.insert(schema.instance.index(), type.index(), 0) !== null) continue;
                const count = target.stored.count();
                if (!reports.admitWork("storage", count, origin)) return false;
                for (let end = count; end > 0; end -= 1) {
                    appendRow(frame.pending, new Projection(item.field, types.argument(type, target.stored.at(end - 1)), false));
                }
            } else if (kind === "FixedArray") {
                if (types.size(types.extent(type)) === 0 || this.visited.insert(schema.instance.index(), type.index(), 0) !== null) continue;
                appendRow(frame.pending, new Projection(item.field, types.argument(type, 0), false));
            } else if (kind === "Union") {
                if (this.visited.insert(schema.instance.index(), type.index(), 0) !== null) continue;
                const count = types.alternativeCount(type);
                if (!reports.admitWork("storage", count, origin)) return false;
                for (let end = count; end > 0; end -= 1) {
                    appendRow(frame.pending, new Projection(item.field, types.alternative(type, end - 1), false));
                }
            } else if (kind === "Variable") {
                const variable = types.variable(type);
                if (variable.declaration.index() !== schema.owner.index()) throw new Error("Foreign field variable");
                if (this.visited.insert(schema.instance.index(), type.index(), 0) === null) schema.stored.append(variable.position);
            }
        }
        return true;
    }
}
