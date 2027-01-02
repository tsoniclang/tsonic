import { localSpelling } from "../../layout/platform.js";
import type { Facts } from "@program/targets/selection/facts";
import { Host, Task } from "@program/targets/control/bodies";
import { replace } from "lang:storage";
import { optionalPayload } from "@program/types/type-contents";
import { scalarInput, storedInput, copiedInput, selectedResult, wholeUnion } from "../../layout/loan.js";
import type { TypeContents } from "@program/types/type-contents";
import { needsHandle } from "./ownership.js";
import { textOfType } from "@program/types/type-text";
import { hostInput } from "../delegate.js";
import type { Shapes } from "../../layout/size.js";
import type { Field } from "@core/storage/layout";
import { Cleanup } from "@core/storage/layout";
import type { Program } from "@program/rows/program";
import { type List, rowAt, rowCount } from "@platform/list";
import type { Entry } from "@program/rows/boundary";
import { Refusal, siteOf, type SourceSite } from "@program/targets/refusal";
import { kindAbsence, kindInterface, kindSequence, kindAsyncSequence } from "@types/domains/domains";
import {
    kindError,
    steps,
    kindSlice,
    kindCallable,
    kindString,
    kindTask,
    kindArray,
    kindList,
    kindNever,
    kindBFloat16,
} from "@types/domains/domains";
import { Transport } from "../../tree/binding.js";
import { Type } from "../../tree/type.js";
import { armType, errorType, aggregateType, sequenceType, taskType, sequenceBlock } from "../../layout/typing.js";
import { armTag, tagged, absence } from "../../layout/union.js";
import type { TypeId } from "@types/rows/type-rows";
import { Publication, Projection, PublicRoot } from "../../tree/publication.js";
import { identity, ownStruct, fieldAt, fieldRun } from "../../layout/class.js";
import { transport } from "../arguments.js";

import { Names, memberName } from "./names.js";
import type { PublicType } from "../../tree/publication.js";

function errorValue(shapes: Shapes, id: TypeId, arm: TypeId): Transport {
    const payload = errorType();
    const optional = !id.same(arm);
    const type = optional ? armType(shapes, id) : payload;
    const index: uint32 = optional ? armTag(shapes.program, shapes.table.generics, id, arm) : 0;
    let error = new Transport(type, payload, index, "global::System.Exception" + (optional ? "?" : ""));
    error.conversion = "PublicError";
    return error;
}

function simple(shapes: Shapes, id: TypeId): Transport | null {
    const program: borrow<Program> = shapes.program;
    const kind = program.types.kind(id);
    if (kind.same(kindBFloat16)) {
        let type = new Type("global::Tsonic.Runtime.BFloat");
        type.scalar = true;
        return new Transport(type, type, 0, "float");
    }
    const array = kind.same(kindArray) || kind.same(kindList);
    const arm = array ? program.types.argument(id, 0) : (optionalPayload(program, id) ?? id);
    if (array && program.types.kind(arm).same(kindNever)) {
        const block = sequenceType(shapes, id);
        if (block === null) {
            return null;
        }
        let empty = new Transport(block, new Type("byte"), 0, "byte[]");
        empty.conversion = "Arrays";
        empty.extent = 0;
        return empty;
    }
    if (!array && program.types.kind(arm).same(kindError)) {
        return errorValue(shapes, id, arm);
    }
    const scalar = transport(program, arm);
    if (scalar === null) {
        return null;
    }
    const name = scalar.keyword;
    if (array) {
        const block = sequenceType(shapes, id);
        if (block === null) {
            return null;
        }
        let value = new Transport(block, scalar, 0, name + "[]");
        value.conversion = name === "string" ? "TextArrays" : "Arrays";
        if (kind.same(kindArray)) {
            value.extent = program.types.size(program.types.extent(id));
            if (value.extent === null) {
                return null;
            }
        }
        return value;
    }
    if (!arm.same(id)) {
        return new Transport(armType(shapes, id), scalar, armTag(program, shapes.table.generics, id, arm), name + "?");
    }
    return new Transport(scalar, scalar, 0, name);
}

function publication(shapes: Shapes, entry: Entry, names: Names, ownership: TypeContents): Publication | Refusal {
    const program: borrow<Program> = shapes.program;
    const instance = program.instance(entry.instance);
    const at = siteOf(program, entry.origin);
    const sig = instance.signature;
    const home = program.module(entry.root);
    const module = home.name;
    const root = new PublicRoot(home.packageInstance, module);
    const owner = names.owner(root);
    const read = sig.content.read();
    let forms = new Forms(`${module} ${entry.name} result`, at, names, ownership);
    if (sig.receiver || sig.content.mutable()) {
        return forms.error(
            program,
            sig.result,
            "A mutable result or implicit receiver cannot escape to a CLR caller. Return an owned value and pass the receiver explicitly.",
        );
    }
    const waits = program.types.kind(sig.result).same(kindTask);
    const payload = waits ? program.types.argument(sig.result, 0) : sig.result;
    const result = forms.boundary(shapes, payload);
    if (result === null) {
        return forms.error(program, payload, "Return a value with a public CLR representation.");
    }
    let row = new Publication(root, entry.name, owner, entry.instance.position, result);
    row.native = memberName(entry.name, names.style);
    if (read && result.handleId !== null) {
        return forms.error(
            program,
            payload,
            "A borrowed owner cannot become a CLR owner. Return an owned handle or a snapshot.",
        );
    }
    if (
        read &&
        !result.type.scalar &&
        !result.type.nullable() &&
        !program.types.kind(sig.result).same(kindString) &&
        !(ownStruct(program, sig.result) && program.copies(sig.result) && !result.type.indirect)
    ) {
        return forms.error(
            program,
            sig.result,
            "Return an owned value or a read of text, a scalar or a small copyable record.",
        );
    }
    row.readResult = read;
    const body = shapes.selected.body(shapes.selected.facts.bodies.instance(entry.instance), new Host());
    if (read) {
        const carrier = selectedResult(
            shapes.table.routines.groups,
            result.type,
            body.signature.result,
            wholeUnion(shapes.selected.unions.result(body.number)),
        );
        row.descriptorResult = carrier.address && carrier.refReturn.isEmpty();
    }
    row.fails = body.signature.fails;
    row.waits = waits;
    for (let i: uint32 = 0; i < sig.inputs.count; i += 1) {
        const input = program.input(program.at(sig.inputs, i));
        const formal = rowAt(body.signature.parameters, i);
        const label = body.binding(formal).name;
        row.parameters.push(label === null ? `Encoded_Arg${i}` : localSpelling(label, names.style).split("@").join(""));
        forms.path = `${module} ${entry.name} parameter ` + (label ?? `${i + 1}`);
        const slice = program.types.kind(input.type).same(kindSlice);
        let field = slice
            ? forms.slice(shapes, input.type, input.content.mutable(), !waits)
            : (hostInput(program, input.type, input.content) ?? forms.boundary(shapes, input.type));
        if (field !== null && !field.type.item.isEmpty()) {
            return forms.error(program, input.type, remedy(program, input.type));
        }
        if (field === null || field.native === "void" || field.exportOnly) {
            return forms.error(
                program,
                input.type,
                "An output-only field cannot be constructed from a CLR argument. Pass its data by value and construct the view in the function.",
            );
        }
        if (slice) {
            row.inputs.push(field);
            continue;
        }
        field.kept = storedInput(shapes, body, formal, field.type);
        if (input.content.mutable()) {
            if (waits) {
                if (!is<Task>(body.form) || body.canSuspend) {
                    return forms.error(
                        program,
                        input.type,
                        "A CLR ref cannot survive suspension. Export a synchronous update.",
                    );
                }
                row.inlineTask = true;
            }
            field.mode = "ref ";
        }
        if (
            input.content.read() &&
            !copiedInput(body, formal.position) &&
            field.callback === null &&
            !scalarInput(field.type, program.types.binding(sig.origins), sig.receiver, i)
        ) {
            field.mode = "in ";
        }
        row.inputs.push(field);
    }
    row.types = replace(forms.types, []);
    row.shapes = replace(forms.rows, []);
    return move(row);
}

export function publications(shapes: Shapes, entries: List<Entry>, space: string): Publication[] | Refusal {
    if (rowCount(entries) === 0) {
        return [];
    }
    let names = new Names(shapes.selected.facts.names, space, shapes.table.styleNames);
    const ownership: borrow<TypeContents> = shapes.selected.facts.contents;
    let first = selected(shapes, entries, names, ownership);
    if (is<Refusal>(first)) {
        return first;
    }
    if (names.qualify(first)) {
        let rows = selected(shapes, entries, names, ownership);
        if (is<Refusal>(rows)) {
            return rows;
        }
        return reserveMethods(shapes.program, entries, move(rows), names.style);
    }
    return reserveMethods(shapes.program, entries, move(first), names.style);
}

function selected(
    shapes: Shapes,
    entries: List<Entry>,
    names: Names,
    ownership: TypeContents,
): Publication[] | Refusal {
    let rows: Publication[] = [];
    for (let i: uint32 = 0; i < rowCount(entries); i += 1) {
        const row = publication(shapes, rowAt(entries, i), names, ownership);
        if (is<Refusal>(row)) {
            return row;
        }
        rows.push(move(row));
    }
    return move(rows);
}

// A projection is a value copy. Identity, hooks and loans cannot be
// reconstructed by assigning fields of a generated CLR record.
class Forms {
    readonly ownership: borrow<TypeContents, ownership>;
    readonly names: borrow<Names, names>;
    types: PublicType[];
    rows: Projection[];
    active: Set<uint32>;
    path: string;
    readonly at: SourceSite;
    private issue: Refusal | null;
    constructor(path: string, at: SourceSite, names: Names, ownership: TypeContents) {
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
        if (issue !== null) {
            return issue;
        }
        return new Refusal("CSHARP_EXPORT", `${this.path} (${textOfType(program, id)}). ${message}`, this.at);
    }

    boundary(this: mut<Forms>, shapes: Shapes, id: TypeId): Transport | null {
        const program: borrow<Program> = shapes.program;
        if (this.ownership.finish(id)) {
            this.issue = this.error(
                program,
                id,
                "The CLR caller cannot discharge @finish. Export a wrapper that performs the finishing call inside Tsonic.",
            );
            return null;
        }
        if (!needsHandle(program, this.ownership, id)) {
            return this.select(shapes, id);
        }
        if (this.ownership.containsLoan(id)) {
            this.issue = this.error(
                program,
                id,
                "A managed handle cannot retain a Tsonic loan. Pass the borrowed data separately.",
            );
            return null;
        }
        const description = this.names.describe(shapes.program, id, true);
        const type = aggregateType(shapes, id);
        let slot = new Transport(type, type, 0, description.name);
        this.names.expose(slot, description);
        slot.handleId = id.position;
        this.types.push(move(description));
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
        if (child === null || child.exportOnly || child.native === "void") {
            return null;
        }
        if (direct && child.type.scalar && child.native === child.type.keyword && child.extent === null) {
            const view = sequenceType(shapes, id);
            if (view === null) {
                return null;
            }
            const span = mutable ? "Span" : "ReadOnlySpan";
            let result = new Transport(view, child.type, 0, `global::System.${span}<${child.native}>`);
            result.mode = "span";
            return result;
        }
        const block = sequenceBlock(shapes, id);
        if (block === null) {
            return null;
        }
        let slot = new Transport(block, block, 0, child.native + "[]");
        slot.conversion = `Projection${id.position}`;
        slot.mode = mutable ? "writeSlice" : "readSlice";
        for (const row of this.rows) {
            if (row.slot.conversion === slot.conversion) {
                return slot;
            }
        }
        let shape = new Projection(slot);
        shape.fields.push(child);
        this.rows.push(move(shape));
        return slot;
    }

    private project(this: mut<Forms>, shapes: Shapes, id: TypeId): Transport | null {
        const program: borrow<Program> = shapes.program;
        const scalar = simple(shapes, id);
        if (scalar !== null) {
            return scalar;
        }
        const name = `Projection${id.position}`;
        for (const row of this.rows) {
            if (row.slot.conversion === name) {
                return row.slot;
            }
        }
        if (!this.active.insert(id.position)) {
            this.issue = this.error(
                program,
                id,
                "This record contains itself through a field. Export a flat snapshot with scalar identifiers for links.",
            );
            return null;
        }
        const kind = program.types.kind(id);
        if (steps(kind)) {
            const value = this.sequence(shapes, id, name);
            this.active.remove(id.position);
            return value;
        }
        const array = kind.same(kindArray) || kind.same(kindList);
        if (!array && !tagged(program, id) && !ownStruct(program, id)) {
            return null;
        }
        const type = array ? sequenceType(shapes, id) : aggregateType(shapes, id);
        if (type === null || type.indirect || type.separate) {
            return null;
        }
        let slot = new Transport(type, type, 0, "");
        slot.conversion = name;
        if (array) {
            const child = this.select(shapes, program.types.argument(id, 0));
            if (child === null || child.native === "void") {
                return null;
            }
            slot.native = child.native + "[]";
            slot.exportOnly = child.exportOnly;
            slot.needsFrame = child.needsFrame;
            if (kind.same(kindArray)) {
                slot.extent = program.types.size(program.types.extent(id));
                if (slot.extent === null) {
                    return null;
                }
            }
            let shape = new Projection(slot);
            shape.fields.push(child);
            this.rows.push(move(shape));
        } else if (type.union) {
            if (!this.variant(shapes, id, slot)) {
                return null;
            }
            slot = this.rows[this.rows.len() - 1].slot;
        } else {
            if (!this.record(shapes, id, slot)) {
                return null;
            }
            slot = this.rows[this.rows.len() - 1].slot;
        }
        this.active.remove(id.position);
        return slot;
    }

    private sequence(this: mut<Forms>, shapes: Shapes, id: TypeId, name: string): Transport | null {
        const program: borrow<Program> = shapes.program;
        const type = taskType(shapes, id);
        const child = this.select(shapes, program.types.argument(id, 0));
        if (type === null || child === null || child.native === "void") {
            return null;
        }
        const asynchronous = program.types.kind(id).same(kindAsyncSequence);
        const ns = "global::System.Collections.Generic.";
        const native = asynchronous ? "IAsyncEnumerable" : "IEnumerable";
        let slot = new Transport(type, type, 0, ns + native + "<" + child.native + ">");
        slot.conversion = name;
        slot.needsFrame = asynchronous || child.needsFrame;
        slot.spelling = asynchronous ? "PublishedAsyncValues" : "PublishedValues";
        slot.exportOnly = true;
        let shape = new Projection(slot);
        shape.fields.push(child);
        this.rows.push(move(shape));
        return slot;
    }

    private variant(this: mut<Forms>, shapes: Shapes, id: TypeId, slot: Transport): boolean {
        const program: borrow<Program> = shapes.program;
        let shape = new Projection(slot);
        let description = this.names.describe(program, id, false);
        let published = slot;
        this.names.expose(published, description);
        shape.slot = published;
        shape.unionPattern = true;
        let names = new Map<string, TypeId>();
        for (let i: uint32 = 0; i < program.types.memberCount(id); i += 1) {
            const arm = program.types.member(id, i);
            if (absence(program, arm)) {
                shape.absent = true;
                continue;
            }
            const field = this.select(shapes, arm);
            if (field === null || field.native === "void" || field.native.endsWith("?")) {
                return false;
            }
            const prior = names.get(field.native);
            if (prior !== null) {
                this.issue = this.error(
                    program,
                    id,
                    `Arms ${textOfType(program, prior)} and ${textOfType(program, arm)} both use ${field.native}. To distinguish them, export two functions.`,
                );
                return false;
            }
            names.set(field.native, arm);
            const facts: borrow<Facts> = shapes.selected.facts;
            if (
                field.type.address ||
                field.type.borrowed ||
                field.type.block ||
                field.type.indirect ||
                field.type.view ||
                field.type.union ||
                field.type.stackOnly ||
                field.type.moveOnly ||
                field.needsFrame ||
                field.exportOnly ||
                field.native.endsWith("[]") ||
                facts.hasDuty(arm) ||
                facts.contents.hasRestrictedField(arm) ||
                facts.contents.hasExplicitHook(arm)
            ) {
                shape.unionPattern = false;
            }
            description.parts.push(field.native);
            if (field.needsFrame) {
                shape.slot.needsFrame = true;
            }
            if (field.exportOnly) {
                shape.slot.exportOnly = true;
            }
            shape.tags.push(armTag(program, shapes.table.generics, id, arm));
            shape.fields.push(field);
        }
        shape.unionPattern = shape.unionPattern && shape.fields.len() > 1;
        this.types.push(move(description));
        this.rows.push(move(shape));
        return true;
    }

    private record(this: mut<Forms>, shapes: Shapes, id: TypeId, slot: Transport): boolean {
        const program: borrow<Program> = shapes.program;
        if (this.ownership.hasRestrictedField(id)) {
            this.issue = this.error(
                program,
                id,
                "A public record would expose private state. Pass the class directly as a handle.",
            );
            return false;
        }
        const cleanup = program.cleanup(id);
        if (is<Cleanup>(cleanup) && cleanup.hook !== null) {
            this.issue = this.error(
                program,
                id,
                "Copying this nested class would duplicate its @drop obligation. Pass the owner as a separate handle or export a snapshot.",
            );
            return false;
        }
        let shape = new Projection(slot);
        let description = this.names.describe(program, id, false);
        let slotCopy = slot;
        this.names.expose(slotCopy, description);
        const planned = publicFields(program, id, description.name, this.names.style, this.at);
        if (is<Refusal>(planned)) {
            this.issue = move(planned);
            return false;
        }
        const count = fieldRun(program, id).count;
        for (let i: uint32 = 0; i < count; i += 1) {
            const field: Field = fieldAt(program, id, i);
            const path = this.path;
            this.path += "." + field.name;
            if (field.content.mutable()) {
                this.issue = this.error(
                    program,
                    field.type,
                    "A record cannot carry a CLR ref. Pass the field separately.",
                );
                return false;
            }
            const child = this.select(shapes, field.type);
            if (child === null || child.native === "void") {
                return false;
            }
            let part = child;
            if (field.content.read()) {
                if (part.type.storage() || part.type.union || part.conversion.startsWith("Projection")) {
                    this.issue = this.error(program, field.type, "Export an owned field or a scalar read.");
                    return false;
                }
                if (!part.type.view && !part.type.borrowed) {
                    part.mode = "loan";
                }
                slotCopy.exportOnly = true;
            }
            if (part.needsFrame) {
                slotCopy.needsFrame = true;
            }
            if (part.exportOnly) {
                slotCopy.exportOnly = true;
            }
            const name = planned[i];
            this.path = path;
            description.parts.push(name + ": " + part.native);
            shape.names.push(name);
            shape.fields.push(part);
        }
        this.types.push(move(description));
        shape.slot = slotCopy;
        this.rows.push(move(shape));
        return true;
    }
}

function remedy(program: Program, id: TypeId): string {
    const kind = program.types.kind(id);
    if (kind.same(kindSlice)) {
        return "A slice borrows its backing storage. Return an owned list of its elements.";
    }
    const layout = program.classLayout(id);
    if (layout !== null && (layout.form.category !== null || layout.form.external !== null)) {
        return "This class has a provider-defined representation. Keep it inside the library and export ordinary data fields instead.";
    }
    if (kind.same(kindCallable)) {
        return "A returned or retained function has no CLR ownership contract. Pass an immediate delegate instead.";
    }
    if (kind.same(kindInterface)) {
        return "Interface dispatch requires a Tsonic witness. Export a concrete value or reference class.";
    }
    if (kind.same(kindTask)) {
        return "A CLR task cannot supply a Tsonic activation. Await it first and pass the value.";
    }
    if (kind.same(kindSequence) || kind.same(kindAsyncSequence)) {
        return "An input cursor has no CLR close contract. Pass an array instead.";
    }
    if (kind.same(kindAbsence)) {
        return "Null alone has no CLR type. Use a nullable value or void.";
    }
    if (identity(program, id)) {
        return "Pass this reference as a separate handle outside the aggregate.";
    }
    return "This value cannot be copied across the CLR boundary. Use a nonrecursive record of public values.";
}

function reserveMethods(
    program: Program,
    entries: List<Entry>,
    selections: owned<Publication[]>,
    style: boolean,
): Publication[] | Refusal {
    let rows = move(selections);
    let authored = new Map<string, string>();
    let used = new Set<string>();
    for (let i: uint32 = 0; i < rows.len(); i += 1) {
        const row: borrow<Publication> = rows[i];
        const key = row.owner + "." + row.native;
        const previous = authored.get(key);
        if (style && previous !== null && previous !== row.method) {
            return new Refusal(
                "CSHARP_EXPORT",
                `Public declarations '${previous}' and '${row.method}' both produce '${key}'.`,
                siteOf(program, rowAt(entries, i).origin),
            );
        }
        authored.set(key, row.method);
        used.insert(key);
    }
    for (let i: uint32 = 0; i < rows.len(); i += 1) {
        const owner = rows[i].owner;
        const leaf = owner.split(".");
        let name = rows[i].native;
        if (name === leaf[leaf.len() - 1].split("@").join("")) {
            name += "Func";
            while (!used.insert(owner + "." + name)) {
                name += "Func";
            }
            rows[i].native = name;
        }
    }
    return move(rows);
}

function publicFields(program: Program, id: TypeId, owner: string, style: boolean, at: SourceSite): string[] | Refusal {
    const count = fieldRun(program, id).count;
    let names: string[] = [];
    let reserved = new Map<string, string>();
    for (let i: uint32 = 0; i < count; i += 1) {
        const field: Field = fieldAt(program, id, i);
        const name = memberName(field.name, style);
        const previous = reserved.get(name);
        if (style && previous !== null && previous !== field.name) {
            return new Refusal(
                "CSHARP_EXPORT",
                `Public fields '${previous}' and '${field.name}' both produce '${owner}.${name}'.`,
                at,
            );
        }
        reserved.set(name, field.name);
        names.push(name);
    }
    for (let i: uint32 = 0; i < count; i += 1) {
        if (names[i] === owner) {
            let spelling = owner + "Value";
            while (reserved.containsKey(spelling)) {
                spelling += "Value";
            }
            names[i] = spelling;
        }
    }
    return move(names);
}
