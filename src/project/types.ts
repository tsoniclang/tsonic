import type { Types } from "@types/formation/formation";
import { Id } from "@base/identity/id";
import { TextIndex } from "@base/text/text-index";
import { PairIndex } from "@base/identity/pair-index";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { libraryAsyncSequence, librarySequence, libraryTask } from "@names/declarations/standard";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
import type { ExportedAlias } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import type { ModuleId } from "@source/project";
import { kindError, kindFloat16, kindMatch, kindNever, kindPosition, kindRecord, kindRegExp, kindVoid } from "@types/domains/domains";
import { ClassType, InterfaceType, type TypeId } from "@types/rows/type-rows";
import type { Layout } from "../layout/layout.js";
import { ArrayShape, formObject, FunctionShape, ListShape, MapShape, NumberShape, ObjectShape, PlainShape, replaceable,
    ResourceShape, SliceShape, UnionShape, ViewShape, wide } from "../layout/model/shape.js";
import { concat, decimal } from "../platform/format.js";
import { aliasName, memberName, quote } from "../printer/words.js";
import { Writer } from "../printer/writer.js";

// The stack is local to the declaration. A root can give a different name to the same closed type.
export class Declaration {
    out: Writer;
    readonly prefix: string;
    active: Uint32Vector;
    branded: Uint32Vector;
    brands: Writer;
    hasBrands: boolean;
    depth: uint32;
    remaining: uint32;

    constructor(count: uint32, prefix: string) {
        this.prefix = prefix;
        this.out = new Writer();
        this.active = zeros(count);
        this.branded = zeros(count);
        this.brands = new Writer();
        this.hasBrands = false;
        this.depth = 0;
        this.remaining = 0;
    }

    key(this: mut<Declaration>, i: uint32, first: boolean): void {
        this.out.text(first ? "<" : ", ");
        this.out.text(concat(this.prefix, "Key"));
        this.out.text(decimal(i));
        this.out.text(" extends string | number");
    }

    begin(this: mut<Declaration>): void { this.remaining = 16384; }
}

export function property(out: mut<Writer>, name: string): void {
    if (memberName(name)) out.text(name);
    else quote(out, name);
}

export class PublicTypes {
    readonly program: borrow<Program, program>;
    readonly layout: borrow<Layout, layout>;
    private names: PairIndex;
    private indirect: TextIndex;

    constructor(program: Program, layout: Layout, root: ModuleId) {
        this.program = program;
        this.layout = layout;
        this.names = new PairIndex();
        this.indirect = new TextIndex(program.rows.aliases.count());
        for (let i: uint32 = 0; i < program.rows.aliases.count(); i += 1) {
            const row = program.rows.aliases.at(new Id<ExportedAlias>(i));
            if (!row.root.same(root)) continue;
            this.names.insert(row.type.position, 0, i);
            if (!aliasName(row.name)) this.indirect.intern(row.name);
        }
    }

    local(prefix: string, name: string): string {
        const index = this.indirect.lookup(name);
        return index === null ? name : concat(concat(prefix, "type"), decimal(index));
    }

    write(d: mut<Declaration>, type: TypeId): void {
        const name = this.names.lookup(type.position, 0);
        if (name === null) this.expand(d, type);
        else d.out.text(this.local(d.prefix, this.program.rows.aliases.at(new Id<ExportedAlias>(name)).name));
    }

    expand(d: mut<Declaration>, type: TypeId): void {
        if (d.active.at(type.position) !== 0) {
            d.out.text("unknown /* unnamed recursive type */");
            return;
        }
        // A small graph can expand into an exponential number of anonymous fields.
        if (d.depth >= 128 || d.remaining === 0) {
            d.out.text("unknown /* structural expansion limit */");
            return;
        }
        d.remaining -= 1;
        d.active.replace(type.position, 1);
        d.depth += 1;
        this.shape(d, type);
        d.depth -= 1;
        d.active.replace(type.position, 0);
    }

    private shape(d: mut<Declaration>, type: TypeId): void {
        const kind = this.program.types.kind(type);
        if (kind.same(kindVoid)) d.out.text("void");
        else if (kind.same(kindNever)) d.out.text("never");
        else if (kind.same(kindError)) d.out.text("globalThis.Error");
        else if (kind.same(kindPosition)) d.out.text("{ readonly text: string; readonly at: number }");
        else if (kind.same(kindRegExp)) d.out.text("globalThis.RegExp");
        else if (kind.same(kindMatch)) d.out.text("globalThis.RegExpExecArray");
        else if (kind.same(kindRecord)) this.record(d, type);
        else if (!this.layout.shapes.closed(type)) d.out.text("unknown /* no closed layout */");
        else this.closed(d, type);
    }

    private closed(d: mut<Declaration>, type: TypeId): void {
        const shape = this.layout.shapes.at(type);
        if (is<NumberShape>(shape)) d.out.text(wide(shape.domain) ? "bigint" : "number");
        else if (is<PlainShape>(shape) && !shape.form.same(formObject)) d.out.text(shape.form.label);
        else if (is<ObjectShape>(shape)) this.object(d, shape);
        else if (is<UnionShape>(shape)) {
            if (shape.tagged) d.out.text("unknown /* internal tagged union */");
            else {
                for (let i: uint32 = 0; i < shape.count; i += 1) {
                    if (i !== 0) d.out.text(" | ");
                    this.write(d, this.program.types.alternative(type, i));
                }
            }
        } else if (is<FunctionShape>(shape)) this.callback(d, type);
        else if (is<ViewShape>(shape)) this.view(d, type);
        else if (is<MapShape>(shape)) this.map(d, type, shape);
        else if (is<ResourceShape>(shape)) this.resource(d, shape);
        else if (is<ArrayShape>(shape)) {
            if (shape.half) d.out.text("globalThis.Float16Array");
            else this.storage(d, shape.element, shape.packed);
            d.out.text(" & { readonly length: ");
            d.out.text(decimal(shape.length));
            d.out.text(" }");
        } else if (is<ListShape>(shape)) {
            if (shape.packed) d.out.text("{ data: globalThis.Uint8Array; count: number }");
            else this.storage(d, shape.element, false);
        } else if (is<SliceShape>(shape)) {
            d.out.text("{ data: ");
            this.storage(d, shape.element, shape.packed);
            if (this.program.types.kind(shape.element).same(kindFloat16)) d.out.text(" | globalThis.Float16Array");
            d.out.text("; start: number; count: number }");
        } else this.handle(d, type);
    }

    private storage(d: mut<Declaration>, type: TypeId, packed: boolean): void {
        if (packed) d.out.text("globalThis.Uint8Array");
        else {
            d.out.text("globalThis.Array<");
            this.write(d, type);
            d.out.text(">");
        }
    }

    // A published record may have no runtime layout if no selected body builds or reads it.
    private record(d: mut<Declaration>, type: TypeId): void {
        const types: borrow<Types> = this.program.types;
        d.out.text("{ ");
        for (let i: uint32 = 0; i < types.argumentCount(type); i += 1) {
            property(d.out, types.fieldName(type, i));
            d.out.text(": ");
            this.write(d, types.argument(type, i));
            d.out.text("; ");
        }
        d.out.text("}");
    }

    private object(d: mut<Declaration>, shape: ObjectShape): void {
        d.out.text("{ ");
        for (let i: uint32 = 0; i < shape.fields.count; i += 1) {
            const id = this.program.rows.pool.at(shape.fields, i);
            const field = this.program.rows.fields.at(id);
            if (field.restricted) continue;
            if (field.frozen) d.out.text("readonly ");
            property(d.out, field.name);
            d.out.text(": ");
            if (field.content.mutable() && this.layout.loans.addressed(this.layout.loans.field(id))) {
                d.out.text("unknown /* borrowed field storage */");
            } else this.write(d, field.type);
            d.out.text("; ");
        }
        d.out.text("}");
    }

    private map(d: mut<Declaration>, type: TypeId, shape: MapShape): void {
        const key = this.program.types.argument(type, 0);
        const value = shape.value;
        d.out.text(value === null ? "globalThis.Set<" : "globalThis.Map<");
        this.write(d, key);
        if (value !== null) {
            d.out.text(", { key: ");
            this.write(d, key);
            d.out.text("; value: ");
            this.write(d, value);
            d.out.text(" }");
        }
        d.out.text(">");
    }

    private resource(d: mut<Declaration>, shape: ResourceShape): void {
        const item = shape.payload;
        const task = shape.library.same(libraryTask);
        const sequence = shape.library.same(librarySequence);
        if (item === null || (!task && !sequence && !shape.library.same(libraryAsyncSequence))) {
            d.out.text("unknown /* runtime resource */");
            return;
        }
        d.out.text(task ? "globalThis.Promise<" : sequence ? "globalThis.Generator<" : "globalThis.AsyncIterable<");
        this.write(d, item);
        d.out.text(sequence ? ", void, unknown>" : ">");
    }

    // A key belongs to its own base. In particular two writable arguments can use different keys.
    location(d: mut<Declaration>, type: TypeId, i: uint32): void {
        d.out.text("globalThis.Record<");
        d.out.text(concat(d.prefix, "Key"));
        d.out.text(decimal(i));
        d.out.text(", ");
        this.write(d, type);
        d.out.text(">, ");
        d.out.text(concat(d.prefix, "key"));
        d.out.text(decimal(i));
        d.out.text(": ");
        d.out.text(concat(d.prefix, "Key"));
        d.out.text(decimal(i));
    }

    private callbackKeys(d: mut<Declaration>, type: TypeId): void {
        const types: borrow<Types> = this.program.types;
        let first = true;
        for (let i: uint32 = 0; i < types.parameterCount(type); i += 1) {
            if (!replaceable(types, types.parameterType(type, i), types.parameterAccess(type, i).mutable())) continue;
            const node = this.layout.loans.functionInput(type, i);
            if (!this.layout.loans.addressed(node) || this.layout.loans.key(node) !== null) continue;
            d.key(i, first);
            first = false;
        }
        if (!first) d.out.text(">");
    }

    private callback(d: mut<Declaration>, type: TypeId): void {
        const types: borrow<Types> = this.program.types;
        const count = types.parameterCount(type);
        d.out.text("(");
        this.callbackKeys(d, type);
        d.out.text("(");
        for (let i: uint32 = 0; i < count; i += 1) {
            const input = types.parameterType(type, i);
            const place = replaceable(types, input, types.parameterAccess(type, i).mutable());
            if (i !== 0) d.out.text(", ");
            d.out.text("arg");
            d.out.text(decimal(i));
            d.out.text(": ");
            if (place) this.address(d, this.layout.loans.functionInput(type, i), input, i);
            else this.write(d, input);
        }
        const result = types.resultType(type);
        const place = replaceable(types, result, types.resultBinding(type).access.mutable());
        if (place && this.layout.loans.addressed(this.layout.loans.functionResult(this.program, type))) {
            if (this.layout.loans.key(this.layout.loans.functionResult(this.program, type)) === null) {
                if (count !== 0) d.out.text(", ");
                d.out.text("keys: (string | number | null)[]");
            }
            d.out.text(") => object)");
        } else {
            d.out.text(") => ");
            this.write(d, result);
            d.out.text(")");
        }
    }

    private address(d: mut<Declaration>, node: uint32, type: TypeId, i: uint32): void {
        if (!this.layout.loans.addressed(node)) this.write(d, type);
        else {
            const key = this.layout.loans.key(node);
            if (key === null) {
                this.location(d, type, i);
            } else {
                d.out.text("{ ");
                quote(d.out, key);
                d.out.text(": ");
                this.write(d, type);
                d.out.text(" }");
            }
        }
    }

    // Share one symbol across roots. Its literal value distinguishes closed instances, including generic ones.
    private handle(d: mut<Declaration>, type: TypeId): void {
        const shape = this.program.types.at(type).shape;
        if (is<ClassType>(shape)) this.brand(d, type, this.program.rows.nameOfDeclaration(shape.declaration));
        else d.out.text("unknown /* opaque JavaScript value */");
    }

    private brand(d: mut<Declaration>, type: TypeId, name: string): void {
        const id = decimal(type.position);
        const local = concat(concat(name, "$"), id);
        if (!d.hasBrands) {
            d.brands.text("export {};");
            d.brands.line();
            d.brands.text("declare const identity: unique symbol;");
            d.brands.line();
            d.hasBrands = true;
        }
        if (d.branded.at(type.position) === 0) {
            d.branded.replace(type.position, 1);
            d.brands.text("export interface ");
            d.brands.text(local);
            d.brands.text(" { readonly [identity]: ");
            d.brands.text(id);
            d.brands.text(" }");
            d.brands.line();
        }
        d.out.text("import(\"./handles.js\").");
        d.out.text(local);
    }

    private view(d: mut<Declaration>, type: TypeId): void {
        const shape = this.program.types.at(type).shape;
        d.out.text("/* Obtain from the library. The caller cannot build the dispatch table. */ ");
        if (is<InterfaceType>(shape)) this.brand(d, type, this.program.rows.nameOfDeclaration(shape.declaration));
        else d.out.text("unknown /* unavailable interface */");
        if (this.layout.views.name(type, 0) === null) return;
        d.out.text(" & { readonly value: unknown; ");
        for (let i: uint32 = 0; ; i += 1) {
            const name = this.layout.views.name(type, i);
            if (name === null) break;
            property(d.out, name);
            d.out.text(": unknown /* dispatch requires the concrete receiver */; ");
        }
        d.out.text("}");
    }
}
