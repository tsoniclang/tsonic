// What an open term of the caller takes to supply a requirement, by the table at the end of
// design/hld/01d-generic-answers.md. Shared adds what the selected implementation and the declaration of a class require.
import { appendRow, createList } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import { Part, Supply } from "@program/targets/needs/answers";
import {
    Call,
    Constant,
    Copy,
    End,
    type Fact,
    Lend,
    type Need,
    type NeedId,
    Operate,
    Shape,
} from "@program/targets/needs/need";
import { optionalPayload } from "@program/types/type-contents";
import { RequirementKey } from "@core/storage/key";
import { kindApplication, kindArray, kindRecord, kindUnion } from "@types/domains/domains";
import { Relation, relationEqual, relationNotEqual } from "@types/domains/operators";
import { StaticCalculation, type TypeId, Variable } from "@types/rows/type-rows";
import { shapeOf } from "../application.js";
import { openStruct } from "../class.js";

// The parameter or the whole term as the caller has it: N, TEntries.
export const formOwn: uint32 = 0;
// Nothing. The type of the term answers.
export const formRuntime: uint32 = 1;
// A struct of the program answers the member by its interface.
export const formApplied: uint32 = 2;
// The struct that computes a number: Less1<N>.
export const formNumber: uint32 = 3;
// An ordinary input, for a number in a function that calls itself with a larger term.
export const formInput: uint32 = 4;

export function suppliesOf(program: Program, source: Definitions, id: NeedId, need: Need, term: TypeId): Supply {
    const fact: borrow<Fact> = need.fact;
    if (is<Constant>(fact)) {
        return fact.identity ? whole(id) : numbers(program, id, term);
    }
    if (is<Shape>(fact)) {
        return unwritable(program, source, term) ? whole(id) : nothing(formRuntime);
    }
    if (is<Copy | End | Lend>(fact)) {
        return nothing(formRuntime);
    }
    if (is<Operate>(fact)) {
        // Ask.Same compares two values of every type.
        if (equality(fact)) {
            return nothing(formRuntime);
        }
    }
    // A struct of the program answers a bound itself. For every other answer the one function of the member names the closed
    // type, which the callers know.
    return is<Call>(fact) && is<RequirementKey>(fact.open) && openStruct(program, term)
        ? nothing(formApplied)
        : whole(id);
}

export function equality(fact: Operate): boolean {
    const form = fact.operation;
    return is<Relation>(form) && (form.same(relationEqual) || form.same(relationNotEqual));
}

// C# has no name for the type itself: T[N], F<T>, and a union such as One<A> | One<B> that is the same type for other
// arguments. T[4] is Fixed<T, V4<T>>.
export function unwritable(program: Program, source: Definitions, type: TypeId): boolean {
    const kind = program.types.kind(type);
    if (kind.same(kindArray)) {
        return program.types.size(program.types.extent(type)) === null;
    }
    return kind.same(kindUnion)
        ? program.types.open(type) && optionalPayload(program, type) === null && shapeOf(program, source, type) === null
        : kind.same(kindApplication);
}

function nothing(form: uint32): Supply {
    return new Supply(form, createList<Part>());
}

// The caller takes the term as a requirement of its own, and its callers give the closed type.
function whole(id: NeedId): Supply {
    let parts = createList<Part>();
    appendRow<Part>(parts, new Part(id, null, true));
    return new Supply(formOwn, move(parts));
}

// A record or union that only a function writes, { key: K, value: V }.
export function nameless(program: Program, source: Definitions, term: TypeId): boolean {
    const kind = program.types.kind(term);
    if (!kind.same(kindRecord) && (!kind.same(kindUnion) || optionalPayload(program, term) !== null)) {
        return false;
    }
    const shape = shapeOf(program, source, term);
    return shape === null || shape.name === null;
}

// N - 1 is computed from the struct of N, and N + M from both.
function numbers(program: Program, id: NeedId, term: TypeId): Supply {
    let seen = new Set<uint32>();
    variables(program, term, seen);
    let parts = createList<Part>();
    for (let i: uint32 = 0; i < seen.len(); i += 1) {
        appendRow<Part>(parts, new Part(id, i, true));
    }
    return new Supply(formNumber, move(parts));
}

// The distinct parameters in a number term.
function variables(program: Program, term: TypeId, seen: mut<Set<uint32>>): void {
    const shape = program.types.at(term).shape;
    if (is<Variable>(shape)) {
        seen.insert(term.position);
    } else if (is<StaticCalculation>(shape)) {
        for (let i: uint32 = 0; i < shape.operands.count; i += 1) {
            variables(program, program.types.argument(shape.operands, i), seen);
        }
    }
}
