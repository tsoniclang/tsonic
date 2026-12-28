import { NativeCalls } from "../layout/raising.js";
import type { OutputOrder } from "./exports.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { PairIndex } from "@base/identity/pair-index";
import { TextIndex } from "@base/text/text-index";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { ExternalId, ExternalKey } from "@core/storage/key";
import type { ClassLayout } from "@core/storage/layout";
import { type borrow, Error, type ImplicitlyCopyable, is, move, type mut, type owned, type uint32 } from "@platform/core";
import { appendRow, createList, type List, replaceRow, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf } from "@program/targets/refusal";
import { boundExclusiveGuard, boundFresh, boundReceiver } from "@source/external";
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

// A checked operation has no companion file, native parameter list or conversions.
export class RuntimeLink implements ImplicitlyCopyable {
    readonly role: string;
    readonly needs: Needs;

    constructor(role: string, needs: Needs) {
        this.role = role;
        this.needs = needs;
    }
}

// Only the command can verify the selected archive. The declaration owns the ABI.
export class ArchiveLink implements ImplicitlyCopyable {
    readonly symbol: string;

    constructor(symbol: string) { this.symbol = symbol; }
}

function operation(role: string): RuntimeLink | null {
    if (role === "failure.host") return new RuntimeLink(role, new Needs(true, false, null));
    if (role === "task.suspend" || role === "task.background" || role === "task.spawn") return new RuntimeLink(role, new Needs(true, true, null));
    if (role === "loop.slot" || role === "thread.slot") return new RuntimeLink(role, new Needs(true, true, null));
    if (role === "pointer.heapAllocate" || role === "thread.spawn" || role === "thread.join") {
        return new RuntimeLink(role, new Needs(true, false, null));
    }
    if (role === "loop.idle") return new RuntimeLink(role, new Needs(true, true, null));
    if (role === "diagnostics.stack" || role === "pointer.freeBlock" || role === "pointer.copyPrefix") return new RuntimeLink(role, nothing);
    if (role === "failure.damaged" || role === "failure.detail" || role === "failure.claim") return new RuntimeLink(role, nothing);
    if (role === "target.linux" || role === "pointer.address" || role === "pointer.cast" || role === "pointer.read"
        || role === "pointer.write" || role === "pointer.offset") {
        return new RuntimeLink(role, nothing);
    }
    return null;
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
    private archives: PairIndex;
    private signatures: List<string>;
    private phantom: TextIndex;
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
        this.archives = new PairIndex();
        this.signatures = createList<string>();
        this.phantom = new TextIndex(0xffff_fff0);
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

    archive(this: mut<SuppliedLinks>, id: ExternalId): void {
        this.archives.insert(id.position, 0, 1);
    }

    verified(id: ExternalId): boolean { return this.archives.lookup(id.position, 0) !== null; }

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
        appendRow(this.signatures, "");
        appendRow(this.ids, id);
        appendRow(this.rows, new FunctionLink(module, owner, name, this.conversions.count(), nothing));
    }

    callback(this: mut<SuppliedLinks>, input: uint32, trait: TypeLink): void {
        const count = rowCount(this.rows);
        if (count === 0) throw new Error("A callback needs a function link");
        appendRow(this.bounds, new Bound(count - 1, input, trait));
    }

    // A documented wait set has only the runtime set. The type parameter has no stored value.
    unstored(this: mut<SuppliedLinks>, id: string): void {
        if (this.phantom.intern(id) === null) throw new Error("Too many native wait sets");
    }

    stores(id: string): boolean { return this.phantom.lookup(id) === null; }

    boundary(this: mut<SuppliedLinks>, form: string): void {
        const last = rowCount(this.signatures) - 1;
        replaceRow(this.signatures, last, form);
    }

    layoutQuery(position: uint32): boolean { return rowAt(this.signatures, position) === "layout"; }

    compatible(position: uint32, site: External): boolean {
        const form = rowAt(this.signatures, position);
        if (form === "layout") return !site.signature.receiver && site.signature.inputs.count === 0 && site.application.actuals.count === 1;
        const first: uint32 = site.signature.receiver ? 1 : 0;
        if (site.signature.inputs.count === first) return form === "" || form === "notify";
        const grant = site.rules.input(first).bound;
        if (grant === null) return form === "" || form === "mutex";
        if (grant.same(boundFresh)) return form === "fresh";
        if (grant.same(boundReceiver)) return form === "receiver";
        return grant.same(boundExclusiveGuard) && form === "exclusive";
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

// A native parameter can take a numeric kind instead of the type itself.
export class NativeParameter implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly dtype: boolean;

    constructor(type: TypeId, dtype: boolean) {
        this.type = type;
        this.dtype = dtype;
    }
}

// The link of each external function that the output uses.
export class FunctionLinks {
    mixed: boolean;
    background: TypeId | null;
    subscription: TypeId | null;
    workers: IdList<TypeRow>;
    host: ExternalId | null;
    private rows: List<FunctionLink | RuntimeLink | ArchiveLink>;
    // By external function: the position of its row plus one.
    private positions: Uint32Vector;
    private conversions: Uint32Vector;
    // By class of the program: the position of its struct plus one.
    private classes: Uint32Vector;
    private types: List<TypeLink>;
    private states: TextIndex;
    slots: IdList<TypeRow>;
    threadSlots: IdList<TypeRow>;
    edges: List<Edge>;
    private wrapped: PairIndex;
    private devices: PairIndex;
    private written: PairIndex;
    private arguments: List<NativeParameter>;

    constructor(program: Program, supplied: SuppliedLinks) {
        this.host = null;
        this.mixed = false;
        this.workers = new IdList<TypeRow>();
        this.background = null;
        this.subscription = null;
        this.rows = createList<FunctionLink | RuntimeLink | ArchiveLink>();
        this.positions = zeros(program.externals());
        this.conversions = new Uint32Vector(0xffff_ffff);
        for (let position: uint32 = 0; position < supplied.conversions.count(); position += 1) this.conversions.append(supplied.conversions.at(position));
        this.classes = zeros(program.types.count());
        this.types = createList<TypeLink>();
        this.slots = new IdList<TypeRow>();
        this.threadSlots = new IdList<TypeRow>();
        this.states = new TextIndex(0xffff_fff0);
        this.edges = createList<Edge>();
        this.wrapped = new PairIndex();
        this.devices = new PairIndex();
        this.written = new PairIndex();
        this.arguments = createList<NativeParameter>();
    }

    add(this: mut<FunctionLinks>, id: ExternalId, link: FunctionLink | RuntimeLink | ArchiveLink): void {
        appendRow(this.rows, link);
        this.positions.replace(id.position, rowCount(this.rows));
        if (!is<FunctionLink>(link)) return;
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

    parameters(this: mut<FunctionLinks>, program: Program, id: ExternalId, supplied: SuppliedLinks, position: uint32): boolean {
        // A layout query names its type only in the explicit application.
        if (supplied.layoutQuery(position)) {
            if (supplied.explicit.lookup(id.position, 0) !== null) return false;
            const type = program.at(program.external(id).application.actuals, 0);
            this.written.insert(id.position, 0, rowCount(this.arguments));
            appendRow(this.arguments, new NativeParameter(type, false));
            return true;
        }
        for (let i: uint32 = 0; ; i += 1) {
            const at = supplied.explicit.lookup(id.position, i);
            if (at === null) return true;
            const bound: borrow<TypeBound> = rowAt(supplied.required, at);
            const type = argument(program, program.external(id), bound);
            if (type === null) return false;
            this.written.insert(id.position, i, rowCount(this.arguments));
            appendRow(this.arguments, new NativeParameter(type, bound.trait === "DType"));
        }
    }

    parameter(id: ExternalId, position: uint32): NativeParameter | null {
        const type = this.written.lookup(id.position, position);
        return type === null ? null : rowAt(this.arguments, type);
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

    special(this: mut<FunctionLinks>, program: Program, id: ExternalId, supplied: SuppliedLinks): string | null {
        const effects = program.external(id).rules.effects;
        const foreign = effects.foreign;
        if (foreign !== null) {
            if (!supplied.verified(id)) return concat("Unverified archive for ", foreign.symbol);
            this.add(id, new ArchiveLink(foreign.symbol));
            return null;
        }
        const role = effects.runtime;
        if (role === null) throw new Error("Expected a runtime role or archive symbol");
        if (role === "process.slot") return "this target has no safe value for the whole process";
        const selected = operation(role);
        if (selected === null) return concat("No Mojo runtime operation for ", role);
        if (role === "failure.host") this.host = id;
        if (role === "task.suspend" || role === "task.background" || role === "task.spawn") {
            this.mixed = true;
            this.states.intern("@suspend.serial");
            this.states.intern("@suspend.answers");
            this.states.intern("@suspend.consumers");
            this.states.intern("@suspend.background");
            if (role === "task.suspend") this.subscription = program.external(id).signature.result;
            if (role === "task.background") this.background = program.external(id).signature.result;
            if (role === "task.spawn") {
                const result = program.external(id).signature.result;
                this.workers.append(result);
                this.states.intern(concat("@worker.", decimal(result.position)));
                this.states.intern("@suspend.locations");
            }
        }
        if (role === "thread.slot") {
            const owner = program.external(id).signature.result;
            this.threadSlots.append(owner);
        }
        if (role === "loop.slot") {
            const owner = program.external(id).signature.result;
            const payload = program.types.argument(owner, 0);
            const name = concat("@slot.", decimal(payload.position));
            if (this.states.lookup(name) === null) {
                this.states.intern(name);
                this.slots.append(owner);
            }
        }
        this.add(id, selected);
        return null;
    }

    selectType(this: mut<FunctionLinks>, program: Program, supplied: SuppliedLinks, key: TypeId): string | null {
        const layout: borrow<ClassLayout | null> = program.classLayout(key);
        if (layout === null || layout.form.external === null) throw new Error("A selected native type needs its external id");
        const link = supplied.typeOf(layout.form.external);
        const role = layout.form.runtime;
        if (role !== null) {
            if (link !== null) return concat("Two links for ", role);
            if (role === "pointer.Pointer" || role === "thread.handle") return null;
            return concat("No Mojo runtime type for ", role);
        }
        if (link === null) return concat("No link for ", layout.form.external);
        this.addType(key.position, link);
        return null;
    }

    addType(this: mut<FunctionLinks>, type: uint32, link: TypeLink): void {
        appendRow(this.types, link);
        this.classes.replace(type, rowCount(this.types));
    }

    // A runtime raise already has the selected report. Only foreign errors need a translation.
    translates(id: ExternalId): boolean {
        const row = this.binding(id);
        return is<FunctionLink>(row) && row.needs.raises;
    }

    needs(id: ExternalId): Needs {
        const row = this.binding(id);
        if (is<ArchiveLink>(row)) return nothing;
        if (is<RuntimeLink>(row)) return row.needs;
        return row.needs;
    }

    at(id: ExternalId): FunctionLink {
        const row = this.binding(id);
        if (!is<FunctionLink>(row)) throw new Error("Expected a module binding");
        return row;
    }

    binding(id: ExternalId): FunctionLink | RuntimeLink | ArchiveLink {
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

    // The owner moves a single concrete entry frame in and out at resume and close.
    reserveEntry(this: mut<FunctionLinks>): void { this.states.intern("@entry.frame"); }

    reserveTask(this: mut<FunctionLinks>, body: uint32, result: TypeId): void {
        this.states.intern(concat("@coroutine.", decimal(body)));
        this.states.intern(concat("@answer.", decimal(result.position)));
    }

    // The callback table follows all states of native libraries.
    afterStates(): uint32 { return this.states.count(); }

    // Keep the runtime and failure requirements of the selected native entries.
    calls(): NativeCalls {
        let result = new NativeCalls(this.positions.count());
        for (let position: uint32 = 0; position < this.positions.count(); position += 1) {
            const row = this.positions.at(position);
            if (row === 0) continue;
            const needs = this.needs(new Id<ExternalKey>(position));
            if (needs.looped || needs.state !== null) result.looped.replace(position, 1);
            if (!needs.raises) result.nonraising.replace(position, 1);
        }
        return move(result);
    }
}

// Preserve the order of first use across class and function bindings.
export function selectLinks(program: Program, order: OutputOrder, supplied: SuppliedLinks): FunctionLinks | Refusal {
    const supply = new Supply(program, order.externals, supplied.ids);
    let result = new FunctionLinks(program, supplied);
    let next: uint32 = 0;
    for (let i: uint32 = 0; i < order.providers.count(); i += 1) {
        const use = rowAt(order.selection.demand, order.providers.at(i));
        const key = use.subject;
        if (is<Id<TypeRow>>(key)) {
            const problem = result.selectType(program, supplied, key);
            if (problem !== null) return new Refusal("MOJO_LINK", problem, siteOf(program, use.origin));
            continue;
        }
        const position = next;
        next += 1;
        const id: Id<ExternalKey> = order.externals.at(position);
        const rules = program.external(id).rules.id;
        const found = supply.at(position);
        const effects = program.external(id).rules.effects;
        if (effects.foreign !== null || effects.runtime !== null) {
            const role = effects.runtime;
            if (role !== null && (role === "failure.host" || role === "failure.detail" || role === "failure.claim") && order.selection.providers.count() === 0) {
                return new Refusal("MOJO_LINK", "A host failure needs the selected report factory", siteOf(program, use.origin));
            }
            if (found !== null) return new Refusal("MOJO_LINK", concat("Two links for ", rules), siteOf(program, use.origin));
            const problem = result.special(program, id, supplied);
            if (problem !== null) return new Refusal("MOJO_LINK", problem, siteOf(program, use.origin));
            continue;
        }
        if (found === null) return new Refusal("MOJO_LINK", concat("No link for ", rules), siteOf(program, use.origin));
        if (supply.repeated(position)) return new Refusal("MOJO_LINK", concat("Two links for ", rules), siteOf(program, use.origin));
        if (program.types.kind(program.external(id).signature.result).same(kindAsyncSequence)) {
            return new Refusal("MOJO_LINK", "A native AsyncSequence result needs a pending item and a close protocol", siteOf(program, use.origin));
        }
        if (!supplied.compatible(found, program.external(id))) {
            return new Refusal("MOJO_LINK", "The checked input grant and the native signature disagree", siteOf(program, use.origin));
        }
        result.add(id, rowAt(supplied.rows, found));
        if (!result.parameters(program, id, supplied, found)) {
            return new Refusal("MOJO_LINK", "Missing explicit native parameter", siteOf(program, use.origin));
        }
        const inputs = program.external(id).signature.inputs;
        for (let i: uint32 = 0; i < rowCount(supplied.bounds); i += 1) {
            const bound = rowAt(supplied.bounds, i);
            if (bound.row !== found) continue;
            if (bound.input >= inputs.count) return new Refusal("MOJO_LINK", "Missing callback input", siteOf(program, use.origin));
            const input = program.input(program.at(inputs, bound.input));
            if (!program.types.kind(input.type).same(kindCallable)) return new Refusal("MOJO_LINK", "Expected a function input", siteOf(program, use.origin));
            if (program.external(id).rules.effects.device !== null) {
                if (result.deviceBound(id, bound.input, bound.trait)) continue;
                return new Refusal("MOJO_LINK", "Duplicate device callback input", siteOf(program, use.origin));
            }
            const name = concat("Edge_", decimal(rowCount(result.edges) + 1));
            const edge = new Edge(input.type.position, bound.trait, input.content.owned(), name);
            if (!result.bind(id, bound.input, edge)) {
                return new Refusal("MOJO_LINK", "Duplicate native callback input", siteOf(program, use.origin));
            }
        }
        if (result.missingDeviceCallback(program, id)) {
            return new Refusal("MOJO_LINK", "Missing device callback trait", siteOf(program, use.origin));
        }
    }
    return move(result);
}
