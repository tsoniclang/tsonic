import { IdList } from "../base/id-list.js";
import { PairIndex } from "../base/pair-index.js";
import type { InstanceId } from "../core/key.js";
import { ClassLayout, Cleanup, type CleanupPart, Field, FieldPart } from "../core/layout.js";
import { Origin, roleWritten } from "../core/origin.js";
import { chargePublication } from "../diagnostics/dimensions.js";
import type { Reports } from "../diagnostics/reports.js";
import { type DeclarationId, spelling } from "../names/declaration.js";
import type { Bindings } from "../names/scopes.js";
import { Error, is, type borrow, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, type List, rowAt } from "../platform/list.js";
import { ClassHeader, FieldHeader, type Headers } from "../signatures/publication.js";
import { kindNominal } from "../types/domains.js";
import type { Span } from "../source/span.js";
import { PassingMode, type TypeId, type TypeRow } from "../types/type-rows.js";
import { type Duty, dutyFinish, dutyNothing, dutyPlain, dutyRelease } from "../verify/evidence.js";
import type { ProgramRows } from "./program.js";

// Follow all fields for layout. A cleanup reaches its containers only along owned fields.
export class Layouts {
    private readonly bindings: borrow<Bindings, bindings>;
    private positions: PairIndex;
    private order: IdList<TypeRow>;
    private parents: List<IdList<TypeRow>>;
    private releases: PairIndex;
    private pending: IdList<TypeRow>;

    constructor(bindings: Bindings) {
        this.bindings = bindings;
        this.positions = new PairIndex();
        this.order = new IdList<TypeRow>();
        this.parents = createList<IdList<TypeRow>>();
        this.releases = new PairIndex();
        this.pending = new IdList<TypeRow>();
    }

    count(): uint32 { return this.order.count(); }
    at(position: uint32): TypeId { return this.order.at(position); }
    hook(headers: Headers, type: TypeId): DeclarationId | null { return headers.dropHook(headers.types().nominalOwner(type)); }

    terminal(declaration: DeclarationId): boolean {
        const decorator = this.bindings.decorator(declaration);
        return decorator !== null && decorator.isFinishDecorator();
    }

    hooked(declaration: DeclarationId): boolean {
        const decorator = this.bindings.decorator(declaration);
        return decorator !== null && decorator.isDropDecorator();
    }

    definition(declaration: DeclarationId): Span {
        return this.bindings.syntax().span(this.bindings.definition(declaration));
    }

    duty(headers: Headers, type: TypeId): Duty {
        const types = headers.types();
        if (!types.kind(type).same(kindNominal)) return dutyNothing;
        const owner = types.nominalOwner(type);
        if (headers.requiresFinish(owner)) return dutyFinish;
        if (this.releasesValue(type)) return dutyRelease;
        return types.nominalCapability(type).implicit() ? dutyNothing : dutyPlain;
    }

    fieldCount(headers: Headers, type: TypeId): uint32 {
        const types = headers.types();
        if (!types.kind(type).same(kindNominal)) return 0;
        return this.bindings.fieldCount(types.nominalOwner(type));
    }

    field(headers: Headers, type: TypeId, position: uint32): Field {
        const owner = headers.types().nominalOwner(type);
        const id = this.bindings.fieldAt(owner, position);
        const info = headers.at(id);
        if (!is<FieldHeader>(info)) throw new Error("Missing field header");
        const item = headers.component(type, id);
        if (item === null) throw new Error("Missing closed field type");
        const name = this.bindings.nameNode(id);
        const origin = new Origin(name, roleWritten);
        return new Field(origin, spelling(this.bindings.syntax(), name), item, new PassingMode(info.access));
    }

    private release(this: mut<Layouts>, type: TypeId): void {
        if (this.releases.insert(type.position, 0, type.position) === null) this.pending.append(type);
    }

    releasesValue(type: TypeId): boolean { return this.releases.lookup(type.position, 0) !== null; }

    private position(type: TypeId): uint32 {
        const index = this.positions.lookup(type.position, 0);
        if (index === null) throw new Error("Class is outside the layout closure");
        return index;
    }

    include(this: mut<Layouts>, headers: Headers, type: TypeId): void {
        if (!headers.types().kind(type).same(kindNominal)) return;
        const next = this.order.count();
        if (this.positions.insert(type.position, 0, next) !== null) return;
        this.order.append(type);
        appendRow(this.parents, new IdList<TypeRow>());
    }

    expand(this: mut<Layouts>, headers: Headers, type: TypeId, reports: mut<Reports>): boolean {
        const owner = headers.types().nominalOwner(type);
        const site = this.bindings.syntax().span(this.bindings.nameNode(owner));
        const count = this.fieldCount(headers, type);
        if (!reports.admitWork(chargePublication, count + 1, site)) return false;
        if (this.hook(headers, type) !== null) this.release(type);
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            const field = this.field(headers, type, slot);
            if (!headers.types().kind(field.type).same(kindNominal)) continue;
            this.include(headers, field.type);
            if (!field.content.owned()) continue;
            const position = this.position(field.type);
            editRow(this.parents, position).append(type);
            if (this.releasesValue(field.type)) this.release(type);
        }
        return true;
    }

    propagate(this: mut<Layouts>): void {
        while (this.pending.count() !== 0) {
            const type = this.pending.pop();
            const position = this.position(type);
            const count = rowAt(this.parents, position).count();
            for (let i: uint32 = 0; i < count; i += 1) {
                const parent = rowAt(this.parents, position).at(i);
                this.release(parent);
            }
        }
    }

    publish(headers: Headers, type: TypeId, hook: InstanceId | null, rows: mut<ProgramRows>): void {
        const owner = headers.types().nominalOwner(type);
        const header = headers.at(owner);
        if (!is<ClassHeader>(header)) throw new Error("Missing layout header");
        const name = this.bindings.nameNode(owner);
        const origin = new Origin(name, roleWritten);
        const text = spelling(this.bindings.syntax(), name);
        let fields = new IdList<Field>();
        let parts = new IdList<CleanupPart>();
        for (let i: uint32 = 0; i < header.fields; i += 1) {
            const field = this.field(headers, type, i);
            fields.append(rows.fields.add(field));
            if (field.content.owned() && this.releasesValue(field.type)) {
                parts.append(rows.parts.add(new FieldPart(i, field.type)));
            }
        }
        const layout = new ClassLayout(origin, type, text, header.reference, rows.pool.run(fields));
        rows.addClass(layout);
        if (this.releasesValue(type)) {
            parts.reverse();
            const cleanup = new Cleanup(type, hook, rows.pool.run(parts));
            rows.addCleanup(cleanup);
        }
    }
}
