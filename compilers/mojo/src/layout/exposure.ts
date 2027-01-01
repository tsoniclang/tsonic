import { PairIndex } from "@base/identity/pair-index";
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { Call, type ExpressionKind } from "@core/bodies/expressions";
import type { ExpressionRef } from "@core/bodies/structure";
import { MachineTarget, projection } from "@core/operations/machine";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import {
    ConstructorBody,
    Host,
    type Invocation,
    type SelectedBody,
    type Target,
} from "@program/targets/control/bodies";
import type { Suspension, Use } from "@program/targets/control/events";
import type { Definitions } from "@program/targets/definitions";
import { kindStaticValue } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { exposed, genericClass, type Generics } from "./generic.js";
import type { Layout } from "./layout.js";
import { plainType } from "./shape.js";

// What a body needs to know about the parameters of its class, before its members are grouped.
export class Exposures {
    // By instance and position in the class: the body depends on the native form of this argument.
    private marks: PairIndex;
    // By instance: one if the body cannot be written with the parameters.
    private closed: Uint32Vector;

    constructor(program: Program, layout: Layout, generics: Generics, source: Definitions, given: PairIndex) {
        const bodies = program.instances();
        this.marks = new PairIndex();
        this.closed = zeros(bodies);
        for (let i: uint32 = 0; i < bodies; i += 1) {
            const owner = genericOwner(program, i);
            if (owner !== null && layout.demand.body(i)) {
                this.collect(program, layout, generics, source, given, new Id<InstanceKey>(i), owner);
            }
        }
        let moved = true;
        while (moved) {
            moved = false;
            for (let i: uint32 = 0; i < bodies; i += 1) {
                const owner = genericOwner(program, i);
                if (owner !== null && layout.demand.body(i)) {
                    moved = this.calls(program, layout, source, new Id<InstanceKey>(i), owner) || moved;
                }
            }
        }
    }

    private collect(
        this: mut<Exposures>,
        program: Program,
        layout: Layout,
        generics: Generics,
        source: Definitions,
        given: PairIndex,
        id: InstanceId,
        owner: TypeId,
    ): void {
        const body = layout.selected.body(id.position, new Host());
        let marks = zeros(program.types.argumentCount(owner));
        for (let i: uint32 = 0; i < marks.count(); i += 1) {
            // The value of a static argument is written into the code.
            if (program.types.kind(program.types.argument(owner, i)).same(kindStaticValue)) {
                marks.replace(i, 1);
            }
        }
        const receiver = body.signature.receiver;
        // A partly moved receiver has a slot for each field. The constructor fills the fields of its own object.
        let closed =
            body.canSuspend ||
            (receiver !== null && body.binding(receiver).storage.partial && !is<ConstructorBody>(body.form));
        const result = source.result(id);
        closed = closed || !generics.written(program, layout, result, body.signature.result.type, null);
        if (result !== null && !body.signature.result.mode.owned()) {
            exposed(program, result, owner, marks, false);
        }
        for (let i: uint32 = 0; i < rowCount(body.bindings) && !closed; i += 1) {
            const row = rowAt(body.bindings, i);
            closed = !generics.written(program, layout, row.declared, row.type, null);
            if (row.declared !== null && !row.mode.owned()) {
                exposed(program, row.declared, owner, marks, false);
            }
        }
        for (let i: uint32 = 0; i < body.expressionCount() && !closed; i += 1) {
            const ref = body.expressionRef(i);
            const row = body.expression(ref);
            const declared = row.reachable ? source.expression(id, ref) : null;
            if (declared === null || !program.types.at(declared).open) {
                continue;
            }
            closed = !generics.written(program, layout, declared, row.type, null);
            // A number has no move of its own: its copy is the move of every other type.
            const gives = given.lookup(id.position, ref.position);
            const moves = gives !== null && (gives === 1 || (gives === 2 && plainType(program, row.type)));
            if (!supplied(layout, body, ref) && !moves) {
                exposed(program, declared, owner, marks, false);
            }
        }
        this.closed.replace(id.position, closed ? 1 : 0);
        for (let i: uint32 = 0; i < marks.count(); i += 1) {
            if (marks.at(i) !== 0) {
                this.marks.insert(id.position, i, 1);
            }
        }
    }

    // An argument of a call has the bound that the callee asks for.
    private calls(
        this: mut<Exposures>,
        program: Program,
        layout: Layout,
        source: Definitions,
        id: InstanceId,
        owner: TypeId,
    ): boolean {
        const body = layout.selected.body(id.position, new Host());
        let marks = zeros(program.types.argumentCount(owner));
        for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
            const ref = body.expressionRef(i);
            const row = body.expression(ref);
            const target = row.reachable ? instanceTarget(row.kind) : null;
            const key = target === null ? null : source.call(id, ref);
            if (target === null || key === null) {
                continue;
            }
            const inner = key.owner;
            for (let j: uint32 = 0; inner !== null && j < program.types.argumentCount(inner); j += 1) {
                if (this.at(target, j)) {
                    exposed(program, program.types.argument(inner, j), owner, marks, true);
                }
            }
            for (let j: uint32 = 0; j < program.instance(target).application.actuals.count; j += 1) {
                exposed(program, program.types.argument(key.actuals, j), owner, marks, true);
            }
        }
        let moved = false;
        for (let i: uint32 = 0; i < marks.count(); i += 1) {
            if (marks.at(i) !== 0 && this.marks.insert(id.position, i, 1) === null) {
                moved = true;
            }
        }
        return moved;
    }

    at(id: InstanceId, position: uint32): boolean {
        return this.marks.lookup(id.position, position) !== null;
    }

    refused(id: InstanceId): boolean {
        return this.closed.at(id.position) !== 0;
    }

    // Whether the body has the same text for every argument of its class.
    none(program: Program, id: InstanceId, owner: TypeId): boolean {
        for (let i: uint32 = 0; i < program.types.argumentCount(owner); i += 1) {
            if (this.at(id, i)) {
                return false;
            }
        }
        return !this.refused(id);
    }
}

export function genericOwner(program: Program, body: uint32): TypeId | null {
    const owner = program.instance(new Id<InstanceKey>(body)).application.owner;
    return owner !== null && genericClass(program, owner) ? owner : null;
}

function instanceTarget(kind: ExpressionKind<Use, Invocation, Suspension>): InstanceId | null {
    if (!is<Call<Use, Invocation>>(kind)) {
        return null;
    }
    const target: borrow<Target> = kind.target.target;
    return is<Id<InstanceKey>>(target) ? target : null;
}

// Whether the expression is a call that gives an owned value. Its text is the same for every type.
function supplied(layout: Layout, body: SelectedBody, ref: ExpressionRef): boolean {
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = body.expression(ref).kind;
    if (!is<Call<Use, Invocation>>(kind)) {
        return false;
    }
    const target: borrow<Target> = kind.target.target;
    if (is<MachineTarget>(target)) {
        return projection(target) === null;
    }
    return (
        is<Id<InstanceKey>>(target) && layout.selected.body(target.position, new Host()).signature.result.mode.owned()
    );
}
