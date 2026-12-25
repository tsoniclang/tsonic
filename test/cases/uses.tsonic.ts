// Uses in the closed bodies of the client. The identity is the source declaration,
// so a different imported name or a second generic instance makes no difference.
import { Id } from "../../src/base/id.js";
import type { BodyRows } from "../../src/core/body.js";
import { bodyOfTarget, Call, externalOfTarget, SlotTarget } from "../../src/core/call.js";
import { Arithmetic, Bound, Compare, Convert, Find, Not, Test, Unary } from "../../src/core/compute.js";
import { Choose } from "../../src/core/control.js";
import type { ClosureKey, InstanceKey } from "../../src/core/key.js";
import type { Operation, OperationRow } from "../../src/core/operation.js";
import type { Origin } from "../../src/core/origin.js";
import { FieldStep, type Operand, type Place, type PlaceId, SharedStep, stepType } from "../../src/core/place.js";
import type { Slot } from "../../src/core/slot.js";
import { Split } from "../../src/core/split.js";
import { Borrow, Copy, Move, Write } from "../../src/core/transfer.js";
import { type borrow, is, move, type mut, type uint32 } from "../../src/platform/core.js";
import { appendRow, createList, type List } from "../../src/platform/list.js";
import { BodyList } from "../../src/program/body-list.js";
import type { Program } from "../../src/program/program.js";
import type { TypeId } from "../../src/types/type-rows.js";

class Use {
    readonly instance: string;
    readonly module: string;
    readonly start: uint32;
    // An interface keeps the declaration of its header and an ordered list of slots.
    readonly slot: uint32 | null;

    constructor(instance: string, module: string, start: uint32, slot: uint32 | null) {
        this.instance = instance;
        this.module = module;
        this.start = start;
        this.slot = slot;
    }
}

function add(uses: mut<List<Use>>, program: Program, origin: Origin, slot: uint32 | null): void {
    const site = program.site(origin);
    const owner = program.rows.modules.at(site.module);
    appendRow(uses, new Use(owner.packageInstance, owner.name, site.start, slot));
}

function call(uses: mut<List<Use>>, program: Program, rows: BodyRows, operation: Call): void {
    const target = operation.target;
    const instance = bodyOfTarget(target);
    const external = externalOfTarget(target);
    if (is<Id<InstanceKey>>(instance)) add(uses, program, program.rows.instances.at(instance).origin, null);
    else if (external !== null) add(uses, program, program.rows.externals.at(external).origin, null);
    else if (is<SlotTarget>(target)) {
        const receiver = rows.taken.at(rows.pool.at(operation.inputs, 0));
        if (!is<Id<Slot>>(receiver)) return;
        const layout = program.rows.interfaceLayout(rows.slots.at(receiver).type);
        if (layout !== null) add(uses, program, layout.origin, target.position);
    }
}

function field(uses: mut<List<Use>>, program: Program, type: TypeId, position: uint32): void {
    const fields = program.rows.fieldsOf(type);
    if (fields === null) return;
    const origin = program.rows.fields.at(program.rows.pool.at(fields, position)).origin;
    if (origin !== null) add(uses, program, origin, null);
}

function place(uses: mut<List<Use>>, program: Program, rows: BodyRows, id: PlaceId): void {
    const value = rows.places.at(id);
    const root = value.root;
    let type: TypeId;
    if (is<Id<Slot>>(root)) type = rows.slots.at(root).type;
    else {
        const item = program.rows.moduleConstants.at(root);
        add(uses, program, item.origin, null);
        type = item.type;
    }
    for (let i: uint32 = 0; i < value.steps.count; i += 1) {
        const step = rows.steps.at(rows.pool.at(value.steps, i));
        if (is<FieldStep>(step)) field(uses, program, type, step.position);
        if (is<SharedStep>(step)) {
            for (let j: uint32 = 0; j < step.fields.count; j += 1) {
                const part = rows.members.at(rows.pool.at(step.fields, j));
                const index = part.position;
                if (index !== null) field(uses, program, part.member, index);
            }
        }
        type = stepType(step);
    }
}

function operand(uses: mut<List<Use>>, program: Program, rows: BodyRows, value: Operand): void {
    if (is<Id<Place>>(value)) place(uses, program, rows, value);
}

// Only the operations that read or write a place. The verifier also makes places
// for automatic release, which is not a client reading each field of the value.
function visit(uses: mut<List<Use>>, program: Program, rows: BodyRows, op: Operation): void {
    if (is<Call>(op)) call(uses, program, rows, op);
    else if (is<Move>(op)) place(uses, program, rows, op.place);
    else if (is<Copy>(op)) place(uses, program, rows, op.place);
    else if (is<Borrow>(op)) place(uses, program, rows, op.place);
    else if (is<Write>(op)) place(uses, program, rows, op.place);
    else if (is<Test>(op)) place(uses, program, rows, op.place);
    else if (is<Not>(op)) operand(uses, program, rows, op.operand);
    else if (is<Convert>(op)) operand(uses, program, rows, op.operand);
    else if (is<Unary>(op)) operand(uses, program, rows, op.operand);
    else if (is<Choose>(op)) operand(uses, program, rows, op.test);
    else if (is<Split>(op)) operand(uses, program, rows, op.at);
    else if (is<Arithmetic>(op)) {
        operand(uses, program, rows, op.left);
        operand(uses, program, rows, op.right);
    } else if (is<Compare>(op)) {
        operand(uses, program, rows, op.left);
        operand(uses, program, rows, op.right);
    } else if (is<Bound>(op)) {
        operand(uses, program, rows, op.index);
        operand(uses, program, rows, op.length);
    } else if (is<Find>(op)) {
        place(uses, program, rows, op.map);
        operand(uses, program, rows, op.key);
    }
}

export function clientUses(program: Program, client: string): List<Use> {
    let result = createList<Use>();
    const bodies = new BodyList(program);
    for (let i: uint32 = 0; i < bodies.count; i += 1) {
        const owner = i < bodies.instances ? new Id<InstanceKey>(i) : program.rows.closures.at(new Id<ClosureKey>(i - bodies.instances)).owner;
        const caller = program.rows.instances.at(owner).module;
        if (program.rows.modules.at(caller).packageInstance !== client) continue;
        const rows: borrow<BodyRows> = bodies.code(program, i).body.rows;
        for (let j: uint32 = 0; j < rows.operations.count(); j += 1) {
            const item = rows.operations.at(new Id<OperationRow>(j));
            visit(result, program, rows, item.operation);
        }
    }
    return move(result);
}
