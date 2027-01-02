import type { Types } from "../../../types/formation/formation.js";
import { Id } from "../../../base/identity/id.js";
import { IdList } from "../../../base/identity/list.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import { type borrow, Error, is, move, type mut, type uint32 } from "../../../platform/core.js";
import { type List, appendRow, createList, rowAt, rowCount } from "../../../platform/list.js";
import { kindAbsence } from "../../../types/domains/domains.js";
import {
    children,
    ClassType,
    InterfaceType,
    singleChild,
    StaticCalculation,
    type TypeId,
    type TypeRange,
    type TypeRow,
    UnionType,
    Variable,
} from "../../../types/rows/type-rows.js";
import type { DeclarationId } from "../../../names/declarations/declaration.js";
import type { Program } from "../../rows/program.js";
import type { Subject } from "./need.js";

export function sameSubject(left: Subject, right: Subject): boolean {
    if (is<Id<TypeRow>>(left)) {
        return is<Id<TypeRow>>(right) && left.same(right);
    }
    return !is<Id<TypeRow>>(right) && left.same(right);
}

export function variables(program: Program, term: TypeId): IdList<TypeRow> {
    let stack = new IdList<TypeRow>();
    let result = new IdList<TypeRow>();
    let seen = new PairIndex();
    stack.append(term);
    while (stack.count() !== 0) {
        const type = stack.pop();
        if (!program.types.open(type) || seen.insert(type.position, 0, 0) !== null) {
            continue;
        }
        const shape = program.types.at(type).shape;
        if (is<Variable>(shape)) {
            result.append(type);
            continue;
        }
        const one = singleChild(shape);
        const parts = children(shape);
        if (one !== null) {
            stack.append(one);
        }
        if (parts !== null) {
            for (let i = parts.count; i > 0; i -= 1) {
                stack.append(program.types.argument(parts, i - 1));
            }
        }
    }
    return move(result);
}

export function argument(program: Program, term: TypeId, at: uint32): TypeId {
    const types: borrow<Types> = program.types;
    const shape = types.at(term).shape;
    if (is<StaticCalculation>(shape)) {
        const parameters = variables(program, term);
        if (at >= parameters.count()) {
            throw new Error("No such parameter in this number");
        }
        return parameters.at(at);
    }
    const parts = children(shape);
    if (parts !== null && is<UnionType>(shape) && parts.count === 2) {
        const first = types.argument(parts, 0);
        const second = types.argument(parts, 1);
        const a = types.kind(first).same(kindAbsence);
        const b = types.kind(second).same(kindAbsence);
        if (a || b) {
            if (at !== 0) {
                throw new Error("An optional has one element");
            }
            return a ? second : first;
        }
    }
    if (parts !== null && at < parts.count) {
        return types.argument(parts, at);
    }
    throw new Error("No such argument of a supplied term");
}

export function owner(program: Program, type: TypeId): DeclarationId | null {
    const shape = program.types.at(type).shape;
    if (is<ClassType>(shape)) {
        return shape.declaration;
    }
    return is<InterfaceType>(shape) ? shape.declaration : null;
}

export class Arguments {
    private keys: PairIndex;
    private values: List<Subject>;

    constructor() {
        this.keys = new PairIndex();
        this.values = createList<Subject>();
    }

    bind(this: mut<Arguments>, formal: TypeId, actual: Subject): void {
        const first = this.keys.insert(formal.position, 0, rowCount(this.values));
        if (first === null) {
            appendRow<Subject>(this.values, actual);
        } else if (!sameSubject(rowAt(this.values, first), actual)) {
            throw new Error("Two arguments for one parameter");
        }
    }

    apply(this: mut<Arguments>, program: Program, declaration: DeclarationId, actuals: TypeRange): void {
        for (let i: uint32 = 0; i < actuals.count; i += 1) {
            const parameter = program.types.parameterAt(declaration, i);
            if (parameter !== null) {
                this.bind(parameter, program.types.argument(actuals, i));
            }
        }
    }

    at(formal: TypeId): Subject {
        const at = this.keys.lookup(formal.position, 0);
        return at === null ? formal : rowAt(this.values, at);
    }
}
