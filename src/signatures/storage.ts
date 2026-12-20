import type { Bindings } from "../binding/scopes.js";
import type { DeclarationId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
import type { Syntax } from "../syntax/tree.js";
import type { Types } from "../types/formation.js";
import type { Annotations } from "./annotations.js";

class Schema {
    readonly owner: DeclarationId;
    readonly stored = new Uint32Vector(0xffff_ffff);
    finished = false;

    constructor(owner: DeclarationId) { this.owner = owner; }
}

class Projection {
    readonly field: DeclarationId;
    readonly type: TypeId;

    constructor(field: DeclarationId, type: TypeId) {
        this.field = field;
        this.type = type;
    }
}

class Frame {
    readonly schema: Schema;
    readonly pending = new List<Projection>();
    private next: uint32;

    constructor(schema: Schema) {
        this.schema = schema;
        this.next = schema.owner.index() + 1;
    }

    take(this: mut<Frame>, syntax: Syntax, bindings: Bindings, annotations: Annotations): Projection | null {
        if (this.pending.count() !== 0) return this.pending.pop();
        while (this.next < bindings.count() && syntax.containingDeclaration(this.next) === this.schema.owner.index()) {
            const field = bindings.declarationAt(this.next);
            this.next += 1;
            const node = bindings.definition(field);
            if (syntax.kind(node) !== "Field") continue;
            const type = annotations.get(node);
            if (type !== null) return new Projection(field, type);
        }
        return null;
    }
}

export function checkStorage(syntax: Syntax, bindings: Bindings, types: Types, annotations: Annotations,
    reports: mut<Reports>): boolean {
    const schemas = new List<Schema | null>();
    for (let position: uint32 = 0; position < bindings.count(); position += 1) schemas.append(null);
    const pending = new List<Frame>();
    const visited = new PairIndex();
    for (let position: uint32 = 0; position < bindings.count(); position += 1) {
        if (syntax.kind(syntax.definition(position)) !== "Class" || schemas.at(position) !== null) continue;
        const owner = bindings.declarationAt(position);
        if (bindings.referenceRole(owner) !== null) continue;
        const initial = new Schema(owner);
        schemas.replace(position, initial);
        pending.append(new Frame(initial));
        while (pending.count() !== 0) {
            const frame = pending.at(pending.count() - 1);
            const item = frame.take(syntax, bindings, annotations);
            if (item === null) {
                frame.schema.finished = true;
                pending.pop();
                continue;
            }
            const type = item.type;
            const origin = syntax.span(syntax.fieldType(bindings.definition(item.field)));
            if (!reports.admitWork("storage", 1, origin)) return false;
            const schema = frame.schema;
            const kind = types.kind(type);
            if (kind === "Nominal") {
                const next = types.nominalOwner(type);
                if (bindings.referenceRole(next) !== null) continue;
                const target = schemas.at(next.index());
                if (target === null) {
                    const fresh = new Schema(next);
                    schemas.replace(next.index(), fresh);
                    frame.pending.append(item);
                    pending.append(new Frame(fresh));
                    continue;
                }
                if (!target.finished) {
                    if (!reports.report(Finding.member("SIG06", origin, syntax.span(bindings.nameNode(next))))) return false;
                    continue;
                }
                if (visited.insert(schema.owner.index(), type.index(), 0) !== null) continue;
                const count = target.stored.count();
                if (!reports.admitWork("storage", count, origin)) return false;
                for (let end = count; end > 0; end -= 1) {
                    frame.pending.append(new Projection(item.field, types.argument(type, target.stored.at(end - 1))));
                }
            } else if (kind === "Union") {
                if (visited.insert(schema.owner.index(), type.index(), 0) !== null) continue;
                const count = types.alternativeCount(type);
                if (!reports.admitWork("storage", count, origin)) return false;
                for (let end = count; end > 0; end -= 1) {
                    frame.pending.append(new Projection(item.field, types.alternative(type, end - 1)));
                }
            } else if (kind === "Variable") {
                const variable = types.variable(type);
                if (variable.declaration.index() !== schema.owner.index()) throw new Error("Foreign field variable");
                if (visited.insert(schema.owner.index(), type.index(), 0) === null) schema.stored.append(variable.position);
            }
        }
    }
    return true;
}
