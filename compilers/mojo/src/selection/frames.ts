import { BindingRef } from "@core/bodies/structure";
import { Declare, type StatementKind } from "@core/bodies/statements";
import { type ExpressionKind, FunctionValue } from "@core/bodies/expressions";
import type { ClosureId, ClosureKey, ModuleConstantId } from "@core/storage/key";
import type { ItemDelivery, Suspension, Use, Location } from "@program/targets/control/events";
import {
    type Signature,
    type Invocation,
    Host,
    Task,
    SequenceBody,
    AsyncSequence,
    type SelectedBody,
    type Storage,
} from "@program/targets/control/bodies";
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { type borrow, Error, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { OutputOrder } from "./exports.js";
import type { ModuleId } from "@source/project";
import { kindSequence, produces } from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import type { Layout } from "../layout/layout.js";
import { concat } from "../platform/format.js";
import type { TakenNames } from "./taken.js";
import { loanForm, loanPointer } from "../layout/loan.js";
import { scalar } from "../layout/union.js";

// The arrow that a local names whose every use is a direct call. It never becomes a value of its function type.
export function directArrow(body: SelectedBody, id: BindingRef): ClosureId | null {
    const row = body.binding(id);
    const declaration = row.declaration;
    if (!row.storage.directCallOnly || declaration === null) {
        return null;
    }
    const kind: borrow<StatementKind<Use, Suspension, ItemDelivery>> = body.statement(declaration).kind;
    if (!is<Declare<Use>>(kind)) {
        return null;
    }
    const initial: borrow<Use | null> = kind.initial;
    if (initial === null) {
        return null;
    }
    const given = body.expression(initial.expression);
    const value: borrow<ExpressionKind<Use, Invocation, Suspension>> = given.kind;
    if (given.kernel !== null || !is<FunctionValue<Use>>(value)) {
        return null;
    }
    const target = value.functionId;
    return is<Id<ClosureKey>>(target) ? target : null;
}

// The module that steps and closes a frame by its number.
export const framesModule = "tsonic_frames";

// The frame of a body that waits or that gives a sequence.
export class FrameName implements ImplicitlyCopyable {
    // In `BodyList`.
    readonly body: uint32;
    // The module of the output with the frame.
    readonly module: ModuleId;
    // The struct, and the function with the code.
    readonly name: string;
    // The task or the sequence that a call gives.
    readonly result: TypeId;

    constructor(body: uint32, module: ModuleId, name: string, result: TypeId) {
        this.body = body;
        this.module = module;
        this.name = name;
        this.result = result;
    }
}

// Invert the supplied traversal at its creator. One body can also be
// emitted as a request frame with different grants. No origin search.
export class FrameOrigins {
    reads: Uint32Vector;
    changes: Uint32Vector;

    constructor(count: uint32) {
        this.reads = zeros(count * 2);
        this.changes = zeros(count * 2);
    }

    // Each body has a step record and possibly a smaller record for its inputs.
    index(body: uint32, inputs: boolean): uint32 {
        return inputs ? body * 2 + 1 : body * 2;
    }
    reading(body: uint32, inputs: boolean): boolean {
        return this.reads.at(this.index(body, inputs)) !== 0;
    }
    changing(body: uint32, inputs: boolean): boolean {
        return this.changes.at(this.index(body, inputs)) !== 0;
    }
}

// The frames of the program, with a number for each.
export class FrameNames {
    origins: FrameOrigins;
    private rows: List<FrameName>;
    private sources: Uint32Vector;
    // By body: its number, or zero.
    private positions: Uint32Vector;

    constructor(program: Program, order: OutputOrder, layout: Layout, names: mut<TakenNames>) {
        const count = layout.bodies.count + layout.selected.facts.kernels.hosts.count();
        this.origins = new FrameOrigins(count);
        this.rows = createList<FrameName>();
        this.positions = zeros(count);
        for (let i: uint32 = 0; i < order.bodies.count(); i += 1) {
            const number = order.bodies.at(i);
            if (!order.selection.facts.index.body(number)) {
                continue;
            }
            const body = order.selection.body(number, new Host());
            if (!needsFrame(body) && !is<Task>(body.form)) {
                continue;
            }
            const module = order.homes.at(i);
            const owner = body.definition.name ?? "continuation";
            const name = names.free(module.position, order.spelling.type(concat(owner, "_frame")));
            const row = new FrameName(number, module, name, body.signature.result.type);
            appendRow(this.rows, row);
            this.positions.replace(number, rowCount(this.rows));
            const result = program.types.argument(body.signature.result.type, 0);
            const key = this.origins.index(number, false);
            if (layout.reads(result)) {
                this.origins.reads.replace(key, 1);
            }
            if (layout.changes(result)) {
                this.origins.changes.replace(key, 1);
            }
            if (is<Id<ClosureKey>>(body.id) && rowCount(body.signature.captures) !== 0) {
                // The frame can hold the address of the environment.
                this.origins.changes.replace(key, 1);
            }
            for (let j: uint32 = 0; j < rowCount(body.bindings); j += 1) {
                const binding = rowAt(body.bindings, j);
                if (!frameField(body, j) || placeOnly(program, body, j)) {
                    continue;
                }
                const index = this.origins.index(number, false);
                if ((binding.mode.read() && !scalar(program.types.kind(binding.type))) || layout.reads(binding.type)) {
                    this.origins.reads.replace(index, 1);
                }
                if (binding.mode.mutable() || layout.changes(binding.type)) {
                    this.origins.changes.replace(index, 1);
                }
            }
        }
        this.sources = zeros(program.types.count());
        for (let position: uint32 = 0; position < order.externals.count(); position += 1) {
            const id = order.externals.at(position);
            const result = program.external(id).signature.result;
            if (program.types.kind(result).same(kindSequence)) {
                this.sources.replace(result.position, 1);
            }
        }
    }

    count(): uint32 {
        return rowCount(this.rows);
    }
    row(position: uint32): borrow<FrameName, this> {
        return rowAt(this.rows, position);
    }
    has(body: uint32): boolean {
        return this.positions.at(body) !== 0;
    }

    at(body: uint32): borrow<FrameName, this> {
        const position = this.positions.at(body);
        if (position === 0) {
            throw new Error("A body without a frame");
        }
        return this.row(position - 1);
    }

    // The number of the frame of a body. The first one has 1.
    number(body: uint32, host: uint32 | null): uint32 {
        const number = this.positions.at(body);
        if (number === 0) {
            throw new Error("A body without a selected frame");
        }
        return number;
    }

    // Every task publishes an answer. Only a synchronous sequence has its own entry.
    dispatched(program: Program, layout: Layout, position: uint32): boolean {
        const body = this.row(position).body;
        return layout.looped(body) || is<Task | AsyncSequence>(layout.selected.body(body, new Host()).form);
    }

    // An empty optional or an input can require a typed close without any local producer.
    closesInline(program: Program, layout: Layout): boolean {
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            const kind = program.types.kind(type);
            if (
                produces(kind) &&
                !kind.same(kindSequence) &&
                layout.demand.release(type) &&
                !layout.releaseLooped(type)
            ) {
                return true;
            }
        }
        return false;
    }

    stepped(program: Program, layout: Layout): boolean {
        if (layout.selected.facts.driver.install !== null) {
            return true;
        }
        for (let position: uint32 = 0; position < this.count(); position += 1) {
            if (this.dispatched(program, layout, position)) {
                return true;
            }
        }
        return this.closesInline(program, layout);
    }

    nativeSource(type: TypeId): boolean {
        return this.sources.at(type.position) !== 0;
    }

    // The generators of a type of a sequence.
    of(type: TypeId): List<uint32> {
        let result = createList<uint32>();
        for (let position: uint32 = 0; position < this.count(); position += 1) {
            const row = this.row(position);
            if (row.result.same(type)) {
                appendRow(result, position);
            }
        }
        return move(result);
    }
}

export function needsFrame(body: SelectedBody): boolean {
    return is<SequenceBody>(body.form) || is<AsyncSequence>(body.form) || (is<Task>(body.form) && body.canSuspend);
}

// The executor and environment already arrive as native arguments.
function suppliedAtStep(body: SelectedBody, position: uint32): boolean {
    for (let i: uint32 = 0; i < rowCount(body.signature.implicit); i += 1) {
        if (rowAt(body.signature.implicit, i).binding.position === position) {
            return true;
        }
    }
    return false;
}

export function inputFor(sig: Signature, position: uint32): BindingRef | null {
    for (let i: uint32 = 0; i < rowCount(sig.homes); i += 1) {
        const init = rowAt(sig.homes, i);
        if (init.home.position === position) {
            return init.input;
        }
    }
    const object = sig.receiver;
    if (object !== null && object.position === position) {
        return object;
    }
    for (let i: uint32 = 0; i < rowCount(sig.parameters); i += 1) {
        const input = rowAt(sig.parameters, i);
        if (input.position === position) {
            return input;
        }
    }
    return null;
}
function sameRoot(root: BindingRef | ModuleConstantId, owner: BindingRef): boolean {
    return is<BindingRef>(root) && root.position === owner.position;
}

// The loan of a whole list that has a place of its own in the frame. The frame names that place at every read.
export function placeOnly(program: Program, body: SelectedBody, position: uint32): boolean {
    const row = rowAt(body.bindings, position);
    const rights: borrow<Storage> = row.storage;
    if (row.name !== null || row.mode.owned() || row.mode.mutable() || rowCount(rights.support) === 0) {
        return false;
    }
    const root = rowAt(rights.support, 0).backing.root;
    if (!is<BindingRef>(root) || root.position === position) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(rights.support); i += 1) {
        const backing: borrow<Location> = rowAt(rights.support, i).backing;
        if (!sameRoot(backing.root, root) || rowCount(backing.path) !== 0) {
            return false;
        }
    }
    const owner = body.binding(root);
    if (!loanForm(program, row.type, false).same(loanPointer)) {
        return false;
    }
    return owner.mode.owned() && !owner.storage.partial && owner.type.same(row.type) && frameField(body, root.position);
}

export function frameField(body: SelectedBody, position: uint32): boolean {
    if (suppliedAtStep(body, position)) {
        return false;
    }
    if (rowAt(body.bindings, position).storage.suspended || inputFor(body.signature, position) !== null) {
        return true;
    }
    return captureIndex(body.signature, position) !== null;
}

export function captureIndex(sig: Signature, position: uint32): uint32 | null {
    for (let i: uint32 = 0; i < rowCount(sig.captures); i += 1) {
        if (rowAt(sig.captures, i).position === position) {
            return i;
        }
    }
    return null;
}
