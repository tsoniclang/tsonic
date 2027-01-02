// A class that stores T[N] has the type of the list as its parameter, and that type knows the number:
//     struct Grid<T, TRows>      while (i < TRows.Length)      Half<Length<TRows, T>>()
// It keeps N itself only where N is an argument of a type, as in Box<N>, or where its identity is asked. A function that
// gets N and only computes with it does not need the N of the caller. The declarations alone decide this.
import { Id } from "@base/identity/id";
import { InstanceKey, RequirementKey } from "@core/storage/key";
import type { DeclarationId } from "@names/declarations/declaration";
import type { ImplicitlyCopyable } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import type { Requirements } from "@program/targets/needs/carry";
import { Call, Constant, type Fact, type Need } from "@program/targets/needs/need";
import { variables } from "@program/targets/needs/substitution";
import { kindArray } from "@types/domains/domains";
import { StaticInput } from "@types/formation/bounds";
import { ClassType, type TypeId, type TypeRange, type TypeRow, Variable } from "@types/rows/type-rows";
import { generic, shapeOf, typeOwner } from "../application.js";

// The number of a caller that becomes the parameter of another declaration.
class Passed implements ImplicitlyCopyable {
    readonly from: string;
    readonly to: string;

    constructor(from: string, to: string) {
        this.from = from;
        this.to = to;
    }
}

export class Lengths {
    private readonly program: borrow<Program, program>;
    private readonly source: borrow<Definitions, source>;
    // The numbers that a declaration needs by name.
    private named: Set<string>;
    private passed: Passed[];

    constructor(program: Program, source: Definitions, requirements: Requirements) {
        this.program = program;
        this.source = source;
        this.named = new Set<string>();
        this.passed = [];
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            if (program.types.open(type)) {
                this.type(type);
            }
        }
        for (let i: uint32 = 0; i < requirements.declared().count(); i += 1) {
            this.need(requirements.declared().at(new Id<Need>(i)));
        }
        let changed = true;
        while (changed) {
            changed = false;
            for (const row of this.passed) {
                changed = (this.named.contains(row.to) && this.named.insert(row.from)) || changed;
            }
        }
    }

    // The field T[N] that gives the number N of a class. Null if the class keeps N.
    storage(own: DeclarationId, position: uint32): TypeId | null {
        return this.named.contains(key(own, position)) ? null : this.field(own, position);
    }

    private field(own: DeclarationId, position: uint32): TypeId | null {
        const fields = this.source.fields(own);
        for (let i: uint32 = 0; i < rowCount(fields); i += 1) {
            const type = rowAt(fields, i).type;
            if (!this.program.types.kind(type).same(kindArray)) {
                continue;
            }
            const extent = this.program.types.extent(type);
            const shape = this.program.types.at(extent).shape;
            if (is<Variable>(shape) && shape.declaration.same(own) && shape.position === position) {
                return type;
            }
        }
        return null;
    }

    private type(this: mut<Lengths>, type: TypeId): void {
        const program: borrow<Program> = this.program;
        const shape = program.types.at(type).shape;
        if (is<ClassType>(shape)) {
            const own = typeOwner(program, this.source, type);
            for (let i: uint32 = 0; i < program.types.argumentCount(type); i += 1) {
                const actual = program.types.argument(type, i);
                const held = own !== null && this.field(own, i) !== null;
                this.hand(actual, held ? key(shape.declaration, i) : null);
            }
            return;
        }
        if (!generic(program, this.source, type)) {
            return;
        }
        // The alias of a record or union keeps its parameters.
        const alias = shapeOf(program, this.source, type);
        for (let i: uint32 = 0; alias !== null && i < rowCount(alias.parameters); i += 1) {
            const actual = alias.argument(type, i);
            if (actual !== null && !actual.same(rowAt(alias.parameters, i).type)) {
                this.hand(actual, null);
            }
        }
    }

    private need(this: mut<Lengths>, need: Need): void {
        const fact: borrow<Fact> = need.fact;
        if (is<Constant>(fact) && fact.identity) {
            this.hand(need.subject, null);
        }
        const open = is<Call>(fact) ? fact.open : null;
        if (is<InstanceKey>(open)) {
            this.actuals(open.actuals, open.made() ? null : open.declaration());
        } else if (is<RequirementKey>(open)) {
            this.actuals(open.actuals, null);
        }
    }

    private actuals(this: mut<Lengths>, actuals: TypeRange, own: DeclarationId | null): void {
        for (let i: uint32 = 0; i < actuals.count; i += 1) {
            this.hand(this.program.types.argument(actuals, i), own === null ? null : key(own, i));
        }
    }

    // Without a parameter that takes it, the number stands in a name.
    private hand(this: mut<Lengths>, actual: TypeId, to: string | null): void {
        const program: borrow<Program> = this.program;
        for (const type of numbers(program, actual)) {
            const shape = program.types.at(type).shape;
            if (!is<Variable>(shape)) {
                continue;
            }
            const from = key(shape.declaration, shape.position);
            if (to === null) {
                this.named.insert(from);
            } else if (from !== to) {
                this.passed.push(new Passed(from, to));
            }
        }
    }
}

// The parameters in a static value, such as N in N - 1. Those in a type are arguments of a row of their own.
function numbers(program: Program, actual: TypeId): TypeId[] {
    let result: TypeId[] = [];
    if (program.types.staticDomain(actual) === null) {
        return move(result);
    }
    const inside = variables(program, actual);
    for (let i: uint32 = 0; i < inside.count(); i += 1) {
        const shape = program.types.at(inside.at(i)).shape;
        if (is<Variable>(shape) && is<StaticInput>(program.types.bounds.domain(shape.declaration, shape.position))) {
            result.push(inside.at(i));
        }
    }
    return move(result);
}

function key(own: DeclarationId, position: uint32): string {
    return `${own.position}:${position}`;
}
