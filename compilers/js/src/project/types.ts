import { numberedName } from "@base/text/digits";
import { IdList } from "@base/identity/list";
import type { Selection } from "@program/targets/control/select";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import type { Types } from "@types/formation/formation";
import { TextIndex } from "@base/text/text-index";
import { CapturePart, ImplementationPart } from "@program/types/type-contents";
import type { TypeNames } from "@program/types/public-names";
import { opaque } from "../selection/entries.js";
import type { OutputModules } from "../selection/modules.js";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { libraryAsyncSequence, librarySequence, libraryTask } from "@names/declarations/standard";
import { type borrow, Error, is, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { ModuleId } from "@source/project";
import { kindError, kindFloat16, kindNever, kindRecord, kindVoid } from "@types/domains/domains";
import { ClassType, InterfaceType, type TypeId, type TypeRow } from "@types/rows/type-rows";
import type { Layout } from "../layout/layout.js";
import {
    ArrayShape,
    formObject,
    FunctionShape,
    ListShape,
    NumberShape,
    ObjectShape,
    PlainShape,
    replaceable,
    ResourceShape,
    SliceShape,
    UnionShape,
    ViewShape,
    wide,
} from "../layout/model/shape.js";
import { concat, decimal } from "../platform/format.js";
import { aliasName, escaped, memberName, quote } from "../printer/words.js";
import { Writer } from "../printer/writer.js";

export function claim(names: mut<TextIndex>, stem: string): uint32 {
    const wordName = memberName(stem) ? stem : "value";
    const base = aliasName(wordName) ? wordName : (escaped(wordName) ?? concat("_", wordName));
    let name = base;
    let suffix: uint32 = 2;
    while (names.lookup(name) !== null) {
        name = numberedName(base, suffix);
        suffix += 1;
    }
    const word = names.intern(name);
    if (word === null) {
        throw new Error("Too many declaration names");
    }
    return word;
}

// Type parameters must not shadow a named type in a parameter or the result.
export class Keys {
    private names: List<string>;

    constructor(count: uint32, reserved: TextIndex) {
        this.names = createList<string>();
        let next: uint32 = count === 1 ? 0 : 1;
        for (let i: uint32 = 0; i < count; i += 1) {
            let name = next === 0 ? "Key" : numberedName("Key", next);
            while (reserved.lookup(name) !== null) {
                next = next === 0 ? 2 : next + 1;
                name = numberedName("Key", next);
            }
            appendRow(this.names, name);
            next += 1;
        }
    }

    type(index: uint32): string {
        return rowAt(this.names, index);
    }
}

// Each root has a private queue of structural declarations. Opaque
// brands belong to the whole library.
export class Declaration {
    out: Writer;
    locals: TextIndex;
    handleNames: TextIndex;
    labels: Uint32Vector;
    pending: IdList<TypeRow>;
    expanding: boolean;
    branded: Uint32Vector;
    brands: Writer;
    hasBrands: boolean;

    constructor(count: uint32) {
        this.locals = new TextIndex(0xffff_ffff);
        this.handleNames = new TextIndex(0xffff_ffff);
        this.out = new Writer("");
        this.labels = zeros(count);
        this.pending = new IdList<TypeRow>();
        this.expanding = false;
        this.branded = zeros(count);
        this.brands = new Writer("");
        this.hasBrands = false;
    }

    key(this: mut<Declaration>, name: string, first: boolean): void {
        this.out.text(first ? "<" : ", ");
        this.out.text(name);
        this.out.text(" extends string | number");
    }

    clear(this: mut<Declaration>): void {
        for (let i: uint32 = 0; i < this.pending.count(); i += 1) {
            this.labels.replace(this.pending.at(i).position, 0);
        }
        this.pending.clear();
        this.locals = new TextIndex(0xffff_ffff);
    }

    reference(this: mut<Declaration>, type: TypeId, name: string): void {
        let index = this.labels.at(type.position);
        if (index === 0) {
            this.pending.append(type);
            index = claim(this.locals, name) + 1;
            this.labels.replace(type.position, index);
        }
        this.out.text(this.locals.key(index - 1));
    }
}

export function property(out: mut<Writer>, name: string): void {
    if (memberName(name)) {
        out.text(name);
    } else {
        quote(out, name);
    }
}

export class PublicTypes {
    readonly program: borrow<Program, program>;
    readonly layout: borrow<Layout, layout>;
    private readonly names: borrow<TypeNames, selection>;
    private readonly modules: borrow<OutputModules, modules>;
    private readonly root: ModuleId;
    private indirect: TextIndex;
    private spellings: List<string>;
    private references: Uint32Vector;

    constructor(program: Program, layout: Layout, root: ModuleId, selection: Selection, modules: OutputModules) {
        this.program = program;
        this.layout = layout;
        this.names = selection.facts.names;
        this.modules = modules;
        this.root = root;
        this.indirect = new TextIndex(program.aliases());
        this.spellings = createList<string>();
        let reserved = new TextIndex(0xffff_ffff);
        for (let i: uint32 = 0; i < program.aliases(); i += 1) {
            const alias = program.alias(i);
            if (alias.root.same(root)) {
                reserved.intern(alias.name);
            }
        }
        this.references = zeros(program.types.count());
        let queue = new IdList<TypeRow>();
        for (let i: uint32 = 0; i < rowCount(selection.facts.entries); i += 1) {
            const entry = rowAt(selection.facts.entries, i);
            if (!entry.root.same(root)) {
                continue;
            }
            reserved.intern(entry.name);
            const signature = program.instance(entry.instance).signature;
            this.visit(queue, signature.result);
            for (let j: uint32 = 0; j < signature.inputs.count; j += 1) {
                this.visit(queue, program.input(program.at(signature.inputs, j)).type);
            }
        }
        for (let i: uint32 = 0; i < program.aliases(); i += 1) {
            const row = program.alias(i);
            if (!row.root.same(root)) {
                continue;
            }
            if (!aliasName(row.name)) {
                this.indirect.intern(row.name);
                const word = claim(reserved, row.name);
                appendRow(this.spellings, reserved.key(word));
            }
            this.visit(queue, row.type);
        }
        for (let i: uint32 = 0; i < queue.count(); i += 1) {
            for (
                let at = selection.facts.contents.first(queue.at(i));
                at !== 0;
                at = selection.facts.contents.next(at)
            ) {
                const part = selection.facts.contents.edge(at);
                // Dispatch objects and environments are private to the module.
                if (part.exposure && !is<CapturePart | ImplementationPart>(part.path)) {
                    this.visit(queue, part.type);
                }
            }
        }
    }

    private visit(this: mut<PublicTypes>, queue: mut<IdList<TypeRow>>, type: TypeId): void {
        const before = this.references.at(type.position);
        if (before === 0) {
            queue.append(type);
        }
        if (before < 2) {
            this.references.replace(type.position, before + 1);
        }
    }

    local(name: string): string {
        const index = this.indirect.lookup(name);
        return index === null ? name : rowAt(this.spellings, index);
    }

    write(d: mut<Declaration>, type: TypeId): void {
        const alias = this.names.alias(type);
        if (alias === null) {
            this.unnamed(d, type);
        } else if (alias.root.same(this.root)) {
            d.out.text(this.local(alias.name));
        } else if (memberName(alias.name)) {
            const home = this.modules.at(this.modules.position(alias.root));
            d.out.text('import("');
            d.out.text(this.modules.at(this.modules.position(this.root)).relative(concat(home.stem, ".js")));
            d.out.text('").');
            d.out.text(alias.name);
        } else {
            this.unnamed(d, type);
        }
    }

    // Repeated objects have one definition. Queue nested compound types
    // too, so the call stack is independent of the depth of the graph.
    private unnamed(d: mut<Declaration>, type: TypeId): void {
        if ((d.expanding || this.references.at(type.position) > 1) && this.compound(type)) {
            d.reference(type, this.names.type(type));
            return;
        }
        this.expand(d, type);
    }

    private compound(type: TypeId): boolean {
        if (this.program.types.kind(type).same(kindRecord)) {
            return true;
        }
        if (!this.layout.shapes.closed(type)) {
            return false;
        }
        const shape = this.layout.shapes.at(type);
        // Union alternatives are already flat. Keep a choice of simple
        // scalar values inline even if several signatures spell it.
        if (is<UnionShape>(shape)) {
            for (let i: uint32 = 0; i < shape.count; i += 1) {
                const member = this.program.types.alternative(type, i);
                if (!this.layout.shapes.closed(member)) {
                    return true;
                }
                if (!is<PlainShape | NumberShape>(this.layout.shapes.at(member))) {
                    return true;
                }
            }
            return false;
        }
        return is<ObjectShape | ArrayShape | ListShape | SliceShape | FunctionShape | ResourceShape>(shape);
    }

    expand(d: mut<Declaration>, type: TypeId): void {
        const outer = d.expanding;
        d.expanding = true;
        this.shape(d, type);
        d.expanding = outer;
    }

    definitions(d: mut<Declaration>): void {
        for (let i: uint32 = 0; i < d.pending.count(); i += 1) {
            const type = d.pending.at(i);
            if (this.program.types.kind(type).same(kindRecord)) {
                d.out.text("interface ");
                d.reference(type, this.names.type(type));
                d.out.text(" ");
                this.expand(d, type);
            } else {
                d.out.text("type ");
                d.reference(type, this.names.type(type));
                d.out.text(" = ");
                this.expand(d, type);
                d.out.text(";");
            }
            d.out.line();
        }
        d.clear();
    }

    private shape(d: mut<Declaration>, type: TypeId): void {
        const kind = this.program.types.kind(type);
        if (kind.same(kindVoid)) {
            d.out.text("void");
        } else if (kind.same(kindNever)) {
            d.out.text("never");
        } else if (kind.same(kindError)) {
            d.out.text("globalThis.Error");
        } else if (kind.same(kindRecord)) {
            this.record(d, type);
        } else if (!this.layout.shapes.closed(type)) {
            throw new Error("Missing layout for a selected type");
        } else {
            this.closed(d, type);
        }
    }

    private closed(d: mut<Declaration>, type: TypeId): void {
        const shape = this.layout.shapes.at(type);
        if (is<NumberShape>(shape)) {
            d.out.text(wide(shape.domain) ? "bigint" : "number");
        } else if (is<PlainShape>(shape) && !shape.form.same(formObject)) {
            d.out.text(shape.form.label);
        } else if (is<ObjectShape>(shape)) {
            if (opaque(this.program, this.layout, shape)) {
                this.handle(d, type);
            } else {
                this.object(d, shape);
            }
        } else if (is<UnionShape>(shape)) {
            if (shape.tagged) {
                d.out.text("unknown /* internal tagged union */");
            } else {
                for (let i: uint32 = 0; i < shape.count; i += 1) {
                    if (i !== 0) {
                        d.out.text(" | ");
                    }
                    this.write(d, this.program.types.alternative(type, i));
                }
            }
        } else if (is<FunctionShape>(shape)) {
            this.callback(d, type);
        } else if (is<ViewShape>(shape)) {
            this.view(d, type);
        } else if (is<ResourceShape>(shape)) {
            this.resource(d, shape);
        } else if (is<ArrayShape>(shape)) {
            if (shape.half) {
                d.out.text("globalThis.Float16Array");
            } else {
                this.storage(d, shape.element, shape.packed);
            }
            d.out.text(" & { readonly length: ");
            d.out.text(decimal(shape.length));
            d.out.text(" }");
        } else if (is<ListShape>(shape)) {
            if (shape.packed) {
                d.out.text("{ data: globalThis.Uint8Array; count: number }");
            } else {
                this.storage(d, shape.element, false);
            }
        } else if (is<SliceShape>(shape)) {
            d.out.text("{ data: ");
            this.storage(d, shape.element, shape.packed);
            if (this.program.types.kind(shape.element).same(kindFloat16)) {
                d.out.text(" | globalThis.Float16Array");
            }
            d.out.text("; start: number; count: number }");
        } else {
            this.handle(d, type);
        }
    }

    private storage(d: mut<Declaration>, type: TypeId, packed: boolean): void {
        if (packed) {
            d.out.text("globalThis.Uint8Array");
        } else {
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
            const id = this.program.at(shape.fields, i);
            const field = this.program.field(id);
            if (field.restricted) {
                continue;
            }
            if (field.frozen) {
                d.out.text("readonly ");
            }
            property(d.out, field.name);
            d.out.text(": ");
            if (replaceable(this.program.types, field.type, field.content.local())) {
                d.out.text("unknown /* borrowed field storage */");
            } else {
                this.write(d, field.type);
            }
            d.out.text("; ");
        }
        d.out.text("}");
    }

    private resource(d: mut<Declaration>, shape: ResourceShape): void {
        const item = shape.payload;
        const task = shape.library.same(libraryTask);
        const sequence = shape.library.same(librarySequence);
        if (item === null || (!task && !sequence && !shape.library.same(libraryAsyncSequence))) {
            d.out.text("unknown /* runtime resource */");
            return;
        }
        d.out.text(
            task
                ? "globalThis.Promise<"
                : sequence
                  ? "globalThis.Omit<globalThis.Generator<"
                  : "globalThis.AsyncIterable<",
        );
        this.write(d, item);
        d.out.text(sequence ? ', void, undefined>, "throw">' : ">");
    }

    // A key belongs to its own base. In particular two writable arguments can use different keys.
    location(d: mut<Declaration>, type: TypeId, key: string, name: string): void {
        d.out.text("globalThis.Record<");
        d.out.text(key);
        d.out.text(", ");
        this.write(d, type);
        d.out.text(">, ");
        d.out.text(name);
        d.out.text(": ");
        d.out.text(key);
    }

    private callback(d: mut<Declaration>, type: TypeId): void {
        const types: borrow<Types> = this.program.types;
        const count = types.parameterCount(type);
        d.out.text("(");
        let locations: uint32 = 0;
        for (let i: uint32 = 0; i < count; i += 1) {
            if (replaceable(types, types.parameterType(type, i), types.parameterAccess(type, i).local())) {
                locations += 1;
            }
        }
        const keys = new Keys(locations, d.locals);
        for (let i: uint32 = 0; i < locations; i += 1) {
            d.key(keys.type(i), i === 0);
        }
        if (locations !== 0) {
            d.out.text(">");
        }
        let slot: uint32 = 0;
        d.out.text("(");
        for (let i: uint32 = 0; i < count; i += 1) {
            const input = types.parameterType(type, i);
            const place = replaceable(types, input, types.parameterAccess(type, i).local());
            if (i !== 0) {
                d.out.text(", ");
            }
            d.out.text(count === 1 ? "argument" : numberedName("argument", i + 1));
            d.out.text(": ");
            if (place) {
                this.location(d, input, keys.type(slot), locations === 1 ? "key" : numberedName("key", slot + 1));
                slot += 1;
            } else {
                this.write(d, input);
            }
        }
        const result = types.resultType(type);
        const place = replaceable(types, result, types.resultBinding(type).access);
        if (place) {
            if (count !== 0) {
                d.out.text(", ");
            }
            d.out.text("keys: (string | number | null)[]");
            d.out.text(") => object)");
        } else {
            d.out.text(") => ");
            this.write(d, result);
            d.out.text(")");
        }
    }

    // Share one symbol across roots. Its literal value distinguishes closed instances, including generic ones.
    private handle(d: mut<Declaration>, type: TypeId): void {
        const shape = this.program.types.at(type).shape;
        if (is<ClassType>(shape)) {
            this.brand(d, type);
        } else {
            d.out.text("unknown /* opaque JavaScript value */");
        }
    }

    private brand(d: mut<Declaration>, type: TypeId): void {
        const id = this.names.code(type);
        if (!d.hasBrands) {
            d.brands.text("export {};");
            d.brands.line();
            d.brands.text("declare const identity: unique symbol;");
            d.brands.line();
            d.hasBrands = true;
        }
        if (d.branded.at(type.position) === 0) {
            const word = claim(d.handleNames, this.names.type(type));
            d.branded.replace(type.position, word + 1);
            d.brands.text("export interface ");
            d.brands.text(d.handleNames.key(word));
            d.brands.text(" { readonly [identity]: ");
            quote(d.brands, id);
            d.brands.text(" }");
            d.brands.line();
        }
        d.out.text('import("');
        d.out.text(this.modules.at(this.modules.position(this.root)).relative("handles.js"));
        d.out.text('").');
        d.out.text(d.handleNames.key(d.branded.at(type.position) - 1));
    }

    private view(d: mut<Declaration>, type: TypeId): void {
        const shape = this.program.types.at(type).shape;
        if (is<InterfaceType>(shape)) {
            this.brand(d, type);
        } else {
            d.out.text("unknown /* unavailable interface */");
        }
    }
}
