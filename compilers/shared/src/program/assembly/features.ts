import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { Operation } from "../../core/operations/operation.js";
import type { BodyRows } from "../../core/bodies/body.js";
import { Fillers } from "../../core/bodies/fillers.js";
import { Call, externalOfTarget } from "../../core/operations/call.js";
import { Not } from "../../core/operations/compute.js";
import { Choose } from "../../core/operations/control.js";
import { Borrow, Copy, Move, Pin, Write } from "../../core/operations/transfer.js";
import { type Constant, type ConstantId, TextConstant } from "../../core/storage/constant.js";
import type { ModuleConstantKey } from "../../core/storage/key.js";
import type { ClassLayout, Field } from "../../core/storage/layout.js";
import { type Place, type PlaceId, TargetStep, type Taken } from "../../core/storage/place.js";
import type { Slot } from "../../core/storage/slot.js";
import { chargePublication } from "../../diagnostics/dimensions.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type borrow, is, move, type mut, type uint32 } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import {
    type Kind,
    kindAbsence,
    kindArray,
    kindBoolean,
    kindNominal,
    kindRecord,
    kindUnion,
    kindFloat16,
    kindBFloat16,
    kindFloat32,
    kindFloat64,
    kindInt32,
    kindUInt32,
    kindInt64,
    kindUInt64,
    kindInt128,
    kindUInt128,
} from "../../types/domains/domains.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import { BodyList } from "../rows/body-list.js";
import { FeatureTest, KernelChecks, KernelPlan } from "../rows/kernel-checks.js";
import type { External } from "../rows/boundary.js";
import { written } from "../rows/order.js";
import type { Program, ProgramRows } from "../rows/program.js";

function numberFeature(kind: Kind): string | null {
    if (kind.same(kindInt128) || kind.same(kindUInt128)) {
        return "int128";
    }
    if (kind.same(kindInt64) || kind.same(kindUInt64)) {
        return "int64";
    }
    if (kind.same(kindFloat64)) {
        return "float64";
    }
    if (kind.same(kindFloat16)) {
        return "float16";
    }
    if (kind.same(kindBFloat16)) {
        return "bfloat16";
    }
    return null;
}

export function nativeFeatures(program: Program, item: External, plan: mut<KernelPlan>, guard: uint32): boolean {
    const device = item.rules.effects.device;
    if (device === null) {
        return false;
    }
    const required = device.feature;
    if (required !== null) {
        plan.require(required, guard);
    }
    const role = device.role;
    if (role === null || (role !== "atomic" && role !== "atomicBits")) {
        return true;
    }
    const owner = item.application.owner;
    if (owner === null || program.types.argumentCount(owner) === 0) {
        return false;
    }
    const kind = program.types.kind(program.types.argument(owner, 0));
    if (kind.same(kindInt32) || kind.same(kindUInt32)) {
        return true;
    }
    if (kind.same(kindInt64) || kind.same(kindUInt64)) {
        plan.require("atomic64", guard);
    } else if (role === "atomic" && kind.same(kindFloat32)) {
        plan.require("atomicFloat", guard);
    } else {
        return false;
    }
    return true;
}

// The representation itself must fit. A capture cannot borrow host storage. Only a device call can give a local slice.
export class DeviceTypes {
    private readonly program: borrow<Program, program>;
    plan: KernelPlan;
    private checked: PairIndex;

    constructor(program: Program) {
        this.program = program;
        this.plan = new KernelPlan();
        this.checked = new PairIndex();
    }

    private fields(this: mut<DeviceTypes>, type: TypeId, guard: uint32, pending: mut<IdList<TypeRow>>): boolean {
        const rows: borrow<ProgramRows> = this.program.rows;
        const layout: borrow<ClassLayout | null> = rows.classLayout(type);
        if (layout === null || layout.form.reference) {
            return false;
        }
        if (layout.form.category !== null) {
            if (!layout.form.device) {
                return false;
            }
            const feature = layout.form.deviceFeature;
            if (feature !== null) {
                this.plan.require(feature, guard);
            }
            // A native device value gives access to its other operations. Only an actual use of a field needs that field's features.
            return true;
        }
        const cleanup = rows.cleanup(type);
        if (cleanup !== null && cleanup.hook !== null) {
            return false;
        }
        for (let i: uint32 = 0; i < layout.fields.count; i += 1) {
            const field = rows.fields.at(rows.pool.at<Field>(layout.fields, i));
            if (!field.content.owned()) {
                return false;
            }
            pending.append(field.type);
        }
        return true;
    }

    accepts(this: mut<DeviceTypes>, root: TypeId, guard: uint32, site: Span, reports: mut<Reports>): boolean {
        let pending = new IdList<TypeRow>();
        pending.append(root);
        while (pending.count() !== 0) {
            const type = pending.pop();
            if (this.checked.insert(type.position, guard, 0) !== null) {
                continue;
            }
            if (!reports.admitWork(chargePublication, 1, site)) {
                return false;
            }
            const kind = this.program.types.kind(type);
            if (kind.numeric()) {
                const feature = numberFeature(kind);
                if (feature !== null) {
                    this.plan.require(feature, guard);
                }
            } else if (kind.same(kindNominal)) {
                if (!this.fields(type, guard, pending)) {
                    return false;
                }
            } else if (kind.same(kindArray)) {
                pending.append(this.program.types.argument(type, 0));
            } else if (kind.same(kindRecord)) {
                for (let i: uint32 = 0; i < this.program.types.argumentCount(type); i += 1) {
                    pending.append(this.program.types.argument(type, i));
                }
            } else if (kind.same(kindUnion)) {
                for (let i: uint32 = 0; i < this.program.types.alternativeCount(type); i += 1) {
                    pending.append(this.program.types.alternative(type, i));
                }
            } else if (!kind.same(kindAbsence) && !kind.same(kindBoolean)) {
                return false;
            }
        }
        return true;
    }
}

// Follow an unchanged value. Field selection, an indexed read or any second assignment ends the proof.
function whole(program: Program, rows: BodyRows, id: PlaceId): Taken | null {
    const place = rows.places.at(id);
    if (
        place.steps.count !== 0 &&
        (place.steps.count !== 1 || !is<TargetStep>(rows.steps.at(rows.pool.at(place.steps, 0))))
    ) {
        return null;
    }
    const root = place.root;
    return is<Id<ModuleConstantKey>>(root) ? program.rows.moduleConstants.at(root).value : root;
}

export function transferred(operation: Operation | null): PlaceId | null {
    if (is<Move>(operation)) {
        return operation.place;
    }
    if (is<Copy>(operation)) {
        return operation.place;
    }
    if (is<Borrow>(operation)) {
        return operation.place;
    }
    return is<Pin>(operation) ? operation.place : null;
}

function message(program: Program, rows: BodyRows, fillers: Fillers, call: Call): ConstantId | null {
    if (call.inputs.count === 0) {
        return null;
    }
    let value: Taken | null = rows.taken.at(rows.pool.at(call.inputs, call.inputs.count - 1));
    for (let step: uint32 = 0; step <= rows.slots.count(); step += 1) {
        if (value === null) {
            return null;
        }
        if (is<Id<Constant>>(value)) {
            const text = program.rows.constants.at(value);
            return is<TextConstant>(text) ? value : null;
        }
        const operation = fillers.only(value);
        if (is<Write>(operation)) {
            value = operation.value;
        } else {
            const source = transferred(operation);
            if (source === null) {
                return null;
            }
            value = whole(program, rows, source);
        }
    }
    return null;
}

function choice(
    program: Program,
    rows: BodyRows,
    fillers: Fillers,
    checks: KernelChecks,
    choose: Choose,
): FeatureTest | null {
    const test = choose.test;
    if (!is<Id<Place>>(test)) {
        return null;
    }
    let place = test;
    let positive = true;
    for (let step: uint32 = 0; step <= rows.slots.count(); step += 1) {
        const part = rows.places.at(place);
        const root = part.root;
        if (!is<Id<Slot>>(root) || part.steps.count !== 0) {
            return null;
        }
        let id = fillers.source(root);
        while (id !== null && step <= rows.slots.count()) {
            const op = rows.operations.at(id).operation;
            if (is<Call>(op)) {
                const literal = checks.literal(id);
                if (literal === null) {
                    return null;
                }
                const text = program.value(literal);
                return is<TextConstant>(text) ? new FeatureTest(text.value, positive) : null;
            }
            if (is<Write>(op)) {
                const value = op.value;
                if (!is<Id<Slot>>(value)) {
                    return null;
                }
                id = fillers.source(value);
                step += 1;
            } else {
                if (is<Not>(op)) {
                    const operand = op.operand;
                    if (!is<Id<Place>>(operand)) {
                        return null;
                    }
                    positive = !positive;
                    place = operand;
                } else {
                    const source = transferred(op);
                    if (source === null) {
                        return null;
                    }
                    place = source;
                }
                break;
            }
        }
        if (id === null) {
            return null;
        }
    }
    return null;
}

// A missing constant is diagnosed on the path to its use, so that the caller is available to the diagnostic.
export function inspectChoices(program: Program, body: uint32): KernelChecks {
    const bodies = new BodyList(program);
    const verified = bodies.code(program, body);
    const rows: borrow<BodyRows> = verified.body.rows;
    const fillers = new Fillers(rows);
    const order = written(rows, verified.body.root);
    let checks = new KernelChecks();
    for (let i: uint32 = 0; i < order.count(); i += 1) {
        const id = order.at(i);
        if (!verified.reached(id)) {
            continue;
        }
        const op = rows.operations.at(id).operation;
        if (is<Choose>(op)) {
            const decision = choice(program, rows, fillers, checks, op);
            if (decision !== null) {
                checks.noteChoice(id, decision);
            }
        } else if (is<Call>(op)) {
            const external = externalOfTarget(op.target);
            if (external === null) {
                continue;
            }
            const device = program.rows.externals.at(external).rules.effects.device;
            const role = device === null ? null : device.role;
            if (role === null || (role !== "has" && role !== "fail")) {
                continue;
            }
            const value = message(program, rows, fillers, op);
            if (value !== null) {
                checks.noteLiteral(id, value);
            }
        }
    }
    return move(checks);
}
