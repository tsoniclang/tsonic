// The traits of a parameter in the head of a struct, function or arrow. They follow from its declaration alone, so a
// caller, whose own parameter has at least the same conditions, writes the same traits without a further pass.
//     def keep[K: Movable, V: Number, R: Movable & Rule](…)
import { IdList } from "@base/identity/list";
import { type borrow, type ImplicitlyCopyable, is, move, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { interfaceOf } from "@program/targets/needs/range";
import { ConstructorInput, StaticInput } from "@types/formation/bounds";
import { Together, type TypeId, type TypeRow, Variable } from "@types/rows/type-rows";
import { numbers } from "./answers.js";
import type { Contracts } from "./contracts.js";

export const boundMovable: uint32 = 0;
export const boundNumber: uint32 = 1;
// The trait of an interface.
export const boundTrait: uint32 = 2;
// The trait of the runtime for type functions: F.Of[T].
export const boundFamily: uint32 = 3;

export class Bound implements ImplicitlyCopyable {
    readonly form: uint32;
    // The number of the trait in Contracts.
    readonly contract: uint32;

    constructor(form: uint32, contract: uint32) {
        this.form = form;
        this.contract = contract;
    }
}

// Empty for a number, which has a type instead: N: UInt32.
export function boundsOf(program: Program, contracts: Contracts, parameter: TypeId): List<Bound> {
    let result = createList<Bound>();
    const shape = program.types.at(parameter).shape;
    if (is<Variable>(shape)) {
        const domain = program.types.bounds.domain(shape.declaration, shape.position);
        if (is<StaticInput>(domain)) {
            return move(result);
        }
        if (is<ConstructorInput>(domain)) {
            appendRow(result, new Bound(boundFamily, 0));
            return move(result);
        }
    }
    appendRow(result, new Bound(numbers(program, parameter) ? boundNumber : boundMovable, 0));
    const conditions = declared(program, parameter);
    for (let i: uint32 = 0; i < conditions.count(); i += 1) {
        const role = interfaceOf(program, conditions.at(i));
        const contract = role === null ? null : contracts.find(role.declaration);
        if (contract !== null && !listed(result, contract)) {
            appendRow(result, new Bound(boundTrait, contract));
        }
    }
    return move(result);
}

// The conditions of the declaration. `Rule & Named` counts as two.
function declared(program: Program, parameter: TypeId): IdList<TypeRow> {
    let result = new IdList<TypeRow>();
    const facts = program.types.bounds.conditions(parameter);
    for (let i: uint32 = 0; i < rowCount(facts); i += 1) {
        result.append(rowAt(facts, i).predicate);
    }
    for (let i: uint32 = 0; i < result.count(); i += 1) {
        const shape = program.types.at(result.at(i)).shape;
        if (is<Together>(shape)) {
            for (let j: uint32 = 0; j < shape.terms.count; j += 1) {
                result.append(program.types.argument(shape.terms, j));
            }
        }
    }
    return move(result);
}

function listed(bounds: borrow<List<Bound>>, contract: uint32): boolean {
    for (let i: uint32 = 0; i < rowCount(bounds); i += 1) {
        const row = rowAt(bounds, i);
        if (row.form === boundTrait && row.contract === contract) {
            return true;
        }
    }
    return false;
}
