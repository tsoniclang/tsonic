import { selectedFacts } from "../program/selected-facts.tsonic.js";
// Uses in the closed bodies of the client. The identity is the source declaration,
// so a different imported name or a second generic instance makes no difference.
import { Id } from "../../src/base/identity/id.js";
import type { BodyRows } from "../../src/core/bodies/body.js";
import { bodyOfTarget, Call, externalOfTarget, SlotTarget } from "../../src/core/operations/call.js";
import { Arithmetic, Bound, Compare, Convert, Not, Test, Unary } from "../../src/core/operations/compute.js";
import { Choose } from "../../src/core/operations/control.js";
import { ClosureKey, InstanceKey } from "../../src/core/storage/key.js";
import type { Operation } from "../../src/core/operations/operation.js";
import type { Origin } from "../../src/core/storage/origin.js";
import {
    FieldStep,
    type Operand,
    type Place,
    type PlaceId,
    SharedStep,
    stepType,
} from "../../src/core/storage/place.js";
import type { Action } from "../../src/core/bodies/release.js";
import { endType } from "../../src/core/bodies/accesses.js";
import type { Slot } from "../../src/core/storage/slot.js";
import { Split } from "../../src/core/operations/split.js";
import { Borrow, Copy, Move, Write } from "../../src/core/operations/transfer.js";
import { type borrow, Error, is, move, type mut, type uint32 } from "../../src/platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../src/platform/list.js";
import { written } from "../../src/program/rows/order.js";
import { type Choice, SelectionIssue } from "../../src/program/targets/selection/facts.js";
import type { Program } from "../../src/program/rows/program.js";
import type { TypeId } from "../../src/types/rows/type-rows.js";

class Use {
    readonly instance: string;
    readonly module: string;
    readonly start: uint32;
    // An interface keeps the declaration of its header and an ordered list of slots.
    readonly slot: uint32 | null;
    readonly indirect: boolean;

    constructor(instance: string, module: string, start: uint32, slot: uint32 | null, indirect: boolean) {
        this.instance = instance;
        this.module = module;
        this.start = start;
        this.slot = slot;
        this.indirect = indirect;
    }
}

function add(uses: mut<List<Use>>, program: Program, origin: Origin, slot: uint32 | null, indirect: boolean): void {
    const site = program.site(origin);
    const owner = program.rows.modules.at(site.module);
    appendRow(uses, new Use(owner.packageInstance, owner.name, site.start, slot, indirect));
}

function call(uses: mut<List<Use>>, program: Program, rows: BodyRows, operation: Call, indirect: boolean): void {
    const target = operation.target;
    const instance = bodyOfTarget(target);
    const external = externalOfTarget(target);
    if (is<Id<InstanceKey>>(instance)) {
        add(uses, program, program.rows.instances.at(instance).origin, null, indirect);
    } else if (external !== null) {
        add(uses, program, program.rows.externals.at(external).origin, null, indirect);
    } else if (!indirect && is<SlotTarget>(target)) {
        const receiver = rows.taken.at(rows.pool.at(operation.inputs, 0));
        if (!is<Id<Slot>>(receiver)) {
            return;
        }
        const layout = program.rows.interfaceLayout(rows.slots.at(receiver).type);
        if (layout !== null) {
            add(uses, program, layout.origin, target.position, false);
        }
    }
}

function field(uses: mut<List<Use>>, program: Program, type: TypeId, position: uint32): void {
    const fields = program.rows.fieldsOf(type);
    if (fields === null) {
        return;
    }
    const origin = program.rows.fields.at(program.rows.pool.at(fields, position)).origin;
    if (origin !== null) {
        add(uses, program, origin, null, false);
    }
}

function place(uses: mut<List<Use>>, program: Program, rows: BodyRows, id: PlaceId): void {
    const value = rows.places.at(id);
    const root = value.root;
    let type: TypeId;
    if (is<Id<Slot>>(root)) {
        type = rows.slots.at(root).type;
    } else {
        const item = program.rows.moduleConstants.at(root);
        add(uses, program, item.origin, null, false);
        type = item.type;
    }
    for (let i: uint32 = 0; i < value.steps.count; i += 1) {
        const step = rows.steps.at(rows.pool.at(value.steps, i));
        if (is<FieldStep>(step)) {
            field(uses, program, type, step.position);
        }
        if (is<SharedStep>(step)) {
            for (let j: uint32 = 0; j < step.fields.count; j += 1) {
                const part = rows.members.at(rows.pool.at(step.fields, j));
                const index = part.position;
                if (index !== null) {
                    field(uses, program, part.member, index);
                }
            }
        }
        type = stepType(step);
    }
}

function operand(uses: mut<List<Use>>, program: Program, rows: BodyRows, value: Operand): void {
    if (is<Id<Place>>(value)) {
        place(uses, program, rows, value);
    }
}

// Only the operations that read or write a place. The verifier also makes places
// for automatic release, which is not a client reading each field of the value.
function visit(uses: mut<List<Use>>, program: Program, rows: BodyRows, op: Operation): void {
    if (is<Move>(op)) {
        place(uses, program, rows, op.place);
    } else if (is<Copy>(op)) {
        place(uses, program, rows, op.place);
    } else if (is<Borrow>(op)) {
        place(uses, program, rows, op.place);
    } else if (is<Write>(op)) {
        place(uses, program, rows, op.place);
    } else if (is<Test>(op)) {
        place(uses, program, rows, op.place);
    } else if (is<Not>(op)) {
        operand(uses, program, rows, op.operand);
    } else if (is<Convert>(op)) {
        operand(uses, program, rows, op.operand);
    } else if (is<Unary>(op)) {
        operand(uses, program, rows, op.operand);
    } else if (is<Choose>(op)) {
        operand(uses, program, rows, op.test);
    } else if (is<Split>(op)) {
        operand(uses, program, rows, op.at);
    } else if (is<Arithmetic>(op)) {
        operand(uses, program, rows, op.left);
        operand(uses, program, rows, op.right);
    } else if (is<Compare>(op)) {
        operand(uses, program, rows, op.left);
        operand(uses, program, rows, op.right);
    } else if (is<Bound>(op)) {
        operand(uses, program, rows, op.index);
        operand(uses, program, rows, op.length);
    }
}

export function clientUses(program: Program, client: string): List<Use> {
    let result = createList<Use>();
    if (program.main === null) {
        return move(result);
    }
    const selection = selectedFacts(program, createList<Choice>());
    if (is<SelectionIssue>(selection)) {
        throw new Error("Expected the application entry");
    }
    for (let i: uint32 = 0; i < rowCount(selection.demand); i += 1) {
        const use = rowAt(selection.demand, i);
        if (use.reason !== "Code") {
            continue;
        }
        const subject = use.subject;
        if (!is<Id<InstanceKey> | Id<ClosureKey>>(subject)) {
            continue;
        }
        const number = is<Id<InstanceKey>>(subject)
            ? selection.bodies.instance(subject)
            : selection.bodies.closure(subject);
        const direct = program.module(use.home).packageInstance === client;
        const code = selection.bodies.code(program, number);
        const rows: borrow<BodyRows> = code.body.rows;
        const order = written(rows, code.body.root);
        for (let j: uint32 = 0; j < order.count(); j += 1) {
            if (!code.reached(order.at(j))) {
                continue;
            }
            const op = rows.operations.at(order.at(j)).operation;
            if (is<Call>(op)) {
                call(result, program, rows, op, !direct);
            } else if (direct) {
                visit(result, program, rows, op);
            }
        }
        if (!direct) {
            continue;
        }
        for (let j: uint32 = 0; j < code.actionCount(); j += 1) {
            const type = endType(code.body, code.facts, code.action(new Id<Action>(j)).work);
            if (type === null) {
                continue;
            }
            const cleanup = program.rows.cleanup(type);
            if (cleanup === null) {
                continue;
            }
            const hook = cleanup.hook;
            if (hook !== null) {
                add(result, program, program.rows.instances.at(hook).origin, null, false);
            }
        }
    }
    return move(result);
}
