import { selectedFacts } from "../selected-facts.tsonic.js";
import { createText, appendText, finishText } from "../../../src/platform/unicode.js";
import { wholeEnd } from "../../../src/program/targets/control/releases.js";
import { chain } from "../../../src/program/reads/chain.js";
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
    type Action,
    RunEnd,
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
import { type borrow, Error, is, move, type uint32 } from "../../../src/platform/core.js";
import { appendRow, createList } from "../../../src/platform/list.js";
import type { Entry } from "../../../src/program/rows/boundary.js";
import { ById, type Choice, type Facts, SelectionIssue } from "../../../src/program/targets/selection/facts.js";
import { storage, type StorageNeeds, type StorageUses } from "../../../src/program/targets/selection/storage.js";
import { guard, type LoopGuard } from "../../../src/program/reads/guard.js";
import { late, nesting, ordered } from "../../../src/program/reads/nesting.js";
import { BodyList } from "../../../src/program/rows/body-list.js";
import { Nodes } from "../../../src/program/targets/selection/dispatch.js";
import { Callers, type Reached } from "../../../src/program/targets/callers.js";
import { Frames } from "../../../src/program/targets/control/frames.js";
import { type Immediate, makerOf, ready, type ReadyTasks } from "../../../src/program/targets/selection/ready.js";
import type { Program } from "../../../src/program/rows/program.js";
import { type Refusal, siteOf, unsupported } from "../../../src/program/targets/refusal.js";
import { Outside } from "../../../src/program/types/outside.js";
import { TypeContents } from "../../../src/program/types/type-contents.js";
import { Releasing } from "../../../src/program/targets/releasing.js";
import { Stays } from "../../../src/program/targets/control/stays.js";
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

export function callers(program: Program): Callers {
    return new Callers(program, new BodyList(program));
}
export function nodeCount(program: Program): uint32 {
    return new Nodes(program, new BodyList(program)).count;
}
export function rowCounts(program: Program): uint32 {
    return program.rows.constants.count() + program.rows.externals.count();
}
export function startsTask(callers: Callers): Reached {
    return callers.startsTask();
}
export function usesText(program: Program, callers: Callers, text: string): Reached {
    let marked = zeros(program.rows.constants.count());
    for (let position: uint32 = 0; position < marked.count(); position += 1) {
        const constant = program.rows.constants.at(new Id<Constant>(position));
        if (is<TextConstant>(constant) && constant.value === text) {
            marked.replace(position, 1);
        }
    }
    return callers.uses(marked, zeros(program.rows.externals.count()));
}
export function usesExternal(program: Program, callers: Callers, name: string): Reached {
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

export function selectedEntries(program: Program, only: uint32 | null): Facts | null {
    let choices = createList<Choice>();
    if (only !== null) {
        appendRow<Choice>(choices, new ById(new Id<Entry>(only)));
    } else if (program.main === null) {
        for (let i: uint32 = 0; i < program.entries(); i += 1) {
            appendRow<Choice>(choices, new ById(new Id<Entry>(i)));
        }
    }
    const selected = selectedFacts(program, choices);
    if (is<SelectionIssue>(selected)) {
        if (program.main === null && only === null) {
            if (program.entries() === 0 && selected.reason === "NoLibraryEntry") {
                return null;
            }
            if (program.entries() > 1 && selected.reason === "Repeated") {
                return null;
            }
        }
        throw new Error(selected.reason);
    }
    return move(selected);
}

export function owners(_program: Program, selected: Facts): borrow<Outside, selected> {
    return selected.outside;
}
export function cross(owners: Outside, type: uint32): boolean {
    return owners.crosses(new Id<TypeRow>(type));
}

// No type has something of the platform.
export function releases(program: Program, selected: Facts, type: uint32): boolean {
    const releasing = new Releasing(program, selected, zeros(program.types.count()));
    return releasing.has(new Id<TypeRow>(type));
}
export function throwing(selected: Facts, type: uint32): boolean {
    return selected.contents.throws(new Id<TypeRow>(type));
}
export function hookThrowing(selected: Facts, type: uint32): boolean {
    return selected.contents.hookThrows(new Id<TypeRow>(type));
}
export function releaseGroup(selected: Facts, type: uint32): uint32 | null {
    return selected.contents.group(new Id<TypeRow>(type));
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

export function listGroups(program: Program, selected: Facts): StorageUses {
    return storage(program, selected);
}

export function listNode(program: Program, selected: Facts, body: uint32, name: string): uint32 {
    const code: borrow<Verified> = selected.bodies.code(program, body);
    for (let i: uint32 = 0; i < code.body.slotCount(); i += 1) {
        const slot = new Id<Slot>(i);
        if (called(code.body.slot(slot), name)) {
            return selected.loans.nodes.slot(body, slot);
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

export function driverState(program: Program): string {
    const result = selectedFacts(program, createList<Choice>());
    if (is<SelectionIssue>(result)) {
        return result.reason;
    }
    if (program.driverRoots.start === null) {
        return "absent";
    }
    if (result.driver.start === null) {
        return "unused";
    }
    const start = result.bodies.instance(result.driver.start);
    return result.needsExecutor(start) ? "cycle" : "selected";
}

export function chainLength(program: Program, body: uint32, delayed: boolean): uint32 {
    const code: borrow<Verified> = new BodyList(program).code(program, body);
    const placement = nesting(code, delayed ? late : ordered);
    // Follow the written order, independent of the numbering of nested blocks.
    for (let i: uint32 = 0; i < code.body.root.count; i += 1) {
        const id = code.body.operation(code.body.root, i);
        if (!is<Choose>(code.body.row(id).operation)) {
            continue;
        }
        const found = chain(program, code, placement, id);
        if (found === null) {
            return 0;
        }
        let next = id;
        for (let j: uint32 = 0; j < found.count(); j += 1) {
            const row = found.at(j);
            const op = code.body.row(next).operation;
            if (!is<Choose>(op) || !row.choice.same(next) || !code.reached(row.test)) {
                throw new Error("Wrong test");
            }
            if (row.body.first !== op.yes.first || row.body.count !== op.yes.count) {
                throw new Error("Wrong arm");
            }
            if (j + 1 < found.count()) {
                next = code.body.operation(op.no, op.no.count - 1);
            } else if (found.otherwise.first !== op.no.first || found.otherwise.count !== op.no.count) {
                throw new Error("Wrong default");
            }
        }
        return found.count();
    }
    throw new Error("Missing choice");
}

export function loopPhase(program: Program, body: uint32, delayed: boolean): string | null {
    const code: borrow<Verified> = new BodyList(program).code(program, body);
    const placement = nesting(code, delayed ? late : ordered);
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const loop = code.body.row(id).operation;
        if (!is<Loop>(loop)) {
            continue;
        }
        const found = guard(code, placement, id);
        if (found === null) {
            return null;
        }
        checkHeader(code, loop, found);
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

// Check the two exits a native header would use against the checked routes.
// Scan the original flag writes directly, independently of the placement index.
function silent(code: Verified, start: StartId): void {
    const answer = code.answer(start);
    if (!is<Possible>(answer)) {
        return;
    }
    const before = code.start(start);
    const site = before.site;
    if (is<Edge>(site) && site.way.same(wayFailed)) {
        return;
    }
    if (code.route(answer.route).first !== null) {
        throw new Error("A header lost cleanup");
    }
    for (let i: uint32 = 0; i < code.changeCount(); i += 1) {
        const at = code.change(new Id<FlagChange>(i)).at;
        if (is<Id<Start>>(at) && at.same(start)) {
            throw new Error("A header lost a flag write");
        }
    }
    const after = code.arrival(answer.route);
    const waiting = before.waiting;
    const closing = before.closing;
    const pending = after.waiting;
    const close = after.closing;
    if (waiting === null ? pending !== null : pending === null || !waiting.same(pending)) {
        throw new Error("Changed pending exit");
    }
    if (closing === null ? close !== null : close === null || !closing.same(close)) {
        throw new Error("Changed close");
    }
}

function checkHeader(code: Verified, loop: Loop, header: LoopGuard): void {
    const phase = header.phase;
    if (is<LoopBody>(phase) && !phase.loop.same(loop.mark)) {
        throw new Error("Wrong body owner");
    }
    if (is<LoopStep>(phase) && !phase.loop.same(loop.mark)) {
        throw new Error("Wrong step owner");
    }
    const before = is<LoopBody>(phase);
    const block = before ? loop.body : loop.step;
    const at: uint32 = before ? 0 : block.count - 1;
    if (!code.body.operation(block, at).same(header.scope)) {
        throw new Error("Skipped body or step");
    }
    const scope = code.body.row(header.scope).operation;
    const choice = code.body.row(header.choice).operation;
    const leave = code.body.row(header.exit).operation;
    if (!is<Scope>(scope) || !is<Choose>(choice) || !is<Leave>(leave)) {
        throw new Error("Missing guard operations");
    }
    if (!code.body.operation(scope.body, scope.body.count - 1).same(header.choice)) {
        throw new Error("Moved test");
    }
    if (choice.yes.count !== 0 || choice.no.count !== 1 || !code.body.operation(choice.no, 0).same(header.exit)) {
        throw new Error("A header discarded an arm");
    }
    const reason = leave.exit;
    if (!is<BreakExit>(reason) || !reason.loop.same(loop.mark)) {
        throw new Error("Wrong break target");
    }
    const boundaries = code.boundaries(scope.mark);
    for (let i: uint32 = 0; i < boundaries.count; i += 1) {
        silent(code, code.at(boundaries, i));
    }
    for (let i: uint32 = 0; i < scope.body.count; i += 1) {
        const starts = code.starts(code.body.operation(scope.body, i));
        for (let j: uint32 = 0; j < starts.count; j += 1) {
            silent(code, code.at(starts, j));
        }
    }
    for (let arm: uint32 = 0; arm < 2; arm += 1) {
        const starts = code.starts(arm === 0 ? header.exit : header.scope);
        for (let j: uint32 = 0; j < starts.count; j += 1) {
            const start = code.at(starts, j);
            silent(code, start);
            const answer = code.answer(start);
            if (!is<Possible>(answer)) {
                continue;
            }
            const to = code.route(answer.route).to;
            if (arm === 0) {
                if (!is<AfterLoop>(to) || !to.loop.same(loop.mark)) {
                    throw new Error("Wrong false exit");
                }
            } else if (!before) {
                if (!is<LoopBody>(to) || !to.loop.same(loop.mark)) {
                    throw new Error("Step did not reach the next round");
                }
            } else if (block.count === 1) {
                if (!is<LoopStep>(to) || !to.loop.same(loop.mark)) {
                    throw new Error("Empty round skipped a step");
                }
            } else if (!is<Next>(to) || !to.operation.same(code.body.operation(block, 1))) {
                throw new Error("Wrong true exit");
            }
        }
    }
}

export function headerCount(program: Program, body: uint32, delayed: boolean): uint32 {
    const code: borrow<Verified> = new BodyList(program).code(program, body);
    const placement = nesting(code, delayed ? late : ordered);
    let count: uint32 = 0;
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const op = code.body.row(id).operation;
        const header = guard(code, placement, id);
        if (header === null) {
            continue;
        }
        if (!is<Loop>(op)) {
            throw new Error("Guard on a non-loop");
        }
        checkHeader(code, op, header);
        count += 1;
    }
    return count;
}

export function endsOf(program: Program, body: uint32, name: string): string {
    const code: borrow<Verified> = new BodyList(program).code(program, body);
    let result = createText();
    for (let i: uint32 = 0; i < code.actionCount(); i += 1) {
        const id = new Id<Action>(i);
        const work = code.action(id).work;
        const slot = wholeEnd(code, id);
        if (!is<RunEnd>(work)) {
            if (slot !== null) {
                throw new Error("Grant on a different action");
            }
            continue;
        }
        const place = code.body.place(code.release(work.step).place);
        if (!is<Id<Slot>>(place.root)) {
            continue;
        }
        const shown = code.body.slot(place.root).name;
        if (shown === null || shown.text === null || shown.text !== name) {
            continue;
        }
        if (slot !== null && !slot.same(place.root)) {
            throw new Error("Wrong owner");
        }
        appendText(result, slot === null ? "-" : "+");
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

export function installation(program: Program, entry: uint32): string {
    return registration(program, entry, false);
}

export function retainedCalls(program: Program, entry: uint32): string {
    const selected = selectedEntries(program, entry);
    if (selected === null) {
        throw new Error("Missing selection");
    }
    const body = selected.bodies.instance(program.entry(entry).instance);
    const code = selected.bodies.code(program, body);
    let result = createText();
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const op = code.body.row(id).operation;
        const root = selected.index.retainsTask(body, id);
        if (root && (!is<Call>(op) || selected.driver.frame === null || !selected.needsExecutor(body))) {
            throw new Error("Incomplete retained task registration");
        }
        if (is<Call>(op)) {
            appendText(result, root ? "R" : "-");
        }
    }
    return finishText(result);
}

export function rootFrame(program: Program, entry: uint32): string {
    return registration(program, entry, true);
}

export function taskCleanup(program: Program, producer: uint32, consumer: uint32): string {
    const selected = selectedEntries(program, 0);
    if (selected === null) {
        throw new Error("Missing selection");
    }
    const task = program.instance(new Id<InstanceKey>(producer)).signature.result;
    const signature = program.instance(new Id<InstanceKey>(consumer)).signature;
    const list = program.input(program.at(signature.inputs, 0)).type;
    let result = createText();
    appendText(result, selected.needsExecutorRelease(task) ? "T" : "-");
    appendText(result, selected.needsExecutorRelease(list) ? "L" : "-");
    appendText(result, selected.needsExecutor(consumer) ? "C" : "-");
    appendText(result, selected.needsExecutorRelease(signature.result) ? "S" : "-");
    return finishText(result);
}

// Query both the incoming frame values and their package callers. The wake
// travels in the opposite direction and can run on a thread without the owner.
export function producerExecutor(program: Program, entry: uint32, producer: uint32, consumer: uint32): string {
    const selected = selectedEntries(program, entry);
    if (selected === null) {
        throw new Error("Missing selection");
    }
    const sequence = program.instance(new Id<InstanceKey>(producer)).signature.result;
    let result = createText();
    appendText(result, selected.needsExecutor(producer) ? "P" : "-");
    appendText(result, selected.needsExecutorRelease(sequence) ? "E" : "-");
    appendText(result, selected.needsExecutor(consumer) ? "C" : "-");
    return finishText(result);
}

export function frameExecutor(program: Program, entry: uint32): string {
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ById(new Id<Entry>(entry)));
    const selected = selectedFacts(program, choices);
    if (is<SelectionIssue>(selected)) {
        return selected.reason;
    }
    const frame = selected.driver.frame;
    if (frame === null) {
        return "unused";
    }
    const signature = program.instance(frame).signature;
    const wakeField = program.types.fieldPosition(signature.result, "wake");
    if (wakeField === null) {
        return "missing wake";
    }
    const wake = program.types.argument(signature.result, wakeField);
    if (selected.needsExecutorValue(wake) || selected.needsExecutorRelease(wake)) {
        return "wake needs owner";
    }
    let result = createText();
    for (let i: uint32 = 0; i < 2; i += 1) {
        const input = program.input(program.at(signature.inputs, i)).type;
        appendText(result, selected.needsExecutorValue(input) ? "V" : "-");
        appendText(result, selected.needsExecutorRelease(input) ? "E" : "-");
    }
    let resume = false;
    let finish = false;
    for (let body: uint32 = 0; body < selected.bodies.instances; body += 1) {
        if (selected.index.body(body) && selected.needsExecutor(body)) {
            const name = program.instance(new Id<InstanceKey>(body)).name;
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

export function backgroundReport(program: Program, entry: uint32): string {
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ById(new Id<Entry>(entry)));
    const selected = selectedFacts(program, choices);
    if (is<SelectionIssue>(selected)) {
        return selected.reason;
    }
    const target = selected.driver.report;
    if (target === null) {
        return "unused";
    }
    const root = program.driverRoots.report;
    if (
        root === null ||
        !target.same(root) ||
        !selected.index.body(selected.bodies.instance(target)) ||
        selected.index.entry(target)
    ) {
        return "wrong body";
    }
    return program.instance(target).name;
}

// Either installer is an ordinary selected body, private to the driver.
function registration(program: Program, entry: uint32, frame: boolean): string {
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ById(new Id<Entry>(entry)));
    const selected = selectedFacts(program, choices);
    if (is<SelectionIssue>(selected)) {
        return selected.reason;
    }
    const target = frame ? selected.driver.frame : selected.driver.install;
    if (target === null) {
        return "unused";
    }
    const body = selected.bodies.instance(target);
    const root = frame ? program.driverRoots.frame : program.driverRoots.install;
    if (root === null || !target.same(root) || !selected.index.body(body) || selected.index.entry(target)) {
        return "wrong body";
    }
    const signature = program.instance(target).signature;
    const slot: uint32 = frame ? 0 : 3;
    const callback = program.input(program.at(signature.inputs, slot)).type;
    if (frame) {
        const close = program.input(program.at(signature.inputs, 1)).type;
        if (!selected.outside.gives(close)) {
            return "missing end";
        }
        for (let i: uint32 = 0; i < 2; i += 1) {
            const right = program.types.argument(signature.result, i);
            if (!selected.outside.crosses(right) || !selected.index.release(right)) {
                return "missing right";
            }
        }
    }
    if (
        !selected.outside.gives(callback) ||
        !selected.outside.crosses(signature.result) ||
        !selected.index.release(signature.result)
    ) {
        return "missing boundary";
    }
    return program.instance(target).name;
}
