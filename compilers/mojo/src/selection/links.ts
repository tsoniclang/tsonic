import type { IdList } from "@base/identity/list";
import { nativeCount } from "../layout/shape.js";
import { ExternalForms } from "@program/targets/external-forms";
import { Variable } from "@types/rows/type-rows";
import {
    type RuntimeRole,
    roleFailureClaim,
    roleFailureHost,
    rolePointer,
    rolePointerAddress,
    rolePointerCast,
    rolePointerCopyPrefix,
    rolePointerOffset,
    rolePointerRead,
    rolePointerWrite,
    roleTaskSuspend,
    roleTaskBackground,
    roleTargetLinux,
} from "@source/facts";
import { NativeCalls } from "../layout/raising.js";
import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { TextIndex } from "@base/text/text-index";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { ExternalId, ExternalKey } from "@core/storage/key";
import type { ClassLayout } from "@core/storage/layout";
import {
    type borrow,
    Error,
    type ImplicitlyCopyable,
    is,
    move,
    type mut,
    type owned,
    type uint32,
} from "@platform/core";
import { appendRow, createList, type List, replaceRow, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { boundFresh, boundReceiver } from "@source/external";
import { kindCallable, kindSequence } from "@types/domains/domains";
import type { External } from "@program/rows/boundary";
import type { TypeId } from "@types/rows/type-rows";
import { bindingType } from "@program/types/type-contents";
import { concat } from "../platform/format.js";

// What a value becomes for a library. The types of both sides differ only for these.
export const convertNothing: uint32 = 0;
export const convertInt: uint32 = 1;
export const convertUInt: uint32 = 2;
const convertStringSpan: uint32 = 3;
export const convertTransfer: uint32 = 4;

// The name that a caller writes is the type of Mojo, or empty.
export function conversionOf(name: string): uint32 {
    if (name === "") {
        return convertNothing;
    }
    if (name === "Int") {
        return convertInt;
    }
    if (name === "UInt") {
        return convertUInt;
    }
    if (name === "StringSpan") {
        return convertStringSpan;
    }
    if (name === "Transfer") {
        return convertTransfer;
    }
    throw new Error("Unknown conversion");
}

// The function of Mojo behind a function without a body. `module` is a path of names with points between them.
export class FunctionLink implements ImplicitlyCopyable {
    readonly module: string;
    // The struct of a method and of a constructor.
    readonly owner: string | null;
    // `__init__` is a call of the struct itself.
    readonly name: string;
    // The position of the conversion of its first input. That of the result is the last one.
    readonly conversions: uint32;
    readonly raises: boolean;

    constructor(module: string, owner: string | null, name: string, conversions: uint32, raises: boolean) {
        this.module = module;
        this.owner = owner;
        this.name = name;
        this.conversions = conversions;
        this.raises = raises;
    }
}

// A checked operation has no companion file, native parameter list or conversions.
export class RuntimeLink implements ImplicitlyCopyable {
    readonly role: RuntimeRole;
    readonly raises: boolean;

    constructor(role: RuntimeRole, raises: boolean) {
        this.role = role;
        this.raises = raises;
    }
}

// Only the command can verify the selected archive. The declaration owns the ABI.
export class ArchiveLink implements ImplicitlyCopyable {
    readonly symbol: string;

    constructor(symbol: string) {
        this.symbol = symbol;
    }
}

function operation(role: RuntimeRole): RuntimeLink | null {
    if (roleTaskSuspend.same(role) || roleTaskBackground.same(role) || roleFailureHost.same(role)) {
        return new RuntimeLink(role, true);
    }
    if (
        rolePointerCopyPrefix.same(role) ||
        roleFailureClaim.same(role) ||
        roleTargetLinux.same(role) ||
        rolePointerAddress.same(role) ||
        rolePointerCast.same(role) ||
        rolePointerRead.same(role) ||
        rolePointerWrite.same(role) ||
        rolePointerOffset.same(role)
    ) {
        return new RuntimeLink(role, false);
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
    if (bound.position > inputs.count) {
        return null;
    }
    const type =
        bound.position === inputs.count ? signature.result : program.input(program.at(inputs, bound.position)).type;
    return bindingType(program, type, bound.path);
}

// The same place in the signature as its declaration writes it.
function formalArgument(program: Program, site: External, bound: TypeBound): Variable | null {
    const pattern = site.pattern;
    const count = site.signature.inputs.count;
    const offset: uint32 = site.signature.receiver ? 1 : 0;
    if (pattern === null || (bound.position < count && bound.position < offset)) {
        return null;
    }
    const open =
        bound.position === count
            ? program.types.resultType(pattern)
            : program.types.parameterType(pattern, bound.position - offset);
    const type = bindingType(program, open, bound.path);
    const shape = type === null ? null : program.types.at(type).shape;
    return is<Variable>(shape) ? shape : null;
}

// The links that the caller gives, each with the id of its function or class.
export class SuppliedLinks {
    private archives: PairIndex;
    private signatures: List<string>;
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

    verified(id: ExternalId): boolean {
        return this.archives.lookup(id.position, 0) !== null;
    }

    trait(this: mut<SuppliedLinks>, id: string, name: string): void {
        appendRow(this.traits, new Conformance(id, name));
    }

    conforms(id: string, name: string): boolean {
        for (let i: uint32 = 0; i < rowCount(this.traits); i += 1) {
            const supplied = rowAt(this.traits, i);
            if (supplied.id === id && supplied.trait === name) {
                return true;
            }
        }
        return false;
    }

    add(this: mut<SuppliedLinks>, id: string, module: string, owner: string | null, name: string): void {
        appendRow(this.signatures, "");
        appendRow(this.ids, id);
        appendRow(this.rows, new FunctionLink(module, owner, name, this.conversions.count(), false));
    }

    callback(this: mut<SuppliedLinks>, input: uint32, trait: TypeLink): void {
        const count = rowCount(this.rows);
        if (count === 0) {
            throw new Error("A callback needs a function link");
        }
        appendRow(this.bounds, new Bound(count - 1, input, trait));
    }

    boundary(this: mut<SuppliedLinks>, form: string): void {
        const last = rowCount(this.signatures) - 1;
        replaceRow(this.signatures, last, form);
    }

    layoutQuery(position: uint32): boolean {
        return rowAt(this.signatures, position) === "layout";
    }

    compatible(position: uint32, site: External): boolean {
        const form = rowAt(this.signatures, position);
        if (form === "layout") {
            return (
                !site.signature.receiver && site.signature.inputs.count === 0 && site.application.actuals.count === 1
            );
        }
        const first: uint32 = site.signature.receiver ? 1 : 0;
        if (site.signature.inputs.count === first) {
            return form === "" || form === "notify";
        }
        const grant = site.rules.input(first).bound;
        if (grant === null) {
            return form === "";
        }
        if (grant.same(boundFresh)) {
            return form === "fresh";
        }
        if (grant.same(boundReceiver)) {
            return form === "receiver";
        }
        return false;
    }

    // The next conversion of the last function: one for each input, then one for the result.
    convert(this: mut<SuppliedLinks>, conversion: uint32): void {
        this.conversions.append(conversion);
    }

    // Whether the last function can raise a foreign error.
    needs(this: mut<SuppliedLinks>, raises: boolean): void {
        const last = rowCount(this.rows) - 1;
        const row = rowAt(this.rows, last);
        const link = new FunctionLink(row.module, row.owner, row.name, row.conversions, raises);
        replaceRow(this.rows, last, link);
    }

    type(this: mut<SuppliedLinks>, id: string, link: TypeLink): void {
        const position = this.typeIds.intern(id);
        if (position === null) {
            throw new Error("Too many classes of a library");
        }
        if (position === rowCount(this.types)) {
            appendRow(this.types, link);
        }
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
    readonly fresh: boolean;
    readonly name: string;

    constructor(type: uint32, trait: TypeLink, owned: boolean, fresh: boolean, name: string) {
        this.type = type;
        this.trait = trait;
        this.owned = owned;
        this.fresh = fresh;
        this.name = name;
    }

    matches(other: Edge): boolean {
        return (
            this.type === other.type &&
            this.owned === other.owned &&
            this.fresh === other.fresh &&
            this.trait.module === other.trait.module &&
            this.trait.name === other.trait.name
        );
    }
}

// A native parameter can take a numeric kind instead of the type itself.
export class NativeParameter implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly dtype: boolean;
    // The type parameter of the declaration that gives this argument. Null for a fixed or composed one.
    readonly formal: Variable | null;

    constructor(type: TypeId, dtype: boolean, formal: Variable | null) {
        this.type = type;
        this.dtype = dtype;
        this.formal = formal;
    }
}

// The link of each external function that the output uses.
export class FunctionLinks {
    private rows: List<FunctionLink | RuntimeLink | ArchiveLink>;
    // By external function: the position of its row plus one.
    private positions: Uint32Vector;
    private conversions: Uint32Vector;
    // By class of the program: the position of its struct plus one.
    private classes: Uint32Vector;
    private types: List<TypeLink>;
    edges: List<Edge>;
    private wrapped: PairIndex;
    private devices: PairIndex;
    private written: PairIndex;
    private arguments: List<NativeParameter>;

    constructor(program: Program, supplied: SuppliedLinks) {
        this.rows = createList<FunctionLink | RuntimeLink | ArchiveLink>();
        this.positions = zeros(program.externals());
        this.conversions = new Uint32Vector(0xffff_ffff);
        for (let position: uint32 = 0; position < supplied.conversions.count(); position += 1) {
            this.conversions.append(supplied.conversions.at(position));
        }
        this.classes = zeros(program.types.count());
        this.types = createList<TypeLink>();
        this.edges = createList<Edge>();
        this.wrapped = new PairIndex();
        this.devices = new PairIndex();
        this.written = new PairIndex();
        this.arguments = createList<NativeParameter>();
    }

    add(this: mut<FunctionLinks>, id: ExternalId, link: FunctionLink | RuntimeLink | ArchiveLink): void {
        appendRow(this.rows, link);
        this.positions.replace(id.position, rowCount(this.rows));
    }

    bind(this: mut<FunctionLinks>, id: ExternalId, input: uint32, edge: Edge): boolean {
        let position = rowCount(this.edges);
        for (let i: uint32 = 0; i < position; i += 1) {
            if (rowAt(this.edges, i).matches(edge)) {
                position = i;
                break;
            }
        }
        if (position === rowCount(this.edges)) {
            appendRow(this.edges, edge);
        }
        return this.wrapped.insert(id.position, input, position) === null;
    }

    parameters(
        this: mut<FunctionLinks>,
        program: Program,
        id: ExternalId,
        supplied: SuppliedLinks,
        position: uint32,
    ): boolean {
        // A layout query names its type only in the explicit application.
        if (supplied.layoutQuery(position)) {
            if (supplied.explicit.lookup(id.position, 0) !== null) {
                return false;
            }
            const type = program.at(program.external(id).application.actuals, 0);
            this.written.insert(id.position, 0, rowCount(this.arguments));
            appendRow(this.arguments, new NativeParameter(type, false, null));
            return true;
        }
        for (let i: uint32 = 0; ; i += 1) {
            const at = supplied.explicit.lookup(id.position, i);
            if (at === null) {
                return true;
            }
            const bound: borrow<TypeBound> = rowAt(supplied.required, at);
            const type = argument(program, program.external(id), bound);
            if (type === null) {
                return false;
            }
            this.written.insert(id.position, i, rowCount(this.arguments));
            appendRow(
                this.arguments,
                new NativeParameter(
                    type,
                    bound.trait === "DType",
                    formalArgument(program, program.external(id), bound),
                ),
            );
        }
    }

    parameter(id: ExternalId, position: uint32): NativeParameter | null {
        const type = this.written.lookup(id.position, position);
        return type === null ? null : rowAt(this.arguments, type);
    }

    // Whether one written call serves both applications of an operation. Each argument that differs has a name there.
    private alike(program: Program, id: ExternalId, first: ExternalId): boolean {
        const a = this.binding(id);
        const b = this.binding(first);
        if (!is<FunctionLink>(a) || !is<FunctionLink>(b)) {
            return false;
        }
        const owner = a.owner;
        const other = b.owner;
        const inside = owner === null ? other === null : other !== null && owner === other;
        if (!inside || a.module !== b.module || a.name !== b.name || a.conversions !== b.conversions) {
            return false;
        }
        const left = program.external(id).signature;
        const right = program.external(first).signature;
        const count = left.inputs.count;
        if (count !== right.inputs.count) {
            return false;
        }
        for (let i: uint32 = 0; i < count; i += 1) {
            if (this.bridged(id, i) || this.bridged(first, i)) {
                return false;
            }
        }
        // The cast of a converted result names its closed type.
        const closed =
            this.conversion(a, count) !== convertNothing || program.types.kind(left.result).same(kindSequence);
        if (closed && !left.result.same(right.result)) {
            return false;
        }
        for (let i: uint32 = 0; ; i += 1) {
            const x = this.parameter(id, i);
            const y = this.parameter(first, i);
            if (x === null || y === null) {
                return x === null && y === null;
            }
            const named = x.formal !== null && !x.dtype && nativeCount(program, x.type) === null;
            if (!x.type.same(y.type) && (!named || y.dtype || nativeCount(program, y.type) !== null)) {
                return false;
            }
        }
    }

    private bridged(id: ExternalId, input: uint32): boolean {
        return this.wrapped.lookup(id.position, input) !== null || this.devices.lookup(id.position, input) !== null;
    }

    // The operations that one body can call for every application of its class.
    uniform(program: Program, externals: IdList<ExternalKey>): ExternalForms {
        let proposed = new PairIndex();
        let first = new PairIndex();
        for (let i: uint32 = 0; i < externals.count(); i += 1) {
            const id = externals.at(i);
            const member = program.external(id);
            const prior = first.insert(member.origin.node.position, member.overload, id.position) ?? id.position;
            const representative = new Id<ExternalKey>(prior);
            if (this.alike(program, id, representative)) {
                proposed.insert(id.position, 0, prior);
            }
        }
        return new ExternalForms(program, proposed);
    }

    deviceBound(this: mut<FunctionLinks>, id: ExternalId, input: uint32, trait: TypeLink): boolean {
        if (this.devices.insert(id.position, input, rowCount(this.types)) !== null) {
            return false;
        }
        appendRow(this.types, trait);
        return true;
    }

    missingDeviceCallback(program: Program, id: ExternalId): boolean {
        const external = program.external(id);
        if (external.rules.effects.device === null) {
            return false;
        }
        const inputs = external.signature.inputs;
        for (let i: uint32 = 0; i < inputs.count; i += 1) {
            if (!program.types.kind(program.input(program.at(inputs, i)).type).same(kindCallable)) {
                continue;
            }
            if (this.devices.lookup(id.position, i) === null) {
                return true;
            }
        }
        return false;
    }

    deviceTrait(id: ExternalId, input: uint32): TypeLink {
        const position = this.devices.lookup(id.position, input);
        if (position === null) {
            throw new Error("A native device callback without a linked trait");
        }
        return rowAt(this.types, position);
    }

    edge(position: uint32): borrow<Edge, this> {
        return rowAt(this.edges, position);
    }

    wrapper(id: ExternalId, input: uint32): string | null {
        const position = this.wrapped.lookup(id.position, input);
        return position === null ? null : rowAt(this.edges, position).name;
    }

    special(this: mut<FunctionLinks>, program: Program, id: ExternalId, supplied: SuppliedLinks): string | null {
        const effects = program.external(id).rules.effects;
        const foreign = effects.foreign;
        if (foreign !== null) {
            if (!supplied.verified(id)) {
                return concat("Unverified archive for ", foreign.symbol);
            }
            this.add(id, new ArchiveLink(foreign.symbol));
            return null;
        }
        const role = effects.runtime;
        if (role === null) {
            throw new Error("Expected a runtime role or archive symbol");
        }
        const selected = operation(role);
        if (selected === null) {
            return concat("No Mojo runtime operation for ", role.key);
        }
        this.add(id, selected);
        return null;
    }

    selectType(this: mut<FunctionLinks>, program: Program, supplied: SuppliedLinks, key: TypeId): string | null {
        const layout: borrow<ClassLayout | null> = program.classLayout(key);
        if (layout === null || layout.form.external === null) {
            throw new Error("A selected native type needs its external id");
        }
        const link = supplied.typeOf(layout.form.external);
        const role = layout.form.runtime;
        if (role !== null) {
            if (link !== null) {
                return concat("Two links for ", role.key);
            }
            if (rolePointer.same(role)) {
                return null;
            }
            return concat("No Mojo runtime type for ", role.key);
        }
        if (link === null) {
            return concat("No link for ", layout.form.external);
        }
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
        return is<FunctionLink>(row) && row.raises;
    }

    raises(id: ExternalId): boolean {
        const row = this.binding(id);
        if (is<ArchiveLink>(row)) {
            return false;
        }
        if (is<RuntimeLink>(row)) {
            return row.raises;
        }
        return row.raises;
    }

    at(id: ExternalId): FunctionLink {
        const row = this.binding(id);
        if (!is<FunctionLink>(row)) {
            throw new Error("Expected a module binding");
        }
        return row;
    }

    binding(id: ExternalId): FunctionLink | RuntimeLink | ArchiveLink {
        const position = this.positions.at(id.position);
        if (position === 0) {
            throw new Error("An external function that was not found before");
        }
        return rowAt(this.rows, position - 1);
    }

    // What the input at this position becomes. The one after the last input is the result.
    conversion(link: FunctionLink, position: uint32): uint32 {
        const at = link.conversions + position;
        return at < this.conversions.count() ? this.conversions.at(at) : convertNothing;
    }

    type(type: uint32): TypeLink {
        const position = this.classes.at(type);
        if (position === 0) {
            throw new Error("A class of a library that was not found before");
        }
        return rowAt(this.types, position - 1);
    }

    // Keep the runtime and failure requirements of the selected native entries.
    calls(): NativeCalls {
        let result = new NativeCalls(this.positions.count());
        for (let position: uint32 = 0; position < this.positions.count(); position += 1) {
            const row = this.positions.at(position);
            if (row === 0) {
                continue;
            }
            if (!this.raises(new Id<ExternalKey>(position))) {
                result.nonraising.replace(position, 1);
            }
        }
        return move(result);
    }
}
