import type { UnionSupply } from "@program/targets/publication/select";
import type { Graph } from "@base/order/graph";
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { type borrow, type ImplicitlyCopyable, is, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { carrierUnsafeCell, carrierWord } from "@types/rows/carrier";
import { type Kind, kindSlice, kindUnion } from "@types/domains/domains";
import { type TypeId, type TypeRow, Variable } from "@types/rows/type-rows";
import { numbers } from "./generic/answers.js";
import type { Generics } from "./generic/classes.js";
import { foreignClassName } from "./release.js";
import { absence, dispatched, onlyArm, scalar, scalarUnion, tagged } from "./union.js";

// Native class arguments carry their own origins. Only loans declared by
// this owner add origin parameters to the struct itself.
export class NativeOrigins implements ImplicitlyCopyable {
    readonly reads: boolean;
    readonly changes: boolean;

    constructor(program: Program, type: TypeId) {
        const layout = program.classLayout(type);
        let reads = false;
        let changes = false;
        if (layout !== null) {
            for (let i: uint32 = 0; i < layout.fields.count; i += 1) {
                const access = program.field(program.at(layout.fields, i)).content;
                reads = reads || access.read();
                changes = changes || access.mutable();
            }
        }
        this.reads = reads;
        this.changes = changes;
    }
}

// What a loan is in Mojo.
class LoanForm implements ImplicitlyCopyable {
    readonly label: string;
    // It is a value that says everything. Otherwise it is the place itself in an input, and a pointer everywhere else.
    readonly whole: boolean;

    constructor(label: string, whole: boolean) {
        this.label = label;
        this.whole = whole;
    }

    same(other: LoanForm): boolean {
        return this.label === other.label;
    }
}

export type { LoanForm };

// The value of a number, a function or an interface value.
export const loanValue = new LoanForm("value", true);
// A slice.
export const loanView = new LoanForm("view", true);
// `Optional` of the loan of the only arm.
export const loanMaybe = new LoanForm("maybe", true);
// A word and the tag of the arm, or three words.
export const loanUnion = new LoanForm("union", true);
export const loanWide = new LoanForm("wide", true);
export const loanPointer = new LoanForm("pointer", false);
// ReadOf[T, o] and ReadOf[Maybe[T], o]: the type that the application gives decides.
export const loanAny = new LoanForm("any", true);

function bare(program: Program, type: TypeId): boolean {
    return is<Variable>(program.types.at(type).shape);
}

function hidden(kind: Kind): boolean {
    return dispatched(kind) || kind.same(kindSlice);
}

function wide(program: Program, type: TypeId): boolean {
    for (let position: uint32 = 0; position < program.types.memberCount(type); position += 1) {
        if (hidden(program.types.kind(program.types.member(type, position)))) {
            return true;
        }
    }
    return false;
}

function formOf(program: Program, type: TypeId, change: boolean): LoanForm {
    const kind = program.types.kind(type);
    if (kind.same(kindSlice)) {
        return loanView;
    }
    if (change) {
        return loanPointer;
    }
    if (bare(program, type)) {
        return numbers(program, type) ? loanValue : loanAny;
    }
    // Absence alone has no place.
    if (scalar(kind) || dispatched(kind) || absence(program, type)) {
        return loanValue;
    }
    if (!kind.same(kindUnion)) {
        return loanPointer;
    }
    const single = onlyArm(program, type);
    if (single !== null && bare(program, single)) {
        return numbers(program, single) ? loanValue : loanAny;
    }
    for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
        if (bare(program, program.types.member(type, i)) && single === null) {
            return loanUnion;
        }
    }
    if (scalarUnion(program, type)) {
        return loanValue;
    }
    if (single !== null) {
        return dispatched(program.types.kind(single)) ? loanValue : loanMaybe;
    }
    return wide(program, type) ? loanWide : loanUnion;
}

// By type. The declared pattern of a union decides for all its applications: int32 | boolean alone is passed by its bits,
// and as an application of T | boolean by its view.
export class LoanForms {
    private readonly program: borrow<Program, program>;
    private readonly generics: borrow<Generics, generics>;

    constructor(program: Program, generics: Generics) {
        this.program = program;
        this.generics = generics;
    }

    of(type: TypeId, change: boolean): LoanForm {
        return formOf(this.program, tagged(this.program, type) ? this.generics.pattern(type) : type, change);
    }
}

// A loan of an alternative cannot supply the address of the union containing it.
export function wholeLoan(
    forms: LoanForms,
    type: TypeId,
    supply: UnionSupply | null,
    parameterResult: boolean,
): boolean {
    if (
        supply === null ||
        supply.unknown ||
        supply.lent ||
        supply.narrower ||
        !(supply.whole || supply.moved || supply.copied)
    ) {
        return false;
    }
    const form = forms.of(type, false);
    return (
        form.same(loanUnion) ||
        form.same(loanWide) ||
        (parameterResult && form.same(loanMaybe) && supply.whole && !supply.copied && !supply.moved)
    );
}

// Read inputs keep a library address by reference. Inline cells instead require a pointer, even for two identical loans.
export class Loans {
    private kept: Uint32Vector;
    private cells: Uint32Vector;

    constructor(program: Program, definitions: Uint32Vector, places: Graph) {
        this.kept = zeros(program.types.count());
        this.cells = zeros(program.types.count());
        for (let position: uint32 = 0; position < definitions.count(); position += 1) {
            if (definitions.at(position) === 0) {
                continue;
            }
            const type = new Id<TypeRow>(position);
            const carrier = program.types.carrier(type);
            if (carrier !== null && (carrier.kind.same(carrierUnsafeCell) || carrier.kind.same(carrierWord))) {
                this.cells.replace(position, 1);
            }
            if (foreignClassName(program, type) !== null) {
                this.kept.replace(position, 1);
            }
        }
        places.spread(this.kept);
        places.spread(this.cells);
    }

    cell(type: TypeId): boolean {
        return this.cells.at(type.position) !== 0;
    }
    keeps(type: TypeId): boolean {
        return this.kept.at(type.position) !== 0;
    }
}
