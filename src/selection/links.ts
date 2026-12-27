import type { IdList } from "@base/identity/list";
import type { Origin } from "@core/storage/origin";
import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { TextIndex } from "@base/text/text-index";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { ExternalId, ExternalKey } from "@core/storage/key";
import type { ClassLayout } from "@core/storage/layout";
import { type borrow, Error, type ImplicitlyCopyable, move, type mut, type owned, type uint32 } from "@platform/core";
import { appendRow, createList, type List, replaceRow, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf } from "@program/targets/refusal";
import { Supply } from "@program/targets/supply";
import { kindAsyncSequence, kindCallable } from "@types/domains/domains";
import type { External } from "@program/rows/boundary";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { bindingType } from "@program/types/type-contents";
import { concat, decimal } from "../platform/format.js";

// What a value becomes for a library. The types of both sides differ only for these.
export const convertNothing: uint32 = 0;
export const convertInt: uint32 = 1;
export const convertUInt: uint32 = 2;
export const convertStringSpan: uint32 = 3;

// The name that a caller writes is the type of Mojo, or empty.
export function conversionOf(name: string): uint32 {
    if (name === "") return convertNothing;
    if (name === "Int") return convertInt;
    if (name === "UInt") return convertUInt;
    if (name === "StringSpan") return convertStringSpan;
    throw new Error("Unknown conversion");
}

// What a call needs beside the inputs of the program.
export class Needs implements ImplicitlyCopyable {
    readonly raises: boolean;
    readonly looped: boolean;
    // The struct of its module with what stays between two calls.
    readonly state: string | null;

    constructor(raises: boolean, looped: boolean, state: string | null) {
        this.raises = raises;
        this.looped = looped;
        this.state = state;
    }
}

const nothing = new Needs(false, false, null);

// The function of Mojo behind a function without a body. `module` is a path of names with points between them.
export class FunctionLink implements ImplicitlyCopyable {
    readonly module: string;
    // The struct of a method and of a constructor.
    readonly owner: string | null;
    // `__init__` is a call of the struct itself.
    readonly name: string;
    // The position of the conversion of its first input. That of the result is the last one.
    readonly conversions: uint32;
    readonly needs: Needs;

    constructor(module: string, owner: string | null, name: string, conversions: uint32, needs: Needs) {
        this.module = module;
        this.owner = owner;
        this.name = name;
        this.conversions = conversions;
        this.needs = needs;
    }
}

// The struct behind a class without bodies.
export class TypeLink implements ImplicitlyCopyable {
    readonly module: string;
    readonly name: string;

    constructor(module: string, name: string) {
        this.module = module;
        this.name = name;
    }
}

// A trait bound on an input of a supplied function.
class Bound implements ImplicitlyCopyable {
    readonly row: uint32;
    readonly input: uint32;
    readonly trait: TypeLink;

    constructor(row: uint32, input: uint32, trait: TypeLink) {
        this.row = row;
        this.input = input;
        this.trait = trait;
    }
}

// A struct parameter by declaration id, or a path in an input of a closed external by its program position.
export class TypeBound {
    readonly id: string | uint32;
    readonly position: uint32;
    readonly trait: string;
    readonly path: List<uint32>;

    constructor(id: string | uint32, position: uint32, trait: string, path: owned<List<uint32>>) {
        this.id = id;
        this.position = position;
        this.trait = trait;
        this.path = move(path);
    }
}

// A trait that a native struct itself declares, independent of its parameter bounds.
class Conformance implements ImplicitlyCopyable {
    readonly id: string;
    readonly trait: string;

    constructor(id: string, trait: string) {
        this.id = id;
        this.trait = trait;
    }
}

// Follow the occurrence chosen by signature matching. Optional[T] has one payload, in either source order.
export function argument(program: Program, site: External, bound: TypeBound): TypeId | null {
    const signature = site.signature;
    const inputs = signature.inputs;
    if (bound.position > inputs.count) return null;
    const type = bound.position === inputs.count ? signature.result : program.input(program.at(inputs, bound.position)).type;
    return bindingType(program, type, bound.path);
}

// The links that the caller gives, each with the id of its function or class.
export class SuppliedLinks {
    bounds: List<Bound>;
    required: List<TypeBound>;
    explicit: PairIndex;
    private traits: List<Conformance>;
    ids: List<string>;
    rows: List<FunctionLink>;
    conversions: Uint32Vector;
    private typeIds: TextIndex;
    private types: List<TypeLink>;

    constructor() {
        this.bounds = createList<Bound>();
        this.required = createList<TypeBound>();
        this.explicit = new PairIndex();
        this.traits = createList<Conformance>();
        this.ids = createList<string>();
        this.rows = createList<FunctionLink>();
        this.conversions = new Uint32Vector(0xffff_ffff);
        this.typeIds = new TextIndex(0xffff_fff0);
        this.types = createList<TypeLink>();
    }

    trait(this: mut<SuppliedLinks>, id: string, name: string): void {
        appendRow(this.traits, new Conformance(id, name));
    }

    conforms(id: string, name: string): boolean {
        for (let i: uint32 = 0; i < rowCount(this.traits); i += 1) {
            const supplied = rowAt(this.traits, i);
            if (supplied.id === id && supplied.trait === name) return true;
        }
        return false;
    }

    add(this: mut<SuppliedLinks>, id: string, module: string, owner: string | null, name: string): void {
        appendRow(this.ids, id);
        appendRow(this.rows, new FunctionLink(module, owner, name, this.conversions.count(), nothing));
    }

    callback(this: mut<SuppliedLinks>, input: uint32, trait: TypeLink): void {
        const count = rowCount(this.rows);
        if (count === 0) throw new Error("A callback needs a function link");
        appendRow(this.bounds, new Bound(count - 1, input, trait));
    }

    // The next conversion of the last function: one for each input, then one for the result.
    convert(this: mut<SuppliedLinks>, conversion: uint32): void { this.conversions.append(conversion); }

    // What a call of the last function needs beside its inputs.
    needs(this: mut<SuppliedLinks>, needs: Needs): void {
        const last = rowCount(this.rows) - 1;
        const row = rowAt(this.rows, last);
        const link = new FunctionLink(row.module, row.owner, row.name, row.conversions, needs);
        replaceRow(this.rows, last, link);
    }

    type(this: mut<SuppliedLinks>, id: string, link: TypeLink): void {
        const position = this.typeIds.intern(id);
        if (position === null) throw new Error("Too many classes of a library");
        if (position === rowCount(this.types)) appendRow(this.types, link);
    }

    typeOf(id: string): TypeLink | null {
        const position = this.typeIds.lookup(id);
        return position === null ? null : rowAt(this.types, position);
    }
}

// One native argument wrapper. Different callers of the same trait share this definition.
export class Edge implements ImplicitlyCopyable {
    readonly type: uint32;
    readonly trait: TypeLink;
    readonly owned: boolean;
    readonly name: string;

    constructor(type: uint32, trait: TypeLink, owned: boolean, name: string) {
        this.type = type;
        this.trait = trait;
        this.owned = owned;
        this.name = name;
    }

    matches(other: Edge): boolean {
        return this.type === other.type && this.owned === other.owned && this.trait.module === other.trait.module && this.trait.name === other.trait.name;
    }
}

// The link of each external function that the output uses.
export class FunctionLinks {
    private rows: List<FunctionLink>;
    // By external function: the position of its row plus one.
    private positions: Uint32Vector;
    private conversions: Uint32Vector;
    // By class of the program: the position of its struct plus one.
    private classes: Uint32Vector;
    private types: List<TypeLink>;
    private states: TextIndex;
    edges: List<Edge>;
    private wrapped: PairIndex;
    private devices: PairIndex;
    private written: PairIndex;

    constructor(program: Program, supplied: SuppliedLinks) {
        this.rows = createList<FunctionLink>();
        this.positions = zeros(program.externals());
        this.conversions = new Uint32Vector(0xffff_ffff);
        for (let position: uint32 = 0; position < supplied.conversions.count(); position += 1) this.conversions.append(supplied.conversions.at(position));
        this.classes = zeros(program.types.count());
        this.types = createList<TypeLink>();
        this.states = new TextIndex(0xffff_fff0);
        this.edges = createList<Edge>();
        this.wrapped = new PairIndex();
        this.devices = new PairIndex();
        this.written = new PairIndex();
    }

    add(this: mut<FunctionLinks>, id: ExternalId, link: FunctionLink): void {
        appendRow(this.rows, link);
        this.positions.replace(id.position, rowCount(this.rows));
        const state = link.needs.state;
        if (state !== null) this.states.intern(concat(concat(link.module, "."), state));
    }

    bind(this: mut<FunctionLinks>, id: ExternalId, input: uint32, edge: Edge): boolean {
        let position = rowCount(this.edges);
        for (let i: uint32 = 0; i < position; i += 1) {
            if (rowAt(this.edges, i).matches(edge)) { position = i; break; }
        }
        if (position === rowCount(this.edges)) appendRow(this.edges, edge);
        return this.wrapped.insert(id.position, input, position) === null;
    }

    parameters(this: mut<FunctionLinks>, program: Program, id: ExternalId, supplied: SuppliedLinks): boolean {
        for (let i: uint32 = 0; ; i += 1) {
            const at = supplied.explicit.lookup(id.position, i);
            if (at === null) return true;
            const bound: borrow<TypeBound> = rowAt(supplied.required, at);
            const type = argument(program, program.external(id), bound);
            if (type === null) return false;
            this.written.insert(id.position, i, type.position);
        }
    }

    parameter(id: ExternalId, position: uint32): TypeId | null {
        const type = this.written.lookup(id.position, position);
        return type === null ? null : new Id<TypeRow>(type);
    }

    deviceBound(this: mut<FunctionLinks>, id: ExternalId, input: uint32, trait: TypeLink): boolean {
        if (this.devices.insert(id.position, input, rowCount(this.types)) !== null) return false;
        appendRow(this.types, trait);
        return true;
    }

    missingDeviceCallback(program: Program, id: ExternalId): boolean {
        const external = program.external(id);
        if (external.rules.effects.device === null) return false;
        const inputs = external.signature.inputs;
        for (let i: uint32 = 0; i < inputs.count; i += 1) {
            if (!program.types.kind(program.input(program.at(inputs, i)).type).same(kindCallable)) continue;
            if (this.devices.lookup(id.position, i) === null) return true;
        }
        return false;
    }

    deviceTrait(id: ExternalId, input: uint32): TypeLink {
        const position = this.devices.lookup(id.position, input);
        if (position === null) throw new Error("A native device callback without a linked trait");
        return rowAt(this.types, position);
    }

    edge(position: uint32): borrow<Edge, this> { return rowAt(this.edges, position); }

    wrapper(id: ExternalId, input: uint32): string | null {
        const position = this.wrapped.lookup(id.position, input);
        return position === null ? null : rowAt(this.edges, position).name;
    }

    addType(this: mut<FunctionLinks>, type: uint32, link: TypeLink): void {
        appendRow(this.types, link);
        this.classes.replace(type, rowCount(this.types));
    }

    at(id: ExternalId): FunctionLink {
        const position = this.positions.at(id.position);
        if (position === 0) throw new Error("An external function that was not found before");
        return rowAt(this.rows, position - 1);
    }

    // What the input at this position becomes. The one after the last input is the result.
    conversion(link: FunctionLink, position: uint32): uint32 {
        const at = link.conversions + position;
        return at < this.conversions.count() ? this.conversions.at(at) : convertNothing;
    }

    type(type: uint32): TypeLink {
        const position = this.classes.at(type);
        if (position === 0) throw new Error("A class of a library that was not found before");
        return rowAt(this.types, position - 1);
    }

    // The number of a state among all states of the output.
    state(module: string, name: string): uint32 {
        const position = this.states.lookup(concat(concat(module, "."), name));
        if (position === null) throw new Error("A state that was not found before");
        return position;
    }

    // The callback table follows all states of native libraries.
    afterStates(): uint32 { return this.states.count(); }

    // By external function: 1 if a call gives the loop of the thread.
    looped(): Uint32Vector {
        let result = zeros(this.positions.count());
        for (let position: uint32 = 0; position < result.count(); position += 1) {
            const row = this.positions.at(position);
            if (row === 0) continue;
            const link = rowAt(this.rows, row - 1);
            if (link.needs.looped || link.needs.state !== null) result.replace(position, 1);
        }
        return move(result);
    }
}

// Finds the link of each function in `used`. `origins` has the first use of each.
export function selectLinks(program: Program, used: IdList<ExternalKey>, origins: List<Origin>, types: Uint32Vector, supplied: SuppliedLinks): FunctionLinks | Refusal {
    const supply = new Supply(program, used, supplied.ids);
    let result = new FunctionLinks(program, supplied);
    for (let position: uint32 = 0; position < used.count(); position += 1) {
        const id: Id<ExternalKey> = used.at(position);
        const rules = program.external(id).rules.id;
        const found = supply.at(position);
        if (found === null) return new Refusal("MOJO_LINK", concat("No link for ", rules), siteOf(program, rowAt(origins, position)));
        if (supply.repeated(position)) return new Refusal("MOJO_LINK", concat("Two links for ", rules), siteOf(program, rowAt(origins, position)));
        if (program.types.kind(program.external(id).signature.result).same(kindAsyncSequence)) {
            return new Refusal("MOJO_LINK", "A native AsyncSequence result needs a pending item and a close protocol", siteOf(program, rowAt(origins, position)));
        }
        result.add(id, rowAt(supplied.rows, found));
        if (!result.parameters(program, id, supplied)) {
            return new Refusal("MOJO_LINK", "Missing explicit native parameter", siteOf(program, rowAt(origins, position)));
        }
        const inputs = program.external(id).signature.inputs;
        for (let i: uint32 = 0; i < rowCount(supplied.bounds); i += 1) {
            const bound = rowAt(supplied.bounds, i);
            if (bound.row !== found) continue;
            if (bound.input >= inputs.count) return new Refusal("MOJO_LINK", "Missing callback input", siteOf(program, rowAt(origins, position)));
            const input = program.input(program.at(inputs, bound.input));
            if (!program.types.kind(input.type).same(kindCallable)) return new Refusal("MOJO_LINK", "Expected a function input", siteOf(program, rowAt(origins, position)));
            if (program.external(id).rules.effects.device !== null) {
                if (result.deviceBound(id, bound.input, bound.trait)) continue;
                return new Refusal("MOJO_LINK", "Duplicate device callback input", siteOf(program, rowAt(origins, position)));
            }
            const name = concat("Edge_", decimal(rowCount(result.edges) + 1));
            const edge = new Edge(input.type.position, bound.trait, input.content.owned(), name);
            if (!result.bind(id, bound.input, edge)) {
                return new Refusal("MOJO_LINK", "Duplicate native callback input", siteOf(program, rowAt(origins, position)));
            }
        }
        if (result.missingDeviceCallback(program, id)) {
            return new Refusal("MOJO_LINK", "Missing device callback trait", siteOf(program, rowAt(origins, position)));
        }
    }
    return linkedTypes(program, move(result), supplied, types);
}

function linkedTypes(program: Program, links: owned<FunctionLinks>, supplied: SuppliedLinks, types: Uint32Vector): FunctionLinks | Refusal {
    for (let position: uint32 = 0; position < program.types.count(); position += 1) {
        if (types.at(position) === 0) continue;
        const layout: borrow<ClassLayout | null> = program.classLayout(new Id<TypeRow>(position));
        if (layout === null) continue;
        const id = layout.form.external;
        if (id === null) continue;
        const link = supplied.typeOf(id);
        if (link === null) return new Refusal("MOJO_LINK", concat("No link for ", id), siteOf(program, layout.origin));
        links.addType(layout.type.position, link);
    }
    return move(links);
}
