import { optionalPayload } from "@program/types/type-contents";
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { BindingRef } from "@core/bodies/structure";
import type { Field } from "@core/storage/layout";
import type { ImplicitlyCopyable } from "@platform/core";
import { type List, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Host, type SelectedBody } from "@program/targets/control/bodies";
import type { Definitions } from "@program/targets/definitions";
import type { Supplied } from "@program/targets/needs/answers";
import type { Requirements } from "@program/targets/needs/carry";
import { type Fact, Native, type Need, Shape } from "@program/targets/needs/need";
import type { Selection } from "@program/targets/publication/select";
import type { Written } from "@program/targets/publication/written";
import type { Facts } from "@program/targets/selection/facts";
import { kindArray, kindUnion } from "@types/domains/domains";
import { ClassType, type TypeId, type TypeRow } from "@types/rows/type-rows";
import type { Type } from "../tree/type.js";
import { Addressed } from "./address.js";
import { fieldAt, identity, ownStruct, platformOwner } from "./class.js";
import { Generics } from "./generic/classes.js";
import { Limits } from "./generic/loading.js";
import { type Parts, partsOf } from "./generic/parts.js";
import { Routines } from "./generic/routines.js";
import type { GenericSources } from "./generic/sources.js";
import { type Declarations, title, valueName } from "./platform.js";

// All product fields and union data arms coexist. A managed link cuts
// the inline size walk, including the edge back into a recursive type.
const inlinePlaces: uint32 = 256;
// A list of up to 256 elements lies in its owner, whatever its elements are, since T[4] has one form for every T. A value
// of more than 64 KB goes to the heap.
const listPlaces: uint32 = 8192;

class Measure implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly union: boolean;
    readonly extent: uint32 | null;
    readonly count: uint32;
    next: uint32;
    places: uint32;

    constructor(program: Program, type: TypeId) {
        this.type = type;
        this.union = program.types.kind(type).same(kindUnion);
        this.extent = program.types.kind(type).same(kindArray) ? program.types.size(program.types.extent(type)) : null;
        const fields = program.fieldsOf(type);
        this.count =
            this.extent !== null
                ? 1
                : this.union
                  ? program.types.memberCount(type)
                  : fields === null
                    ? 0
                    : fields.count;
        this.next = 0;
        this.places = this.extent ?? (this.union ? this.count + 1 : this.count);
    }

    large(): boolean {
        const extent = this.extent;
        return extent === null ? this.places > inlinePlaces : extent > inlinePlaces || this.places > listPlaces;
    }

    child(program: Program): TypeId | null {
        if (this.extent !== null) {
            return program.types.argument(this.type, 0);
        }
        if (this.union) {
            return program.types.member(this.type, this.next);
        }
        const field: Field = fieldAt(program, this.type, this.next);
        return field.content.owned() ? field.type : null;
    }
}

// A missing count has not been visited. One marks an unfinished shape.
// Completed counts start at two to distinguish an empty product.
function measure(
    program: Program,
    root: TypeId,
    flags: mut<Uint32Vector>,
    sizes: mut<Uint32Vector>,
    stack: mut<Measure[]>,
): void {
    if (sizes.at(root.position) !== 0) {
        return;
    }
    sizes.replace(root.position, 1);
    stack.push(new Measure(program, root));
    while (stack.len() !== 0) {
        const top = stack.len() - 1;
        const current = stack[top];
        const index = current.type.position;
        if (current.next === current.count || current.large()) {
            if (current.large()) {
                flags.replace(index, 2);
            }
            const size: uint32 = flags.at(index) !== 0 ? 0 : current.places;
            sizes.replace(index, size + 2);
            stack.pop();
            continue;
        }
        const child = current.child(program);
        if (child !== null && !identity(program, child)) {
            const saved = sizes.at(child.position);
            if (saved === 0) {
                sizes.replace(child.position, 1);
                stack.push(new Measure(program, child));
                continue;
            }
            if (saved === 1) {
                // A recursive product needs a managed edge. Prefer the row
                // on that cycle, otherwise separate the current product.
                let cut = index;
                for (let i = stack.len(); i > 0; i -= 1) {
                    if (stack[i - 1].extent !== null) {
                        cut = stack[i - 1].type.position;
                        break;
                    }
                    if (stack[i - 1].type.same(child)) {
                        break;
                    }
                }
                flags.replace(cut, 1);
            } else if (saved > 3) {
                stack[top].places += (current.extent ?? 1) * (saved - 3);
            }
        }
        stack[top].next += 1;
    }
}

// A saved slice needs a backing array from the creation of its origin.
// The shared loan edges already connect views, fields and direct calls.
function lastingRows(program: Program, selected: Selection, flags: mut<Uint32Vector>): void {
    const facts: borrow<Facts> = selected.facts;
    const count = facts.bodies.count + facts.kernels.additionalHosts();
    for (let i: uint32 = 0; i < count; i += 1) {
        if (i < facts.bodies.count && !facts.index.body(i)) {
            continue;
        }
        const body = selected.body(i, new Host());
        for (let j: uint32 = 0; j < rowCount(body.bindings); j += 1) {
            const binding = body.binding(new BindingRef(body.owner, j));
            if (binding.storage.requiresBacking && program.types.kind(binding.type).same(kindArray)) {
                flags.replace(binding.type.position, 1);
            }
        }
    }
}

// A union and the same union with null are one struct, so they have one placement.
// Only one of them can be in a cycle.
function joinNullable(
    program: Program,
    addressed: Addressed,
    flags: mut<Uint32Vector>,
    sizes: mut<Uint32Vector>,
): void {
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        const plain = program.types.withoutAbsence(type);
        if (plain.same(type)) {
            continue;
        }
        const first = flags.at(i);
        const second = flags.at(plain.position);
        const inline = addressed.inline.contains(i) || addressed.inline.contains(plain.position);
        const placed: uint32 = first === 1 || second === 1 ? 1 : inline || first + second === 0 ? 0 : 2;
        const size = placed !== 0 ? 2 : sizes.at(i) > sizes.at(plain.position) ? sizes.at(i) : sizes.at(plain.position);
        flags.replace(i, placed);
        flags.replace(plain.position, placed);
        sizes.replace(i, size);
        sizes.replace(plain.position, size);
    }
}

// A large payload or a cycle puts the fields of a struct behind a managed box. One declaration has one placement.
function joinForms(program: Program, generics: Generics, flags: mut<Uint32Vector>, sizes: mut<Uint32Vector>): void {
    let placed = zeros(generics.count());
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const form = generics.number(new Id<TypeRow>(i));
        if (form !== null && flags.at(i) !== 0 && placed.at(form) !== 1) {
            placed.replace(form, flags.at(i));
        }
    }
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const form = generics.number(new Id<TypeRow>(i));
        if (form !== null && placed.at(form) !== 0) {
            flags.replace(i, placed.at(form));
            sizes.replace(i, 2);
        }
    }
}

// The groups of every application, since a list is made in one body and kept in another.
function openLists(sources: GenericSources, selected: Selection, routines: Routines): Set<uint32> {
    const program: borrow<Program> = sources.program;
    const written: borrow<Written> = sources.requirements.declared().written;
    let result = new Set<uint32>();
    for (let i: uint32 = 0; i < routines.count(); i += 1) {
        if (!selected.facts.index.body(i)) {
            continue;
        }
        const body = routines.body(i);
        const closed = selected.body(i, new Host());
        for (let j: uint32 = 0; j < rowCount(body.bindings); j += 1) {
            const row = rowAt(body.bindings, j);
            if (row.storage.list === null || !program.types.open(row.type)) {
                continue;
            }
            const local = written.binding(routines.identity(i), new BindingRef(body.owner, j));
            const list = local === null ? null : closed.binding(local).storage.list;
            if (list !== null) {
                result.insert(list.group);
            }
        }
    }
    return move(result);
}

// One closed type of each class. It says what the declaration says for all of them, such as the native type behind it.
function closedSamples(program: Program): Map<uint32, uint32> {
    let result = new Map<uint32, uint32>();
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        const shape = program.types.at(type).shape;
        if (is<ClassType>(shape) && !program.types.open(type) && !result.containsKey(shape.declaration.position)) {
            result.set(shape.declaration.position, i);
        }
    }
    return move(result);
}

export class ShapeTable {
    loanCells: Set<uint32>;
    generics: origins<Generics, sources>;
    // The parameters that stand for a value with an atomic word or an interior cell in one of the applications. Such a
    // value is read through `ref`.
    interiors: Set<uint32>;
    // The members of bounds that such a value answers. Every answer and every caller has `ref` for the receiver.
    interiorMembers: Set<uint32>;
    readonly routines: origins<Routines, sources | selected>;
    readonly definitions: borrow<Definitions, sources>;
    readonly limits: Limits;
    readonly samples: Map<uint32, uint32>;
    // The storage groups of lists that a body for several applications keeps: it knows the type of an element only as T.
    readonly openLists: Set<uint32>;
    styleNames: boolean;
    readonly addressed: Addressed;
    readonly placement: Uint32Vector;
    // The lengths n of which T[n] is a list on the heap for every T.
    readonly heapLengths: Set<uint32>;
    // The lists on the heap whose type has the length.
    readonly storages: Set<uint32>;
    readonly variants: Variants;
    readonly parts: Parts;
    readonly sizes: Uint32Vector;
    readonly platformEnd: Uint32Vector;
    // One for a type whose end has something to do, either in the program or on the platform.
    readonly released: Uint32Vector;
    indices: Uint32Vector;
    aggregates: Type[];
    payloads: Map<uint32, string>;

    constructor(sources: GenericSources, selected: Selection, style: boolean) {
        const program: borrow<Program> = sources.program;
        this.loanCells = new Set<uint32>();
        let platform = zeros(program.types.count());
        let flags = zeros(program.types.count());
        const limits = new Limits(program, sources.definitions);
        this.definitions = sources.definitions;
        this.samples = closedSamples(program);
        this.addressed = new Addressed(program, selected);
        this.styleNames = style;
        this.routines = new Routines(sources, selected);
        this.openLists = openLists(sources, selected, this.routines);
        const generics = new Generics(sources, limits, style);
        lastingRows(program, selected, flags);
        let pending: Measure[] = [];
        let sizes = zeros(program.types.count());
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            if (program.types.open(type)) {
                continue;
            }
            if (platformOwner(program, type)) {
                platform.replace(i, 1);
            }
            if (limits.boxed(type)) {
                flags.replace(i, 1);
            }
        }
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            if (program.types.open(type)) {
                continue;
            }
            const kind = program.types.kind(type);
            if (ownStruct(program, type) || kind.same(kindUnion) || kind.same(kindArray)) {
                measure(program, type, flags, sizes, pending);
            }
        }
        // An indirection would break the physical stride. The elements of an addressed array stay in its
        // bytes, whatever the locals of that type ask for.
        for (const id of this.addressed.inline) {
            if (flags.at(id) === 2 || program.types.kind(new Id<TypeRow>(id)).same(kindArray)) {
                flags.replace(id, 0);
            }
        }
        joinNullable(program, this.addressed, flags, sizes);
        joinForms(program, generics, flags, sizes);
        this.heapLengths = joinLengths(program, flags, sizes);
        this.storages = storages(program, sources.requirements, flags);
        this.variants = variants(program, sources.requirements);
        this.parts = partsOf(sources, selected);
        this.limits = move(limits);
        this.generics = move(generics);
        this.interiors = new Set<uint32>();
        this.interiorMembers = new Set<uint32>();
        selected.facts.contents.owned().spread(platform);
        let released = zeros(program.types.count());
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            if (platform.at(i) !== 0 || selected.facts.ends.visible(new Id<TypeRow>(i))) {
                released.replace(i, 1);
            }
        }
        this.released = move(released);
        this.platformEnd = move(platform);
        this.placement = move(flags);
        this.sizes = move(sizes);
        this.indices = zeros(0);
        this.aggregates = [];
        this.payloads = new Map<uint32, string>();
    }
}

export class Shapes {
    readonly program: borrow<Program, program>;
    readonly table: borrow<ShapeTable, table>;
    readonly selected: borrow<Selection, selected>;
    readonly declarations: borrow<Declarations, declarations>;
    readonly owners: borrow<Map<uint32, string>, owners>;
    constructor(
        program: Program,
        table: ShapeTable,
        selected: Selection,
        owners: Map<uint32, string>,
        declarations: Declarations,
    ) {
        this.declarations = declarations;
        this.owners = owners;
        this.selected = selected;
        this.program = program;
        this.table = table;
    }

    // The one body that is written for a function, with the parameters of the declaration in it.
    body(number: uint32): borrow<SelectedBody, this> {
        return this.table.routines.body(number);
    }

    // A closed type of the same declaration, for what does not depend on the arguments.
    sample(type: TypeId): TypeId {
        if (!this.program.types.open(type)) {
            return type;
        }
        const shape = this.program.types.at(type).shape;
        const closed = is<ClassType>(shape) ? this.table.samples.get(shape.declaration.position) : null;
        return closed === null ? type : new Id<TypeRow>(closed);
    }
}

export function separate(shapes: Shapes, root: TypeId): boolean {
    return shapes.table.placement.at(root.position) !== 0 && !identity(shapes.program, root);
}

export function largePayload(shapes: Shapes, root: TypeId): boolean {
    return shapes.table.placement.at(root.position) === 2;
}

export function fits(shapes: Shapes, element: TypeId, count: uint32): boolean {
    const size = shapes.table.sizes.at(element.position);
    const width: uint32 = size <= 3 || identity(shapes.program, element) ? 1 : size - 2;
    return count <= inlinePlaces && count <= listPlaces / width;
}

// A generic body writes T[4] once, so the lists of four elements have one placement where a declaration names it.
function joinLengths(program: Program, flags: mut<Uint32Vector>, sizes: mut<Uint32Vector>): Set<uint32> {
    let open = new Set<uint32>();
    let heap = new Set<uint32>();
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const length = lengthOf(program, new Id<TypeRow>(i));
        if (length !== null && program.types.open(new Id<TypeRow>(i))) {
            open.insert(length);
        }
    }
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const length = lengthOf(program, new Id<TypeRow>(i));
        if (length !== null && open.contains(length) && (flags.at(i) !== 0 || length > inlinePlaces)) {
            heap.insert(length);
        }
    }
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const length = lengthOf(program, new Id<TypeRow>(i));
        if (length !== null && heap.contains(length) && flags.at(i) === 0) {
            flags.replace(i, 1);
            sizes.replace(i, 2);
        }
    }
    return move(heap);
}

function lengthOf(program: Program, type: TypeId): uint32 | null {
    return program.types.kind(type).same(kindArray) ? program.types.size(program.types.extent(type)) : null;
}

// The closed lists on the heap that a generic class takes as its storage: TRows = LongList<int, Length1000>.
function storages(program: Program, requirements: Requirements, flags: Uint32Vector): Set<uint32> {
    let result = new Set<uint32>();
    const supplied: borrow<List<Supplied>> = requirements.supplied();
    for (let i: uint32 = 0; i < rowCount(supplied); i += 1) {
        const row: borrow<Supplied> = rowAt(supplied, i);
        const fact: borrow<Fact> = requirements.need(row.need).fact;
        if (is<Shape>(fact) && lengthOf(program, row.term) !== null && flags.at(row.term.position) !== 0) {
            result.insert(row.term.position);
        }
    }
    return move(result);
}

// The unions that take the place of a type parameter which a declaration writes as a union.
export class Variants {
    unions: Set<uint32>;
    // Some application makes all alternatives of such a union one type: Only<Bad>.
    singles: boolean;

    constructor() {
        this.unions = new Set<uint32>();
        this.singles = false;
    }
}

function variants(program: Program, requirements: Requirements): Variants {
    let result = new Variants();
    const supplied: borrow<List<Supplied>> = requirements.supplied();
    for (let i: uint32 = 0; i < rowCount(supplied); i += 1) {
        const row: borrow<Supplied> = rowAt(supplied, i);
        const need: borrow<Need> = requirements.need(row.need);
        if (
            !is<Shape>(need.fact) ||
            !program.types.kind(need.subject).same(kindUnion) ||
            is<Native>(requirements.answer(row.need))
        ) {
            continue;
        }
        const term = optionalPayload(program, row.term) ?? row.term;
        if (program.types.kind(term).same(kindUnion)) {
            // One struct serves the union with null and without it.
            result.unions.insert(program.types.withoutAbsence(term).position);
        } else {
            result.singles = true;
        }
    }
    return move(result);
}

function storageSuffix(owner: string, names: Set<string> | null, copy: boolean): string {
    let suffix = "";
    for (let n: uint32 = 1; ; n += 1) {
        if (
            owner !== "Take" + suffix &&
            owner !== "End" + suffix &&
            (!copy || owner !== "Copy" + suffix) &&
            (names === null ||
                (!names.contains("Take" + suffix) &&
                    !names.contains("End" + suffix) &&
                    (!copy || !names.contains("Copy" + suffix))))
        ) {
            return suffix;
        }
        suffix = n === 1 ? "Storage" : `Storage${n}`;
    }
}

// A parameterless author method wins even when only another application
// of this record supplies the declaration printed by the writer.
export function nameStorage(program: Program, selected: Selection, table: mut<ShapeTable>): void {
    let names = new Map<uint32, Set<string>>();
    for (let i: uint32 = 0; i < program.instances(); i += 1) {
        if (!selected.facts.index.body(i)) {
            continue;
        }
        const body = selected.body(i, new Host());
        const owner = body.definition.owner;
        const source = body.definition.name;
        if (
            owner === null ||
            source === null ||
            body.signature.receiver === null ||
            rowCount(body.signature.parameters) !== 0 ||
            selected.facts.needsExecutor(i)
        ) {
            continue;
        }
        const index = table.indices.at(owner.position);
        if (index === 0 || !table.aggregates[index - 1].storage()) {
            continue;
        }
        const name = valueName(title(source, table.styleNames));
        if (!name.startsWith("Take") && !name.startsWith("End") && !name.startsWith("Copy")) {
            continue;
        }
        const id = table.generics.product(owner);
        if (!names.containsKey(id)) {
            names.set(id, new Set<string>());
        }
        names[id].insert(name);
    }
    for (let p: uint32 = 0; p < program.types.count(); p += 1) {
        const index = table.indices.at(p);
        if (index === 0) {
            continue;
        }
        const value = table.aggregates[index - 1];
        if (!value.storage()) {
            continue;
        }
        const type = new Id<TypeRow>(p);
        const methods = names.get(table.generics.product(type));
        const stem = value.keyword;
        const name =
            selected.facts.names.home(type) === null
                ? stem
                : title(selected.facts.names.plainType(type), table.styleNames);
        const suffix = storageSuffix(name, methods, value.union || value.copyMethod());
        table.aggregates[index - 1].storageSuffix = suffix;
        const form = table.generics.number(type);
        if (form !== null) {
            let flags = table.generics.at(form).flags;
            flags.storageSuffix = suffix;
            table.generics.flag(form, move(flags));
        }
    }
}
