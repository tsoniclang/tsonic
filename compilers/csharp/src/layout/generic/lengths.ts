// A class or a function with the type of a list T[N] as its parameter has the number in that type:
//     struct Grid<T, TRows>      while (i < TRows.Length)      Half<Length<TRows, T>>()
// It keeps N itself only where N is an argument of a type, as in Box<N>, or where its identity is asked. A function that
// gets N and only computes with it does not need the N of the caller. The declarations alone decide this.
//     struct Queue<TEntries>     struct Queue<F, TEntries>
// A type function F has an argument beside F<int32> only where its identity counts: F can be equal to G for int32, and a
// typeid, a test or a selected answer still tells Queue<F> from Queue<G>.
import { Id } from "@base/identity/id";
import { InstanceKey, OverloadKey, RequirementKey } from "@core/storage/key";
import type { Declaration, DeclarationId } from "@names/declarations/declaration";
import type { ImplicitlyCopyable } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import type { Requirements } from "@program/targets/needs/carry";
import { Call, Choice, Constant, type Fact, type Need } from "@program/targets/needs/need";
import { variables } from "@program/targets/needs/substitution";
import { kindArray } from "@types/domains/domains";
import { ConstructorInput, StaticInput } from "@types/formation/bounds";
import { ClassType, type TypeId, type TypeRange, type TypeRow, Variable } from "@types/rows/type-rows";
import { Argument, argumentsOf, generic, shapeOf, typeOwner } from "../application.js";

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
    // The parameters whose identity counts, and where the identity of one comes from another.
    private counted: Set<string>;
    private told: Passed[];

    constructor(program: Program, source: Definitions, requirements: Requirements) {
        this.program = program;
        this.source = source;
        this.named = new Set<string>();
        this.passed = [];
        this.counted = new Set<string>();
        this.told = [];
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            if (program.types.open(type)) {
                this.type(type);
            }
            for (const row of applied(program, source, type)) {
                this.tell(row.actual, `${row.declaration}:${row.position}`);
            }
        }
        for (let i: uint32 = 0; i < program.instances(); i += 1) {
            const id = new Id<InstanceKey>(i);
            const own = program.generic(id);
            const actuals = program.instance(id).application.actuals;
            for (let j: uint32 = 0; own !== null && j < actuals.count; j += 1) {
                this.tell(program.at(actuals, j), key(own, j));
            }
        }
        for (let i: uint32 = 0; i < requirements.declared().count(); i += 1) {
            this.need(requirements.declared().at(new Id<Need>(i)));
        }
        close(this.named, this.passed);
        close(this.counted, this.told);
    }

    // Whether the identity of any type function counts.
    functions(): boolean {
        const program: borrow<Program> = this.program;
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const shape = program.types.at(new Id<TypeRow>(i)).shape;
            if (
                is<Variable>(shape) &&
                this.identity(shape.declaration, shape.position) &&
                is<ConstructorInput>(program.types.bounds.domain(shape.declaration, shape.position))
            ) {
                return true;
            }
        }
        return false;
    }

    // Whether the identity of this parameter counts.
    identity(own: DeclarationId, position: uint32): boolean {
        return this.counted.contains(key(own, position));
    }

    // Whether the declaration keeps its number N by name.
    keeps(own: DeclarationId, position: uint32): boolean {
        return this.named.contains(key(own, position));
    }

    // The field T[N] of a class. The class gets the number with the type of this list.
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
        // The alias of a record or union keeps its parameters.
        for (const row of applied(program, this.source, type)) {
            if (!row.actual.same(row.formal)) {
                this.hand(row.actual, null);
            }
        }
    }

    private need(this: mut<Lengths>, need: Need): void {
        const fact: borrow<Fact> = need.fact;
        const open = is<Call>(fact) ? fact.open : null;
        if (is<Constant>(fact) && fact.identity) {
            this.hand(need.subject, null);
        }
        if (is<Constant | Choice>(fact) || is<RequirementKey | OverloadKey>(open)) {
            this.tell(need.subject, null);
        }
        if (is<InstanceKey>(open)) {
            this.actuals(open.actuals, open.made() ? null : open.declaration());
        } else if (is<RequirementKey>(open)) {
            this.actuals(open.actuals, null);
        }
    }

    private actuals(this: mut<Lengths>, actuals: TypeRange, own: DeclarationId | null): void {
        for (let i: uint32 = 0; i < actuals.count; i += 1) {
            const actual = this.program.types.argument(actuals, i);
            this.hand(actual, own === null ? null : key(own, i));
            if (own !== null) {
                this.tell(actual, key(own, i));
            }
        }
    }

    // In Queue<F> the identity of F is part of that of the type.
    private tell(this: mut<Lengths>, actual: TypeId, to: string | null): void {
        const program: borrow<Program> = this.program;
        const inside = variables(program, actual);
        for (let i: uint32 = 0; i < inside.count(); i += 1) {
            const shape = program.types.at(inside.at(i)).shape;
            if (is<Variable>(shape)) {
                this.count(key(shape.declaration, shape.position), to);
            }
        }
        for (const row of applied(program, this.source, actual)) {
            if (is<ConstructorInput>(program.types.bounds.domain(new Id<Declaration>(row.declaration), row.position))) {
                this.count(`${row.declaration}:${row.position}`, to);
            }
        }
    }

    private count(this: mut<Lengths>, from: string, to: string | null): void {
        if (to === null) {
            this.counted.insert(from);
        } else if (from !== to) {
            this.told.push(new Passed(from, to));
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

// The parameters of a class or of an alias, and what the type gives for them. An alias can have one that the type does not
// name.
function applied(program: Program, source: Definitions, type: TypeId): Argument[] {
    if (!generic(program, source, type) || is<ClassType>(program.types.at(type).shape)) {
        return argumentsOf(program, source, type);
    }
    let result: Argument[] = [];
    const alias = shapeOf(program, source, type);
    for (let i: uint32 = 0; alias !== null && i < rowCount(alias.parameters); i += 1) {
        const formal = rowAt(alias.parameters, i).type;
        const shape = program.types.at(formal).shape;
        const actual = alias.argument(type, i);
        if (actual !== null && is<Variable>(shape)) {
            result.push(new Argument(formal, shape.declaration.position, shape.position, actual));
        }
    }
    return move(result);
}

function close(reached: mut<Set<string>>, rows: Passed[]): void {
    let changed = true;
    while (changed) {
        changed = false;
        for (const row of rows) {
            changed = (reached.contains(row.to) && reached.insert(row.from)) || changed;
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
