// Which bodies the program writes. All applications of a generic function share one body with its parameters. An
// application keeps a body of its own, with closed types, only where C# cannot write the shared one.
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { Call, type ExpressionKind, FunctionValue } from "@core/bodies/expressions";
import type { ExpressionRef } from "@core/bodies/structure";
import type { ClosureKey, ExternalKey, InstanceKey } from "@core/storage/key";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import {
    Callable,
    DispatchSlot,
    Host,
    type Invocation,
    type SelectedBody,
    type Target,
} from "@program/targets/control/bodies";
import type { Suspension, Use } from "@program/targets/control/events";
import type { Definitions, Representatives } from "@program/targets/definitions";
import { instanceTarget } from "@program/targets/parameters/dependence";
import { routineSubject } from "@program/targets/parameters/subject";
import type { Selection } from "@program/targets/publication/select";
import { type Generics, spellable, typed } from "./generic.js";
import { Written } from "./scopes.js";

export class Routines {
    readonly groups: Representatives;
    // By instance: one if its body has closed types.
    private readonly closed: Uint32Vector;

    constructor(program: Program, selected: Selection, definitions: Definitions) {
        const count = program.instances();
        let closed = zeros(count);
        for (let i: uint32 = 0; i < count; i += 1) {
            const id = new Id<InstanceKey>(i);
            if (selected.facts.index.body(i) && !shared(program, selected, definitions, id)) {
                closed.replace(i, 1);
            }
        }
        // A caller with a parameter cannot name one of several closed bodies.
        let moved = true;
        while (moved) {
            moved = false;
            for (let i: uint32 = 0; i < count; i += 1) {
                if (
                    closed.at(i) === 0 &&
                    selected.facts.index.body(i) &&
                    callsClosed(program, selected, definitions, new Id<InstanceKey>(i), closed)
                ) {
                    closed.replace(i, 1);
                    moved = true;
                }
            }
        }
        let keys = zeros(count);
        let ranks = zeros(count);
        for (let i: uint32 = 0; i < count; i += 1) {
            if (closed.at(i) !== 0) {
                keys.replace(i, i + 1);
            }
            if (selected.facts.index.body(i)) {
                ranks.replace(i, rank(program, selected, new Id<InstanceKey>(i)));
            }
        }
        const types = program.types.count();
        this.groups = definitions.refine(zeros(types), keys, zeros(types), ranks);
        this.closed = move(closed);
    }

    // The number of the body that is written for this one.
    first(number: uint32): uint32 {
        return number < this.closed.count() ? this.groups.routine(new Id<InstanceKey>(number)).position : number;
    }

    open(number: uint32): boolean {
        return number < this.closed.count() && this.closed.at(number) === 0;
    }

    // A body for one application of a generic class stands beside its struct.
    separate(body: SelectedBody): boolean {
        return body.definition.owner !== null && this.closed.count() > body.number && this.closed.at(body.number) !== 0;
    }

    body(selected: Selection, number: uint32): borrow<SelectedBody, this | selected> {
        return number < this.closed.count()
            ? this.groups.written(selected, new Id<InstanceKey>(number))
            : selected.body(number, new Host());
    }
}

// The body with the most exits and ends comes first. It has every step that one of the others needs.
function rank(program: Program, selected: Selection, id: Id<InstanceKey>): uint32 {
    const subject = routineSubject(program, selected, id);
    let missing: uint32 = 0;
    for (let i: uint32 = 0; i < subject.count; i += 1) {
        if (!selected.facts.hasDuty(subject.actual(program, i))) {
            missing += 1;
        }
    }
    return selected.body(id.position, new Host()).signature.fails ? missing * 2 : missing * 2 + 1;
}

function shared(program: Program, selected: Selection, source: Definitions, id: Id<InstanceKey>): boolean {
    const subject = routineSubject(program, selected, id);
    if (subject.count === 0) {
        return true;
    }
    for (let i: uint32 = 0; i < subject.count; i += 1) {
        if (!typed(program, subject.actual(program, i))) {
            return false;
        }
    }
    const body = selected.body(id.position, new Host());
    if (!spellable(program, source, new Written(source.result(id), body.signature.result.type, 0))) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
        const row = rowAt(body.bindings, i);
        if (!spellable(program, source, new Written(row.declared, row.type, 0))) {
            return false;
        }
    }
    for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
        const ref = body.expressionRef(i);
        const row = body.expression(ref);
        if (!row.reachable) {
            continue;
        }
        if (
            !spellable(program, source, new Written(source.expression(id, ref), row.type, 0)) ||
            source.requirement(id, ref) !== null ||
            !callable(program, source, body, id, row.kind)
        ) {
            return false;
        }
    }
    return true;
}

// A native function, a function value and an interface have one closed bridge for each signature. A nested function is
// written once for each application of the outer one.
function callable(
    program: Program,
    source: Definitions,
    body: SelectedBody,
    id: Id<InstanceKey>,
    kind: ExpressionKind<Use, Invocation, Suspension>,
): boolean {
    if (is<FunctionValue<Use>>(kind)) {
        return false;
    }
    if (!is<Call<Use, Invocation>>(kind)) {
        return true;
    }
    const target: borrow<Target> = kind.target.target;
    if (!is<Id<ExternalKey> | Id<ClosureKey> | Callable | DispatchSlot>(target)) {
        return true;
    }
    const callee: borrow<Use | null> = kind.callee;
    const receiver: borrow<Use | null> = kind.receiver;
    if (callee !== null && dependent(program, source, id, callee.expression)) {
        return false;
    }
    if (receiver !== null && dependent(program, source, id, receiver.expression)) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(kind.inputs); i += 1) {
        if (dependent(program, source, id, rowAt(kind.inputs, i).expression)) {
            return false;
        }
    }
    return true;
}

function dependent(program: Program, source: Definitions, id: Id<InstanceKey>, ref: ExpressionRef): boolean {
    const declared = source.expression(id, ref);
    return declared !== null && program.types.open(declared);
}

function callsClosed(
    program: Program,
    selected: Selection,
    source: Definitions,
    id: Id<InstanceKey>,
    closed: Uint32Vector,
): boolean {
    if (routineSubject(program, selected, id).count === 0) {
        return false;
    }
    const body = selected.body(id.position, new Host());
    for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
        const ref = body.expressionRef(i);
        const row = body.expression(ref);
        const target = row.reachable ? instanceTarget(row.kind) : null;
        if (target === null || closed.at(target.position) === 0) {
            continue;
        }
        const key = source.call(id, ref);
        if (key === null) {
            return true;
        }
        const owner = key.owner;
        if (owner !== null && program.types.open(owner)) {
            return true;
        }
        for (let j: uint32 = 0; j < key.actuals.count; j += 1) {
            if (program.types.open(program.types.argument(key.actuals, j))) {
                return true;
            }
        }
    }
    return false;
}

// The type arguments that a call gives to the own parameters of a function.
export class CallArguments {
    owner: string[];
    own: string[];

    constructor() {
        this.owner = [];
        this.own = [];
    }
}

export function policyAt(generics: Generics, program: Program, callee: Id<InstanceKey>, position: uint32): boolean {
    const declaration = program.rows.generic(callee);
    return declaration !== null && generics.policies.has(declaration.position, position);
}
