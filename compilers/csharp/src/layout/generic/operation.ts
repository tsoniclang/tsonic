// Operations of a native class that keeps the values of its parameters, such as Allocation<H, T>, and functions that make
// one of them. C# writes one call with the parameters for all applications, so a body that uses one can have parameters too.
import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { ExternalKey } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import type { External } from "@program/rows/boundary";
import { ExternalForms } from "@program/targets/external-forms";
import { type TypeId, Variable } from "@types/rows/type-rows";
import { applied, platformOwner, storedHandle, storedSlot } from "../class.js";

export class Operations {
    // By external operation: one more than the first application, or zero if each application has a call of its own.
    private readonly firsts: Uint32Vector;

    constructor(program: Program) {
        const count = program.externals();
        let firsts = zeros(count);
        let seen = new PairIndex();
        for (let i: uint32 = 0; i < count; i += 1) {
            const id = new Id<ExternalKey>(i);
            if (uniform(program, id)) {
                const row = program.external(id);
                const first = seen.insert(row.origin.node.position, row.overload, i) ?? i;
                firsts.replace(i, first + 1);
            }
        }
        this.firsts = move(firsts);
    }

    // Shared compares bodies by it: two applications with one native call are the same step.
    forms(program: Program): ExternalForms {
        let proposed = new PairIndex();
        for (let i: uint32 = 0; i < this.firsts.count(); i += 1) {
            const first = this.firsts.at(i);
            if (first !== 0) {
                proposed.insert(i, 0, first - 1);
            }
        }
        return new ExternalForms(program, proposed);
    }

    first(id: Id<ExternalKey>): uint32 | null {
        const first = this.firsts.at(id.position);
        return first === 0 ? null : first - 1;
    }
}

function uniform(program: Program, id: Id<ExternalKey>): boolean {
    const row = program.external(id);
    const pattern = row.pattern;
    if (pattern === null || row.rules.effects.runtime !== null || row.rules.effects.foreign !== null) {
        return false;
    }
    const owner = row.application.owner;
    if (owner !== null) {
        return row.application.actuals.count === 0 && container(program, owner);
    }
    return row.application.actuals.count !== 0 && namesContainers(program, pattern, row);
}

// A class of .NET that only stores the values of its parameters.
function container(program: Program, type: TypeId): boolean {
    if (!storedHandle(program, type) && !platformOwner(program, type)) {
        return false;
    }
    const count = program.types.argumentCount(type);
    for (let i: uint32 = 0; i < count; i += 1) {
        if (!storedSlot(program, type, i)) {
            return false;
        }
    }
    return count !== 0;
}

// Whether the function names its parameters only as those of such classes, and each of them at least once:
//     executorSlot<H, T>(key: uint32): ExecutorReservation<H, T>
function namesContainers(program: Program, pattern: TypeId, row: External): boolean {
    let seen = new Set<uint32>();
    const inputs = row.signature.inputs;
    for (let i: uint32 = 0; i <= inputs.count; i += 1) {
        const last = i === inputs.count;
        const declared = last ? program.types.resultType(pattern) : program.types.parameterType(pattern, i);
        if (!program.types.open(declared)) {
            continue;
        }
        if (!container(program, last ? row.signature.result : program.input(program.at(inputs, i)).type)) {
            return false;
        }
        for (const parameter of parametersOf(program, declared)) {
            seen.insert(parameter.position);
        }
    }
    return seen.len() === row.application.actuals.count;
}

// The parameters that stand as the arguments of a type.
export function parametersOf(program: Program, type: TypeId): TypeId[] {
    let result: TypeId[] = [];
    if (!program.types.open(type) || !applied(program, type)) {
        return move(result);
    }
    for (let i: uint32 = 0; i < program.types.argumentCount(type); i += 1) {
        const part = program.types.argument(type, i);
        if (is<Variable>(program.types.at(part).shape)) {
            result.push(part);
        }
    }
    return move(result);
}
