import { Id } from "../../../src/base/identity/id.js";
import { type Uint32Vector, zeros } from "../../../src/base/identity/uint32-vector.js";
import type { Body, BodyRows } from "../../../src/core/bodies/body.js";
import { ClosureBuild, InterfaceBuild } from "../../../src/core/operations/build.js";
import { Await, Loop, Protect } from "../../../src/core/operations/control.js";
import { Call } from "../../../src/core/operations/call.js";
import { type Constant, TextConstant } from "../../../src/core/storage/constant.js";
import { Fillers } from "../../../src/core/bodies/fillers.js";
import { resultOf } from "../../../src/core/bodies/inputs.js";
import type { ExternalKey, InstanceKey } from "../../../src/core/storage/key.js";
import type { InterfaceLayout, Requirement } from "../../../src/core/storage/layout.js";
import type { OperationRow } from "../../../src/core/operations/operation.js";
import { selector } from "../../../src/core/storage/place.js";
import { type LivePlace, LoopBody } from "../../../src/core/bodies/release.js";
import type { Run } from "../../../src/core/storage/run.js";
import { localSlot, type Slot, type SlotId, SlotUse } from "../../../src/core/storage/slot.js";
import type { Borrow } from "../../../src/core/operations/transfer.js";
import type { Verified } from "../../../src/core/bodies/verified.js";
import { type borrow, Error, is, move, type uint32 } from "../../../src/platform/core.js";
import { appendRow, createList } from "../../../src/platform/list.js";
import type { Entry } from "../../../src/program/rows/boundary.js";
import { ById, type Choice, select, type Selection, SelectionIssue } from "../../../src/program/targets/selection/selection.js";
import { storage, type StorageNeeds } from "../../../src/program/targets/selection/storage.js";
import { guard } from "../../../src/program/reads/guard.js";
import { late, nesting, ordered } from "../../../src/program/reads/nesting.js";
import { BodyList } from "../../../src/program/rows/body-list.js";
import { Callers, Nodes, type Reached } from "../../../src/program/targets/callers.js";
import { Frames, makerOf } from "../../../src/program/targets/control/frames.js";
import { type Immediate, ready, type ReadyTasks } from "../../../src/program/targets/control/ready.js";
import type { Program } from "../../../src/program/rows/program.js";
import { type Refusal, siteOf, unsupported } from "../../../src/program/targets/refusal.js";
import { Outside } from "../../../src/program/types/outside.js";
import { TypeContents } from "../../../src/program/types/type-contents.js";
import { Releasing } from "../../../src/program/targets/releasing.js";
import { SharedOwners } from "../../../src/program/targets/shared-owners.js";
import { Stays } from "../../../src/program/targets/control/stays.js";
import { textOfInstance, textOfType } from "../../../src/program/types/type-text.js";
import type { TypeRow } from "../../../src/types/rows/type-rows.js";

export function bodyCount(program: Program): uint32 { return new BodyList(program).count; }
// Null for an arrow.
export function bodyText(program: Program, body: uint32): string | null {
    return body < program.rows.instances.count() ? textOfInstance(program, new Id<InstanceKey>(body)) : null;
}
export function typeCount(program: Program): uint32 { return program.types.count(); }
// Null for a type that no value of a closed program has.
export function typeText(program: Program, type: uint32): string | null {
    const id = new Id<TypeRow>(type);
    return program.types.open(id) || program.types.at(id).patterned ? null : textOfType(program, id);
}

export function refused(program: Program, body: uint32): Refusal {
    return unsupported("MOJO", "a weak reference", siteOf(program, program.rows.instances.at(new Id<InstanceKey>(body)).origin));
}

export function callers(program: Program): Callers { return new Callers(program, new BodyList(program)); }
export function nodeCount(program: Program): uint32 { return new Nodes(program, new BodyList(program)).count; }
export function rowCounts(program: Program): uint32 { return program.rows.constants.count() + program.rows.externals.count(); }
export function startsTask(callers: Callers): Reached { return callers.startsTask(); }
export function usesText(program: Program, callers: Callers, text: string): Reached {
    let marked = zeros(program.rows.constants.count());
    for (let position: uint32 = 0; position < marked.count(); position += 1) {
        const constant = program.rows.constants.at(new Id<Constant>(position));
        if (is<TextConstant>(constant) && constant.value === text) marked.replace(position, 1);
    }
    return callers.uses(marked, zeros(program.rows.externals.count()));
}
export function usesExternal(program: Program, callers: Callers, name: string): Reached {
    let marked = zeros(program.rows.externals.count());
    for (let position: uint32 = 0; position < marked.count(); position += 1) {
        if (program.rows.externals.at(new Id<ExternalKey>(position)).name === name) marked.replace(position, 1);
    }
    return callers.uses(zeros(program.rows.constants.count()), marked);
}
export function bodyReaches(reached: Reached, body: uint32): boolean { return reached.body(body); }
export function releaseReaches(reached: Reached, type: uint32): boolean { return reached.release(new Id<TypeRow>(type)); }
// Zero for another type.
export function requirementsOf(program: Program, type: uint32): uint32 {
    const layout = program.rows.interfaceLayout(new Id<TypeRow>(type));
    return layout === null ? 0 : layout.requirements.count;
}
export function valueReaches(reached: Reached, type: uint32): boolean { return reached.value(new Id<TypeRow>(type)); }
export function requirementReaches(program: Program, reached: Reached, type: uint32, slot: uint32): boolean {
    return reached.requirement(program.rows.requirementAt(new Id<TypeRow>(type), slot));
}

export function frames(program: Program): Frames { return new Frames(program, new BodyList(program)); }
export function frameInside(frames: Frames, body: uint32, call: uint32): boolean { return frames.inside(body, new Id<OperationRow>(call)); }
export function frameCircle(frames: Frames, body: uint32): uint32 | null { return frames.circle(body); }

export function savedError(program: Program, body: uint32): boolean {
    const code: borrow<Body> = new BodyList(program).code(program, body).body;
    const current = code.error;
    if (current === null) return false;
    for (let i: uint32 = 0; i < code.operationCount(); i += 1) {
        const operation = code.row(new Id<OperationRow>(i)).operation;
        if (!is<Protect>(operation) || operation.finalizer === null) continue;
        const saved = operation.finalizer.pending;
        const slot = code.slot(saved);
        const role = slot.role;
        return !current.same(saved) && is<SlotUse>(role) && role.same(localSlot)
            && slot.content.owned() && slot.type.same(code.slot(current).type);
    }
    return false;
}

export function operationCount(program: Program, body: uint32): uint32 { return new BodyList(program).code(program, body).body.rows.operations.count(); }
// `arrow`, `interface` or `call` for an operation that can make something with storage of its own, and null for the others.
export function makes(program: Program, body: uint32, operation: uint32): string | null {
    const code: borrow<Body> = new BodyList(program).code(program, body).body;
    const row = code.rows.operations.at(new Id<OperationRow>(operation)).operation;
    if (is<ClosureBuild>(row)) return "arrow";
    if (is<InterfaceBuild>(row)) return row.access.owned() ? "interface" : null;
    return is<Call>(row) && resultOf(row) !== null ? "call" : null;
}
// The type of what the operation makes.
export function madeType(program: Program, body: uint32, operation: uint32): string {
    const code: borrow<Body> = new BodyList(program).code(program, body).body;
    const slot = resultOf(code.rows.operations.at(new Id<OperationRow>(operation)).operation);
    return slot === null ? "" : textOfType(program, code.rows.slots.at(slot).type);
}
export function stays(program: Program, body: uint32): Uint32Vector {
    const code: borrow<Verified> = new BodyList(program).code(program, body);
    const stays = new Stays(code);
    let marks = zeros(code.body.operationCount());
    for (let position: uint32 = 0; position < marks.count(); position += 1) {
        if (stays.inside(program, new Id<OperationRow>(position))) marks.replace(position, 1);
    }
    return move(marks);
}
export function marked(marks: Uint32Vector, position: uint32): boolean { return marks.at(position) !== 0; }

function called(slot: Slot, name: string): boolean {
    const written = slot.name;
    const text = written === null ? null : written.text;
    return text !== null && text === name;
}

// The operation that made what is in the slot with this name, or null.
export function maker(program: Program, body: uint32, name: string): uint32 | null {
    const source: borrow<Body> = new BodyList(program).code(program, body).body;
    const rows: borrow<BodyRows> = source.rows;
    for (let position: uint32 = 0; position < rows.slots.count(); position += 1) {
        const id = new Id<Slot>(position);
        if (!called(rows.slots.at(id), name)) continue;
        const made = makerOf(source, new Fillers(source), id);
        return made === null ? null : made.position;
    }
    return null;
}

function rootAt(code: Verified, live: Run<LivePlace>, position: uint32): SlotId | null {
    const root = code.body.rows.places.at(code.facts.live.at(code.facts.pool.at(live, position)).place).root;
    return is<Id<Slot>>(root) ? root : null;
}

function lives(code: Verified, live: Run<LivePlace>, slot: SlotId): boolean {
    for (let position: uint32 = 0; position < live.count; position += 1) {
        const root = rootAt(code, live, position);
        if (root !== null && root.same(slot)) return true;
    }
    return false;
}

// How many slots a target needs to make this loan again although they are not in the list.
function lost(code: Verified, live: Run<LivePlace>, loan: Borrow): uint32 {
    const place = code.body.rows.places.at(loan.place);
    const root = place.root;
    let count: uint32 = is<Id<Slot>>(root) && !lives(code, live, root) ? 1 : 0;
    for (let position: uint32 = 0; position < place.steps.count; position += 1) {
        const part = selector(code.body.rows.steps.at(code.body.rows.pool.at(place.steps, position)));
        if (part !== null && !lives(code, live, part)) count += 1;
    }
    return count;
}

// The loans in temporaries that live across a suspension of the body, or what is missing to make them again.
function loansAcross(program: Program, body: uint32, missing: boolean): uint32 {
    const code: borrow<Verified> = new BodyList(program).code(program, body);
    const fillers = new Fillers(code.body.rows);
    let count: uint32 = 0;
    for (let row: uint32 = 0; row < code.body.operationCount(); row += 1) {
        const live = code.live(new Id<OperationRow>(row));
        for (let position: uint32 = 0; position < live.count; position += 1) {
            const root = rootAt(code, live, position);
            const loan = root === null ? null : fillers.loan(root);
            if (loan === null) continue;
            if (missing) count += lost(code, live, loan);
            else count += 1;
        }
    }
    return count;
}
export function livingLoans(program: Program, body: uint32): uint32 { return loansAcross(program, body, false); }
export function lostPlaces(program: Program, body: uint32): uint32 { return loansAcross(program, body, true); }

export function outsideGives(program: Program, type: uint32): boolean {
    const outside = new Outside(program, new BodyList(program), new TypeContents(program), null);
    return outside.gives(new Id<TypeRow>(type));
}

export function entryCount(program: Program): uint32 { return program.entries(); }

export function selectedEntries(program: Program, only: uint32 | null): Selection | null {
    let choices = createList<Choice>();
    if (only !== null) appendRow<Choice>(choices, new ById(new Id<Entry>(only)));
    else if (program.main === null) {
        for (let i: uint32 = 0; i < program.entries(); i += 1) appendRow<Choice>(choices, new ById(new Id<Entry>(i)));
    }
    const selected = select(program, choices);
    if (is<SelectionIssue>(selected)) {
        if (program.main === null && only === null) {
            if (program.entries() === 0 && selected.reason === "NoLibraryEntry") return null;
            if (program.entries() > 1 && selected.reason === "Repeated") return null;
        }
        throw new Error(selected.reason);
    }
    return move(selected);
}

export function owners(program: Program, selected: Selection): SharedOwners { return new SharedOwners(program, selected); }
export function cross(owners: SharedOwners, type: uint32): boolean { return owners.cross(new Id<TypeRow>(type)); }

// No type has something of the platform.
export function releases(program: Program, selected: Selection, type: uint32): boolean {
    const releasing = new Releasing(program, selected, zeros(program.types.count()));
    return releasing.has(new Id<TypeRow>(type));
}
export function throwing(selected: Selection, type: uint32): boolean { return selected.contents.throws(new Id<TypeRow>(type)); }
export function hookThrowing(selected: Selection, type: uint32): boolean { return selected.contents.hookThrows(new Id<TypeRow>(type)); }
export function releaseGroup(selected: Selection, type: uint32): uint32 | null { return selected.contents.group(new Id<TypeRow>(type)); }

export function interfaceCount(program: Program): uint32 { return program.rows.interfaces.count(); }
export function interfaceName(program: Program, position: uint32): string { return program.rows.interfaces.at(new Id<InterfaceLayout>(position)).name; }
export function requirementCount(program: Program, position: uint32): uint32 { return program.rows.interfaces.at(new Id<InterfaceLayout>(position)).requirements.count; }
export function requirement(program: Program, position: uint32, slot: uint32): string | null {
    const layout = program.rows.interfaces.at(new Id<InterfaceLayout>(position));
    return program.rows.requirements.at(program.rows.pool.at<Requirement>(layout.requirements, slot)).external;
}

export function externalOverload(program: Program, position: uint32): uint32 {
    return program.rows.externals.at(new Id<ExternalKey>(position)).overload;
}

export function externalClass(program: Program, position: uint32): string | null {
    const owner = program.rows.externals.at(new Id<ExternalKey>(position)).declaringClass;
    return owner === null ? null : program.rows.nameOfDeclaration(owner);
}

export function externalConstructs(program: Program, position: uint32): boolean {
    return program.rows.externals.at(new Id<ExternalKey>(position)).constructs();
}

export function externalResult(program: Program, position: uint32): string {
    return textOfType(program, program.rows.externals.at(new Id<ExternalKey>(position)).signature.result);
}

export function classLayouts(program: Program): uint32 { return program.rows.classes.count(); }

export function slotResult(program: Program, type: uint32, slot: uint32): string {
    const id = program.rows.requirementAt(new Id<TypeRow>(type), slot);
    const signature = program.rows.requirements.at(id).signature;
    return textOfType(program, signature.result);
}

export function slotInput(program: Program, type: uint32, slot: uint32, input: uint32): string {
    const id = program.rows.requirementAt(new Id<TypeRow>(type), slot);
    const signature = program.rows.requirements.at(id).signature;
    if (!signature.receiver) return "missing receiver";
    const row = program.rows.inputs.at(program.rows.pool.at(signature.inputs, input));
    return textOfType(program, row.type);
}

export function mutableReceiver(program: Program, type: uint32, slot: uint32): boolean {
    const id = program.rows.requirementAt(new Id<TypeRow>(type), slot);
    const inputs = program.rows.requirements.at(id).signature.inputs;
    return program.rows.inputs.at(program.rows.pool.at(inputs, 0)).content.mutable();
}

export function loanOrigin(program: Program, type: uint32, slot: uint32): uint32 | null {
    const id = program.rows.requirementAt(new Id<TypeRow>(type), slot);
    const signature = program.rows.requirements.at(id).signature;
    if (!signature.content.read()) throw new Error("Expected a result loan");
    return program.types.binding(signature.origins).at(0).parameter;
}

export function listNeeds(program: Program, body: uint32, name: string): StorageNeeds | null {
    const selected = selectedEntries(program, null);
    if (selected === null) throw new Error("Expected a selection");
    const code: borrow<Verified> = selected.bodies.code(program, body);
    const uses = storage(program, selected);
    for (let i: uint32 = 0; i < code.body.slotCount(); i += 1) {
        const slot = new Id<Slot>(i);
        if (called(code.body.slot(slot), name)) return uses.needs(uses.group(selected.loans.nodes.slot(body, slot)));
    }
    throw new Error("Expected a named slot");
}

export function loopPhase(program: Program, body: uint32, delayed: boolean): string | null {
    const code: borrow<Verified> = new BodyList(program).code(program, body);
    const placement = nesting(code, delayed ? late : ordered);
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        if (!is<Loop>(code.body.row(id).operation)) continue;
        const found = guard(code, placement, id);
        if (found === null) return null;
        return is<LoopBody>(found.phase) ? "body" : "step";
    }
    throw new Error("Expected a reached loop");
}

export function readyTasks(program: Program): ReadyTasks {
    return ready(program, new BodyList(program));
}

export function immediateTask(program: Program, tasks: ReadyTasks, body: uint32, index: uint32): Immediate | null {
    const code: borrow<Verified> = new BodyList(program).code(program, body);
    let seen: uint32 = 0;
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        if (!is<Await>(code.body.row(id).operation)) {
            if (tasks.at(body, id) !== null) throw new Error("Proof for a non-await");
            continue;
        }
        if (seen === index) {
            const answer = tasks.at(body, id);
            if (answer !== null && !is<Call>(code.body.row(answer.call).operation)) throw new Error("Expected a task call");
            return answer;
        }
        seen += 1;
    }
    throw new Error("Expected a reached await");
}
