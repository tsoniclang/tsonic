import type { ExternalRules } from "../../../src/source/external.js";
import { ExpressionRef } from "../../../src/core/bodies/structure.js";
import { Call as InvocationNode } from "../../../src/core/bodies/expressions.js";
import { Host, type Invocation } from "../../../src/program/targets/control/bodies.js";
import type { Use } from "../../../src/program/targets/control/events.js";
import { select } from "../../../src/program/targets/publication/select.js";
import type { Assembly } from "../../../src/program/rows/program.js";
import type { mut } from "../../../src/platform/core.js";
import { selectedFacts } from "../selected-facts.tsonic.js";
import { Edge, wayFailed } from "../../../src/core/bodies/edge.js";
import { Possible, RunEnd } from "../../../src/core/bodies/release.js";
import { Split } from "../../../src/core/operations/split.js";
import type { Verified } from "../../../src/core/bodies/verified.js";
import { Call } from "../../../src/core/operations/call.js";
import {
    Storage,
    Interior,
    storageAllocate,
    storageCapacity,
    storagePut,
    storageRead,
    storageEdit,
    storageTake,
    storageEnd,
    storageTransfer,
    storageSlide,
    storageFree,
    interiorEnclose,
    interiorOpen,
    interiorExclusive,
    interiorAccess,
    interiorInspect,
    scalarCharCode,
    scalarCode8,
    scalarCode16,
    ErrorAction,
    scalarFromCode,
    MachineTarget,
    errorNativeError,
    ScalarUnit,
    listAppend,
    listAppendOwned,
    listClear,
    listInsert,
    listLen,
    ListAction,
    slicePart,
    listPop,
    listPush,
    listRemove,
    ReplaceValue,
    listReserve,
    Resize,
    SliceAction,
    listSwap,
} from "../../../src/core/operations/machine.js";
import type { Body } from "../../../src/core/bodies/body.js";
import type { BodyRows } from "../../../src/core/bodies/body.js";
import { Suppliers } from "../../../src/program/targets/suppliers.js";
import { buildAt } from "../../../src/program/rows/function-source.js";
import type { Slot } from "../../../src/core/storage/slot.js";
import type { OperationRow } from "../../../src/core/operations/operation.js";
import type { InstanceKey } from "../../../src/core/storage/key.js";
import { appendText, createText, finishText } from "../../../src/platform/unicode.js";
import { sendable, shareable } from "../../../src/names/declarations/standard.js";
import type { ThreadPromise } from "../../../src/types/formation/bounds.js";
import { appendRow, createList, rowAt, rowCount } from "../../../src/platform/list.js";
import { kindCallable, kindString } from "../../../src/types/domains/domains.js";
import {
    activeType,
    bindingType,
    ArgumentPart,
    DeliveryPart,
    FieldPart,
    InputPart,
    optionalPayload,
    ResultPart,
    TypeContents,
} from "../../../src/program/types/type-contents.js";
import { Callers } from "../../../src/program/targets/callers.js";
import { ById, type Choice, SelectionIssue } from "../../../src/program/targets/selection/facts.js";
import type { Entry } from "../../../src/program/rows/boundary.js";
import { Id } from "../../../src/base/identity/id.js";
import { CallableConstant, type Constant } from "../../../src/core/storage/constant.js";
import { ExternalKey, type ModuleConstantKey } from "../../../src/core/storage/key.js";
import type { TypeRow } from "../../../src/types/rows/type-rows.js";
import { type borrow, Error, is, type uint32 } from "../../../src/platform/core.js";
import type { External } from "../../../src/program/rows/boundary.js";
import type { Program } from "../../../src/program/rows/program.js";
import { textOfType } from "../../../src/program/types/type-text.js";

function carrierStep(step: Storage | Interior): string {
    if (is<Storage>(step)) {
        if (storageAllocate.same(step.action)) {
            return "Allocate";
        }
        if (storageCapacity.same(step.action)) {
            return "Capacity";
        }
        if (storagePut.same(step.action)) {
            return "Put";
        }
        if (storageRead.same(step.action)) {
            return "Read";
        }
        if (storageEdit.same(step.action)) {
            return "Edit";
        }
        if (storageTake.same(step.action)) {
            return "Take";
        }
        if (storageEnd.same(step.action)) {
            return "End";
        }
        if (storageTransfer.same(step.action)) {
            return "Transfer";
        }
        if (storageSlide.same(step.action)) {
            return "Slide";
        }
        if (storageFree.same(step.action)) {
            return "Free";
        }
    }
    if (is<Interior>(step)) {
        if (interiorEnclose.same(step.action)) {
            return "Enclose";
        }
        if (interiorOpen.same(step.action)) {
            return "Open";
        }
        if (interiorExclusive.same(step.action)) {
            return "Exclusive";
        }
        if (interiorAccess.same(step.action)) {
            return "Access";
        }
        if (interiorInspect.same(step.action)) {
            return "Inspect";
        }
    }
    throw new Error("Missing carrier action");
}

function listStep(step: ListAction): string {
    const action = step.action;
    if (listLen.same(action)) {
        return "Len";
    }
    if (listPush.same(action)) {
        return "Push";
    }
    if (listPop.same(action)) {
        return "Pop";
    }
    if (listInsert.same(action)) {
        return "Insert";
    }
    if (listAppend.same(action)) {
        return "Append";
    }
    if (listAppendOwned.same(action)) {
        return "AppendOwned";
    }
    if (listRemove.same(action)) {
        return "Remove";
    }
    if (listSwap.same(action)) {
        return "Swap";
    }
    if (listClear.same(action)) {
        return "Clear";
    }
    if (is<Resize>(action)) {
        return "Resize";
    }
    if (listReserve.same(action)) {
        return "Reserve";
    }
    throw new Error("Unknown list action");
}

export function machineSteps(program: Program): string {
    const code: borrow<Verified> = program.instance(program.entry(0).instance).code;
    let result = createText();
    for (let i: uint32 = 0; i < code.body.rows.operations.count(); i += 1) {
        const id = new Id<OperationRow>(i);
        const op = code.body.rows.operations.at(id).operation;
        if (is<Split>(op)) {
            appendText(result, "Split");
        }
        if (!is<Call>(op) || !is<MachineTarget>(op.target)) {
            continue;
        }
        const action = op.target.operation;
        if (is<ScalarUnit>(action)) {
            if (scalarFromCode.same(action.action)) {
                appendText(result, "FromCode");
            }
            if (scalarCharCode.same(action.action)) {
                appendText(result, "CharCode");
            }
            if (scalarCode8.same(action.action)) {
                appendText(result, "Code8");
            }
            if (scalarCode16.same(action.action)) {
                appendText(result, "Code16");
            }
        }
        if (is<ReplaceValue>(action)) {
            appendText(result, "ReplaceValue");
        }
        if (is<Storage | Interior>(action)) {
            appendText(result, carrierStep(action));
        }
        if (is<ListAction>(action)) {
            appendText(result, listStep(action));
        }
        if (is<SliceAction>(action)) {
            appendText(result, slicePart.same(action.action) ? "Part" : "PartToChange");
        }
        if (is<ErrorAction>(action)) {
            appendText(result, errorNativeError.same(action.action) ? "NativeError" : "Error");
        }
        if (code.fails(id)) {
            appendText(result, "!");
        }
    }
    return finishText(result);
}

function at(program: Program, position: uint32): borrow<External, program> {
    return program.rows.externals.at(new Id<ExternalKey>(position));
}

export function externalCount(program: Program): uint32 {
    return program.rows.externals.count();
}
export function externalName(program: Program, position: uint32): string {
    return at(program, position).name;
}
export function externalLink(program: Program, position: uint32): string {
    return at(program, position).rules.id;
}
export function statedRequires(program: Program, position: uint32): boolean {
    return at(program, position).rules.effects.statedRequires;
}
export function residualCondition(program: Program, position: uint32): string | null {
    return at(program, position).rules.effects.condition;
}
export function externalOwner(program: Program, position: uint32): string | null {
    const owner = at(program, position).application.owner;
    return owner === null ? null : textOfType(program, owner);
}
export function argumentCount(program: Program, position: uint32): uint32 {
    return at(program, position).application.actuals.count;
}
export function argumentText(program: Program, position: uint32, slot: uint32): string {
    return textOfType(program, program.rows.pool.at(at(program, position).application.actuals, slot));
}
export function inputCount(program: Program, position: uint32): uint32 {
    return at(program, position).signature.inputs.count;
}
export function inputText(program: Program, position: uint32, slot: uint32): string {
    return textOfType(
        program,
        program.rows.inputs.at(program.rows.pool.at(at(program, position).signature.inputs, slot)).type,
    );
}
export function resultText(program: Program, position: uint32): string {
    return textOfType(program, at(program, position).signature.result);
}
export function runtimeRole(program: Program, position: uint32): string | null {
    const role = at(program, position).rules.effects.runtime;
    return role === null ? null : role.key;
}
export function foreignLink(program: Program, field: uint32): string {
    const link = at(program, 0).rules.effects.foreign;
    if (link === null) {
        return "";
    }
    return field === 0 ? link.symbol : link.archive;
}
export function classField(program: Program, index: uint32, field: uint32): string {
    const type = new Id<TypeRow>(index);
    const form = program.classForm(type);
    if (form === null) {
        return "none";
    }
    const layout = program.classLayout(type);
    const id = form.external ?? "local";
    if (layout !== null && (layout.form.external ?? "local") !== id) {
        throw new Error("Conflicting declaration identity");
    }
    const runtime = form.runtime;
    const role = runtime === null ? "" : runtime.key;
    const mode = program.types.open(type) ? "open" : "closed";
    return field === 0 ? id : field === 1 ? role : mode;
}

export function hiddenContent(program: Program, name: string): string {
    const parts = new TypeContents(program);
    for (let position: uint32 = 0; position < program.types.count(); position += 1) {
        const type = new Id<TypeRow>(position);
        const form = program.classForm(type);
        if (form === null || (form.external ?? "") !== name || program.types.open(type)) {
            continue;
        }
        const first = parts.first(type);
        if (first === 0) {
            return "absent";
        }
        const edge = parts.edge(first);
        if (parts.next(first) !== 0 || edge.inline || !edge.exposure || edge.signature || edge.support) {
            return "bad storage";
        }
        if (edge.access === null && !edge.owned && is<ArgumentPart>(edge.path)) {
            return "exposed";
        }
        if (!edge.owned) {
            return "bad storage";
        }
        return is<DeliveryPart>(edge.path) ? "pending" : "stored";
    }
    return "missing";
}

export function typeCount(program: Program): uint32 {
    return program.types.count();
}
export function countInput(program: Program, slot: uint32): uint32 | null {
    return at(program, 0).rules.parameter(slot).byteCount;
}
export function retirement(assembly: mut<Assembly>): string {
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ById(new Id<Entry>(0)));
    const selected = select(assembly, choices);
    if (is<SelectionIssue>(selected)) {
        return selected.reason;
    }
    const id = assembly.program.entry(0).instance;
    const number = selected.facts.bodies.instance(id);
    if (selected.facts.needsExecutor(number)) {
        return "Caller needs an executor";
    }
    const body = selected.body(number, new Host());
    const tree = assembly.program.instance(id).code.body.structure();
    let result = createText();
    for (let i: uint32 = 0; i < rowCount(tree.expressions); i += 1) {
        const row = body.expression(new ExpressionRef(body.owner, i));
        if (is<InvocationNode<Use, Invocation>>(row.kind)) {
            const call: borrow<Invocation> = row.kind.target;
            if (call.requiresExecutor || call.ownerExecutor(0)) {
                return "Wrong executor argument";
            }
            appendText(result, call.ownerExecutor(1) ? "O" : "P");
        }
    }
    return finishText(result);
}

export function callbackContext(program: Program, name: string): string {
    for (let i: uint32 = 0; i < program.externals(); i += 1) {
        const external = at(program, i);
        if (external.name !== name) {
            continue;
        }
        const context = external.rules.parameter(0).executor;
        return context === null ? "caller" : context.fresh ? "fresh" : "receiver";
    }
    return "missing";
}

export function externalEnds(program: Program, position: uint32): boolean {
    return at(program, position).rules.effects.ends ?? true;
}

export function inputWrites(program: Program, failed: boolean): string {
    const input = at(program, 0).rules.parameter(0);
    const write = failed ? input.failure : input.normal;
    return write.whole() ? "replace" : write.changes() ? "contents" : "none";
}

// How many function values name the operation.
export function valueCount(program: Program, position: uint32): uint32 {
    let count: uint32 = 0;
    for (let i: uint32 = 0; i < program.rows.constants.count(); i += 1) {
        const row = program.rows.constants.at(new Id<Constant>(i));
        if (!is<CallableConstant>(row)) {
            continue;
        }
        const target = row.target;
        if (is<Id<ExternalKey>>(target) && target.position === position) {
            count += 1;
        }
    }
    return count;
}

export function closedType(program: Program, name: string): uint32 {
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        if (!program.types.open(type) && !program.types.at(type).patterned && textOfType(program, type) === name) {
            return i;
        }
    }
    throw new Error("Missing closed type");
}

export function instanceCount(program: Program): uint32 {
    return program.rows.instances.count();
}

export function classConditions(program: Program, position: uint32, send: boolean): string {
    const promise: borrow<ThreadPromise | null> = program.threadPromise(
        new Id<TypeRow>(position),
        send ? sendable : shareable,
    );
    if (promise === null) {
        return "absent";
    }
    let result = createText();
    for (let i: uint32 = 0; i < promise.count(); i += 1) {
        appendText(result, promise.capability(i).name);
        appendText(result, "(");
        appendText(
            result,
            textOfType(program, program.types.argument(new Id<TypeRow>(position), promise.parameter(i))),
        );
        appendText(result, ")");
    }
    return finishText(result);
}

export function canSend(program: Program, position: uint32): boolean {
    return program.sendable(new Id<TypeRow>(position));
}

export function canShare(program: Program, position: uint32): boolean {
    return program.shareable(new Id<TypeRow>(position));
}

export function needsProgramThread(program: Program): boolean {
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ById(new Id<Entry>(0)));
    const selected = selectedFacts(program, choices);
    if (is<SelectionIssue>(selected)) {
        throw new Error("Expected one valid entry");
    }
    return selected.needsProgramThread(selected.bodies.instance(program.entry(0).instance));
}

export function needsExecutor(program: Program): boolean {
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ById(new Id<Entry>(0)));
    const selected = selectedFacts(program, choices);
    if (is<SelectionIssue>(selected)) {
        throw new Error("Expected one valid entry");
    }
    return selected.needsExecutor(selected.bodies.instance(program.entry(0).instance));
}

export function needsExecutorValue(program: Program): boolean {
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ById(new Id<Entry>(0)));
    const selected = selectedFacts(program, choices);
    if (is<SelectionIssue>(selected)) {
        throw new Error("Expected one valid entry");
    }
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        if (program.types.kind(type).same(kindCallable) && selected.needsExecutorValue(type)) {
            return true;
        }
    }
    return false;
}

export function startsTask(program: Program): boolean {
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ById(new Id<Entry>(0)));
    const selected = selectedFacts(program, choices);
    if (is<SelectionIssue>(selected)) {
        throw new Error("Expected one valid entry");
    }
    const calls = new Callers(program, selected);
    return calls.startsTask().body(selected.bodies.instance(program.entry(0).instance));
}

export function selectedBody(program: Program): boolean {
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ById(new Id<Entry>(0)));
    const selected = selectedFacts(program, choices);
    if (is<SelectionIssue>(selected)) {
        return false;
    }
    return rowCount(selected.entries) === 1 && selected.index.entry(program.entry(0).instance);
}

export function fallibleInput(program: Program): boolean {
    const signature = program.instance(program.entry(0).instance).signature;
    const type = program.input(program.at(signature.inputs, 0)).type;
    const contents = new TypeContents(program);
    return contents.visible(type) && contents.throws(type) && !contents.hookThrows(type);
}

// A callable field and an interface method both have one input and one result.
// Only the method belongs to an interface requirement.
export function signaturePath(program: Program, method: boolean): boolean {
    const signature = program.instance(program.entry(0).instance).signature;
    let type = program.input(program.at(signature.inputs, 0)).type;
    const contents = new TypeContents(program);
    if (!method) {
        const field = contents.edge(contents.first(type));
        const path = field.path;
        if (!is<FieldPart>(path) || path.position !== 0 || !field.owned) {
            return false;
        }
        type = field.type;
    }
    const first = contents.first(type);
    const input = contents.edge(first).path;
    if (!is<InputPart>(input) || input.position !== 0) {
        return false;
    }
    const second = contents.next(first);
    const next = contents.edge(second).path;
    const owner = input.requirement;
    if (!method) {
        return owner === null && is<ResultPart>(next) && next.requirement === null;
    }
    // A method has its receiver before the written input.
    const layout = program.interfaceLayout(type);
    if (layout === null || owner === null || !owner.same(program.at(layout.requirements, 0))) {
        return false;
    }
    if (!is<InputPart>(next) || next.position !== 1) {
        return false;
    }
    const result = contents.edge(contents.next(second)).path;
    if (!is<ResultPart>(result)) {
        return false;
    }
    const written = next.requirement;
    const output = result.requirement;
    return written !== null && owner.same(written) && output !== null && owner.same(output);
}

export function activeText(program: Program): boolean {
    if (program.constants() !== 1) {
        return false;
    }
    const c = program.constant(new Id<ModuleConstantKey>(0));
    const arm = activeType(program, c.type, c.value);
    return arm !== null && program.types.kind(arm).same(kindString) && optionalPayload(program, c.type) === null;
}

export function optionalPath(program: Program): boolean {
    const signature = program.instance(program.entry(0).instance).signature;
    const root = program.input(program.at(signature.inputs, 0)).type;
    const payload = optionalPayload(program, root);
    let path = createList<uint32>();
    const original = bindingType(program, root, path);
    if (payload === null || original === null || !root.same(original)) {
        return false;
    }
    appendRow<uint32>(path, 0);
    const list = bindingType(program, root, path);
    if (list === null || !payload.same(list)) {
        return false;
    }
    appendRow<uint32>(path, 0);
    const item = bindingType(program, root, path);
    if (item === null || !program.types.kind(item).same(kindString)) {
        return false;
    }
    appendRow<uint32>(path, 0);
    let bad = createList<uint32>();
    appendRow<uint32>(bad, 1);
    return bindingType(program, root, path) === null && bindingType(program, root, bad) === null;
}

export function entryFailure(program: Program): boolean {
    return at(program, 0).rules.effects.mayFail;
}
export function executionFailure(program: Program): boolean {
    return at(program, 0).rules.effects.executionMayFail;
}
export function closeFailure(program: Program): boolean {
    return at(program, 0).rules.effects.closeMayFail;
}

// Report both a job and a separate ordinary parameter of exactly the same type.
export function forwarded(program: Program): uint32 {
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ById(new Id<Entry>(0)));
    const selected = selectedFacts(program, choices);
    if (is<SelectionIssue>(selected)) {
        throw new Error("Expected one valid entry");
    }
    const jobs = new Suppliers(program, selected);
    for (let i: uint32 = 0; i < selected.bodies.instances; i += 1) {
        if (!selected.index.body(i) || selected.index.entry(new Id<InstanceKey>(i))) {
            continue;
        }
        const body: borrow<Body> = selected.bodies.code(program, i).body;
        if (body.inputs.count !== 3) {
            continue;
        }
        if (selected.indirectCaller(i)) {
            throw new Error("Direct helper marked as indirect");
        }
        const one = body.rows.pool.at<Slot>(body.inputs, 1);
        const two = body.rows.pool.at<Slot>(body.inputs, 2);
        if (!jobs.carriesJob(i, one) || jobs.carriesJob(i, two)) {
            continue;
        }
        const answers = jobs.resolve(program, selected, i, one);
        if (answers === null) {
            return 0;
        }
        let score: uint32 = 0;
        for (let j: uint32 = 0; j < rowCount(answers); j += 1) {
            const answer = rowAt(answers, j);
            const source = answer.source;
            if (is<Id<OperationRow>>(source)) {
                const rows: borrow<BodyRows> = selected.bodies.code(program, answer.body).body.rows;
                if (!jobs.carriesJob(answer.body, buildAt(rows, source).result)) {
                    throw new Error("Missing build");
                }
                const closure = selected.bodies.closure(buildAt(rows, source).body);
                if (!selected.indirectCaller(closure)) {
                    throw new Error("Missing indirect closure");
                }
                score += 1;
            } else {
                if (answer.operation === null || answer.position !== 1) {
                    throw new Error("Missing named input");
                }
                if (!selected.indirectCaller(selected.bodies.instance(source))) {
                    throw new Error("Missing indirect supplier");
                }
                score += 10;
            }
        }
        return score;
    }
    return 0;
}

export function interfaceExecutor(program: Program, release: boolean): boolean {
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ById(new Id<Entry>(0)));
    const selected = selectedFacts(program, choices);
    if (is<SelectionIssue>(selected)) {
        throw new Error("Expected one valid entry");
    }
    const type = program.instance(rowAt(selected.entries, 0).instance).signature.result;
    return release
        ? selected.needsExecutorRelease(type)
        : selected.needsExecutorRequirement(program.requirementAt(type, 0));
}

export function selectedResultEnd(program: Program): boolean {
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ById(new Id<Entry>(0)));
    const selected = selectedFacts(program, choices);
    if (is<SelectionIssue>(selected)) {
        throw new Error("Expected one valid entry");
    }
    return selected.endWork(program.instance(rowAt(selected.entries, 0).instance).signature.result);
}

function endsOnFailure(code: Verified, id: Id<OperationRow>, slot: Id<Slot>): boolean {
    const starts = code.starts(id);
    for (let i: uint32 = 0; i < starts.count; i += 1) {
        const start = code.at(starts, i);
        const site = code.start(start).site;
        const answer = code.answer(start);
        if (!is<Edge>(site) || !site.way.same(wayFailed) || !is<Possible>(answer)) {
            continue;
        }
        let count: uint32 = 0;
        for (let at = code.route(answer.route).first; at !== null; at = code.action(at).then) {
            const work = code.action(at).work;
            if (!is<RunEnd>(work)) {
                continue;
            }
            const root = code.body.place(code.release(work.step).place).root;
            if (is<Id<Slot>>(root) && root.same(slot)) {
                count += 1;
            }
        }
        if (count === 1) {
            return true;
        }
    }
    return false;
}

function deniedJobEnds(code: Verified, job: Id<Slot>): boolean {
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        if (is<Call>(code.body.row(id).operation) && endsOnFailure(code, id, job)) {
            return true;
        }
    }
    return false;
}

export function jobIssueStart(program: Program): uint32 | null {
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ById(new Id<Entry>(0)));
    const selected = selectedFacts(program, choices);
    if (!is<SelectionIssue>(selected)) {
        throw new Error("Expected the job to be unresolved");
    }
    const site = selected.site;
    if (selected.position !== null || selected.related !== null || site === null || site.source !== "entry.ts") {
        throw new Error("Job failed outside its own call");
    }
    return site.start;
}

// The submitting call can be in a specialized constructor rather than the entry.
export function specializedJob(program: Program): string {
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ById(new Id<Entry>(0)));
    const selected = selectedFacts(program, choices);
    if (is<SelectionIssue>(selected)) {
        return selected.reason;
    }
    const plain = program.rows.plainJob;
    const fresh = program.rows.freshJob;
    if (plain === null || fresh === null) {
        return "Missing launch wrappers";
    }
    const direct = selected.index.body(selected.bodies.instance(plain));
    const wrapped = selected.index.body(selected.bodies.instance(fresh));
    return direct === wrapped ? "Expected one launch" : wrapped ? "F" : "P";
}

export function jobs(program: Program, later: boolean): string {
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ById(new Id<Entry>(0)));
    const selected = selectedFacts(program, choices);
    if (is<SelectionIssue>(selected)) {
        return selected.reason;
    }
    const number = selected.bodies.instance(program.entry(0).instance);
    if (selected.needsExecutor(number)) {
        return "Executor leaked to caller";
    }
    const code = selected.bodies.code(program, number);
    const plain = program.rows.plainJob;
    const fresh = program.rows.freshJob;
    let result = createText();
    let direct = false;
    let wrapped = false;
    let pending: Id<Slot> | null = null;
    let retired = false;
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const op = code.body.row(id).operation;
        if (!is<Call>(op)) {
            continue;
        }
        if (pending !== null && endsOnFailure(code, id, pending)) {
            retired = true;
        }
        const original = op.target;
        if (plain === null) {
            if (!is<Id<ExternalKey>>(original) || op.inputs.count === 0) {
                continue;
            }
            const job = code.body.taken(code.body.at(op.inputs, 0));
            appendText(result, "D");
            if (later && is<Id<Slot>>(job)) {
                retired = deniedJobEnds(code, job);
            }
            continue;
        }
        if (!is<Id<InstanceKey>>(original) || !plain.same(original)) {
            continue;
        }
        const target = selected.index.target(number, id, op);
        if (!is<Id<InstanceKey>>(target)) {
            return "Expected direct job call";
        }
        if (selected.failures.operation(program, number, id)) {
            return "Fallible transfer";
        }
        pending = op.result;
        if (plain.same(target)) {
            appendText(result, "P");
            direct = true;
        } else if (fresh !== null && fresh.same(target)) {
            appendText(result, "F");
            wrapped = true;
        } else {
            return "Unknown job target";
        }
    }
    if (later && !retired) {
        return "No cleanup on failure";
    }
    if (plain !== null && direct !== selected.index.body(selected.bodies.instance(plain))) {
        return "Plain demand";
    }
    if (fresh !== null && wrapped !== selected.index.body(selected.bodies.instance(fresh))) {
        return "Fresh demand";
    }
    return finishText(result);
}

export function suppliedActions(program: Program): string {
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ById(new Id<Entry>(0)));
    const selected = selectedFacts(program, choices);
    if (is<SelectionIssue>(selected)) {
        throw new Error("Expected one valid entry");
    }
    const suppliers = new Suppliers(program, selected);
    const body = selected.bodies.instance(program.entry(0).instance);
    const code = selected.bodies.code(program, body);
    let result = createText();
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const call = code.body.row(id).operation;
        if (!is<Call>(call) || !is<Id<ExternalKey>>(call.target) || call.inputs.count !== 2) {
            continue;
        }
        for (let i: uint32 = 0; i < 2; i += 1) {
            const found = suppliers.input(program, selected, body, id, i);
            if (found === null) {
                appendText(result, "?");
                continue;
            }
            for (let j: uint32 = 0; j < rowCount(found); j += 1) {
                const item = rowAt(found, j);
                if (!selected.index.body(item.invocation)) {
                    throw new Error("Unselected supplier");
                }
                appendText(result, item.callExecutor ? "C" : "-");
                appendText(result, item.endExecutor ? "E" : "-");
            }
        }
    }
    return finishText(result);
}

export function scopedWorkers(assembly: mut<Assembly>): string {
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ById(new Id<Entry>(0)));
    const selected = select(assembly, choices);
    if (is<SelectionIssue>(selected)) {
        return selected.reason;
    }
    const program: borrow<Program> = assembly.program;
    if (selected.facts.needsExecutor(selected.facts.bodies.instance(program.entry(0).instance))) {
        return "Caller needs an executor";
    }
    let result = createText();
    for (let n: uint32 = 0; n < selected.facts.bodies.count; n += 1) {
        if (!selected.facts.index.body(n)) {
            continue;
        }
        const body = selected.body(n, new Host());
        const tree = selected.facts.bodies.code(program, n).body.structure();
        for (let i: uint32 = 0; i < rowCount(tree.expressions); i += 1) {
            const row = body.expression(new ExpressionRef(body.owner, i));
            if (!is<InvocationNode<Use, Invocation>>(row.kind)) {
                continue;
            }
            const call: borrow<Invocation> = row.kind.target;
            if (!is<Id<ExternalKey>>(call.target)) {
                continue;
            }
            const rules: borrow<ExternalRules> = program.external(call.target).rules;
            if (rules.receiver === null || rules.parameterCount() !== 1 || rules.parameter(0).bound === null) {
                continue;
            }
            const worker = call.scopedWorker;
            if (worker !== null) {
                const expected = program.rows.scopedJob;
                if (
                    expected === null ||
                    !worker.same(expected) ||
                    !selected.facts.index.body(selected.facts.bodies.instance(worker))
                ) {
                    return "Wrong driver entry";
                }
                appendText(result, "W");
            } else {
                appendText(result, "P");
            }
        }
    }
    return finishText(result);
}
