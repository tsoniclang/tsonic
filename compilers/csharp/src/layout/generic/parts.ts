// An argument can be a union itself: Result<string, Lost | Torn> is the one flat union string | Lost | Torn. A generic
// definition names its alternative E, which is the struct LostOrTorn in that application, so the flat struct answers for it.
import { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import { PairIndex } from "@base/identity/pair-index";
import type { InstanceKey } from "@core/storage/key";
import type { ImplicitlyCopyable } from "@platform/core";
import { type List, rowAt } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import { FromTerm, type Supplier } from "@program/targets/needs/answers";
import type { Requirements } from "@program/targets/needs/carry";
import { Native, type Remapped, type Requirement, Shape } from "@program/targets/needs/need";
import type { Selection } from "@program/targets/publication/select";
import { kindUnion } from "@types/domains/domains";
import type { Types } from "@types/formation/formation";
import { type TypeId, type TypeRow, Variable } from "@types/rows/type-rows";
import { Argument, argumentsOf, typeOwner } from "../application.js";
import type { GenericSources } from "./sources.js";
import { unwritable } from "./supplies.js";

// A flat union and an argument that gives some of its alternatives.
export class Part implements ImplicitlyCopyable {
    readonly union: TypeId;
    readonly part: TypeId;

    constructor(union: TypeId, part: TypeId) {
        this.union = union;
        this.part = part;
    }
}

export class Parts {
    rows: Part[];
    // The unions that are such an argument. Their structs answer a loan that is asked for them.
    unions: Set<uint32>;
    // Every union that is an argument anywhere. In T | Bad it can have a Bad inside.
    given: Set<uint32>;
    private known: PairIndex;

    constructor() {
        this.rows = [];
        this.unions = new Set<uint32>();
        this.given = new Set<uint32>();
        this.known = new PairIndex();
    }

    add(this: mut<Parts>, types: Types, union: TypeId, part: TypeId): void {
        const stored = types.withoutAbsence(union);
        const old = this.known.insert(stored.position, types.withoutAbsence(part).position, part.position);
        if (old === null) {
            this.rows.push(new Part(stored, part));
        } else if (old !== part.position) {
            throw new Error("One part of a union with null and without it");
        }
    }
}

// What one application of a declaration has for its requirements and its parameters.
class Application {
    readonly order: IdList<Requirement>;
    readonly given: Argument[];

    constructor(order: owned<IdList<Requirement>>, given: owned<Argument[]>) {
        this.order = move(order);
        this.given = move(given);
    }
}

// The unions that the declaration writes, as the application has them.
function collect(sources: GenericSources, found: mut<Parts>, row: Application, suppliers: List<Supplier>): void {
    const program: borrow<Program> = sources.program;
    const requirements: borrow<Requirements> = sources.requirements;
    for (const use of row.given) {
        if (program.types.kind(use.actual).same(kindUnion)) {
            found.given.insert(use.actual.position);
        }
    }
    for (let i: uint32 = 0; i < row.order.count(); i += 1) {
        const requirement: borrow<Requirement> = requirements.at(row.order.at(i));
        const subject = requirement.subject;
        if (
            is<Id<Remapped>>(subject) ||
            !is<Shape>(requirements.need(requirement.need).fact) ||
            !program.types.kind(subject).same(kindUnion) ||
            !unwritable(program, sources.definitions, subject)
        ) {
            continue;
        }
        const supplier: borrow<Supplier> = rowAt(suppliers, i);
        const union = is<FromTerm>(supplier) ? supplier.term : null;
        for (let j: uint32 = 0; j < program.types.memberCount(subject); j += 1) {
            const part = actualOf(program, program.types.member(subject, j), row.given);
            if (part === null || !program.types.kind(part).same(kindUnion)) {
                continue;
            }
            found.unions.insert(part.position);
            if (is<TypeId>(union) && !is<Native>(requirement.answer)) {
                found.add(program.types, union, part);
            }
        }
    }
}

// What the application gives for an alternative that is a parameter: E.
function actualOf(program: Program, member: TypeId, given: Argument[]): TypeId | null {
    const shape = program.types.at(member).shape;
    if (!is<Variable>(shape)) {
        return null;
    }
    for (const row of given) {
        if (row.declaration === shape.declaration.position && row.position === shape.position) {
            return row.actual;
        }
    }
    return null;
}

export function partsOf(sources: GenericSources, selected: Selection): Parts {
    const program: borrow<Program> = sources.program;
    const source: borrow<Definitions> = sources.definitions;
    const requirements: borrow<Requirements> = sources.requirements;
    let found = new Parts();
    for (let i: uint32 = 0; i < program.instances(); i += 1) {
        const id = new Id<InstanceKey>(i);
        const own = selected.facts.index.body(i) ? program.generic(id) : null;
        if (own === null) {
            continue;
        }
        const row = program.instance(id).application;
        let given: Argument[] = row.owner === null ? [] : argumentsOf(program, source, row.owner);
        for (let j: uint32 = 0; j < row.actuals.count; j += 1) {
            const actual = program.at(row.actuals, j);
            given.push(new Argument(actual, own.position, j, actual));
        }
        collect(sources, found, new Application(requirements.of(own), move(given)), requirements.instance(id));
    }
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        const own = program.types.open(type) ? null : typeOwner(program, source, type);
        if (own !== null) {
            const row = new Application(requirements.of(own), argumentsOf(program, source, type));
            collect(sources, found, row, requirements.type(null, type));
        }
    }
    return move(found);
}
