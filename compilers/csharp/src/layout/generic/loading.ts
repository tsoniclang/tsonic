// What the struct of a generic declaration cannot take over from its source, selected before the forms. .NET refuses two
// structs that reach each other through a type argument, also where nothing stores a value of that argument:
//
//     class Key<Row> { index: uint32; }   class Edge { next: Key<Row>; }   class Row { edge: Edge; }
//
// A parameter that no field stores is not written in C# if an argument for it closes such a cycle.
import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import { kindUnion } from "@types/domains/domains";
import { ClassType, Variable, type TypeId, type TypeRow } from "@types/rows/type-rows";
import { argumentsOf, formKey, generic, openArm, openField } from "../application.js";
import { applied, fieldAt, fieldRun, ownStruct } from "../class.js";
import { Written } from "../scopes.js";
import type { Asking } from "./asking.js";

export class Limits {
    // The declarations whose cleanup has a body for each application.
    hooks: Set<uint32>;
    // The parameters without a place in C#.
    private readonly omitted: PairIndex;
    // The parameters that take no type with a parameter in it.
    asking: Asking;

    constructor(program: Program, definitions: Definitions, asking: owned<Asking>) {
        this.hooks = new Set<uint32>();
        const storage = new Storage(program, definitions);
        let omitted = new PairIndex();
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            for (const use of argumentsOf(program, definitions, new Written(null, type, 0))) {
                if (
                    !storage.stores(use.declaration, use.position) &&
                    omitted.lookup(use.declaration, use.position) === null &&
                    reaches(program, use.actual.type, type)
                ) {
                    omitted.insert(use.declaration, use.position, 1);
                }
            }
        }
        storage.complete(program, definitions, omitted);
        this.omitted = move(omitted);
        this.asking = move(asking);
    }

    omits(declaration: uint32, position: uint32): boolean {
        return this.omitted.lookup(declaration, position) !== null;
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

// Whether the loader gets from one type to the other through fields, alternatives and type arguments.
function reaches(program: Program, from: TypeId, to: TypeId): boolean {
    let seen = new Set<uint32>();
    let todo: TypeId[] = [from];
    for (let at: uint32 = 0; at < todo.len(); at += 1) {
        const type = todo[at];
        if (type.same(to)) {
            return true;
        }
        if (!seen.insert(type.position)) {
            continue;
        }
        if (program.types.kind(type).same(kindUnion)) {
            for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
                todo.push(program.types.member(type, i));
            }
            continue;
        }
        if (ownStruct(program, type)) {
            for (let i: uint32 = 0; i < fieldRun(program, type).count; i += 1) {
                todo.push(fieldAt(program, type, i).type);
            }
        }
        if (applied(program, type)) {
            for (let i: uint32 = 0; i < program.types.argumentCount(type); i += 1) {
                todo.push(program.types.argument(type, i));
            }
        }
    }
    return false;
}
