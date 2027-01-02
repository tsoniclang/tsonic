// What the structs of a program give up because .NET refuses two or more structs that reach each other through fields and
// type arguments, also where nothing stores a value of an argument:
//
//     class Key<Row> { index: uint32; }   class Edge { next: Key<Row>; }   class Row { edge: Edge; }
//
// A parameter that no field stores is not written in C# if an argument for it is part of such a group. Otherwise one
// struct of the group keeps its fields in a box.
import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import { optionalPayload } from "@program/types/type-contents";
import {
    kindArray,
    kindCallable,
    kindError,
    kindInterface,
    kindUnion,
    kindUnsafeCell,
    kindWord,
} from "@types/domains/domains";
import { ClassType, Variable, type TypeId, type TypeRow } from "@types/rows/type-rows";
import { argumentsOf, formKey, generic, openArm, openField } from "../application.js";
import { applied, clrHandle, fieldAt, fieldRun, identity, ownStruct } from "../class.js";
import { Written } from "../scopes.js";
import type { Asking } from "./asking.js";

export class Limits {
    // The declarations whose cleanup has a body for each application.
    hooks: Set<uint32>;
    // The parameters without a place in C#.
    private readonly omitted: PairIndex;
    // One for each type whose fields stand in a box.
    private readonly boxes: Uint32Vector;
    // The parameters that take no type with a parameter in it.
    asking: Asking;

    constructor(program: Program, definitions: Definitions, asking: owned<Asking>) {
        this.hooks = new Set<uint32>();
        const storage = new Storage(program, definitions);
        let omitted = new PairIndex();
        let boxes = zeros(program.types.count());
        let changed = false;
        do {
            const graph = new Graph(program, definitions, storage, omitted, boxes);
            const groups = new Groups(graph);
            changed = omit(program, definitions, storage, graph, groups, omitted);
            if (!changed) {
                changed = box(program, definitions, graph, groups, boxes);
            }
        } while (changed);
        this.omitted = move(omitted);
        this.boxes = move(boxes);
        this.asking = move(asking);
    }

    omits(declaration: uint32, position: uint32): boolean {
        return this.omitted.lookup(declaration, position) !== null;
    }

    boxed(type: TypeId): boolean {
        return this.boxes.at(type.position) !== 0;
    }
}

// From one struct to another that the loader needs for it.
class Link implements ImplicitlyCopyable {
    readonly to: uint32;
    readonly argument: boolean;
    // The parameter without storage that the target stands for.
    readonly declaration: uint32 | null;
    readonly position: uint32;

    constructor(to: uint32, argument: boolean, declaration: uint32 | null, position: uint32) {
        this.to = to;
        this.argument = argument;
        this.declaration = declaration;
        this.position = position;
    }
}

// The links of every type of the program, in the order of the types.
class Graph {
    readonly starts: Uint32Vector;
    readonly links: Link[];

    constructor(program: Program, definitions: Definitions, storage: Storage, omitted: PairIndex, boxes: Uint32Vector) {
        const count = program.types.count();
        let starts = zeros(count + 1);
        let links: Link[] = [];
        for (let i: uint32 = 0; i < count; i += 1) {
            starts.replace(i, links.len());
            const type = new Id<TypeRow>(i);
            if (
                program.types.open(type) ||
                boxes.at(i) !== 0 ||
                !structure(program, type) ||
                !node(program, type).same(type)
            ) {
                continue;
            }
            let own = new Set<uint32>();
            actuals(program, definitions, type, own);
            for (const part of parts(program, type)) {
                if (!part.borrowed && structure(program, part.type)) {
                    links.push(new Link(node(program, part.type).position, false, null, 0));
                }
                let found: Link[] = [];
                name(program, definitions, storage, omitted, part, found);
                for (const link of found) {
                    if (!own.contains(link.to)) {
                        links.push(link);
                    }
                }
            }
        }
        starts.replace(count, links.len());
        this.starts = move(starts);
        this.links = move(links);
    }

    first(type: uint32): uint32 {
        return this.starts.at(type);
    }

    end(type: uint32): uint32 {
        return this.starts.at(type + 1);
    }
}

// A value that a struct keeps: itself, or a loan of it.
class Kept implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly borrowed: boolean;

    constructor(type: TypeId, borrowed: boolean) {
        this.type = type;
        this.borrowed = borrowed;
    }
}

// The types that a struct keeps in its fields. A native struct around one element keeps that element.
function parts(program: Program, type: TypeId): Kept[] {
    let result: Kept[] = [];
    const payload = optionalPayload(program, type);
    if (payload !== null) {
        result.push(new Kept(payload, false));
        return move(result);
    }
    const kind = program.types.kind(type);
    if (kind.same(kindUnion)) {
        for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
            result.push(new Kept(program.types.member(type, i), false));
        }
    } else if (kind.same(kindArray) || kind.same(kindUnsafeCell) || kind.same(kindWord)) {
        result.push(new Kept(program.types.argument(type, 0), false));
    } else if (ownStruct(program, type)) {
        for (let i: uint32 = 0; i < fieldRun(program, type).count; i += 1) {
            const field = fieldAt(program, type, i);
            result.push(new Kept(field.type, !field.content.owned()));
        }
    }
    return move(result);
}

// Whether C# stores this type as a struct that can hold or name other structs of the program.
function structure(program: Program, type: TypeId): boolean {
    const kind = program.types.kind(type);
    if (kind.same(kindUnion)) {
        const payload = optionalPayload(program, type);
        return payload === null || structure(program, payload);
    }
    if (kind.same(kindCallable) || kind.same(kindInterface) || kind.same(kindError)) {
        return false;
    }
    return (
        !identity(program, type) && !clrHandle(program, type) && (ownStruct(program, type) || applied(program, type))
    );
}

// A union has the same struct with and without null.
function node(program: Program, type: TypeId): TypeId {
    return program.types.kind(type).same(kindUnion) && optionalPayload(program, type) === null
        ? program.types.withoutAbsence(type)
        : type;
}

// All types that the arguments of a struct name, at any depth.
function actuals(program: Program, definitions: Definitions, type: TypeId, result: mut<Set<uint32>>): void {
    for (const part of named(program, definitions, type)) {
        if (result.insert(node(program, part).position)) {
            actuals(program, definitions, part, result);
        }
    }
}

function named(program: Program, definitions: Definitions, type: TypeId): TypeId[] {
    let result: TypeId[] = [];
    if (generic(program, definitions, type)) {
        for (const use of argumentsOf(program, definitions, new Written(null, type, 0))) {
            result.push(use.actual.type);
        }
        return move(result);
    }
    const payload = optionalPayload(program, type);
    if (payload !== null) {
        result.push(payload);
    } else if (program.recordLayout(type) === null && applied(program, type)) {
        for (let i: uint32 = 0; i < program.types.argumentCount(type); i += 1) {
            result.push(program.types.argument(type, i));
        }
    }
    return move(result);
}

// The structs that the spelling of a kept type names as arguments.
function name(
    program: Program,
    definitions: Definitions,
    storage: Storage,
    omitted: PairIndex,
    part: Kept,
    result: mut<Link[]>,
): void {
    if (part.borrowed) {
        // The loan of a union names its alternatives by number.
        if (program.types.kind(part.type).same(kindUnion) && optionalPayload(program, part.type) === null) {
            return;
        }
        mention(program, definitions, storage, omitted, part.type, result);
        return;
    }
    if (!structure(program, part.type)) {
        return;
    }
    if (!generic(program, definitions, part.type)) {
        for (const actual of named(program, definitions, part.type)) {
            mention(program, definitions, storage, omitted, actual, result);
        }
        return;
    }
    for (const use of argumentsOf(program, definitions, new Written(null, part.type, 0))) {
        if (omitted.lookup(use.declaration, use.position) !== null) {
            continue;
        }
        let found: Link[] = [];
        mention(program, definitions, storage, omitted, use.actual.type, found);
        const stored = storage.stores(use.declaration, use.position);
        for (const link of found) {
            result.push(
                stored || link.declaration !== null ? link : new Link(link.to, true, use.declaration, use.position),
            );
        }
    }
}
// One named struct, and what its own spelling names.
function mention(
    program: Program,
    definitions: Definitions,
    storage: Storage,
    omitted: PairIndex,
    type: TypeId,
    result: mut<Link[]>,
): void {
    if (!structure(program, type)) {
        return;
    }
    result.push(new Link(node(program, type).position, true, null, 0));
    name(program, definitions, storage, omitted, new Kept(type, false), result);
}

// The groups of structs that reach each other, by Tarjan's walk. Zero for a type that has not been visited.
class Groups {
    private readonly of: Uint32Vector;
    private sizes: uint32[];

    constructor(graph: Graph) {
        const count = graph.starts.count() - 1;
        let of = zeros(count);
        let order = zeros(count);
        let low = zeros(count);
        let next = zeros(count);
        let sizes: uint32[] = [0];
        let open: uint32[] = [];
        let path: uint32[] = [];
        let visited: uint32 = 0;
        for (let root: uint32 = 0; root < count; root += 1) {
            if (order.at(root) !== 0 || graph.first(root) === graph.end(root)) {
                continue;
            }
            path.push(root);
            while (path.len() !== 0) {
                const type = path[path.len() - 1];
                if (order.at(type) === 0) {
                    visited += 1;
                    order.replace(type, visited);
                    low.replace(type, visited);
                    next.replace(type, graph.first(type));
                    open.push(type);
                }
                if (next.at(type) !== graph.end(type)) {
                    const to = graph.links[next.at(type)].to;
                    next.replace(type, next.at(type) + 1);
                    if (order.at(to) === 0) {
                        path.push(to);
                    } else if (of.at(to) === 0 && order.at(to) < low.at(type)) {
                        low.replace(type, order.at(to));
                    }
                    continue;
                }
                path.pop();
                if (path.len() !== 0) {
                    const caller = path[path.len() - 1];
                    if (low.at(type) < low.at(caller)) {
                        low.replace(caller, low.at(type));
                    }
                }
                if (low.at(type) === order.at(type)) {
                    const number = sizes.len();
                    let size: uint32 = 0;
                    while (of.at(type) === 0) {
                        of.replace(open[open.len() - 1], number);
                        open.pop();
                        size += 1;
                    }
                    sizes.push(size);
                }
            }
        }
        this.of = move(of);
        this.sizes = move(sizes);
    }

    count(): uint32 {
        return this.sizes.len();
    }

    at(type: uint32): uint32 {
        return this.of.at(type);
    }

    // Whether .NET refuses this link. The alternatives of a union stand in a struct of their own, so a union that names
    // itself is already two structs.
    refuses(program: Program, from: uint32, link: Link): boolean {
        const number = this.of.at(from);
        if (number === 0 || this.of.at(link.to) !== number) {
            return false;
        }
        return this.sizes[number] > 1 || program.types.kind(new Id<TypeRow>(from)).same(kindUnion);
    }
}

function omit(
    program: Program,
    definitions: Definitions,
    storage: Storage,
    graph: Graph,
    groups: Groups,
    omitted: mut<PairIndex>,
): boolean {
    const before = omitted.count();
    for (let from: uint32 = 0; from < program.types.count(); from += 1) {
        for (let i = graph.first(from); i < graph.end(from); i += 1) {
            const link = graph.links[i];
            const declaration = link.declaration;
            if (declaration !== null && groups.refuses(program, from, link)) {
                omitted.insert(declaration, link.position, 1);
            }
        }
    }
    if (omitted.count() === before) {
        return false;
    }
    storage.complete(program, definitions, omitted);
    return true;
}

// One struct of each group: with the fewest parameters, then the first. It has to name a member of the group, since a
// group without such a name contains itself inline.
function box(
    program: Program,
    definitions: Definitions,
    graph: Graph,
    groups: Groups,
    boxes: mut<Uint32Vector>,
): boolean {
    let chosen = zeros(groups.count());
    let fewest = zeros(groups.count());
    for (let from: uint32 = 0; from < program.types.count(); from += 1) {
        const type = new Id<TypeRow>(from);
        const group = groups.at(from);
        for (let i = graph.first(from); i < graph.end(from); i += 1) {
            const link = graph.links[i];
            if (!link.argument || !groups.refuses(program, from, link)) {
                continue;
            }
            const parameters = argumentsOf(program, definitions, new Written(null, type, 0)).len();
            if (chosen.at(group) === 0 || parameters < fewest.at(group)) {
                chosen.replace(group, from + 1);
                fewest.replace(group, parameters);
            }
        }
    }
    let changed = false;
    for (let group: uint32 = 0; group < groups.count(); group += 1) {
        if (chosen.at(group) !== 0) {
            place(program, definitions, new Id<TypeRow>(chosen.at(group) - 1), boxes);
            changed = true;
        }
    }
    return changed;
}

// The same for all applications of the declaration, and for a union with null.
function place(program: Program, definitions: Definitions, type: TypeId, boxes: mut<Uint32Vector>): void {
    const shared = generic(program, definitions, type);
    const key = shared ? formKey(program, definitions, type) : 0;
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const other = new Id<TypeRow>(i);
        if (program.types.open(other)) {
            continue;
        }
        const same = node(program, other).same(type);
        if (same || (shared && generic(program, definitions, other) && formKey(program, definitions, other) === key)) {
            boxes.replace(i, 1);
        }
    }
}

// The parameters whose values a struct contains, directly or in the struct of another declaration.
class Storage {
    // The first application of each declaration. Its fields have the types that the declaration writes.
    private readonly sources: TypeId[];
    private readonly classes: Set<uint32>;
    private readonly stored: PairIndex;

    constructor(program: Program, definitions: Definitions) {
        let sources: TypeId[] = [];
        let classes = new Set<uint32>();
        let seen = new Set<uint32>();
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            if (!generic(program, definitions, type) || !seen.insert(formKey(program, definitions, type))) {
                continue;
            }
            sources.push(type);
            const shape = program.types.at(type).shape;
            if (is<ClassType>(shape)) {
                classes.insert(shape.declaration.position);
            }
        }
        let stored = new PairIndex();
        let before: uint32 = 0;
        do {
            before = stored.count();
            for (const type of sources) {
                for (const part of openParts(program, definitions, type)) {
                    store(program, part, classes, stored);
                }
            }
        } while (stored.count() !== before);
        this.sources = move(sources);
        this.classes = move(classes);
        this.stored = move(stored);
    }

    stores(declaration: uint32, position: uint32): boolean {
        return this.stored.lookup(declaration, position) !== null;
    }

    // A field Id<T> of a declaration without its T has no argument to write, so Id has no parameter either.
    complete(program: Program, definitions: Definitions, omitted: mut<PairIndex>): void {
        let before: uint32 = 0;
        do {
            before = omitted.count();
            for (const type of this.sources) {
                for (const part of openParts(program, definitions, type)) {
                    this.follow(program, part, omitted);
                }
            }
        } while (omitted.count() !== before);
    }

    private follow(program: Program, type: TypeId, omitted: mut<PairIndex>): void {
        const shape = program.types.at(type).shape;
        for (const part of openChildren(program, type)) {
            this.follow(program, part, omitted);
        }
        if (!is<ClassType>(shape) || !this.classes.contains(shape.declaration.position)) {
            return;
        }
        for (let i: uint32 = 0; i < program.types.argumentCount(type); i += 1) {
            if (mentions(program, program.types.argument(type, i), omitted)) {
                if (!this.stores(shape.declaration.position, i)) {
                    omitted.insert(shape.declaration.position, i, 1);
                }
            }
        }
    }
}

function store(program: Program, type: TypeId, classes: Set<uint32>, stored: mut<PairIndex>): void {
    const shape = program.types.at(type).shape;
    if (is<Variable>(shape)) {
        stored.insert(shape.declaration.position, shape.position, 1);
        return;
    }
    const own = is<ClassType>(shape) && classes.contains(shape.declaration.position);
    const children = openChildren(program, type);
    for (let i: uint32 = 0; i < children.len(); i += 1) {
        if (!own || (is<ClassType>(shape) && stored.lookup(shape.declaration.position, i) !== null)) {
            store(program, children[i], classes, stored);
        }
    }
}

function mentions(program: Program, type: TypeId, omitted: PairIndex): boolean {
    const shape = program.types.at(type).shape;
    if (is<Variable>(shape)) {
        return omitted.lookup(shape.declaration.position, shape.position) !== null;
    }
    for (const part of openChildren(program, type)) {
        if (mentions(program, part, omitted)) {
            return true;
        }
    }
    return false;
}

// The types that a field or an alternative of the declaration has in the source.
function openParts(program: Program, definitions: Definitions, type: TypeId): TypeId[] {
    let result: TypeId[] = [];
    if (program.types.kind(type).same(kindUnion)) {
        for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
            const arm = openArm(program, definitions, type, program.types.member(type, i));
            if (arm !== null) {
                result.push(arm);
            }
        }
        return move(result);
    }
    for (let i: uint32 = 0; i < fieldRun(program, type).count; i += 1) {
        const field = openField(program, definitions, type, i);
        if (field !== null) {
            result.push(field);
        }
    }
    return move(result);
}

// The arguments or the alternatives of a type that still has parameters.
function openChildren(program: Program, type: TypeId): TypeId[] {
    let result: TypeId[] = [];
    if (!program.types.open(type)) {
        return move(result);
    }
    if (applied(program, type)) {
        for (let i: uint32 = 0; i < program.types.argumentCount(type); i += 1) {
            result.push(program.types.argument(type, i));
        }
    } else if (program.types.kind(type).same(kindUnion)) {
        for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
            result.push(program.types.member(type, i));
        }
    }
    return move(result);
}
