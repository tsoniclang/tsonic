import { createText, appendText, finishText } from "../../../src/platform/unicode.js";
import { BindingRef } from "../../../src/core/bodies/structure.js";
import { Host, type SelectedBody } from "../../../src/program/targets/control/bodies.js";
import {
    Action as CleanupAction,
    EndValue,
    Ordered,
    type Step,
    type Work,
} from "../../../src/program/targets/control/cleanup.js";
import { Id } from "../../../src/base/identity/id.js";
import { type Uint32Vector, zeros } from "../../../src/base/identity/uint32-vector.js";
import type { Body, BodyRows } from "../../../src/core/bodies/body.js";
import { ClosureBuild, InterfaceBuild } from "../../../src/core/operations/build.js";
import {
    Await,
    BreakExit,
    Choose,
    Leave,
    Loop,
    Protect,
    ReturnExit,
    Scope,
} from "../../../src/core/operations/control.js";
import { Call } from "../../../src/core/operations/call.js";
import { type Constant, TextConstant } from "../../../src/core/storage/constant.js";
import { Fillers } from "../../../src/core/bodies/fillers.js";
import { resultOf } from "../../../src/core/bodies/inputs.js";
import type { ExternalKey, InstanceKey } from "../../../src/core/storage/key.js";
import type { InterfaceLayout, Requirement } from "../../../src/core/storage/layout.js";
import type { OperationRow } from "../../../src/core/operations/operation.js";
import { selector } from "../../../src/core/storage/place.js";
import { Edge, wayFailed } from "../../../src/core/bodies/edge.js";
import {
    AfterLoop,
    type FlagChange,
    type LivePlace,
    type SupportId,
    LoopBody,
    LoopStep,
    Next,
    Possible,
    type Start,
    type StartId,
} from "../../../src/core/bodies/release.js";
import type { Run, VerifiedPool } from "../../../src/core/storage/run.js";
import { localSlot, type Slot, type SlotId, SlotUse } from "../../../src/core/storage/slot.js";
import { Borrow } from "../../../src/core/operations/transfer.js";
import type { Verified } from "../../../src/core/bodies/verified.js";
import { type borrow, Error, is, move, type mut, type uint32 } from "../../../src/platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../../src/platform/list.js";
import type { Entry } from "../../../src/program/rows/boundary.js";
import {
    ById,
    type Choice,
    select,
    type Selection,
    SelectionIssue,
} from "../../../src/program/targets/publication/select.js";
import type { StorageNeeds, StorageUses } from "../../../src/program/targets/selection/storage.js";
import { BodyList } from "../../../src/program/rows/body-list.js";
import { Nodes } from "../../../src/program/targets/selection/dispatch.js";
import { Callers, type Reached } from "../../../src/program/targets/callers.js";
import { Frames } from "../../../src/program/targets/control/frames.js";
import { type Immediate, makerOf, ready, type ReadyTasks } from "../../../src/program/targets/selection/ready.js";
import type { AliasName, Assembly, Program } from "../../../src/program/rows/program.js";
import { type Refusal, siteOf, unsupported } from "../../../src/program/targets/refusal.js";
import { Outside } from "../../../src/program/types/outside.js";
import { TypeContents } from "../../../src/program/types/type-contents.js";
import { Releasing } from "../../../src/program/targets/releasing.js";
import { Stays } from "../../../src/program/targets/selection/stays.js";
import { textOfInstance, textOfType } from "../../../src/program/types/type-text.js";
import type { TypeRow } from "../../../src/types/rows/type-rows.js";

export function bodyCount(program: Program): uint32 {
    return new BodyList(program).count;
}
// Null for an arrow.
export function bodyText(program: Program, body: uint32): string | null {
    return body < program.rows.instances.count() ? textOfInstance(program, new Id<InstanceKey>(body)) : null;
}
export function typeCount(program: Program): uint32 {
    return program.types.count();
}
// Null for a type that no value of a closed program has.
export function typeText(program: Program, type: uint32): string | null {
    const id = new Id<TypeRow>(type);
    return program.types.open(id) || program.types.at(id).patterned ? null : textOfType(program, id);
}

export function refused(program: Program, body: uint32): Refusal {
    return unsupported(
        "MOJO",
        "a weak reference",
        siteOf(program, program.rows.instances.at(new Id<InstanceKey>(body)).origin),
    );
}

export function nodeCount(program: Program): uint32 {
    return new Nodes(program, new BodyList(program)).count;
}
export function externalRows(program: Program): uint32 {
    return program.rows.externals.count();
}
export function startsTask(program: Program): Reached {
    const scope = new BodyList(program);
    const callers = new Callers(program, scope);
    return callers.startsTask();
}
export function usesText(program: Program, text: string): Reached {
    const scope = new BodyList(program);
    const callers = new Callers(program, scope);
    let marked = zeros(program.rows.constants.count());
    for (let position: uint32 = 0; position < marked.count(); position += 1) {
        const constant = program.rows.constants.at(new Id<Constant>(position));
        if (is<TextConstant>(constant) && constant.value === text) {
            marked.replace(position, 1);
        }
    }
    return callers.uses(marked, zeros(program.rows.externals.count()));
}
export function usesExternal(program: Program, name: string): Reached {
    const scope = new BodyList(program);
    const callers = new Callers(program, scope);
    let marked = zeros(program.rows.externals.count());
    for (let position: uint32 = 0; position < marked.count(); position += 1) {
        if (program.rows.externals.at(new Id<ExternalKey>(position)).name === name) {
            marked.replace(position, 1);
        }
    }
    return callers.uses(zeros(program.rows.constants.count()), marked);
}
export function bodyReaches(reached: Reached, body: uint32): boolean {
    return reached.body(body);
}
export function releaseReaches(reached: Reached, type: uint32): boolean {
    return reached.release(new Id<TypeRow>(type));
}
// Zero for another type.
export function requirementsOf(program: Program, type: uint32): uint32 {
    const layout = program.rows.interfaceLayout(new Id<TypeRow>(type));
    return layout === null ? 0 : layout.requirements.count;
}
export function valueReaches(reached: Reached, type: uint32): boolean {
    return reached.value(new Id<TypeRow>(type));
}
export function requirementReaches(program: Program, reached: Reached, type: uint32, slot: uint32): boolean {
    return reached.requirement(program.rows.requirementAt(new Id<TypeRow>(type), slot));
}

export function frames(program: Program): Frames {
    return new Frames(program, new BodyList(program));
}
export function frameInside(frames: Frames, body: uint32, call: uint32): boolean {
    return frames.inside(body, new Id<OperationRow>(call));
}
export function frameCircle(frames: Frames, body: uint32): uint32 | null {
    return frames.circle(body);
}

export function savedError(program: Program, body: uint32): boolean {
    const code: borrow<Body> = new BodyList(program).code(program, body).body;
    const current = code.error;
    if (current === null) {
        return false;
    }
    for (let i: uint32 = 0; i < code.operationCount(); i += 1) {
        const operation = code.row(new Id<OperationRow>(i)).operation;
        if (!is<Protect>(operation) || operation.finalizer === null) {
            continue;
        }
        const saved = operation.finalizer.pending;
        const slot = code.slot(saved);
        const role = slot.role;
        return (
            !current.same(saved) &&
            is<SlotUse>(role) &&
            role.same(localSlot) &&
            slot.content.owned() &&
            slot.type.same(code.slot(current).type)
        );
    }
    return false;
}

export function operationCount(program: Program, body: uint32): uint32 {
    return new BodyList(program).code(program, body).body.rows.operations.count();
}
// `arrow`, `interface` or `call` for an operation that can make something with storage of its own, and null for the others.
export function makes(program: Program, body: uint32, operation: uint32): string | null {
    const code: borrow<Body> = new BodyList(program).code(program, body).body;
    const row = code.rows.operations.at(new Id<OperationRow>(operation)).operation;
    if (is<ClosureBuild>(row)) {
        return "arrow";
    }
    if (is<InterfaceBuild>(row)) {
        return row.access.owned() ? "interface" : null;
    }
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
        if (stays.inside(program, new Id<OperationRow>(position))) {
            marks.replace(position, 1);
        }
    }
    return move(marks);
}
export function marked(marks: Uint32Vector, position: uint32): boolean {
    return marks.at(position) !== 0;
}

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
        if (!called(rows.slots.at(id), name)) {
            continue;
        }
        const made = makerOf(source, new Fillers(source), id);
        return made === null ? null : made.position;
    }
    return null;
}

function rootAt(code: Verified, live: Run<LivePlace, VerifiedPool>, position: uint32): SlotId | null {
    const root = code.body.rows.places.at(code.facts.live.at(code.facts.pool.at(live, position)).place).root;
    return is<Id<Slot>>(root) ? root : null;
}

function lives(code: Verified, live: Run<LivePlace, VerifiedPool>, slot: SlotId): boolean {
    for (let position: uint32 = 0; position < live.count; position += 1) {
        const root = rootAt(code, live, position);
        if (root !== null && root.same(slot)) {
            return true;
        }
    }
    return false;
}

// How many slots a target needs to make this loan again although they are not in the list.
function lost(code: Verified, live: Run<LivePlace, VerifiedPool>, loan: Borrow): uint32 {
    const place = code.body.rows.places.at(loan.place);
    const root = place.root;
    let count: uint32 = is<Id<Slot>>(root) && !lives(code, live, root) ? 1 : 0;
    for (let position: uint32 = 0; position < place.steps.count; position += 1) {
        const part = selector(code.body.rows.steps.at(code.body.rows.pool.at(place.steps, position)));
        if (part !== null && !lives(code, live, part)) {
            count += 1;
        }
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
            if (loan === null) {
                continue;
            }
            if (missing) {
                count += lost(code, live, loan);
            } else {
                count += 1;
            }
        }
    }
    return count;
}
export function livingLoans(program: Program, body: uint32): uint32 {
    return loansAcross(program, body, false);
}
export function lostPlaces(program: Program, body: uint32): uint32 {
    return loansAcross(program, body, true);
}

export function outsideGives(program: Program, type: uint32): boolean {
    const outside = new Outside(program, new BodyList(program), new TypeContents(program), null);
    return outside.gives(new Id<TypeRow>(type));
}

export function entryCount(program: Program): uint32 {
    return program.entries();
}

export function selectedEntries(assembly: mut<Assembly>, only: uint32 | null): Selection | null {
    let choices = createList<Choice>();
    if (only !== null) {
        appendRow<Choice>(choices, new ById(new Id<Entry>(only)));
    } else if (assembly.program.main === null) {
        for (let i: uint32 = 0; i < assembly.program.entries(); i += 1) {
            appendRow<Choice>(choices, new ById(new Id<Entry>(i)));
        }
    }
    const selected = select(assembly, choices);
    if (is<SelectionIssue>(selected)) {
        if (assembly.program.main === null && only === null) {
            if (assembly.program.entries() === 0 && selected.reason === "NoLibraryEntry") {
                return null;
            }
            if (assembly.program.entries() > 1 && selected.reason === "Repeated") {
                return null;
            }
        }
        throw new Error(selected.reason);
    }
    return move(selected);
}

export function owners(_program: Program, selected: Selection): borrow<Outside, selected> {
    return selected.facts.outside;
}
export function cross(owners: Outside, type: uint32): boolean {
    return owners.crosses(new Id<TypeRow>(type));
}

// No type has something of the platform.
export function releases(program: Program, selected: Selection, type: uint32): boolean {
    const releasing = new Releasing(program, selected.facts, zeros(program.types.count()));
    return releasing.has(new Id<TypeRow>(type));
}
export function throwing(selected: Selection, type: uint32): boolean {
    return selected.facts.contents.throws(new Id<TypeRow>(type));
}
export function hookThrowing(selected: Selection, type: uint32): boolean {
    return selected.facts.contents.hookThrows(new Id<TypeRow>(type));
}
export function releaseGroup(selected: Selection, type: uint32): uint32 | null {
    return selected.facts.contents.group(new Id<TypeRow>(type));
}

export function interfaceCount(program: Program): uint32 {
    return program.rows.interfaces.count();
}
export function interfaceName(program: Program, position: uint32): string {
    return program.rows.interfaces.at(new Id<InterfaceLayout>(position)).name;
}
export function requirementCount(program: Program, position: uint32): uint32 {
    return program.rows.interfaces.at(new Id<InterfaceLayout>(position)).requirements.count;
}
export function requirement(program: Program, position: uint32, slot: uint32): string | null {
    const layout = program.rows.interfaces.at(new Id<InterfaceLayout>(position));
    return program.rows.requirements.at(program.rows.pool.at<Requirement>(layout.requirements, slot)).external;
}

export function nativeParameterName(program: Program, position: uint32, input: uint32): string | null {
    return program.rows.externals.at(new Id<ExternalKey>(position)).parameterName(input);
}

export function aliasesNamed(program: Program, name: string): uint32 {
    let count: uint32 = 0;
    for (let i: uint32 = 0; i < program.rows.aliasNames.count(); i += 1) {
        const alias = program.rows.aliasNames.at(new Id<AliasName>(i));
        if (program.name(alias.declaration) === name) {
            count += 1;
        }
    }
    return count;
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

export function classLayouts(program: Program): uint32 {
    return program.rows.classes.count();
}

export function slotResult(program: Program, type: uint32, slot: uint32): string {
    const id = program.rows.requirementAt(new Id<TypeRow>(type), slot);
    const signature = program.rows.requirements.at(id).signature;
    return textOfType(program, signature.result);
}

export function slotInput(program: Program, type: uint32, slot: uint32, input: uint32): string {
    const id = program.rows.requirementAt(new Id<TypeRow>(type), slot);
    const signature = program.rows.requirements.at(id).signature;
    if (!signature.receiver) {
        return "missing receiver";
    }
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
    if (!signature.content.read()) {
        throw new Error("Expected a result loan");
    }
    return program.types.binding(signature.origins).at(0).parameter;
}

export function listGroups(_program: Program, selected: Selection): borrow<StorageUses, selected> {
    return selected.facts.storage;
}

export function listNode(program: Program, selected: Selection, body: uint32, name: string): uint32 {
    const code: borrow<Verified> = selected.facts.bodies.code(program, body);
    for (let i: uint32 = 0; i < code.body.slotCount(); i += 1) {
        const slot = new Id<Slot>(i);
        if (called(code.body.slot(slot), name)) {
            return selected.facts.loans.nodes.slot(body, slot);
        }
    }
    throw new Error("Expected a named slot");
}

export function sameListGroup(uses: StorageUses, left: uint32, right: uint32): boolean {
    return uses.sameGroup(left, right);
}

export function groupNeeds(uses: StorageUses, body: uint32, node: uint32): StorageNeeds | null {
    return uses.needs(body, node);
}

export function driverState(assembly: mut<Assembly>): string {
    const result = select(assembly, createList<Choice>());
    if (is<SelectionIssue>(result)) {
        return result.reason;
    }
    if (assembly.program.driverRoots.start === null) {
        return "absent";
    }
    if (result.facts.driver.start === null) {
        return "unused";
    }
    const start = result.facts.bodies.instance(result.facts.driver.start);
    return result.facts.needsExecutor(start) ? "cycle" : "selected";
}

export function readyTasks(program: Program): ReadyTasks {
    return ready(program, new BodyList(program));
}

export function immediateTask(program: Program, tasks: ReadyTasks, body: uint32, index: uint32): Immediate | null {
    const code: borrow<Verified> = new BodyList(program).code(program, body);
    let seen: uint32 = 0;
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        if (!is<Await>(code.body.row(id).operation)) {
            if (tasks.at(body, id) !== null) {
                throw new Error("Proof for a non-await");
            }
            continue;
        }
        if (seen === index) {
            const answer = tasks.at(body, id);
            if (answer !== null && !is<Call>(code.body.row(answer.call).operation)) {
                throw new Error("Expected a task call");
            }
            return answer;
        }
        seen += 1;
    }
    throw new Error("Expected a reached await");
}

function completeEnd(body: SelectedBody, work: Work, name: string, unconditional: boolean): string {
    if (!is<EndValue>(work)) {
        return "";
    }
    const root = work.value.root;
    if (!is<BindingRef>(root)) {
        throw new Error("Cleanup of a nonlocal value");
    }
    const binding = body.binding(root);
    const label = binding.name;
    if (label === null || label !== name) {
        return "";
    }
    return unconditional && binding.mode.owned() && rowCount(work.value.path) === 0 && binding.type.same(work.type)
        ? "+"
        : "-";
}

export function endsOf(assembly: mut<Assembly>, number: uint32, name: string): string {
    const selection = selectedEntries(assembly, null);
    if (selection === null) {
        throw new Error("Expected a selected entry");
    }
    const body = selection.body(number, new Host());
    const plan = body.cleanup(createList<BindingRef>(), null);
    let result = createText();
    for (let i: uint32 = 0; i < rowCount(plan.regions); i += 1) {
        const region = rowAt(plan.regions, i);
        if (region === null || !is<Ordered>(region.form)) {
            continue;
        }
        for (let j: uint32 = 0; j < rowCount(region.form.ends); j += 1) {
            const end = rowAt(region.form.ends, j);
            appendText(result, completeEnd(body, end.work, name, end.condition === null && !end.fails));
        }
    }
    for (let i: uint32 = 0; i < rowCount(plan.generals); i += 1) {
        const steps: borrow<List<Step>> = rowAt(plan.generals, i).steps;
        for (let j: uint32 = 0; j < rowCount(steps); j += 1) {
            const step = rowAt(steps, j);
            if (is<CleanupAction>(step)) {
                appendText(result, completeEnd(body, step.work, name, step.failure === null));
            }
        }
    }
    return finishText(result);
}

function grants(code: Verified, id: SupportId, call: boolean): boolean {
    let current: SupportId | null = id;
    while (current !== null) {
        const right = code.support(current);
        const at = right.grant;
        if (at !== null) {
            const producer = code.body.row(at).operation;
            if (call && is<Call>(producer)) {
                return true;
            }
            if (!call && is<Borrow>(producer)) {
                const path = code.body.place(producer.place).steps;
                for (let i: uint32 = 0; i < path.count; i += 1) {
                    if (selector(code.body.step(code.body.at(path, i))) !== null) {
                        return true;
                    }
                }
            }
        }
        current = right.parent;
    }
    return false;
}

export function returnedPath(program: Program, body: uint32, atWait: boolean): boolean {
    const code: borrow<Verified> = new BodyList(program).code(program, body);
    for (let i: uint32 = 0; i < code.body.operationCount(); i += 1) {
        const id = new Id<OperationRow>(i);
        const op = code.body.row(id).operation;
        if (atWait && is<Await>(op)) {
            const live = code.live(id);
            for (let j: uint32 = 0; j < live.count; j += 1) {
                const supports = code.livePlace(code.at(live, j)).supports;
                for (let k: uint32 = 0; k < supports.count; k += 1) {
                    if (grants(code, code.at(supports, k), true)) {
                        return true;
                    }
                }
            }
        } else if (!atWait && is<Leave>(op) && is<ReturnExit>(op.exit)) {
            const uses = code.uses(id);
            for (let j: uint32 = 0; j < uses.count; j += 1) {
                const supports = code.use(code.at(uses, j)).support;
                for (let k: uint32 = 0; k < supports.count; k += 1) {
                    if (grants(code, code.at(supports, k), false)) {
                        return true;
                    }
                }
            }
        }
    }
    return false;
}

export function installation(assembly: mut<Assembly>, entry: uint32): string {
    return registration(assembly, entry, false);
}

export function retainedCalls(assembly: mut<Assembly>, entry: uint32): string {
    const selected = selectedEntries(assembly, entry);
    if (selected === null) {
        throw new Error("Missing selection");
    }
    const body = selected.facts.bodies.instance(assembly.program.entry(entry).instance);
    const code = selected.facts.bodies.code(assembly.program, body);
    let result = createText();
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const op = code.body.row(id).operation;
        const root = selected.facts.index.retainsTask(body, id);
        if (root && (!is<Call>(op) || selected.facts.driver.frame === null || !selected.facts.needsExecutor(body))) {
            throw new Error("Incomplete retained task registration");
        }
        if (is<Call>(op)) {
            appendText(result, root ? "R" : "-");
        }
    }
    return finishText(result);
}

export function rootFrame(assembly: mut<Assembly>, entry: uint32): string {
    return registration(assembly, entry, true);
}

export function taskCleanup(assembly: mut<Assembly>, producer: uint32, consumer: uint32): string {
    const selected = selectedEntries(assembly, 0);
    if (selected === null) {
        throw new Error("Missing selection");
    }
    const task = assembly.program.instance(new Id<InstanceKey>(producer)).signature.result;
    const signature = assembly.program.instance(new Id<InstanceKey>(consumer)).signature;
    const list = assembly.program.input(assembly.program.at(signature.inputs, 0)).type;
    let result = createText();
    appendText(result, selected.facts.needsExecutorRelease(task) ? "T" : "-");
    appendText(result, selected.facts.needsExecutorRelease(list) ? "L" : "-");
    appendText(result, selected.facts.needsExecutor(consumer) ? "C" : "-");
    appendText(result, selected.facts.needsExecutorRelease(signature.result) ? "S" : "-");
    return finishText(result);
}

// Query both the incoming frame values and their package callers. The wake
// travels in the opposite direction and can run on a thread without the owner.
export function producerExecutor(assembly: mut<Assembly>, entry: uint32, producer: uint32, consumer: uint32): string {
    const selected = selectedEntries(assembly, entry);
    if (selected === null) {
        throw new Error("Missing selection");
    }
    const sequence = assembly.program.instance(new Id<InstanceKey>(producer)).signature.result;
    let result = createText();
    appendText(result, selected.facts.needsExecutor(producer) ? "P" : "-");
    appendText(result, selected.facts.needsExecutorRelease(sequence) ? "E" : "-");
    appendText(result, selected.facts.needsExecutor(consumer) ? "C" : "-");
    return finishText(result);
}

export function frameExecutor(assembly: mut<Assembly>, entry: uint32): string {
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ById(new Id<Entry>(entry)));
    const selected = select(assembly, choices);
    if (is<SelectionIssue>(selected)) {
        return selected.reason;
    }
    const frame = selected.facts.driver.frame;
    if (frame === null) {
        return "unused";
    }
    const signature = assembly.program.instance(frame).signature;
    const wakeField = assembly.program.types.fieldPosition(signature.result, "wake");
    if (wakeField === null) {
        return "missing wake";
    }
    const wake = assembly.program.types.argument(signature.result, wakeField);
    if (selected.facts.needsExecutorValue(wake) || selected.facts.needsExecutorRelease(wake)) {
        return "wake needs owner";
    }
    let result = createText();
    for (let i: uint32 = 0; i < 2; i += 1) {
        const input = assembly.program.input(assembly.program.at(signature.inputs, i)).type;
        appendText(result, selected.facts.needsExecutorValue(input) ? "V" : "-");
        appendText(result, selected.facts.needsExecutorRelease(input) ? "E" : "-");
    }
    let resume = false;
    let finish = false;
    for (let body: uint32 = 0; body < selected.facts.bodies.instances; body += 1) {
        if (selected.facts.index.body(body) && selected.facts.needsExecutor(body)) {
            const name = assembly.program.instance(new Id<InstanceKey>(body)).name;
            if (name === "resume") {
                resume = true;
            }
            if (name === "finish") {
                finish = true;
            }
        }
    }
    appendText(result, resume ? "R" : "-");
    appendText(result, finish ? "F" : "-");
    return finishText(result);
}

export function backgroundReport(assembly: mut<Assembly>, entry: uint32): string {
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ById(new Id<Entry>(entry)));
    const selected = select(assembly, choices);
    if (is<SelectionIssue>(selected)) {
        return selected.reason;
    }
    const target = selected.facts.driver.report;
    if (target === null) {
        return "unused";
    }
    const root = assembly.program.driverRoots.report;
    if (
        root === null ||
        !target.same(root) ||
        !selected.facts.index.body(selected.facts.bodies.instance(target)) ||
        selected.facts.index.entry(target)
    ) {
        return "wrong body";
    }
    return assembly.program.instance(target).name;
}

// Either installer is an ordinary selected body, private to the driver.
function registration(assembly: mut<Assembly>, entry: uint32, frame: boolean): string {
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ById(new Id<Entry>(entry)));
    const selected = select(assembly, choices);
    if (is<SelectionIssue>(selected)) {
        return selected.reason;
    }
    const target = frame ? selected.facts.driver.frame : selected.facts.driver.install;
    if (target === null) {
        return "unused";
    }
    const body = selected.facts.bodies.instance(target);
    const root = frame ? assembly.program.driverRoots.frame : assembly.program.driverRoots.install;
    if (root === null || !target.same(root) || !selected.facts.index.body(body) || selected.facts.index.entry(target)) {
        return "wrong body";
    }
    const signature = assembly.program.instance(target).signature;
    const slot: uint32 = frame ? 0 : 3;
    const callback = assembly.program.input(assembly.program.at(signature.inputs, slot)).type;
    if (frame) {
        const close = assembly.program.input(assembly.program.at(signature.inputs, 1)).type;
        if (!selected.facts.outside.gives(close)) {
            return "missing end";
        }
        for (let i: uint32 = 0; i < 2; i += 1) {
            const right = assembly.program.types.argument(signature.result, i);
            if (!selected.facts.outside.crosses(right) || !selected.facts.index.release(right)) {
                return "missing right";
            }
        }
    }
    if (
        !selected.facts.outside.gives(callback) ||
        !selected.facts.outside.crosses(signature.result) ||
        !selected.facts.index.release(signature.result)
    ) {
        return "missing boundary";
    }
    return assembly.program.instance(target).name;
}
