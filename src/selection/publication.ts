import { neverFails } from "@core/bodies/verified";
import { PublicOwnership } from "./public-ownership.js";
import type { Body } from "@core/bodies/body";
import { textOfType } from "@program/types/type-text";
import type { Verified } from "@core/bodies/verified";
import { Possible, Suspend } from "@core/bodies/release";
import { hostInput } from "./delegate.js";
import type { Shapes } from "../layout/size.js";
import type { Field } from "@core/storage/layout";
import { Cleanup } from "@core/storage/layout";
import type { Program } from "@program/rows/program";
import { type List, rowAt, rowCount } from "@platform/list";
import type { Entry } from "@program/rows/boundary";
import { Refusal, siteOf, type SourceSite } from "@program/targets/refusal";
import { kindShared, kindWeak, kindAtomic, kindMutex, kindPosition, kindMatch, kindRegExp, kindAbsence, kindInterface, kindSequence, kindAsyncSequence } from "@types/domains/domains";
import { kindError, steps, kindMap, kindSet, kindSlice, kindCallable, kindString, kindTask, kindArray, kindList, kindUnknown, kindIndex, kindNever, kindBFloat16 } from "@types/domains/domains";
import { Transport } from "../tree/binding.js";
import { Type } from "../tree/type.js";
import { errorType, managedType, aggregateType, sequenceStorage, sequenceType, tableType, taskType } from "../layout/shape.js";
import { armTag, tagged, absence } from "../layout/union.js";
import type { TypeId } from "@types/rows/type-rows";
import { Publication, Projection } from "../tree/publication.js";
import { identity, ownStruct, fieldAt, fieldRun } from "../layout/class.js";
import { identifier } from "./names.js";
import { transport } from "./arguments.js";

import { Names, encoded } from "./public-names.js";
import type { PublicType } from "../tree/publication.js";

function errorValue(shapes: Shapes, id: TypeId, arm: TypeId): Transport {
    const payload = errorType();
    const optional = !id.same(arm);
    const type = optional ? aggregateType(shapes, id) : payload;
    const index: uint32 = optional ? armTag(shapes.program, arm) : 0;
    let error = new Transport(type, payload, index, "global::System.Exception" + (optional ? "?" : ""));
    error.conversion = "PublicError";
    return error;
}

function simple(shapes: Shapes, id: TypeId): Transport | null {
    const program: borrow<Program> = shapes.program;
    const kind = program.types.kind(id);
    if (kind.same(kindIndex)) {
        const type = new Type("uint");
        let value = new Transport(type, type, 0, "uint");
        value.extent = program.types.size(program.types.extent(id));
        if (value.extent === null) return null;
        return value;
    }
    if (kind.same(kindBFloat16)) {
        let type = new Type("BFloat");
        type.scalar = true;
        return new Transport(type, type, 0, "float");
    }
    if (kind.same(kindUnknown)) {
        const value = managedType();
        let box = new Transport(value, value, 0, "object?");
        box.spelling = "object?";
        return box;
    }
    const array = kind.same(kindArray) || kind.same(kindList);
    let arm = id;
    if (array) arm = program.types.argument(id, 0);
    if (tagged(program, id) && program.types.memberCount(id) === 2) {
        const first = program.types.member(id, 0);
        const second = program.types.member(id, 1);
        if (absence(program, first)) arm = second;
        else if (absence(program, second)) arm = first;
    }
    if (array && program.types.kind(arm).same(kindNever)) {
        const block = sequenceType(shapes, id);
        if (block === null) return null;
        let empty = new Transport(block, new Type("byte"), 0, "byte[]");
        empty.conversion = "Arrays";
        empty.extent = 0;
        return empty;
    }
    if (!array && program.types.kind(arm).same(kindError)) return errorValue(shapes, id, arm);
    const scalar = transport(program, arm);
    if (scalar === null) return null;
    const name = scalar.keyword === "Text" ? "string" : scalar.keyword;
    if (array) {
        const block = sequenceType(shapes, id);
        if (block === null) return null;
        let value = new Transport(block, scalar, 0, name + "[]");
        value.conversion = name === "string" ? "TextArrays" : "Arrays";
        if (kind.same(kindArray)) {
            value.extent = program.types.size(program.types.extent(id));
            if (value.extent === null) return null;
        }
        return value;
    }
    if (!arm.same(id)) return new Transport(aggregateType(shapes, id), scalar, armTag(program, arm), name + "?");
    return new Transport(scalar, scalar, 0, name);
}

// The CLR wrapper may forward a ref only if the activation finishes
// synchronously. A future task returned by a plain function has no such proof.
function completesInline(code: Verified): boolean {
    for (let p = code.nextReached(0); p !== null; p = code.nextReached(p.position + 1)) {
        const starts = code.starts(p);
        for (let i: uint32 = 0; i < starts.count; i += 1) {
            const id = code.at(starts, i);
            if (is<Suspend>(code.start(id).site) && is<Possible>(code.answer(id))) return false;
        }
    }
    return true;
}

function publication(shapes: Shapes, entry: Entry, names: Names, ownership: PublicOwnership): Publication | Refusal {
    const program: borrow<Program> = shapes.program;
    const instance = program.instance(entry.instance);
    const at = siteOf(program, instance.origin);
    const sig = instance.signature;
    const module = program.module(entry.root).name;
    const owner = names.owner(module);
    const read = sig.content.read();
    let forms = new Forms(`${module} ${entry.name} result`, at, names, ownership);
    if (sig.receiver || sig.content.mutable()) {
        return forms.error(program, sig.result, "A mutable result or implicit receiver cannot escape to a CLR caller. Return an owned value and pass the receiver explicitly.");
    }
    const waits = program.types.kind(sig.result).same(kindTask);
    const payload = waits ? program.types.argument(sig.result, 0) : sig.result;
    const result = forms.boundary(shapes, payload);
    if (result === null) return forms.error(program, payload, "Return a value with a public CLR representation.");
    let row = new Publication(module, entry.name, owner, entry.instance.position, result);
    if (!identifier(entry.name) || entry.name.startsWith("Encoded_")) {
        row.native = "Encoded" + encoded(entry.name);
    }
    if (read && result.handleId !== null) return forms.error(program, payload, "A borrowed owner cannot become a CLR owner. Return an owned handle or a snapshot.");
    if (read && !result.type.scalar && !program.types.kind(sig.result).same(kindString) &&
        !(ownStruct(program, sig.result) && program.copies(sig.result) && !result.type.indirect)) {
        return forms.error(program, sig.result, "Return an owned value or a read of text, a scalar or a small copyable record.");
    }
    row.readResult = read;
    row.fails = !instance.code.effect().same(neverFails);
    row.waits = waits;
    for (let i: uint32 = 0; i < sig.inputs.count; i += 1) {
        const input = program.input(program.at(sig.inputs, i));
        const body: borrow<Body> = instance.code.body;
        const name = body.slot(body.at(body.inputs, i)).name;
        const label = name === null ? null : name.text;
        forms.path = `${module} ${entry.name} parameter ` + (label ?? `${i + 1}`);
        forms.at = name === null ? at : siteOf(program, name.origin);
        const slice = program.types.kind(input.type).same(kindSlice);
        let field = slice ? forms.slice(shapes, input.type, input.content.mutable(), !waits) :
            hostInput(program, input.type, input.content) ?? forms.boundary(shapes, input.type);
        if (field !== null && !field.type.item.isEmpty) return forms.error(program, input.type, remedy(program, input.type));
        if (field === null || field.native === "void" || field.exportOnly) {
            return forms.error(program, input.type, "An output-only field cannot be constructed from a CLR argument. Pass its data by value and construct the view in the function.");
        }
        if (slice) { row.inputs.add(field); continue; }
        if (field.type.table && !input.content.mutable()) field.native = field.spelling;
        if (input.content.mutable()) {
            if (waits) {
                if (!instance.form.waits || !completesInline(instance.code)) {
                    return forms.error(program, input.type, "A CLR ref cannot survive suspension. Export a synchronous update.");
                }
                row.inlineTask = true;
            }
            field.mode = "ref ";
        }
        if (input.content.read() && field.callback === null) field.mode = "in ";
        row.inputs.add(field);
    }
    row.types = replace(forms.types, []);
    row.shapes = replace(forms.rows, []);
    return move(row);
}

export function publications(shapes: Shapes, entries: List<Entry>): Publication[] | Refusal {
    if (rowCount(entries) === 0) return [];
    let names = new Names(shapes.selected.names);
    const ownership = new PublicOwnership(shapes.program, shapes.selected.contents);
    const first = selected(shapes, entries, names, ownership);
    if (is<Refusal>(first)) return first;
    if (names.qualify(first)) return selected(shapes, entries, names, ownership);
    return move(first);
}

function selected(shapes: Shapes, entries: List<Entry>, names: Names, ownership: PublicOwnership): Publication[] | Refusal {
    let rows: Publication[] = [];
    for (let i: uint32 = 0; i < rowCount(entries); i += 1) {
        const row = publication(shapes, rowAt(entries, i), names, ownership);
        if (is<Refusal>(row)) return row;
        rows.add(move(row));
    }
    return move(rows);
}

// A projection is a value copy. Identity, hooks and loans cannot be
// reconstructed by assigning fields of a generated CLR record.
class Forms {
    readonly ownership: borrow<PublicOwnership, ownership>;
    readonly names: borrow<Names, names>;
    types: PublicType[];
    rows: Projection[];
    active: Set<uint32>;
    path: string;
    at: SourceSite;
    private issue: Refusal | null;
    constructor(path: string, at: SourceSite, names: Names, ownership: PublicOwnership) {
        this.ownership = ownership;
        this.names = names;
        this.types = [];
        this.path = path;
        this.at = at;
        this.issue = null;
        this.rows = [];
        this.active = new Set<uint32>();
    }

    error(program: Program, id: TypeId, message: string): Refusal {
        const issue = this.issue;
        if (issue !== null) return issue;
        return new Refusal("CSHARP_EXPORT", `${this.path} (${textOfType(program, id)}). ${message}`, this.at);
    }

    boundary(this: mut<Forms>, shapes: Shapes, id: TypeId): Transport | null {
        const program: borrow<Program> = shapes.program;
        if (this.ownership.requiresFinish(id)) {
            this.issue = this.error(program, id, "The CLR caller cannot discharge @finish. Export a wrapper that performs the finishing call inside Tsonic.");
            return null;
        }
        if (!this.ownership.handle(program, id)) return this.select(shapes, id);
        if (this.ownership.contents.reads(id) || this.ownership.contents.changes(id)) {
            this.issue = this.error(program, id, "A managed handle cannot retain a Tsonic loan. Pass the borrowed data separately.");
            return null;
        }
        const description = this.names.describe(shapes.program, id, true);
        const type = aggregateType(shapes, id);
        let slot = new Transport(type, type, 0, description.name);
        slot.handleId = id.position;
        this.types.add(move(description));
        return slot;
    }

    select(this: mut<Forms>, shapes: Shapes, id: TypeId): Transport | null {
        const slot = this.project(shapes, id);
        if (slot === null && this.issue === null) {
            this.issue = this.error(shapes.program, id, remedy(shapes.program, id));
        }
        return slot;
    }

    slice(this: mut<Forms>, shapes: Shapes, id: TypeId, mutable: boolean, direct: boolean): Transport | null {
        const element = shapes.program.types.argument(id, 0);
        const child = this.select(shapes, element);
        if (child === null || child.exportOnly || child.native === "void") return null;
        if (direct && child.type.scalar && child.native === child.type.keyword && child.extent === null) {
            const view = sequenceType(shapes, id);
            if (view === null) return null;
            const span = mutable ? "Span" : "ReadOnlySpan";
            let result = new Transport(view, child.type, 0, `global::System.${span}<${child.native}>`);
            result.mode = "span";
            return result;
        }
        const block = sequenceStorage(shapes, id, true);
        if (block === null) return null;
        let slot = new Transport(block, block, 0, child.native + "[]");
        slot.conversion = `Projection${id.position}`;
        slot.mode = mutable ? "writeSlice" : "readSlice";
        for (const row of this.rows) if (row.slot.conversion === slot.conversion) return slot;
        let shape = new Projection(slot);
        shape.fields.add(child);
        this.rows.add(move(shape));
        return slot;
    }

    private project(this: mut<Forms>, shapes: Shapes, id: TypeId): Transport | null {
        const program: borrow<Program> = shapes.program;
        const scalar = simple(shapes, id);
        if (scalar !== null) return scalar;
        const name = `Projection${id.position}`;
        for (const row of this.rows) if (row.slot.conversion === name) return row.slot;
        if (!this.active.add(id.position)) {
            this.issue = this.error(program, id, "This record contains itself through a field. Export a flat snapshot with scalar identifiers for links.");
            return null;
        }
        const kind = program.types.kind(id);
        if (steps(kind)) {
            const value = this.sequence(shapes, id, name);
            this.active.remove(id.position);
            return value;
        }
        if (kind.same(kindMap) || kind.same(kindSet)) {
            const value = this.table(shapes, id, name);
            this.active.remove(id.position);
            return value;
        }
        const array = kind.same(kindArray) || kind.same(kindList);
        if (!array && !tagged(program, id) && !ownStruct(program, id)) return null;
        const type = array ? sequenceType(shapes, id) : aggregateType(shapes, id);
        if (type === null || type.indirect || type.separate) return null;
        let slot = new Transport(type, type, 0, "");
        slot.conversion = name;
        if (array) {
            const child = this.select(shapes, program.types.argument(id, 0));
            if (child === null || child.native === "void") return null;
            slot.native = child.native + "[]";
            slot.exportOnly = child.exportOnly;
            if (kind.same(kindArray)) {
                slot.extent = program.types.size(program.types.extent(id));
                if (slot.extent === null) return null;
            }
            let shape = new Projection(slot);
            shape.fields.add(child);
            this.rows.add(move(shape));
        } else if (type.union) {
            slot.native = "object?";
            if (!this.variant(shapes, id, slot)) return null;
            slot = this.rows[this.rows.count - 1].slot;
        } else {
            if (!this.record(shapes, id, slot)) return null;
            slot = this.rows[this.rows.count - 1].slot;
        }
        this.active.remove(id.position);
        return slot;
    }

    private sequence(this: mut<Forms>, shapes: Shapes, id: TypeId, name: string): Transport | null {
        const program: borrow<Program> = shapes.program;
        const type = taskType(shapes, id);
        const child = this.select(shapes, program.types.argument(id, 0));
        if (type === null || child === null || child.native === "void") return null;
        const asynchronous = program.types.kind(id).same(kindAsyncSequence);
        const ns = "global::System.Collections.Generic.";
        const native = asynchronous ? "IAsyncEnumerable" : "IEnumerable";
        let slot = new Transport(type, type, 0, ns + native + "<" + child.native + ">");
        slot.conversion = name;
        slot.spelling = asynchronous ? "PublishedAsyncValues" : "PublishedValues";
        slot.exportOnly = true;
        let shape = new Projection(slot);
        shape.fields.add(child);
        this.rows.add(move(shape));
        return slot;
    }

    private table(this: mut<Forms>, shapes: Shapes, id: TypeId, name: string): Transport | null {
        const program: borrow<Program> = shapes.program;
        const type = tableType(shapes, id);
        if (type === null) return null;
        const key = this.select(shapes, program.types.argument(id, 0));
        if (key === null || key.native === "void" || key.native.endsWith("?")) return null;
        const set = program.types.kind(id).same(kindSet);
        const value = set ? null : this.select(shapes, program.types.argument(id, 1));
        if (!set && (value === null || value.native === "void")) return null;
        const args = "<" + key.native + (value === null ? "" : ", " + value.native) + ">";
        const ns = "global::System.Collections.Generic.";
        let slot = new Transport(type, type, 0, ns + (set ? "HashSet" : "Dictionary") + args);
        slot.spelling = ns + (set ? "IReadOnlySet" : "IReadOnlyDictionary") + args;
        slot.exportOnly = key.exportOnly || (value !== null && value.exportOnly);
        slot.conversion = name;
        let shape = new Projection(slot);
        shape.fields.add(key);
        if (value !== null) shape.fields.add(value);
        this.rows.add(move(shape));
        return slot;
    }

    private variant(this: mut<Forms>, shapes: Shapes, id: TypeId, slot: Transport): boolean {
        const program: borrow<Program> = shapes.program;
        let shape = new Projection(slot);
        let names = new Map<string, TypeId>();
        for (let i: uint32 = 0; i < program.types.memberCount(id); i += 1) {
            const arm = program.types.member(id, i);
            if (absence(program, arm)) {
                shape.absent = true;
                continue;
            }
            const field = this.select(shapes, arm);
            if (field === null || field.native === "void" || field.native.endsWith("?")) return false;
            const prior = names.get(field.native);
            if (prior !== null) {
                this.issue = this.error(program, id, `Arms ${textOfType(program, prior)} and ${textOfType(program, arm)} both use ${field.native}. To distinguish them, export two functions.`);
                return false;
            }
            names.set(field.native, arm);
            if (field.exportOnly) shape.slot.exportOnly = true;
            shape.tags.add(armTag(program, arm));
            shape.fields.add(field);
        }
        this.rows.add(move(shape));
        return true;
    }

    private record(this: mut<Forms>, shapes: Shapes, id: TypeId, slot: Transport): boolean {
        const program: borrow<Program> = shapes.program;
        if (this.ownership.privateState(id)) {
            this.issue = this.error(program, id, "A public record would expose private state. Pass the class directly as a handle.");
            return false;
        }
        const cleanup = program.cleanup(id);
        if (is<Cleanup>(cleanup) && cleanup.hook !== null) {
            this.issue = this.error(program, id, "Copying this nested class would duplicate its @drop obligation. Pass the owner as a separate handle or export a snapshot.");
            return false;
        }
        let shape = new Projection(slot);
        let description = this.names.describe(program, id, false);
        let slotCopy = slot;
        slotCopy.native = description.name;
        const count = fieldRun(program, id).count;
        for (let i: uint32 = 0; i < count; i += 1) {
            const field: Field = fieldAt(program, id, i);
            const path = this.path;
            const at = this.at;
            this.path += "." + field.name;
            const origin = field.origin;
            if (origin !== null) this.at = siteOf(program, origin);
            if (field.content.mutable()) {
                this.issue = this.error(program, field.type, "A record cannot carry a CLR ref. Pass the field separately.");
                return false;
            }
            const child = this.select(shapes, field.type);
            if (child === null || child.native === "void") return false;
            let part = child;
            if (field.content.read()) {
                if (part.type.storage() || part.type.union || part.conversion.startsWith("Projection")) {
                    this.issue = this.error(program, field.type, "Export an owned field or a scalar read.");
                    return false;
                }
                if (!part.type.scalar) part.mode = "loan";
                slotCopy.exportOnly = true;
            }
            if (part.exportOnly) slotCopy.exportOnly = true;
            const name = !identifier(field.name) || field.name === slotCopy.native || field.name.startsWith("Encoded_") ?
                "Encoded" + encoded(field.name) : field.name;
            this.path = path;
            this.at = at;
            description.parts.add(name + ": " + part.native);
            shape.names.add(name);
            shape.fields.add(part);
        }
        this.types.add(move(description));
        shape.slot = slotCopy;
        this.rows.add(move(shape));
        return true;
    }
}

function remedy(program: Program, id: TypeId): string {
    const kind = program.types.kind(id);
    if (kind.same(kindSlice)) return "A slice borrows its backing storage. Return an owned list of its elements.";
    const layout = program.classLayout(id);
    if (layout !== null && (layout.form.category !== null || layout.form.external !== null)) {
        return "This class has a provider-defined representation. Keep it inside the library and export ordinary data fields instead.";
    }
    if (kind.same(kindCallable)) return "A returned or retained function has no CLR ownership contract. Pass an immediate delegate instead.";
    if (kind.same(kindInterface)) return "Interface dispatch requires a Tsonic witness. Export a concrete value or reference class.";
    if (kind.same(kindTask)) return "A CLR task cannot supply a Tsonic activation. Await it first and pass the value.";
    if (kind.same(kindSequence) || kind.same(kindAsyncSequence)) return "An input cursor has no CLR close contract. Pass an array instead.";
    if (kind.same(kindShared) || kind.same(kindWeak)) return "A CLR reference cannot participate in Tsonic reference counting. Export a snapshot.";
    if (kind.same(kindAtomic) || kind.same(kindMutex)) return "Synchronization state must remain in Tsonic. Export operations on it.";
    if (kind.same(kindPosition)) return "A text position belongs to its source. Pass a scalar offset and locate it in the function.";
    if (kind.same(kindRegExp)) return "A compiled pattern belongs to the runtime. Pass its pattern text.";
    if (kind.same(kindMatch)) return "A match borrows its input. Return the captured text.";
    if (kind.same(kindAbsence)) return "Null alone has no CLR type. Use a nullable value or void.";
    if (identity(program, id)) return "Pass this reference as a separate handle outside the aggregate.";
    return "This value cannot be copied across the CLR boundary. Use a nonrecursive record of public values.";
}
