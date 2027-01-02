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
    type Need,
    type NeedId,
    Operate,
    Lend,
    Shape,
} from "@program/targets/needs/need";
import { optionalPayload } from "@program/types/type-contents";
import {
    insideAt,
    kindApplication,
    kindArray,
    kindNominal,
    kindRecord,
    kindUnion,
    produces,
} from "@types/domains/domains";
import type { Types } from "@types/formation/formation";
import { carrierBlock, carrierUnsafeCell } from "@types/rows/carrier";
import { StaticCalculation, type TypeId, Variable } from "@types/rows/type-rows";
import { shapeOf } from "../application.js";

// The parameter or the whole term as the caller has it: R, TEntries.
export const formOwn: uint32 = 0;
// StoredItems or MaybeItems over the parts: MaybeItems<T, TItems>.
export const formRuntime: uint32 = 1;
// The struct of one member for a generic class or form: KeepsWrap<K, R, RKeeps>.
export const formApplied: uint32 = 2;
// The struct that computes a number: Less1<N>.
export const formNumber: uint32 = 3;
// An ordinary input, for a number in a function that calls itself with a larger term.
export const formInput: uint32 = 4;

export function suppliesOf(program: Program, source: Definitions, id: NeedId, need: Need, term: TypeId): Supply {
    const fact: borrow<Fact> = need.fact;
    // A loan has the form of its type: ref, in or Loan<T>.
    if (is<Lend>(fact)) {
        return new Supply(formRuntime, createList<Part>());
    }
    if (is<Constant>(fact)) {
        return fact.identity ? whole(id) : numbers(program, id, term);
    }
    if (is<Shape>(fact)) {
        const kind = program.types.kind(term);
        if (kind.same(kindArray) || kind.same(kindApplication) || atomicWord(program, term)) {
            return whole(id);
        }
        return inside(program, source, term);
    }
    // One policy copies and ends the values of T, so a copy requires no more than an end.
    if (is<Copy | End>(fact)) {
        // What F<T> is, only the callers know.
        if (program.types.kind(term).same(kindApplication)) {
            return whole(id);
        }
        return contained(program, source, term)
            ? inside(program, source, term)
            : new Supply(formRuntime, createList<Part>());
    }
    // `T | null` is compared through the comparison of T.
    if (is<Operate>(fact) && optionalPayload(program, term) !== null) {
        return single(formApplied, new Part(id, 0, true));
    }
    // A class answers a member of a bound. Every other answer belongs to the closed type, which the callers know.
    return is<Call>(fact) && program.types.kind(term).same(kindNominal)
        ? new Supply(formApplied, createList<Part>())
        : whole(id);
}

// An atomic word. The type in C# depends on the value inside.
export function atomicWord(program: Program, term: TypeId): boolean {
    const carrier = program.types.carrier(term);
    return carrier !== null && !carrier.kind.same(carrierBlock) && !carrier.kind.same(carrierUnsafeCell);
}

// The caller takes the term as a requirement of its own, and its callers give the closed type.
function whole(id: NeedId): Supply {
    return single(formOwn, new Part(id, null, true));
}

function single(form: uint32, part: Part): Supply {
    let parts = createList<Part>();
    appendRow<Part>(parts, part);
    return new Supply(form, move(parts));
}

// The policies of the values inside. A list and a task have one value, and a record of a function one for each field.
function inside(program: Program, source: Definitions, term: TypeId): Supply {
    let parts = createList<Part>();
    const types: borrow<Types> = program.types;
    const count = nameless(program, source, term)
        ? types.kind(term).same(kindUnion)
            ? types.memberCount(term)
            : types.argumentCount(term)
        : 1;
    for (let i: uint32 = 0; i < count; i += 1) {
        if (
            count === 1 ||
            types.open(types.kind(term).same(kindUnion) ? types.member(term, i) : types.argument(term, i))
        ) {
            appendRow<Part>(parts, new Part(new End(), i, true));
        }
    }
    return new Supply(formRuntime, move(parts));
}

// A record or union that only a function writes, { key: K, value: V }. Its struct has the policy of every parameter in it.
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

// The policy of the value inside stands in the name of the type: ListBlock<T, TItems>, Job<T, TItems>.
export function contained(program: Program, source: Definitions, term: TypeId): boolean {
    const kind = program.types.kind(term);
    return (
        optionalPayload(program, term) !== null ||
        insideAt(kind) !== null ||
        produces(kind) ||
        nameless(program, source, term)
    );
}
