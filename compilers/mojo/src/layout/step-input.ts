import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { Call, type ExpressionKind } from "@core/bodies/expressions";
import { MachineTarget, Storage, storageEnd } from "@core/operations/machine";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import { type borrow, type ImplicitlyCopyable, is, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Host, type Invocation, Ordinary, type SelectedBody, type Target } from "@program/targets/control/bodies";
import { EndValue, EndOffer, EndRange } from "@program/targets/control/cleanup";
import type { Suspension, Use } from "@program/targets/control/events";
import { instanceTarget } from "@program/targets/parameters/dependence";
import { routineSubject, type Subject } from "@program/targets/parameters/subject";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { declaredPlace } from "./class.js";
import type { Layout } from "./layout.js";

// The declaration names the type in the signature. The closed type identifies the function at the call.
export class StepInput implements ImplicitlyCopyable {
    readonly declared: TypeId;
    readonly type: TypeId;

    constructor(declared: TypeId, type: TypeId) {
        this.declared = declared;
        this.type = type;
    }
}

class Application implements ImplicitlyCopyable {
    readonly id: InstanceId;
    readonly subject: Subject;
    constructor(id: InstanceId, subject: Subject) {
        this.id = id;
        this.subject = subject;
    }
}

// A declared type with the same positions can pass through a recursive call without substitution.
// A bare parameter can also cross a declaration boundary, with its actual argument in the caller.
export function forwarded(
    program: Program,
    caller: Subject,
    callee: Subject,
    key: InstanceKey,
    declared: TypeId,
): TypeId | null {
    const slot = callee.position(program, declared);
    const owner = key.owner;
    if (slot !== null) {
        if (slot >= callee.offset) {
            return program.types.argument(key.actuals, slot - callee.offset);
        }
        return owner === null ? null : program.types.argument(owner, slot);
    }
    const base = caller.owner;
    const other = callee.owner;
    if (owner === null || base === null || other === null || !base.same(other)) {
        return null;
    }
    for (let i: uint32 = 0; i < callee.count; i += 1) {
        if (callee.names(program, declared, i)) {
            const position = i >= callee.offset ? null : caller.position(program, program.types.argument(owner, i));
            if (position === null || position !== i) {
                return null;
            }
        }
    }
    return declared;
}

// Carry a typed release along direct generic calls. A step with a borrowed payload or an unnumbered executor end
// retains its exact signature, including the origins. A native sibling passes the runtime end.
export class StepInputs {
    private declared: Uint32Vector;
    private types: Uint32Vector;
    private fixed: PairIndex;

    constructor(program: Program, layout: Layout) {
        this.declared = zeros(program.instances());
        this.types = zeros(program.instances());
        this.fixed = new PairIndex();
        let candidates = zeros(program.instances());
        let pending: uint32 = 0;
        let numbered = new PairIndex();
        for (let i: uint32 = 0; i < program.instances(); i += 1) {
            if (!layout.demand.body(i)) {
                continue;
            }
            const id = new Id<InstanceKey>(i);
            const subject = routineSubject(program, layout.selected, id);
            if (subject.count === 0) {
                continue;
            }
            const body = layout.selected.body(i, new Host());
            if (body.canSuspend || !is<Ordinary>(body.form)) {
                continue;
            }
            const caller = new Application(id, subject);
            this.direct(program, layout, caller, body);
            if (this.storage(program, layout, caller, false)) {
                numbered.insert(layout.source.groups.routine(id).position, 0, 1);
            }
            candidates.replace(pending, i);
            pending += 1;
        }
        // A native end needs a function argument only if another application passes a numbered step.
        for (let i: uint32 = 0; i < pending; i += 1) {
            const id = new Id<InstanceKey>(candidates.at(i));
            if (this.at(id) === null && numbered.lookup(layout.source.groups.routine(id).position, 0) !== null) {
                const subject = routineSubject(program, layout.selected, id);
                this.storage(program, layout, new Application(id, subject), true);
            }
        }
        let changed = true;
        while (changed) {
            changed = false;
            for (let i: uint32 = 0; i < pending; i += 1) {
                const id = new Id<InstanceKey>(candidates.at(i));
                const subject = routineSubject(program, layout.selected, id);
                if (this.calls(program, layout, new Application(id, subject))) {
                    changed = true;
                }
            }
        }
    }

    at(id: InstanceId): StepInput | null {
        const name = this.declared.at(id.position);
        if (name === 0) {
            return null;
        }
        return new StepInput(new Id<TypeRow>(name - 1), new Id<TypeRow>(this.types.at(id.position)));
    }

    exact(id: InstanceId, position: uint32): boolean {
        return this.fixed.lookup(id.position, position) !== null;
    }

    private pin(this: mut<StepInputs>, program: Program, caller: Application, declared: TypeId): void {
        for (let i: uint32 = 0; i < caller.subject.count; i += 1) {
            if (caller.subject.names(program, declared, i)) {
                this.fixed.insert(caller.id.position, i, 1);
            }
        }
    }

    private offer(
        this: mut<StepInputs>,
        program: Program,
        layout: Layout,
        caller: Application,
        input: StepInput,
    ): boolean {
        if (!program.types.open(input.declared)) {
            return false;
        }
        const type = input.type;
        const other = this.at(caller.id);
        if (
            (layout.steps.at(type) === null &&
                layout.releasing.requiresPlan(type) &&
                !layout.standaloneEnd(program, type)) ||
            (layout.releaseLooped(type) && layout.steps.at(type) === null) ||
            layout.reads(type) ||
            layout.changes(type) ||
            other !== null
        ) {
            if (other === null || !other.declared.same(input.declared) || !other.type.same(type)) {
                this.pin(program, caller, input.declared);
            }
            return false;
        }
        this.declared.replace(caller.id.position, input.declared.position + 1);
        this.types.replace(caller.id.position, type.position);
        return true;
    }

    private direct(
        this: mut<StepInputs>,
        program: Program,
        layout: Layout,
        caller: Application,
        body: SelectedBody,
    ): void {
        const ends = body.endingUses();
        for (let i: uint32 = 0; i < rowCount(ends); i += 1) {
            const end = rowAt(ends, i);
            if (is<EndValue>(end)) {
                if (layout.typedEnd(end.type)) {
                    const declared = declaredPlace(program, layout.source, body, end.value);
                    if (declared !== null) {
                        if (end.hook === null) {
                            this.offer(program, layout, caller, new StepInput(declared, end.type));
                        } else {
                            this.pin(program, caller, declared);
                        }
                    }
                }
            } else if (is<EndRange>(end)) {
                const declared = body.binding(end.source).declared;
                // Storage removal already supplies the element at the call. A list removal ends the detached list.
                if (declared !== null && layout.typedEnd(end.element) && program.types.carrier(declared) === null) {
                    this.pin(program, caller, declared);
                }
            } else {
                const binding = body.binding(is<EndOffer>(end) ? end.value : end.binding);
                const declared = binding.declared;
                if (declared !== null && layout.typedEnd(binding.type)) {
                    this.offer(program, layout, caller, new StepInput(declared, binding.type));
                }
            }
        }
    }

    private storage(
        this: mut<StepInputs>,
        program: Program,
        layout: Layout,
        caller: Application,
        native: boolean,
    ): boolean {
        const body = layout.selected.body(caller.id.position, new Host());
        let offered = false;
        for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
            const row = body.expression(body.expressionRef(i));
            const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = row.kind;
            if (!row.reachable || !is<Call<Use, Invocation>>(kind)) {
                continue;
            }
            const target: borrow<Target> = kind.target.target;
            if (!is<MachineTarget>(target)) {
                continue;
            }
            const operation = target.operation;
            if (!is<Storage>(operation) || !operation.action.same(storageEnd)) {
                continue;
            }
            const carrier = program.types.carrier(target.type);
            if (carrier === null || layout.typedEnd(carrier.element) === native) {
                continue;
            }
            const source = layout.source.expression(caller.id, rowAt(kind.inputs, 0).expression);
            const open = source === null ? null : program.types.carrier(source);
            if (open !== null) {
                if (this.offer(program, layout, caller, new StepInput(open.element, carrier.element))) {
                    offered = true;
                }
            } else if (source !== null) {
                this.pin(program, caller, source);
            }
        }
        return offered;
    }

    private calls(this: mut<StepInputs>, program: Program, layout: Layout, caller: Application): boolean {
        const body = layout.selected.body(caller.id.position, new Host());
        let changed = false;
        for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
            const ref = body.expressionRef(i);
            const row = body.expression(ref);
            const target = row.reachable ? instanceTarget(row.kind) : null;
            const input = target === null ? null : this.at(target);
            if (target === null || input === null) {
                continue;
            }
            const key = layout.source.call(caller.id, ref);
            if (key === null) {
                continue;
            }
            const callee = routineSubject(program, layout.selected, target);
            const declared = forwarded(program, caller.subject, callee, key, input.declared);
            if (declared === null) {
                const owner = key.owner;
                if (owner !== null) {
                    this.pin(program, caller, owner);
                }
                for (let j: uint32 = 0; j < key.actuals.count; j += 1) {
                    this.pin(program, caller, program.types.argument(key.actuals, j));
                }
            } else if (this.offer(program, layout, caller, new StepInput(declared, input.type))) {
                changed = true;
            }
        }
        return changed;
    }
}
