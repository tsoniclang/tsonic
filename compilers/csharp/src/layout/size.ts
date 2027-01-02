import { PairIndex } from "@base/identity/pair-index";
import type { SelectedBody } from "@program/targets/control/bodies";
import { Generics } from "./generic/classes.js";
import { Operations } from "./generic/operation.js";
import { Routines } from "./generic/routines.js";
import { Definitions } from "@program/targets/definitions";
import type { Facts } from "@program/targets/selection/facts";
import { Addressed } from "./address.js";
import { rowAt, rowCount } from "@platform/list";
import { BindingRef } from "@core/bodies/structure";
import { Host } from "@program/targets/control/bodies";
import type { Selection } from "@program/targets/publication/select";
import type { ImplicitlyCopyable } from "@platform/core";
import { Id } from "@base/identity/id";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import type { TypeRow } from "@types/rows/type-rows";
import type { Type } from "../tree/type.js";
import { type Declarations, title, valueName } from "./platform.js";
import type { Field } from "@core/storage/layout";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { kindUnion, kindArray } from "@types/domains/domains";
import { identity, fieldAt, ownStruct, platformOwner } from "./class.js";

// All product fields and union data arms coexist. A managed link cuts
// the inline size walk, including the edge back into a recursive type.
const inlinePlaces: uint32 = 256;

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
        if (current.next === current.count || current.places > inlinePlaces) {
            if (current.places > inlinePlaces) {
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

// CLR type loading follows a closed generic value field into its
// arguments even if that field stores the elements in an array.
// Keep the ownership cycle decision in the shared contents table.
function recursiveContainer(program: Program, selected: Selection, type: TypeId): boolean {
    const group = selected.facts.contents.group(type);
    if (group === null || identity(program, type)) {
        return false;
    }
    for (let e = selected.facts.contents.first(type); e !== 0; e = selected.facts.contents.next(e)) {
        const field = selected.facts.contents.edge(e);
        if (!field.owned) {
            continue;
        }
        const next = selected.facts.contents.group(field.type);
        if (next === null || next !== group) {
            continue;
        }
        if (!ownStruct(program, field.type) && !program.types.kind(field.type).same(kindUnion)) {
            return true;
        }
    }
    return false;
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

function openLists(program: Program, selected: Selection, routines: Routines): Set<uint32> {
    let result = new Set<uint32>();
    for (let i: uint32 = 0; i < program.instances(); i += 1) {
        if (!selected.facts.index.body(i) || !routines.open(i)) {
            continue;
        }
        const body = selected.body(i, new Host());
        for (let j: uint32 = 0; j < rowCount(body.bindings); j += 1) {
            const row = rowAt(body.bindings, j);
            const needs = row.storage.list;
            if (needs !== null && row.declared !== null && program.types.open(row.declared)) {
                result.insert(needs.group);
            }
        }
    }
    return move(result);
}

export class ShapeTable {
    loanCells: Set<uint32>;
    endNames: Map<uint32, string>;
    // By generic declaration: the name of its one policy, if it has one.
    formNames: Map<uint32, string>;
    generics: Generics;
    // The parameters that stand for a value with an atomic word or an interior cell in one of the applications, by
    // declaration and position. Such a value is read through `ref`.
    interiors: PairIndex;
    readonly routines: origins<Routines, program | selected>;
    readonly definitions: origins<Definitions, program | selected>;
    // The storage groups of lists that a body for several applications keeps: it knows the type of an element only as T.
    readonly openLists: Set<uint32>;
    styleNames: boolean;
    readonly addressed: Addressed;
    readonly placement: Uint32Vector;
    readonly sizes: Uint32Vector;
    readonly platformEnd: Uint32Vector;
    // One for a type whose end has something to do, either in the program or on the platform.
    readonly released: Uint32Vector;
    indices: Uint32Vector;
    aggregates: Type[];
    payloads: Map<uint32, string>;

    constructor(program: Program, selected: Selection, style: boolean) {
        this.loanCells = new Set<uint32>();
        this.endNames = new Map<uint32, string>();
        this.formNames = new Map<uint32, string>();
        let platform = zeros(program.types.count());
        let flags = zeros(program.types.count());
        const operations = new Operations(program);
        this.definitions = new Definitions(program, selected, operations.forms(program));
        this.addressed = new Addressed(program, selected);
        this.styleNames = style;
        this.routines = new Routines(program, selected, this.definitions, move(operations));
        this.openLists = openLists(program, selected, this.routines);
        const generics = new Generics(program, selected, this.definitions, this.routines, style);
        lastingRows(program, selected, flags);
        let pending: Measure[] = [];
        let sizes = zeros(program.types.count());
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            if (program.types.open(type)) {
                continue;
            }
            const kind = program.types.kind(type);
            if (platformOwner(program, type)) {
                platform.replace(i, 1);
            }
            if ((ownStruct(program, type) || kind.same(kindUnion)) && recursiveContainer(program, selected, type)) {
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
        this.generics = move(generics);
        this.interiors = new PairIndex();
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

    // The body that is written for a function: the shared one, or the one of this application.
    body(number: uint32): borrow<SelectedBody, this> {
        return this.table.routines.body(this.selected, number);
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
    return count <= inlinePlaces / width;
}

function storageOwner(program: Program, table: ShapeTable, type: TypeId): uint32 {
    const form = table.generics.number(type);
    return form === null ? type.position : program.types.count() + form;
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
        const id = storageOwner(program, table, owner);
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
        const methods = names.get(storageOwner(program, table, type));
        const stem = value.keyword;
        const name =
            selected.facts.names.home(type) === null
                ? stem
                : title(selected.facts.names.plainType(type), table.styleNames);
        const suffix = storageSuffix(name, methods, value.union || value.copyMethod());
        table.aggregates[index - 1].storageSuffix = suffix;
    }
}
