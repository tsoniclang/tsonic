// The parameters whose policies have a member beside copy and end: a function of an interface or a chosen function.
import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import type { InstanceKey } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import { Host } from "@program/targets/control/bodies";
import type { Definitions } from "@program/targets/definitions";
import { type Dependence, instanceTarget } from "@program/targets/parameters/dependence";
import { routineSubject, type Subject } from "@program/targets/parameters/subject";
import type { Selection } from "@program/targets/publication/select";
import { Variable, type TypeId } from "@types/rows/type-rows";
import { applied } from "../class.js";
import type { AppliedPolicies } from "./applied.js";
import { boundArgument } from "./contracts.js";

// A call gives such a parameter a parameter of the caller, a closed type or an application of a class with one policy for
// all its applications. Any other type with a parameter in it, such as K[], has no policy with such a member.
export class Asking {
    // By declaration and position: the functions of an interface.
    private answered: PairIndex;
    // The functions with one body for each type.
    private chosen: PairIndex;
    policies: AppliedPolicies;

    constructor(program: Program, selected: Selection, source: Definitions, policies: owned<AppliedPolicies>) {
        this.answered = new PairIndex();
        this.chosen = new PairIndex();
        this.policies = move(policies);
        for (let i: uint32 = 0; i < program.instances(); i += 1) {
            if (!selected.facts.index.body(i)) {
                continue;
            }
            const id = new Id<InstanceKey>(i);
            const subject = routineSubject(program, selected, id);
            const body = selected.body(i, new Host());
            for (let j: uint32 = 0; j < body.expressionCount() && subject.count !== 0; j += 1) {
                const ref = body.expressionRef(j);
                const key = body.expression(ref).reachable ? source.requirement(id, ref) : null;
                if (key !== null) {
                    add(program, subject, key.owner, this.answered);
                }
            }
        }
        spread(program, selected, source, this.answered);
    }

    // Adds the functions that have one body for each type. Whether a parameter is new.
    choose(
        this: mut<Asking>,
        program: Program,
        selected: Selection,
        source: Definitions,
        dependence: Dependence,
    ): boolean {
        for (let i: uint32 = 0; i < program.instances(); i += 1) {
            const id = new Id<InstanceKey>(i);
            const callee = selected.facts.index.body(i) ? program.generic(id) : null;
            if (callee !== null && dependence.chosen(dependence.first(id))) {
                this.chosen.insert(callee.position, 0, 1);
            }
        }
        spread(program, selected, source, this.chosen);
        return this.chosen.count() !== 0;
    }

    // Whether C# has no policy for this argument.
    refuses(program: Program, declaration: uint32, position: uint32, actual: TypeId): boolean {
        if (!program.types.open(actual) || is<Variable>(program.types.at(actual).shape)) {
            return false;
        }
        return (
            this.chosen.lookup(declaration, position) !== null ||
            (this.answered.lookup(declaration, position) !== null && !this.policies.open(program, actual))
        );
    }

    // Whether a call gives such a type to one of the parameters.
    call(program: Program, target: Id<InstanceKey>, key: InstanceKey): boolean {
        const owner = key.owner;
        if (owner !== null && program.types.open(owner) && applied(program, owner)) {
            const declaration = program.types.nominalOwner(owner).position;
            for (let i: uint32 = 0; i < program.types.argumentCount(owner); i += 1) {
                if (this.refuses(program, declaration, i, program.types.argument(owner, i))) {
                    return true;
                }
            }
        }
        const callee = program.generic(target);
        for (let i: uint32 = 0; callee !== null && i < key.actuals.count; i += 1) {
            if (this.refuses(program, callee.position, i, program.types.argument(key.actuals, i))) {
                return true;
            }
        }
        return false;
    }
}

function add(program: Program, subject: Subject, type: TypeId, rows: mut<PairIndex>): void {
    const place = boundArgument(program, subject, type);
    if (place !== null && place.closed === null) {
        rows.insert(place.declaration, place.position, 1);
    }
}

// A parameter that goes to one of them is one too.
function spread(program: Program, selected: Selection, source: Definitions, rows: mut<PairIndex>): void {
    let last: uint32 = 0xffff_ffff;
    while (rows.count() !== last) {
        last = rows.count();
        for (let i: uint32 = 0; i < program.instances() && last !== 0; i += 1) {
            if (selected.facts.index.body(i)) {
                pass(program, selected, source, new Id<InstanceKey>(i), rows);
            }
        }
    }
}

function pass(
    program: Program,
    selected: Selection,
    source: Definitions,
    id: Id<InstanceKey>,
    rows: mut<PairIndex>,
): void {
    const subject = routineSubject(program, selected, id);
    if (subject.count === 0) {
        return;
    }
    const body = selected.body(id.position, new Host());
    for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
        const ref = body.expressionRef(i);
        const row = body.expression(ref);
        const target = row.reachable ? instanceTarget(row.kind) : null;
        const key = target === null ? null : source.call(id, ref);
        if (target === null || key === null) {
            continue;
        }
        const owner = key.owner;
        if (owner !== null && program.types.open(owner) && applied(program, owner)) {
            const declaration = program.types.nominalOwner(owner).position;
            for (let j: uint32 = 0; j < program.types.argumentCount(owner); j += 1) {
                if (rows.lookup(declaration, j) !== null) {
                    add(program, subject, program.types.argument(owner, j), rows);
                }
            }
        }
        const callee = program.generic(target);
        for (let j: uint32 = 0; callee !== null && j < key.actuals.count; j += 1) {
            if (rows.lookup(callee.position, j) !== null) {
                add(program, subject, program.types.argument(key.actuals, j), rows);
            }
        }
    }
}
