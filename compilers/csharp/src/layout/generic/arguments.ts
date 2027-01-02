// Where the arguments of a generic class or function come from. The head of the declaration says which arguments there are,
// and shared says for each requirement who supplies it. `typing.ts` writes them:
//     find<string, StringItems, HashString>(…)      a closed call
//     find<K, KItems, KHash>(…)                     a call that hands on what its own caller gave
//     find<Box<K, KItems>, StoredItems<Box<K, KItems>>, HashBox<K, KItems, KHash>>(…)
import { origins } from "@program/applications/instantiate";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import { Built, FromCaller, FromTerm, type Supplier, Unreachable } from "@program/targets/needs/answers";
import type { Requirements } from "@program/targets/needs/carry";
import type { Subject } from "@program/targets/needs/need";
import { variables } from "@program/targets/needs/substitution";
import { kindInterface } from "@types/domains/domains";
import type { Types } from "@types/formation/formation";
import type { TypeId } from "@types/rows/type-rows";
import { argumentsOf, typeOwner } from "../application.js";
import { Arguments, Place, type Scopes, TypeOrigin, Use, Written } from "../scopes.js";
import type { Shapes } from "../size.js";
import type { Generics } from "./classes.js";

// A supplier in the scope that it names, after every application on the way has been passed.
export class Source {
    readonly supplier: borrow<Supplier, supplier>;
    readonly scope: uint32;

    constructor(supplier: Supplier, scope: uint32) {
        this.supplier = supplier;
        this.scope = scope;
    }
}

// The scope of an application of a class, a record or a union: of its arguments, its fields and its alternatives.
export function entered(shapes: Shapes, scopes: mut<Scopes>, type: Written): uint32 {
    const program: borrow<Program> = shapes.program;
    const definitions: borrow<Definitions> = shapes.table.definitions;
    const generics: borrow<Generics> = shapes.table.generics;
    const open = type.open(program);
    const written = open ? type : new Written(type.type, 0);
    const old = scopes.known(written);
    if (old !== null) {
        return old;
    }
    const form = generics.form(written.type);
    const contract = program.types.kind(written.type).same(kindInterface)
        ? program.types.nominalOwner(written.type)
        : null;
    if (form === null && contract === null) {
        throw new Error("Expected the application of a declaration");
    }
    const requirements: borrow<Requirements> = generics.asked.requirements;
    const types = contract === null ? typeArguments(shapes, written) : declaredArguments(shapes, written);
    const own = form === null ? contract : form.own;
    const place = open ? scopes.place(program, requirements.terms(), written) : new Place(null, written.type, 0);
    let use = new Use(move(types), own === null ? written.scope : place.scope);
    if (own !== null) {
        use.give(requirements.of(own), new TypeOrigin(place.own, place.subject));
    }
    return scopes.enter(contract ?? typeOwner(program, definitions, written.type), written, move(use));
}

// The policies that the types in the members of an interface need: TItems for a member with a T[].
export function giveContract(shapes: Shapes, scopes: Scopes, use: mut<Use>, contract: Written): void {
    const program: borrow<Program> = shapes.program;
    const requirements: borrow<Requirements> = shapes.table.generics.asked.requirements;
    const order = requirements.of(program.types.nominalOwner(contract.type));
    if (order.count() === 0) {
        return;
    }
    const place = contract.open(program)
        ? scopes.place(program, requirements.terms(), contract)
        : new Place(null, contract.type, use.scope);
    if (place.scope !== use.scope) {
        throw new Error("The interface of a bound in the scope of another application");
    }
    use.give(move(order), new TypeOrigin(place.own, place.subject));
}

// The parameters of the declaration and the parts of the type that stand for them.
export function typeArguments(shapes: Shapes, written: Written): Arguments {
    let result = new Arguments();
    for (const use of argumentsOf(shapes.program, shapes.table.definitions, written.type)) {
        result.add(use.formal, written.part(use.actual));
    }
    return move(result);
}

// What an interface or a class of .NET gets for its parameters: uint32 for the K of Rule<uint32>. It has no struct of the
// program, so it has no form either.
export function declaredArguments(shapes: Shapes, written: Written): Arguments {
    const types: borrow<Types> = shapes.program.types;
    const formals = shapes.table.definitions.formals(types.nominalOwner(written.type));
    let result = new Arguments();
    for (let i: uint32 = 0; i < rowCount(formals); i += 1) {
        result.add(rowAt(formals, i).type, written.part(types.argument(written.type, i)));
    }
    return move(result);
}

// Follows a requirement of an entered application to what that application supplies, up to the written definition.
export function sourceOf(
    generics: Generics,
    scopes: Scopes,
    supplier: Supplier,
    scope: uint32,
): origins<Source, generics | supplier> {
    if (scope === 0 || !is<FromCaller>(supplier)) {
        return new Source(supplier, scope);
    }
    const use: borrow<Use> = scopes.use(scope);
    return sourceOf(generics, scopes, use.supplier(generics, supplier.requirement), use.scope);
}

// The type that a supplier names: a closed one, or a term of the caller.
export function termOf(shapes: Shapes, scopes: mut<Scopes>, source: Source): Written {
    const supplier: borrow<Supplier> = source.supplier;
    if (is<FromTerm>(supplier)) {
        return new Written(supplier.term, 0);
    }
    if (is<Unreachable>(supplier)) {
        throw new Error("The type of a field is always supplied");
    }
    const subject = is<Built>(supplier)
        ? supplier.subject
        : shapes.table.generics.asked.requirements.at(supplier.requirement).subject;
    return subjectAt(shapes, scopes, subject, source.scope);
}

export function subjectAt(shapes: Shapes, scopes: mut<Scopes>, subject: Subject, scope: uint32): Written {
    if (is<TypeId>(subject)) {
        return new Written(subject, scope);
    }
    const row = shapes.table.generics.asked.requirements.terms().at(subject);
    return new Written(row.term, scopes.map(subject, row, variables(shapes.program, row.term), scope));
}

// What an application gives for a T[N], an F<T> or an atomic word of T, which C# cannot write with T. Null if the
// declaration has no parameter for it.
export function suppliedField(shapes: Shapes, scopes: mut<Scopes>, written: Written): Written | null {
    const generics: borrow<Generics> = shapes.table.generics;
    const use: borrow<Use> = scopes.use(written.scope);
    const id = use.field(generics.asked.requirements, written.type);
    return id === null
        ? null
        : termOf(shapes, scopes, sourceOf(generics, scopes, use.supplier(generics, id), use.scope));
}

// The structs of the program that no source file declares stand in this namespace.
export function services(name: string): string {
    return "CompilerServices." + name;
}
