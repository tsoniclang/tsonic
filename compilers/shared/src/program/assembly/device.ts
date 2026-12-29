import {
    listLen,
    ListAction,
    MachineTarget,
    ReplaceValue,
    SliceAction,
    listSwap,
} from "../../core/operations/machine.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { BodyRows } from "../../core/bodies/body.js";
import { Inputs, resultOf } from "../../core/bodies/inputs.js";
import { blocksOf } from "../../core/bodies/walk.js";
import { InterfaceBuild, Join, Quoted } from "../../core/operations/build.js";
import { Call, externalOfTarget, SlotTarget } from "../../core/operations/call.js";
import { OpenCompute } from "../../core/operations/compute.js";
import {
    Advance,
    Await,
    Background,
    Choose,
    Element,
    Leave,
    Protect,
    Start,
    ThrowExit,
    Yield,
} from "../../core/operations/control.js";
import type { Operation, OperationId } from "../../core/operations/operation.js";
import { Borrow, Copy, Move, Write } from "../../core/operations/transfer.js";
import { Block } from "../../core/storage/block.js";
import {
    AbsentConstant,
    AggregateConstant,
    FilledConstant,
    ScalarConstant,
    StaticConstant,
    TextConstant,
} from "../../core/storage/constant.js";
import type { SlotId } from "../../core/storage/slot.js";
import { issueKERNEL01, issueKERNEL02, issueKERNEL06 } from "../../diagnostics/codes.js";
import { chargePublication, chargeSpecialization } from "../../diagnostics/dimensions.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import {
    type borrow,
    type ImplicitlyCopyable,
    is,
    move,
    type mut,
    type origins,
    type owned,
    type uint32,
} from "../../platform/core.js";
import { appendRow, createList, editRow, type List, popRow, rowAt, rowCount } from "../../platform/list.js";
import type { Span } from "../../source/span.js";
import { kindArray, kindCallable, kindSlice, kindString } from "../../types/domains/domains.js";
import { FeatureTest, KernelPlan } from "../rows/kernel-checks.js";
import { Operands } from "../rows/operands.js";
import type { Program } from "../rows/program.js";
import { DeviceTypes, inspectChoices, nativeFeatures } from "./features.js";
import { argument } from "../rows/function-source.js";
import { StorageInput, traceStorage, Visits } from "./storage.js";
import { uniform } from "./uniformity.js";

class Use implements ImplicitlyCopyable {
    readonly guard: uint32;
    readonly text: boolean;
    readonly site: Span;

    constructor(guard: uint32, text: boolean, site: Span) {
        this.guard = guard;
        this.text = text;
        this.site = site;
    }
}

class Guarded implements ImplicitlyCopyable {
    readonly block: Block;
    readonly guard: uint32;

    constructor(block: Block, guard: uint32) {
        this.block = block;
        this.guard = guard;
    }
}

function enter(stack: mut<List<Guarded>>, plan: mut<KernelPlan>, block: Block, test: FeatureTest, guard: uint32): void {
    const next = plan.guard(guard, test.name, test.positive);
    if (next !== null) {
        appendRow(stack, new Guarded(block, next));
    }
}

function permitted(program: Program, operation: Operation): boolean {
    if (is<Advance>(operation)) {
        return is<Element>(operation.item);
    }
    if (is<Await | Background | Start | Yield | Protect | Join | InterfaceBuild | OpenCompute | Quoted>(operation)) {
        return false;
    }
    if (is<Leave>(operation)) {
        return !is<ThrowExit>(operation.exit);
    }
    if (!is<Call>(operation)) {
        return true;
    }
    const target = operation.target;
    if (is<SlotTarget>(target)) {
        return false;
    }
    if (!is<MachineTarget>(target)) {
        return true;
    }
    const action = target.operation;
    if (is<ReplaceValue>(action)) {
        return true;
    }
    const kind = program.types.kind(target.type);
    if (!kind.same(kindArray) && !kind.same(kindSlice)) {
        return false;
    }
    return (
        is<SliceAction>(action) ||
        (is<ListAction>(action) && (listLen.same(action.action) || listSwap.same(action.action)))
    );
}

// The calls in a body use that body's static bindings. The storage path and feature guard also depend on its caller.
// The emitter writes a separate closed kernel for each reachable set of answers.
function variants(
    plan: KernelPlan,
    answers: mut<Uint32Vector>,
    depth: uint32,
    site: Span,
    reports: mut<Reports>,
): boolean {
    if (!reports.checkDepth(chargeSpecialization, depth, site)) {
        return false;
    }
    if (!reports.admitWork(chargePublication, rowCount(plan.queries), site)) {
        return false;
    }
    const index = plan.question(answers);
    if (index === null) {
        if (reports.takeInstance()) {
            return true;
        }
        reports.instanceLimit(site, createList<Span>());
        return false;
    }
    answers.replace(index, 1);
    if (!variants(plan, answers, depth + 1, site, reports)) {
        return false;
    }
    answers.replace(index, 2);
    if (!variants(plan, answers, depth + 1, site, reports)) {
        return false;
    }
    answers.replace(index, 0);
    return true;
}

class Inspection {
    private visits: origins<Visits, program | bindings>;
    private types: origins<DeviceTypes, program>;
    private storage: List<StorageInput>;
    private inputs: Inputs;
    private operands: Operands;
    private readonly program: borrow<Program, program>;
    private readonly bindings: borrow<Bindings, bindings>;

    constructor(program: Program, bindings: Bindings, launch: uint32) {
        this.program = program;
        this.bindings = bindings;
        this.visits = new Visits(program, bindings, launch);
        this.storage = createList<StorageInput>();
        this.types = new DeviceTypes(program);
        this.inputs = new Inputs();
        this.operands = new Operands();
    }

    private captures(this: mut<Inspection>, reports: mut<Reports>): boolean {
        const launch = rowAt(this.program.kernels.launches, this.visits.launch);
        for (let i: uint32 = 0; i < rowCount(launch.captures); i += 1) {
            const capture = rowAt(launch.captures, i);
            const source = rowAt(this.program.kernels.functions, capture.fixed);
            const code = this.visits.bodies.code(this.program, source.owner);
            const slot = code.body.rows.slots.at(capture.value);
            const site = this.bindings.syntax().span(capture.use.node);
            if (!slot.content.mutable() && this.types.accepts(capture.type, 0, site, reports)) {
                continue;
            }
            return !reports.stopped() && this.visits.refuse(issueKERNEL01, capture.use, 0, reports);
        }
        return true;
    }

    private slot(this: mut<Inspection>, rows: BodyRows, id: SlotId, use: Use, reports: mut<Reports>): boolean {
        const item = rows.slots.at(id);
        const kind = this.program.types.kind(item.type);
        if (kind.same(kindCallable)) {
            return true;
        }
        if (kind.same(kindString)) {
            return use.text;
        }
        if (kind.same(kindSlice)) {
            return (
                !item.content.owned() &&
                this.types.accepts(this.program.types.argument(item.type, 0), use.guard, use.site, reports)
            );
        }
        return this.types.accepts(item.type, use.guard, use.site, reports);
    }

    private values(this: mut<Inspection>, rows: BodyRows, op: Operation, use: Use, reports: mut<Reports>): boolean {
        const literal = use.text;
        const site = use.site;
        const guard = use.guard;
        const result = resultOf(op);
        if (result !== null && !this.slot(rows, result, use, reports)) {
            return false;
        }
        this.inputs.read(rows, op);
        for (let i: uint32 = 0; i < this.inputs.count(); i += 1) {
            const slot = this.inputs.at(i).slot;
            if (!this.slot(rows, slot, use, reports)) {
                return false;
            }
        }
        this.operands.read(rows, op);
        for (let i: uint32 = 0; i < this.operands.values.count(); i += 1) {
            const constant = this.program.rows.constants.at(this.operands.values.at(i));
            if (is<TextConstant>(constant)) {
                if (!literal) {
                    return false;
                }
            } else {
                const type = is<ScalarConstant>(constant)
                    ? constant.type
                    : is<AggregateConstant>(constant)
                      ? constant.type
                      : is<AbsentConstant>(constant)
                        ? constant.type
                        : is<FilledConstant>(constant)
                          ? constant.type
                          : is<StaticConstant>(constant)
                            ? constant.type
                            : null;
                if (type !== null && !this.types.accepts(type, guard, site, reports)) {
                    return false;
                }
            }
        }
        for (let i: uint32 = 0; i < this.operands.globals.count(); i += 1) {
            const type = this.program.rows.moduleConstants.at(this.operands.globals.at(i)).type;
            if (literal && this.program.types.kind(type).same(kindString)) {
                continue;
            }
            if (!this.types.accepts(type, guard, site, reports)) {
                return false;
            }
        }
        return true;
    }

    private apply(
        this: mut<Inspection>,
        index: uint32,
        id: OperationId,
        guard: uint32,
        reports: mut<Reports>,
    ): boolean {
        const instance = rowAt(this.program.kernels.devices, this.visits.at(index).device);
        const rows: borrow<BodyRows> = this.visits.bodies.code(this.program, instance.body).body.rows;
        const origin = rows.operations.at(id).origin;
        const op = rows.operations.at(id).operation;
        if (!is<Call>(op)) {
            return false;
        }
        const external = externalOfTarget(op.target);
        if (external === null) {
            if (!is<MachineTarget>(op.target) && instance.calls.lookup(id.position, 0) === null) {
                return this.visits.refuse(issueKERNEL02, origin, index, reports);
            }
            this.visits.follow(index, id, guard, 0);
            return true;
        }
        const item = this.program.rows.externals.at(external);
        const device = item.rules.effects.device;
        if (device === null || !nativeFeatures(this.program, item, this.types.plan, guard)) {
            return this.visits.refuse(issueKERNEL02, origin, index, reports);
        }
        this.types.plan.noteCall(this.visits.at(index).device, id);
        if (item.deviceBody !== null) {
            if (instance.calls.lookup(id.position, 0) === null) {
                return this.visits.refuse(issueKERNEL02, origin, index, reports);
            }
            this.visits.follow(index, id, guard, 0);
        } else {
            for (let i: uint32 = 0; i < op.inputs.count; i += 1) {
                this.visits.follow(index, id, guard, i + 1);
            }
        }
        const role = device.role;
        if (role === null) {
            return true;
        }
        if (role === "has" || role === "fail") {
            const literal = instance.checks.literal(id);
            if (literal === null) {
                return this.visits.refuse(issueKERNEL06, origin, index, reports);
            }
            const text = this.program.value(literal);
            if (!is<TextConstant>(text)) {
                return this.visits.refuse(issueKERNEL06, origin, index, reports);
            }
            if (role === "has") {
                this.types.plan.query(text.value, guard);
            }
        } else if (role === "read" || role === "write" || role === "cells") {
            const input: uint32 = item.signature.receiver ? 1 : 0;
            if (input >= op.inputs.count) {
                return this.visits.refuse(issueKERNEL02, origin, index, reports);
            }
            const value = argument(rows, op, input);
            appendRow(this.storage, new StorageInput(index, value, role, guard, origin));
        }
        return true;
    }

    private visit(this: mut<Inspection>, program: Program, index: uint32, reports: mut<Reports>): boolean {
        const step = this.visits.at(index);
        const instance = rowAt(program.kernels.devices, step.device);
        const code = this.visits.bodies.code(program, instance.body);
        const rows: borrow<BodyRows> = code.body.rows;
        if (!reports.admitWork(chargePublication, 1 + rows.operations.count(), this.visits.site(index))) {
            return false;
        }
        let pending = createList<Guarded>();
        appendRow(pending, new Guarded(code.body.root, step.guard));
        while (rowCount(pending) !== 0) {
            const current = popRow(pending);
            const block = current.block;
            const guard = current.guard;
            if (block.count === 0) {
                continue;
            }
            const id = rows.operation(block, 0);
            if (block.count > 1) {
                appendRow(pending, new Guarded(new Block(block.first + 1, block.count - 1), guard));
            }
            if (!code.reached(id)) {
                continue;
            }
            this.visits.mark(index, id, guard);
            const row = rows.operations.at(id);
            const op = row.operation;
            const site = this.bindings.syntax().span(row.origin.node);
            if (is<Call>(op) && !this.apply(index, id, guard, reports)) {
                return false;
            }
            const text = instance.checks.literal(id) !== null || is<Write | Borrow | Copy | Move>(op);
            if (!permitted(this.program, op) || !this.values(rows, op, new Use(guard, text, site), reports)) {
                return !reports.stopped() && this.visits.refuse(issueKERNEL02, row.origin, index, reports);
            }
            const choice = instance.checks.choice(id);
            if (choice !== null && is<Choose>(op)) {
                enter(pending, this.types.plan, op.no, new FeatureTest(choice.name, !choice.positive), guard);
                enter(pending, this.types.plan, op.yes, choice, guard);
            } else {
                const blocks = blocksOf(op);
                for (let i = rowCount(blocks); i > 0; i -= 1) {
                    appendRow(pending, new Guarded(rowAt(blocks, i - 1), guard));
                }
            }
        }
        return true;
    }

    inspect(this: mut<Inspection>, program: Program, reports: mut<Reports>): boolean {
        if (!this.captures(reports)) {
            return false;
        }
        for (let index: uint32 = 0; index < this.visits.count(); index += 1) {
            if (!this.visit(program, index, reports)) {
                return false;
            }
        }
        if (!traceStorage(this.visits, this.storage, this.types.plan, reports)) {
            return false;
        }
        if (!uniform(this.visits, reports)) {
            return false;
        }
        const size = rowCount(this.types.plan.queries);
        if (size === 0) {
            return true;
        }
        let answers = zeros(size);
        return variants(this.types.plan, answers, 0, this.visits.site(0), reports);
    }

    finish(this: owned<Inspection>, devices: mut<Uint32Vector>): KernelPlan {
        let seen = new PairIndex();
        for (let i: uint32 = 0; i < this.visits.count(); i += 1) {
            const device = this.visits.at(i).device;
            if (seen.insert(device, 0, 0) === null) {
                devices.append(device);
            }
        }
        const empty = new KernelPlan();
        const plan = move(this.types.plan);
        this.types.plan = move(empty);
        return move(plan);
    }
}

export function checkDevices(program: mut<Program>, bindings: Bindings, reports: mut<Reports>): boolean {
    for (let i: uint32 = 0; i < rowCount(program.kernels.devices); i += 1) {
        const body = rowAt(program.kernels.devices, i).body;
        const checks = inspectChoices(program, body);
        editRow(program.kernels.devices, i).checks = move(checks);
    }
    for (let i: uint32 = 0; i < rowCount(program.kernels.launches); i += 1) {
        let inspection = new Inspection(program, bindings, i);
        if (!inspection.inspect(program, reports)) {
            return false;
        }
        let devices = new Uint32Vector(0xffff_ffff);
        const plan = move(inspection).finish(devices);
        editRow(program.kernels.launches, i).devices = move(devices);
        editRow(program.kernels.launches, i).plan = move(plan);
    }
    return true;
}
