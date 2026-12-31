import type { Graph } from "@base/order/graph";
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { type ImplicitlyCopyable, is, type uint32 } from "@platform/core";
import type { Selection } from "@program/targets/control/select";
import type { Program } from "@program/rows/program";
import { rowAt, rowCount } from "@platform/list";
import { carrierUnsafeCell, carrierWord } from "@types/rows/carrier";
import { type Kind, kindSlice, kindUnion } from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { foreignClassName } from "./release.js";
import { absence, dispatched, onlyArm, scalar, scalarUnion } from "./union.js";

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

export function loanForm(program: Program, type: TypeId, change: boolean): LoanForm {
    const kind = program.types.kind(type);
    if (kind.same(kindSlice)) {
        return loanView;
    }
    if (change) {
        return loanPointer;
    }
    // Absence alone has no place.
    if (scalar(kind) || dispatched(kind) || absence(program, type)) {
        return loanValue;
    }
    if (!kind.same(kindUnion)) {
        return loanPointer;
    }
    if (scalarUnion(program, type)) {
        return loanValue;
    }
    const arm = onlyArm(program, type);
    if (arm !== null) {
        return dispatched(program.types.kind(arm)) ? loanValue : loanMaybe;
    }
    return wide(program, type) ? loanWide : loanUnion;
}

// Read inputs keep a library address by reference. Inline cells instead require a pointer, even for two identical loans.
export class Loans {
    private kept: Uint32Vector;
    private cells: Uint32Vector;

    constructor(program: Program, selection: Selection, places: Graph) {
        this.kept = zeros(program.types.count());
        this.cells = zeros(program.types.count());
        for (let i: uint32 = 0; i < rowCount(selection.facts.demand); i += 1) {
            const type = rowAt(selection.facts.demand, i).subject;
            if (!is<Id<TypeRow>>(type)) {
                continue;
            }
            const position = type.position;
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
