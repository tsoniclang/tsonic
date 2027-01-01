// Parts 8 §5 and 24 §2. Settle invocation and release premises
// without changing the exits or the ways recorded by verification.
import { PairIndex } from "../../../base/identity/pair-index.js";
import { Id } from "../../../base/identity/id.js";
import { Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import { Graph } from "../../../base/order/graph.js";
import { Slot } from "../../../core/storage/slot.js";
import type { Body } from "../../../core/bodies/body.js";
import { neverFails, type FailurePaths, type FailureStep, type Verified } from "../../../core/bodies/verified.js";
import { bodyOfTarget, Call, SlotTarget, ValueTarget } from "../../../core/operations/call.js";
import { cloneOf, machineFails, MachineTarget } from "../../../core/operations/machine.js";
import type { OperationId, OperationRow } from "../../../core/operations/operation.js";
import type { ExternalKey, InstanceKey } from "../../../core/storage/key.js";
import type { Requirement } from "../../../core/storage/layout.js";
import { type borrow, is, move, type mut, type owned, type uint32 } from "../../../platform/core.js";
import { kindCallable } from "../../../types/domains/domains.js";
import type { TypeId, TypeRow } from "../../../types/rows/type-rows.js";
import { BodyList } from "../../rows/body-list.js";
import type { DemandIndex } from "../../rows/demand.js";
import type { Program } from "../../rows/program.js";
import type { Outside } from "../../types/outside.js";
import type { TypeContents } from "../../types/type-contents.js";
import { type Dispatch, type Nodes, valueType } from "./dispatch.js";
import type { Context } from "./cycles.js";
import type { SelectedEnds } from "./ends.js";

// The native node is always marked. Leave unaccounted calls alone.
function premise(program: Program, nodes: Nodes, rows: Body, row: Call): uint32 {
    const target = row.target;
    const known = bodyOfTarget(target);
    if (known !== null) {
        return is<Id<InstanceKey>>(known) ? known.position : new BodyList(program).closure(known);
    }
    // A failed invocation and a failed shortening are separate verified
    // edges. The latter already carries the element release in FailureStep.
    if (is<MachineTarget>(target) && !machineFails(target.operation, row.inputs.count)) {
        const clone = cloneOf(target.operation);
        if (clone !== null) {
            return clone.position;
        }
    }
    if (is<ValueTarget>(target) && target.known === null) {
        const type = valueType(program, rows, target.callee);
        if (type !== null) {
            return nodes.value(type);
        }
    }
    if (is<SlotTarget>(target)) {
        const type = valueType(program, rows, rows.taken(rows.at(row.inputs, 0)));
        if (type !== null) {
            return nodes.requirement(program.requirementAt(type, target.position));
        }
    }
    return nodes.native;
}

// An implication has one or two premises. Process each premise once, even
// for recursive callers. Several implications can establish the same fact.
class Implications {
    private uses: Graph;
    private missing: Uint32Vector;
    private results: Uint32Vector;
    private known: Uint32Vector;
    private work: Uint32Vector;

    constructor(count: uint32) {
        this.uses = new Graph(count);
        this.missing = new Uint32Vector(0xffff_ffff);
        this.results = new Uint32Vector(0xffff_ffff);
        this.known = zeros(count);
        this.work = new Uint32Vector(0xffff_ffff);
    }

    mark(this: mut<Implications>, id: uint32): void {
        if (this.known.at(id) !== 0) {
            return;
        }
        this.known.replace(id, 1);
        this.work.append(id);
    }

    imply(this: mut<Implications>, source: uint32, also: uint32 | null, result: uint32): void {
        const index = this.results.count();
        this.uses.connect(source, index);
        if (also !== null) {
            this.uses.connect(also, index);
        }
        this.missing.append(also === null ? 1 : 2);
        this.results.append(result);
    }

    solve(this: owned<Implications>, count: uint32): Uint32Vector {
        while (this.work.count() !== 0) {
            const source = this.work.pop();
            for (let edge = this.uses.first(source); edge !== 0; edge = this.uses.next(edge)) {
                const index = this.uses.target(edge);
                const left = this.missing.at(index) - 1;
                this.missing.replace(index, left);
                if (left === 0) {
                    const result = this.results.at(index);
                    this.mark(result);
                }
            }
        }
        this.known.truncate(count);
        const none = zeros(0);
        const result = move(this.known);
        this.known = move(none);
        return move(result);
    }
}

function size(program: Program, bodies: BodyList, index: DemandIndex, first: uint32): uint32 {
    let count = first;
    for (let i: uint32 = 0; i < bodies.count; i += 1) {
        if (!index.body(i)) {
            continue;
        }
        const paths: borrow<FailurePaths | null> = bodies.code(program, i).facts.paths;
        if (paths !== null) {
            count += paths.count;
        }
    }
    return count;
}

// Retain the premise of each fallible call for the operation query.
class Premises {
    readonly nodes: Nodes;
    calls: PairIndex;

    constructor(nodes: Nodes) {
        this.nodes = nodes;
        this.calls = new PairIndex();
    }

    collect(this: mut<Premises>, program: Program, index: DemandIndex, number: uint32, code: Verified): void {
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            if (!code.fails(id)) {
                continue;
            }
            const op = code.body.row(id).operation;
            if (!is<Call>(op)) {
                continue;
            }
            const call = index.call(number, id, op);
            this.calls.insert(number, id.position, premise(program, this.nodes, code.body, call));
        }
    }

    at(number: uint32, id: OperationId): uint32 {
        return this.calls.lookup(number, id.position) ?? this.nodes.native;
    }
    trace(ends: SelectedEnds, number: uint32, code: Verified, base: uint32, proof: mut<Implications>): void {
        const paths: borrow<FailurePaths | null> = code.facts.paths;
        if (paths === null) {
            return;
        }
        proof.mark(base);
        for (let i: uint32 = 0; i < paths.steps.count(); i += 1) {
            const step = paths.steps.at(new Id<FailureStep>(i));
            const other = step.also;
            if (is<Id<Slot>>(other)) {
                if (!ends.emptyLocal(number, other)) {
                    proof.imply(base + step.from, this.nodes.release(code.body.slot(other).type), base + step.to);
                }
                continue;
            }
            if (is<Id<TypeRow>>(other)) {
                proof.imply(base + step.from, this.nodes.release(other), base + step.to);
                continue;
            }
            const also = other === null ? null : is<Id<OperationRow>>(other) ? this.at(number, other) : base + other;
            proof.imply(base + step.from, also, base + step.to);
        }
    }
}

function bodiesOf(
    context: Context,
    premises: mut<Premises>,
    ends: SelectedEnds,
    index: DemandIndex,
    proof: mut<Implications>,
): void {
    const program: borrow<Program> = context.program;
    const bodies: borrow<BodyList> = context.bodies;
    let base = premises.nodes.count;
    for (let i: uint32 = 0; i < bodies.count; i += 1) {
        if (!index.body(i)) {
            proof.mark(i);
            continue;
        }
        const code = bodies.code(program, i);
        premises.collect(program, index, i, code);
        const form = bodies.form(program, i);
        if (form.waits || form.yields) {
            continue;
        }
        if (code.facts.effect.same(neverFails)) {
            continue;
        }
        const paths: borrow<FailurePaths | null> = code.facts.paths;
        if (paths === null) {
            proof.mark(i);
        } else {
            premises.trace(ends, i, code, base, proof);
            proof.imply(base + 1, null, i);
            base += paths.count;
        }
    }
}

function suppliers(program: Program, dispatch: Dispatch, outside: Outside, proof: mut<Implications>): void {
    const nodes = dispatch.nodes;
    let given = zeros(nodes.count);
    for (let i: uint32 = 0; i < dispatch.count(); i += 1) {
        const target = dispatch.target(i);
        given.replace(target, 1);
        proof.imply(dispatch.source(i), null, target);
    }
    for (let i: uint32 = 0; i < program.externals(); i += 1) {
        const id = new Id<ExternalKey>(i);
        if (program.external(id).rules.effects.mayFail) {
            proof.mark(nodes.external(id));
        }
    }
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        if (!program.types.kind(type).same(kindCallable)) {
            continue;
        }
        const node = nodes.value(type);
        if (given.at(node) === 0 || program.types.open(type) || outside.crosses(type)) {
            proof.mark(node);
        }
    }
    for (let i: uint32 = 0; i < program.rows.requirements.count(); i += 1) {
        const id = new Id<Requirement>(i);
        const row = program.requirement(id).signature;
        const type = program.input(program.at(row.inputs, 0)).type;
        const node = nodes.requirement(id);
        if (given.at(node) === 0 || program.types.open(type) || outside.crosses(type)) {
            proof.mark(node);
        }
    }
}

// A hook can itself end a value. Keep the hook body, the release of its
// owner and each escape through cleanup in the same least fixed point.
function releases(
    program: Program,
    nodes: Nodes,
    contents: TypeContents,
    ends: SelectedEnds,
    proof: mut<Implications>,
): void {
    const ownedParts: borrow<Graph> = ends.owned();
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        if (ends.environmentFree(type)) {
            continue;
        }
        const release = nodes.release(type);
        if (!ends.closed(type) && contents.directFailure(type)) {
            const hook = contents.fallibleHook(type);
            if (hook !== null) {
                proof.imply(hook.position, null, release);
            } else {
                proof.mark(release);
            }
        }
        for (let edge = ownedParts.first(i); edge !== 0; edge = ownedParts.next(edge)) {
            const owner = new Id<TypeRow>(ownedParts.target(edge));
            if (!ends.environmentFree(owner)) {
                proof.imply(release, null, nodes.release(owner));
            }
        }
    }
}

export class Failures {
    private readonly premises: Premises;
    private readonly marks: Uint32Vector;

    constructor(context: Context, index: DemandIndex, dispatch: Dispatch, outside: Outside, ends: SelectedEnds) {
        const program: borrow<Program> = context.program;
        const bodies: borrow<BodyList> = context.bodies;
        const nodes = dispatch.nodes;
        let proof = new Implications(size(program, bodies, index, nodes.count));
        proof.mark(nodes.native);
        suppliers(program, dispatch, outside, proof);
        releases(program, nodes, context.contents, ends, proof);
        let premises = new Premises(nodes);
        bodiesOf(context, premises, ends, index, proof);
        this.premises = move(premises);
        this.marks = move(proof).solve(nodes.count);
    }

    body(number: uint32): boolean {
        return this.marks.at(number) !== 0;
    }
    release(type: TypeId): boolean {
        return this.marks.at(this.premises.nodes.release(type)) !== 0;
    }
    value(type: TypeId): boolean {
        return this.marks.at(this.premises.nodes.value(type)) !== 0;
    }
    requirement(id: Id<Requirement>): boolean {
        return this.marks.at(this.premises.nodes.requirement(id)) !== 0;
    }

    operation(program: Program, number: uint32, id: OperationId): boolean {
        const bodies = new BodyList(program);
        const code = bodies.code(program, number);
        return code.fails(id) && this.marks.at(this.premises.at(number, id)) !== 0;
    }
}
