import { neverFails } from "../../../src/core/bodies/verified.js";
import type { Facts as SelectedFacts } from "../../../src/program/targets/selection/facts.js";
import { BindingRef, StatementRef, ExpressionRef } from "../../../src/core/bodies/structure.js";
import { Offer, Traversal } from "../../../src/core/bodies/statements.js";
import { Host } from "../../../src/program/targets/control/bodies.js";
import {
    type ItemDelivery,
    Outcomes,
    Path,
    type Suspension,
    type Use,
} from "../../../src/program/targets/control/events.js";
import { Handler, Install, Action as CleanupAction, StepRef } from "../../../src/program/targets/control/cleanup.js";
import { pascalCase, camelCase, snakeCase, upperSnakeCase } from "../../../src/base/text/name-style.js";
import { Id } from "../../../src/base/identity/id.js";
import { type Uint32Vector, zeros } from "../../../src/base/identity/uint32-vector.js";
import type { Body } from "../../../src/core/bodies/body.js";
import { terminalForm } from "../../../src/core/bodies/function.js";
import { ClosingBody, Raising } from "../../../src/core/bodies/ways.js";
import type { ClassLayout, Field, InterfaceLayout } from "../../../src/core/storage/layout.js";
import { ExternalKey, InstanceKey, ModuleConstantKey } from "../../../src/core/storage/key.js";
import { type Frame, type Route, type Action, RunEnd } from "../../../src/core/bodies/release.js";
import { FieldStep, type Place } from "../../../src/core/storage/place.js";
import type { OperationRow } from "../../../src/core/operations/operation.js";
import type { Slot } from "../../../src/core/storage/slot.js";
import { ClosureBuild } from "../../../src/core/operations/build.js";
import { Fillers } from "../../../src/core/bodies/fillers.js";
import { Call } from "../../../src/core/operations/call.js";
import { Advance, Loop, Yield } from "../../../src/core/operations/control.js";
import { Copy } from "../../../src/core/operations/transfer.js";
import { allOf } from "../../../src/instances/retention/kept.js";
import { tidy } from "../../../src/instances/tidy.js";
import { Uses } from "../../../src/instances/retention/uses.js";
import { kindSequence, kindVoid } from "../../../src/types/domains/domains.js";
import { languageModule } from "../../../src/names/declarations/language.js";
import { type borrow, Error, is, move, type mut, type uint32 } from "../../../src/platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../../src/platform/list.js";
import { BodyList, SlotSpace } from "../../../src/program/rows/body-list.js";
import type { Entry } from "../../../src/program/rows/boundary.js";
import { written } from "../../../src/program/rows/order.js";
import { Outline } from "../../../src/program/rows/outline.js";
import type { Assembly, Program } from "../../../src/program/rows/program.js";
import {
    ById,
    ByName,
    type Choice,
    select,
    Selection,
    SelectionIssue,
} from "../../../src/program/targets/publication/select.js";
import { Actions, ActionScope, type Retained } from "../../../src/program/targets/control/exits.js";
import { Releasing } from "../../../src/program/targets/releasing.js";
import { Callers } from "../../../src/program/targets/callers.js";
import { Frames } from "../../../src/program/targets/control/frames.js";
import { frameBody, makerOf } from "../../../src/program/targets/selection/ready.js";
import { numberedName } from "../../../src/base/text/digits.js";
import { TypeNames } from "../../../src/program/types/public-names.js";
import { TypeContents } from "../../../src/program/types/type-contents.js";
import { textOfInstance, textOfType } from "../../../src/program/types/type-text.js";
import { type ModuleKey, PackageNames } from "../../../src/source/project.js";
import type { StepId } from "../../../src/types/domains/steps.js";
import type { TypeId, TypeRow } from "../../../src/types/rows/type-rows.js";
import { appendText, createText, finishText } from "../../../src/platform/unicode.js";
import { checked } from "../../evaluate/client/checked.tsonic.js";

export function instanceCount(program: Program): uint32 {
    return program.rows.instances.count();
}
export function instanceText(program: Program, position: uint32): string {
    return textOfInstance(program, new Id<InstanceKey>(position));
}

export function typeCount(program: Program): uint32 {
    return program.types.count();
}
export function typeOpen(program: Program, position: uint32): boolean {
    return program.types.open(new Id<TypeRow>(position));
}
export function typeText(program: Program, position: uint32): string {
    return textOfType(program, new Id<TypeRow>(position));
}

export function copies(program: Program, position: uint32): boolean {
    return program.copies(new Id<TypeRow>(position));
}

// The types of all slots.
export function slotTypes(program: Program): List<uint32> {
    let result = createList<uint32>();
    const bodies = new BodyList(program);
    for (let number: uint32 = 0; number < bodies.count; number += 1) {
        const body: borrow<Body> = bodies.code(program, number).body;
        for (let position: uint32 = 0; position < body.rows.slots.count(); position += 1) {
            const type = body.rows.slots.at(new Id<Slot>(position)).type;
            if (!program.types.kind(type).same(kindVoid)) {
                appendRow(result, type.position);
            }
        }
    }
    return move(result);
}

// The rows of each kind that no operation of a block uses: operations, slots, members, taken values, captures, elements,
// scopes and loops. Verification names further places for its releases, so places are left out.
export function idleRows(program: Program): List<uint32> {
    let result = createList<uint32>();
    const bodies = new BodyList(program);
    for (let number: uint32 = 0; number < bodies.count; number += 1) {
        const code = bodies.code(program, number);
        const body: borrow<Body> = code.body;
        const all = allOf(body);
        let uses = new Uses(body, all);
        // The verifier can add error storage that only a published route names.
        for (let i: uint32 = 0; i < code.routeCount(); i += 1) {
            const reason = code.route(new Id<Route>(i)).reason;
            if (is<Raising>(reason)) {
                uses.slots.replace(reason.error.position, 1);
            } else if (is<ClosingBody>(reason)) {
                const error = reason.error;
                if (error !== null) {
                    uses.slots.replace(error.position, 1);
                }
            }
        }
        // A constant has no operand slot. Its yield offer has a home of its
        // own until delivery or close. A slot operand must reuse that slot.
        for (let i: uint32 = 0; i < code.frameRowCount(); i += 1) {
            const frame = code.frameRow(new Id<Frame>(i));
            const op = body.row(frame.point).operation;
            const home = frame.ready;
            if (!is<Yield>(op)) {
                if (home !== null) {
                    throw new Error("Offer outside yield");
                }
                continue;
            }
            const value = op.value;
            if (home === null || (is<Id<Slot>>(value) && !home.same(value))) {
                throw new Error("Wrong yield home");
            }
            uses.slots.replace(home.position, 1);
        }
        appendRow(result, body.rows.operations.count() - all.count);
        appendRow(result, zerosIn(uses.slots));
        appendRow(result, zerosIn(uses.members));
        appendRow(result, zerosIn(uses.taken));
        appendRow(result, zerosIn(uses.captures));
        appendRow(result, zerosIn(uses.elements));
        appendRow(result, zerosIn(uses.scopes));
        appendRow(result, zerosIn(uses.loops));
    }
    return move(result);
}

// The rules of the verifier hold again for every body: nothing is used before it has a value, and every way gives a result.
// The evidence of these tests knows the closed types and no loans. It throws if a rule is broken or a row is missing.
export function verifyAgain(assembly: mut<Assembly>): uint32 {
    const program: borrow<Program> = assembly.program;
    const bodies = new BodyList(program);
    for (let number: uint32 = 0; number < bodies.count; number += 1) {
        const body: borrow<Body> = bodies.code(program, number).body;
        const all = allOf(body);
        checked(tidy(body, all, new Uses(body, all), assembly.stamps, null), program.rows, program.types);
    }
    return bodies.count;
}

function zerosIn(marks: Uint32Vector): uint32 {
    let count: uint32 = 0;
    for (let position: uint32 = 0; position < marks.count(); position += 1) {
        if (marks.at(position) === 0) {
            count += 1;
        }
    }
    return count;
}

export function classCount(program: Program): uint32 {
    return program.rows.classes.count();
}
export function className(program: Program, position: uint32): string {
    return program.rows.classes.at(new Id<ClassLayout>(position)).name;
}
export function classId(program: Program, position: uint32): string | null {
    return program.rows.classes.at(new Id<ClassLayout>(position)).form.external;
}
export function interfaceCount(program: Program): uint32 {
    return program.rows.interfaces.count();
}
export function interfaceName(program: Program, position: uint32): string {
    return program.rows.interfaces.at(new Id<InterfaceLayout>(position)).name;
}

export function contents(program: Program): TypeContents {
    return new TypeContents(program);
}
export function fieldModes(rows: TypeContents, type: uint32): List<string> {
    let result = createList<string>();
    for (let i = rows.first(new Id<TypeRow>(type)); i !== 0; i = rows.next(i)) {
        const edge = rows.edge(i);
        const access = edge.access;
        if (access === null || edge.owned !== edge.inline || edge.support === edge.owned) {
            throw new Error("Inconsistent field edge");
        }
        appendRow(result, edge.owned ? "owned" : access.mutable() ? "mut" : "read");
    }
    return move(result);
}

export function reads(rows: TypeContents, type: uint32): boolean {
    return rows.reads(new Id<TypeRow>(type));
}
export function changes(rows: TypeContents, type: uint32): boolean {
    return rows.changes(new Id<TypeRow>(type));
}
export function functions(rows: TypeContents, type: uint32): boolean {
    return rows.functions(new Id<TypeRow>(type));
}
export function interfaces(rows: TypeContents, type: uint32): boolean {
    return rows.interfaces(new Id<TypeRow>(type));
}
export function group(rows: TypeContents, type: uint32): uint32 | null {
    return rows.group(new Id<TypeRow>(type));
}

export function line(program: Program, module: uint32, offset: uint32): uint32 {
    return program.position(new Id<ModuleKey>(module), offset).line;
}
export function column(program: Program, module: uint32, offset: uint32): uint32 {
    return program.position(new Id<ModuleKey>(module), offset).column;
}

// The text of each place of an operation in the source of the language.
export function languagePlaces(program: Program): List<string> {
    let result = createList<string>();
    const source = languageModule(0);
    const bodies = new BodyList(program);
    for (let number: uint32 = 0; number < bodies.count; number += 1) {
        const body: borrow<Body> = bodies.code(program, number).body;
        for (let position: uint32 = 0; position < body.rows.operations.count(); position += 1) {
            const site = program.site(body.rows.operations.at(new Id<OperationRow>(position)).origin);
            if (!program.rows.modules.at(site.module).language()) {
                continue;
            }
            const part = source.text().slice(site.start, site.end);
            if (part === null) {
                throw new Error("Not a place in the source of the language");
            }
            appendRow(result, part);
        }
    }
    return move(result);
}

function selected(assembly: mut<Assembly>, choices: List<Choice>): Selection {
    let selection = select(assembly, choices);
    if (is<SelectionIssue>(selection)) {
        throw new Error("Expected valid entries");
    }
    return move(selection);
}

export function reachOf(assembly: mut<Assembly>, entry: uint32): Selection {
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ById(new Id<Entry>(entry)));
    return selected(assembly, choices);
}

export function selectedOrigin(assembly: mut<Assembly>, index: uint32): uint32 {
    const main = assembly.program.main;
    const selection = main === null ? reachOf(assembly, index) : selected(assembly, createList<Choice>());
    const program: borrow<Program> = assembly.program;
    const entry = rowAt(selection.facts.entries, 0);
    const site = program.site(entry.origin);
    if (!entry.root.same(site.module)) {
        throw new Error("The export belongs to the selecting root");
    }
    if (!rowAt(selection.facts.demand, 0).origin.node.same(entry.origin.node)) {
        throw new Error("Wrong first use");
    }
    if (main !== null && !program.instance(main).origin.node.same(entry.origin.node)) {
        throw new Error("Wrong main");
    }
    return site.start;
}

export function reachBoth(assembly: mut<Assembly>, first: uint32, second: uint32): Selection {
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ById(new Id<Entry>(first)));
    appendRow<Choice>(choices, new ById(new Id<Entry>(second)));
    return selected(assembly, choices);
}

export function resultDuty(program: Program, selection: Selection, entry: uint32): boolean {
    return selection.facts.hasDuty(program.instance(rowAt(selection.facts.entries, entry).instance).signature.result);
}

export function demandsEnd(selection: Selection, type: uint32): boolean {
    for (let i: uint32 = 0; i < rowCount(selection.facts.demand); i += 1) {
        const row = rowAt(selection.facts.demand, i);
        const subject = row.subject;
        if (row.reason === "End" && is<Id<TypeRow>>(subject) && subject.position === type) {
            return true;
        }
    }
    return false;
}

export function reachedExternals(selection: Selection): uint32 {
    let count: uint32 = 0;
    for (let i: uint32 = 0; i < rowCount(selection.facts.demand); i += 1) {
        if (rowAt(selection.facts.demand, i).reason === "External") {
            count += 1;
        }
    }
    return count;
}

export function selectedHook(program: Program, selection: Selection, instance: uint32): boolean {
    const id = new Id<InstanceKey>(instance);
    const type = program.input(program.at(program.instance(id).signature.inputs, 0)).type;
    return new Releasing(program, selection.facts, zeros(program.types.count())).hookThrows(type);
}

export function releaseFacts(
    program: Program,
    selection: Selection,
    type: uint32,
    retain: uint32 | null,
): List<boolean> {
    const value = new Id<TypeRow>(type);
    let own = zeros(program.types.count());
    if (retain !== null) {
        own.replace(retain, 1);
    }
    const releasing = new Releasing(program, selection.facts, own);
    let result = createList<boolean>();
    appendRow(result, selection.facts.endWork(value));
    appendRow(result, releasing.has(value));
    appendRow(result, releasing.throws(value));
    return move(result);
}

// The first argument of the named owner is released at the end of the body.
export function selectedEnd(program: Program, selection: Selection, instance: uint32, retain: boolean): List<boolean> {
    const id = new Id<InstanceKey>(instance);
    const type = program.input(program.at(program.instance(id).signature.inputs, 0)).type;
    const code = selection.facts.bodies.code(program, instance);
    let own = zeros(program.types.count());
    let kept = createList<Retained>();
    if (retain) {
        own.replace(type.position, 1);
        appendRow<Retained>(kept, type);
    }
    const releasing = new Releasing(program, selection.facts, own);
    const conservative = new Actions(program, code, kept, null);
    const selected = new Actions(program, code, kept, new ActionScope(selection.facts, instance, null));
    let result = createList<boolean>();
    appendRow(result, selection.facts.environmentFree(type));
    appendRow(result, releasing.has(type));
    appendRow(result, releasing.throws(type));
    for (let i: uint32 = 0; i < code.actionCount(); i += 1) {
        const action = new Id<Action>(i);
        const work = code.action(action).work;
        if (!is<RunEnd>(work) || !code.body.place(code.release(work.step).place).type.same(type)) {
            continue;
        }
        appendRow(result, conservative.work(action));
        appendRow(result, selected.work(action));
        appendRow(result, selected.fails(action));
        return move(result);
    }
    throw new Error("Missing owner end");
}

export function arrowAccess(program: Program, instance: uint32): string {
    const code = new BodyList(program).code(program, instance);
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const op = code.body.row(id).operation;
        if (is<ClosureBuild>(op)) {
            return op.exclusive ? "exclusive" : "read";
        }
    }
    return "none";
}

export function suppliedEnvironment(program: Program, instance: uint32): string {
    const code = new BodyList(program).code(program, instance);
    for (let i: uint32 = 0; i < code.actionCount(); i += 1) {
        const work = code.action(new Id<Action>(i)).work;
        if (!is<RunEnd>(work)) {
            continue;
        }
        const supplier = code.end(code.facts.releases.at(work.step).place);
        if (supplier !== null) {
            return supplier.closure === null ? "empty" : "captured";
        }
    }
    return "unknown";
}

export function localRelease(program: Program, instance: uint32): boolean {
    const code = new BodyList(program).code(program, instance);
    for (let i: uint32 = 0; i < code.actionCount(); i += 1) {
        const work = code.action(new Id<Action>(i)).work;
        if (is<RunEnd>(work) && !code.facts.releases.at(work.step).plain) {
            return true;
        }
    }
    return false;
}
export function reaches(selection: Selection, instance: uint32): boolean {
    return selection.facts.index.body(selection.facts.bodies.instance(new Id<InstanceKey>(instance)));
}

export function linked(selection: Selection, instance: uint32): boolean {
    for (let i: uint32 = 0; i < rowCount(selection.facts.demand); i += 1) {
        const row = rowAt(selection.facts.demand, i);
        const subject = row.subject;
        if (row.reason === "Link" && is<Id<InstanceKey>>(subject) && subject.position === instance) {
            return true;
        }
    }
    return false;
}

export function reachedBodies(selection: Selection): uint32 {
    let count: uint32 = 0;
    for (let i: uint32 = 0; i < selection.facts.bodies.count; i += 1) {
        if (selection.facts.index.body(i)) {
            count += 1;
        }
    }
    return count;
}

export function selectedFailure(program: Program, selection: Selection, number: uint32, query: string): boolean {
    const code = selection.facts.bodies.code(program, number);
    if (query === "original") {
        return !code.facts.effect.same(neverFails);
    }
    if (query === "entry") {
        return selection.facts.failures.body(number);
    }
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const op = code.body.row(id).operation;
        if (is<Call>(op) && selection.facts.failures.operation(program, number, id)) {
            return true;
        }
    }
    return false;
}

// Whether an operation of this instance can fail.
export function failing(program: Program, instance: uint32): boolean {
    const code = new BodyList(program).code(program, instance);
    for (let position: uint32 = 0; position < code.facts.operations.count(); position += 1) {
        if (code.fails(new Id<OperationRow>(position))) {
            return true;
        }
    }
    return false;
}

export function terminal(program: Program, body: uint32): boolean {
    return new BodyList(program).form(program, body).same(terminalForm);
}

export function waits(program: Program, body: uint32): boolean {
    return new BodyList(program).form(program, body).waits;
}
export function yields(program: Program, body: uint32): boolean {
    return new BodyList(program).form(program, body).yields;
}
export function bodyCount(program: Program): uint32 {
    return new BodyList(program).count;
}

// Whether the order, the tree of blocks and the operations of each body agree.
export function consistent(program: Program): boolean {
    const bodies = new BodyList(program);
    const slots = new SlotSpace(program, bodies);
    let before: uint32 = 0;
    for (let number: uint32 = 0; number < bodies.count; number += 1) {
        const body: borrow<Body> = bodies.code(program, number).body;
        if (!agree(body)) {
            return false;
        }
        const last = slots.result(program, bodies, number);
        if (!copied(program, body)) {
            return false;
        }
        if (last < before || last >= slots.count) {
            return false;
        }
        before = last + 1;
    }
    return before === slots.count;
}

// Only what has a copy is copied.
function copied(program: Program, body: Body): boolean {
    for (let position: uint32 = 0; position < body.rows.operations.count(); position += 1) {
        const operation = body.rows.operations.at(new Id<OperationRow>(position)).operation;
        if (is<Copy>(operation) && !program.copies(body.rows.slots.at(operation.result).type)) {
            return false;
        }
    }
    return true;
}

function agree(body: Body): boolean {
    const order = written(body, body.root);
    const outline = new Outline(body);
    let block: uint32 = 0;
    for (let position: uint32 = 0; position < order.count(); position += 1) {
        const id = order.at(position);
        const spot = outline.spot(id);
        if (!outline.operation(body, spot).same(id) || !outline.within(0, id)) {
            return false;
        }
        if (spot.block > block) {
            block = spot.block;
        }
        if (spot.block === 0) {
            continue;
        }
        const owner = new Id<OperationRow>(outline.owner(spot.block) - 1);
        // An operation comes before those in its blocks.
        if (!outline.contains(owner, id) || outline.spot(owner).block >= spot.block) {
            return false;
        }
        if (position === 0) {
            return false;
        }
    }
    return block < outline.count();
}

// Read the actual identities, including the places formed by constructors and ordinary reads.
export function fieldIdentities(program: Program, owner: uint32): List<uint32> {
    let result = createList<uint32>();
    const type = new Id<TypeRow>(owner);
    const fields = program.rows.fieldsOf(type);
    if (fields === null) {
        throw new Error("Missing fields");
    }
    appendRow(result, program.rows.fields.at(program.rows.pool.at(fields, 0)).type.position);
    const bodies = new BodyList(program);
    for (let i: uint32 = 0; i < bodies.count; i += 1) {
        const body: borrow<Body> = bodies.code(program, i).body;
        for (let j: uint32 = 0; j < body.rows.places.count(); j += 1) {
            const place = body.rows.places.at(new Id<Place>(j));
            const root = place.root;
            if (place.steps.count === 0 || !is<Id<Slot>>(root) || !body.rows.slots.at(root).type.same(type)) {
                continue;
            }
            const step = body.rows.steps.at(body.rows.pool.at(place.steps, place.steps.count - 1));
            if (is<FieldStep>(step) && step.position === 0) {
                appendRow(result, place.type.position);
            }
        }
    }
    return move(result);
}

export function fieldFlags(program: Program, owner: uint32, position: uint32): string {
    const fields = program.rows.fieldsOf(new Id<TypeRow>(owner));
    if (fields === null) {
        throw new Error("Missing fields");
    }
    const field = program.rows.fields.at(program.rows.pool.at(fields, position));
    return field.restricted ? (field.frozen ? "private readonly" : "private") : field.frozen ? "readonly" : "public";
}

// The fields that the origins of each function with this result name, one path for each origin.
export function originFields(program: Program, owner: uint32): string {
    let text = createText();
    for (let i: uint32 = 0; i < program.instances(); i += 1) {
        const signature = program.instance(new Id<InstanceKey>(i)).signature;
        if (signature.result.position !== owner) {
            continue;
        }
        const binding = program.types.binding(signature.origins);
        for (let row: uint32 = 0; row < binding.count(); row += 1) {
            appendText(text, (binding.at(row).parameter ?? 0) === 0 ? " 0:" : " 1:");
            let type = signature.result;
            for (let depth: uint32 = 0; depth < binding.at(row).fieldCount(); depth += 1) {
                const part = fieldAt(program, type, binding.field(row, depth));
                appendText(text, ".");
                appendText(text, part.name);
                type = part.type;
            }
        }
    }
    return finishText(text);
}

function fieldAt(program: Program, type: TypeId, step: StepId): Field {
    const fields = program.fieldsOf(type);
    for (let i: uint32 = 0; fields !== null && i < fields.count; i += 1) {
        const field = program.field(program.at(fields, i));
        if (field.step.same(step)) {
            return field;
        }
    }
    throw new Error("A step names no field of the closed type");
}

// Observe the same root selection a native emitter makes, without reconstructing alias syntax.
export function namedEntry(assembly: mut<Assembly>, module: string, name: string): string {
    for (let i: uint32 = 0; i < assembly.program.modules(); i += 1) {
        const root = new Id<ModuleKey>(i);
        if (assembly.program.module(root).name !== module) {
            continue;
        }
        let choices = createList<Choice>();
        appendRow<Choice>(choices, new ByName(root, name));
        const answer = select(assembly, choices);
        return is<SelectionIssue>(answer) ? answer.reason : "Entry";
    }
    throw new Error("Expected module in the program");
}

// No signature in this example mentions the union or its records.
export function aliasLayout(program: Program): List<boolean> {
    let result = createList<boolean>();
    const type = program.alias(0).type;
    appendRow(result, program.copies(type));
    for (let i: uint32 = 0; i < program.types.alternativeCount(type); i += 1) {
        appendRow(result, program.copies(program.types.alternative(type, i)));
    }
    return move(result);
}

export function importNames(program: Program): List<string> {
    let result = createList<string>();
    for (let i: uint32 = 0; i < program.entries(); i += 1) {
        const entry = program.entry(i);
        const from = entry.root;
        const type = program.instance(entry.instance).signature.result;
        appendRow(result, entry.name);
        appendRow(result, "type");
        const spelling = program.importName(from, type);
        appendRow(result, spelling === null ? "-" : spelling.text);
        appendRow(result, spelling !== null && spelling.renamed ? "renamed" : "plain");
        for (let j: uint32 = 0; j < program.instances(); j += 1) {
            const instance = program.instance(new Id<InstanceKey>(j));
            const local = program.importName(from, instance.origin);
            if (local !== null) {
                appendRow(result, entry.name);
                appendRow(result, instance.name);
                appendRow(result, local.text);
                appendRow(result, local.renamed ? "renamed" : "plain");
            }
        }
        for (let j: uint32 = 0; j < program.constants(); j += 1) {
            const constant = program.constant(new Id<ModuleConstantKey>(j));
            const local = program.importName(from, constant.origin);
            if (local !== null) {
                appendRow(result, entry.name);
                appendRow(result, constant.name);
                appendRow(result, local.text);
                appendRow(result, local.renamed ? "renamed" : "plain");
            }
        }
    }
    return move(result);
}

export function outputNames(program: Program): List<string> {
    let entries = createList<Entry>();
    for (let i: uint32 = 0; i < program.entries(); i += 1) {
        appendRow(entries, program.entry(i));
    }
    const names = new TypeNames(program, entries);
    let result = createList<string>();
    for (let i: uint32 = 0; i < program.entries(); i += 1) {
        const entry = program.entry(i);
        const type = program.instance(entry.instance).signature.result;
        const home = names.home(type);
        appendRow(result, names.path(entry.root));
        appendRow(result, names.instance(entry.instance));
        appendRow(result, names.plainType(type));
        appendRow(result, names.type(type));
        appendRow(result, home === null ? "" : names.path(home));
    }
    for (let i: uint32 = 0; i < program.instances(); i += 1) {
        appendRow(result, names.instance(new Id<InstanceKey>(i)));
    }
    appendRow(result, numberedName("count", 2));
    return move(result);
}

export function applicationAliases(program: Program): List<string> {
    let entries = createList<Entry>();
    for (let i: uint32 = 0; i < program.entries(); i += 1) {
        appendRow(entries, program.entry(i));
    }
    const names = new TypeNames(program, entries);
    let results = createList<string>();
    for (let i: uint32 = 0; i < program.entries(); i += 1) {
        const entry = program.entry(i);
        const type = program.instance(entry.instance).signature.result;
        appendRow(results, names.applicationAlias(type, entry.root) ?? "");
    }
    return move(results);
}

export function publicResults(program: Program): List<string> {
    let entries = createList<Entry>();
    for (let i: uint32 = 0; i < program.rows.entries.count(); i += 1) {
        appendRow(entries, program.rows.entries.at(new Id<Entry>(i)));
    }
    const names = new TypeNames(program, entries);
    let result = createList<string>();
    for (let i: uint32 = 0; i < program.rows.entries.count(); i += 1) {
        const entry = program.rows.entries.at(new Id<Entry>(i));
        const type = program.rows.instances.at(entry.instance).signature.result;
        const alias = names.alias(type);
        appendRow(result, entry.name);
        appendRow(result, alias === null ? "" : alias.name);
        appendRow(result, names.code(type));
    }
    return move(result);
}

export function aliasCleanup(program: Program): boolean {
    return program.rows.cleanup(program.alias(0).type) !== null;
}

// Each row names the building body, the arrow, its instance and its only capture type.
export function nestedArrows(program: Program): List<uint32> {
    let result = createList<uint32>();
    const bodies = new BodyList(program);
    appendRow(result, program.rows.closures.count());
    for (let number: uint32 = 0; number < bodies.count; number += 1) {
        const body: borrow<Body> = bodies.code(program, number).body;
        for (let position: uint32 = 0; position < body.rows.operations.count(); position += 1) {
            const operation = body.rows.operations.at(new Id<OperationRow>(position)).operation;
            if (!is<ClosureBuild>(operation)) {
                continue;
            }
            if (operation.captures.count !== 1) {
                throw new Error("Expected one capture");
            }
            const capture = body.rows.captures.at(body.rows.pool.at(operation.captures, 0));
            appendRow(result, number);
            appendRow(result, bodies.closure(operation.body));
            appendRow(result, program.rows.closures.at(operation.body).owner.position);
            appendRow(result, body.rows.slots.at(capture.value).type.position);
        }
    }
    return move(result);
}

// For every reached producer, verify that a proposed loop requests the
// exact value made at the call, including a transfer through a named local.
export function entryStarts(program: Program, selection: Selection, entry: uint32): boolean {
    const callers = new Callers(program, selection.facts);
    return callers.startsTask().body(selection.facts.bodies.instance(program.entry(entry).instance));
}

export function traversals(program: Program, running: boolean): List<boolean> {
    const bodies = new BodyList(program);
    const frames = new Frames(program, bodies);
    const body = bodies.instance(program.entry(0).instance);
    const code = bodies.code(program, body);
    const fillers = new Fillers(code.body);
    let found = createList<boolean>();
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const op = code.body.row(id).operation;
        if (!is<Call>(op)) {
            continue;
        }
        const callee = frameBody(program, bodies, op.target);
        const external =
            is<Id<ExternalKey>>(op.target) &&
            op.result !== null &&
            program.types.kind(code.body.slot(op.result).type).same(kindSequence);
        if (!external && (callee === null || !bodies.form(program, callee).yields)) {
            continue;
        }
        if (external && frames.inside(body, id)) {
            throw new Error("External producer has a program frame");
        }
        const loop = frames.traversal(body, id, running);
        appendRow(found, loop !== null);
        if (loop === null) {
            continue;
        }
        if (!external && !running && !frames.inside(body, id)) {
            throw new Error("Producer is not contained");
        }
        if (!frames.walk(body, loop, running)) {
            throw new Error("Suspending traversal");
        }
        const request = code.request(loop);
        if (request === null) {
            throw new Error("Missing request");
        }
        const advance = code.body.row(request).operation;
        if (!is<Advance>(advance)) {
            throw new Error("Missing advance");
        }
        const maker = makerOf(code.body, fillers, advance.source);
        if (maker === null || !maker.same(id)) {
            throw new Error("Different producer");
        }
    }
    return move(found);
}

export function receivedFunction(program: Program, selection: Selection): boolean {
    const type = program.instance(rowAt(selection.facts.entries, 0).instance).signature.result;
    if (!selection.facts.outside.crosses(type)) {
        throw new Error("Missing outward result");
    }
    const given = selection.facts.outside.gives(type);
    const callers = new Callers(program, selection.facts);
    const reached = callers.startsTask();
    if (given !== reached.value(type) || given !== reached.release(type)) {
        throw new Error("Different received functions");
    }
    return given;
}

// For each reached loop ask for the ordinary form and the running producer form.
export function rounds(program: Program): List<boolean> {
    const bodies = new BodyList(program);
    const frames = new Frames(program, bodies);
    const body = bodies.instance(program.entry(0).instance);
    const code = bodies.code(program, body);
    let found = createList<boolean>();
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        if (!is<Loop>(code.body.row(id).operation)) {
            continue;
        }
        appendRow(found, frames.walk(body, id, false));
        appendRow(found, frames.walk(body, id, true));
    }
    return move(found);
}

export function selectedSuspension(assembly: mut<Assembly>, traversal: boolean): boolean {
    const selected = reachOf(assembly, 0);
    const entry = assembly.program.entry(0).instance;
    const body = selected.body(entry.position, new Host());
    const tree = assembly.program.instance(entry).code.body.structure();
    for (let i: uint32 = 0; i < rowCount(tree.statements); i += 1) {
        const stmt = body.statement(new StatementRef(body.owner, i));
        if (traversal && is<Traversal<Use, Suspension, ItemDelivery>>(stmt.kind)) {
            const at = stmt.kind.request;
            const pause: borrow<Suspension | null> = stmt.kind.waiting;
            const event = rowAt(stmt.events, at.phase);
            if (
                pause === null ||
                pause.point.phase !== at.phase ||
                pause.pending.phase === at.phase ||
                !pause.cancellable ||
                rowCount(pause.cases) !== 1 ||
                !is<Outcomes>(event.outcomes)
            ) {
                return false;
            }
            const frame = rowAt(pause.cases, 0);
            return (
                frame.context === 0 &&
                frame.outstanding !== null &&
                is<Path>(event.outcomes.closed) &&
                is<Path>(event.outcomes.exhausted) &&
                is<Path>(event.outcomes.completed)
            );
        }
        if (!traversal && is<Offer<Use, Suspension>>(stmt.kind)) {
            const frames: borrow<Suspension> = stmt.kind.waiting;
            if (!frames.cancellable || rowCount(frames.cases) !== 1) {
                return false;
            }
            const frame = rowAt(frames.cases, 0);
            const offer = frame.offer;
            if (offer === null || !body.binding(offer).storage.suspended) {
                return false;
            }
            for (let j: uint32 = 0; j < rowCount(frame.live); j += 1) {
                if (rowAt(frame.live, j).position === offer.position) {
                    return true;
                }
            }
        }
    }
    return false;
}

export function protectedFailure(assembly: mut<Assembly>): boolean {
    const selected = reachOf(assembly, 0);
    const id = assembly.program.entry(0).instance;
    const body = selected.body(id.position, new Host());
    const plan = body.cleanup(createList<BindingRef>(), null);
    const tree = assembly.program.instance(id).code.body.structure();
    for (let i: uint32 = 0; i < rowCount(tree.expressions); i += 1) {
        const row = body.expression(new ExpressionRef(body.owner, i));
        for (let j: uint32 = 0; j < rowCount(row.events); j += 1) {
            const event = rowAt(row.events, j);
            if (is<Outcomes>(event.outcomes) && is<Path>(event.outcomes.failed)) {
                const key = event.outcomes.failed.transfer.entry;
                return is<Handler>(rowAt(plan.entries, key.position).failure);
            }
        }
    }
    return false;
}

export function separateInstalls(assembly: mut<Assembly>): uint32 {
    const selected = reachOf(assembly, 0);
    const id = assembly.program.entry(0).instance;
    const body = selected.body(id.position, new Host());
    const plan = body.cleanup(createList<BindingRef>(), null);
    let count: uint32 = 0;
    for (let i: uint32 = 0; i < rowCount(plan.entries); i += 1) {
        const entry = rowAt(plan.entries, i);
        const at = entry.start;
        if (entry.install === null || !is<StepRef>(at)) {
            continue;
        }
        const local = rowAt(plan.generals, at.plan.position);
        let matched = false;
        for (let j: uint32 = 0; j < rowCount(local.steps); j += 1) {
            const action = rowAt(local.steps, j);
            if (is<CleanupAction>(action) && is<Install>(action.work)) {
                if (action.work.entry.position !== i) {
                    return 0;
                }
                matched = true;
            }
        }
        if (matched) {
            count += 1;
        }
    }
    return count;
}

export function constantUsers(assembly: mut<Assembly>, entry: uint32): List<uint32> {
    const selection = reachOf(assembly, entry);
    const program: borrow<Program> = assembly.program;
    const facts: borrow<SelectedFacts> = selection.facts;
    const callers = new Callers(program, facts);
    const number = facts.bodies.instance(program.entry(entry).instance);
    let constants = zeros(program.values());
    const externals = zeros(program.externals());
    let result = createList<uint32>();
    for (let i: uint32 = 0; i < facts.index.constantCount(); i += 1) {
        const id = facts.index.constantAt(i);
        if (!facts.index.constant(id) || facts.index.constantPosition(id) !== i) {
            throw new Error("Inconsistent selected constant");
        }
    }
    for (let i: uint32 = 0; i < program.values(); i += 1) {
        constants.replace(i, 1);
        const users = callers.uses(constants, externals);
        if (users.body(number)) {
            appendRow(result, i);
        }
        constants.replace(i, 0);
    }
    return move(result);
}

export function packagePaths(): List<string> {
    let keys = createList<string>();
    appendRow(keys, "@tsonic/common@0.3.0:../node_modules/@tsonic/common");
    appendRow(keys, "lib@1:a");
    appendRow(keys, "lib@1:a");
    appendRow(keys, "lib@1:b");
    appendRow(keys, "lib@2:c");
    appendRow(keys, "lib_1");
    const packages = new PackageNames(keys);
    let result = createList<string>();
    for (let i: uint32 = 0; i < rowCount(keys); i += 1) {
        appendRow(result, packages.at(i));
    }
    return move(result);
}

export function nameStyles(text: string): List<string> {
    let styles = createList<string>();
    appendRow(styles, pascalCase(text));
    appendRow(styles, camelCase(text));
    appendRow(styles, snakeCase(text));
    appendRow(styles, upperSnakeCase(text));
    return move(styles);
}
