import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Table } from "@base/identity/table";
import { Body, BodyRows, Result } from "@core/bodies/body";
import { Capture, ClosureBuild, InterfaceBuild } from "@core/operations/build";
import { BuiltInTarget, Call, type Target } from "@core/operations/call";
import { builtLock, builtMutex } from "@types/builtins/operations";
import { Arithmetic } from "@core/operations/compute";
import { domainInt32 } from "@names/declarations/standard";
import { AggregateConstant, CallableConstant, type Constant, TextConstant } from "@core/storage/constant";
import type { ClosureKey, DeliveryKey, ExternalKey, InstanceId, InstanceKey, ModuleConstantKey } from "@core/storage/key";
import { ScopeMark } from "@core/storage/marks";
import { type Operation, OperationRow } from "@core/operations/operation";
import { Origin, roleWritten } from "@core/storage/origin";
import { type Place, Place as PlaceRow, type Step, type Taken, TargetStep } from "@core/storage/place";
import { always, Release } from "@core/bodies/release";
import { CaptureSlot, InputSlot, localSlot, resultSlot, Slot, type SlotRole, temporarySlot } from "@core/storage/slot";
import { Copy, Write } from "@core/operations/transfer";
import { Facts, Verified } from "@core/bodies/verified";
import { appendRow, createList, type List } from "@platform/list";
import { Entry, External, Module, ModuleConstant, Overload, Site } from "@program/rows/boundary";
import { Application, Closure, Instance, ordinaryForm, taskForm } from "@core/bodies/function";
import { Program, ProgramRows } from "@program/rows/program";
import { Lines } from "@source/position";
import { Run } from "@core/storage/run";
import { CallSignature, Definition, Input } from "@core/storage/signature";
import { type EntryRow, entryRows, type ModuleRow, moduleRows } from "@public/program";
import { ExternalRules, InputRules, OperationRule, OperationSupport, type ParameterRule, type PlaceRule } from "@source/external";
import type { Declaration } from "@names/declarations/declaration";
import type { ModuleKey } from "@source/project";
import type { Node } from "@syntax/nodes/node";
import { opAdd } from "@syntax/tokens/operators";
import { kindNominal } from "@types/domains/domains";
import { modeChecked, NumericOperation } from "@types/domains/operators";
import { Types } from "@types/formation/formation";
import { mutablePassing, ownedPassing, type TypeId, type TypeRow } from "@types/rows/type-rows";
import { move, type mut, type owned, type uint32 } from "tsonic/core";
import { emitJavaScript, type ExternalSite, externals } from "../../src/index.js";
import type { JavaScriptEmission } from "../../src/project/emission.js";
import type { JavaScriptOptions } from "../../src/selection/options.js";
import { absence, array, Builder, callable, changed, cleanup, declared, delivery, field, fieldPart, filled, layoutOf, member, mutex, nothing, numeric,
    record, shared, text, typeItem, union, view, wholeNumber } from "../program/build.js";
import { plainFacts } from "../program/body.js";

// A program with several modules, written from plain numbers. Every operation and declaration has a node of its own.
class Project {
    builder: Builder;
    sites: Table<Node, Site>;
    constants: IdList<Constant>;
    main: InstanceId | null;

    constructor() {
        this.builder = new Builder();
        this.sites = new Table<Node, Site>();
        this.constants = new IdList<Constant>();
        this.main = null;
    }
}

function typeAt(position: uint32): TypeId { return new Id<TypeRow>(position); }
function slotAt(position: uint32): Id<Slot> { return new Id<Slot>(position); }
function moduleAt(position: uint32): Id<ModuleKey> { return new Id<ModuleKey>(position); }
function instanceAt(position: uint32): InstanceId { return new Id<InstanceKey>(position); }
function origin(node: uint32): Origin { return new Origin(new Id<Node>(node), roleWritten); }

export function createProject(): Project { return new Project(); }

export function module(project: mut<Project>, name: string): uint32 {
    const position = project.builder.rows.modules.count();
    project.builder.rows.modules.append(new Module("project", name, name));
    return position;
}

export function site(project: mut<Project>, module: uint32, start: uint32): uint32 {
    const position = project.sites.count();
    project.sites.append(new Site(moduleAt(module), start, start + 1));
    return position;
}

export function number(project: mut<Project>): uint32 { return numeric(project.builder, "int32"); }
export function none(project: mut<Project>): uint32 { return nothing(project.builder); }
export function arrow(project: mut<Project>): uint32 {
    const result = nothing(project.builder);
    return callable(project.builder, result, 2);
}
// Contents of a `Mutex`.
export function words(project: mut<Project>): uint32 { return text(project.builder); }
export function large(project: mut<Project>): uint32 { return numeric(project.builder, "float64"); }
export function mutexOf(project: mut<Project>, type: uint32): uint32 { return mutex(project.builder, type); }
export function counted(project: mut<Project>, type: uint32): uint32 { return shared(project.builder, type); }
export function row(project: mut<Project>, element: uint32, length: uint32): uint32 { return array(project.builder, element, length); }
export function holder(project: mut<Project>, type: uint32, change: boolean): uint32 {
    field(project.builder, "value", type, change ? 1 : 2, false);
    return record(project.builder, "Holder");
}
// A class that contains itself, or nothing.
export function endless(project: mut<Project>): uint32 {
    const type = declared(project.builder, kindNominal);
    const nothing = absence(project.builder);
    typeItem(project.builder, nothing);
    typeItem(project.builder, type.position);
    const inside = union(project.builder);
    field(project.builder, "next", inside, 2, false);
    layoutOf(project.builder, type, "Endless");
    return type.position;
}
// The types that a definition leaves in the table if no function reaches it: its class has no layout. One type is open.
export function leavesTypes(project: mut<Project>): void {
    const type = declared(project.builder, kindNominal);
    const variable = project.builder.types.parameter(new Id<Declaration>(1000), 0);
    containing(project, type.position);
    containing(project, variable.position);
}
function containing(project: mut<Project>, item: uint32): void {
    mutexOf(project, item);
    counted(project, item);
    const nullable = optional(project, item);
    const row = array(project.builder, nullable, 3);
    mutexOf(project, row);
}
export function owner(project: mut<Project>, name: string): uint32 { return record(project.builder, name); }
export function hook(project: mut<Project>, type: uint32, instance: uint32): void { cleanup(project.builder, type, instance + 1); }
// A class that releases its only field.
export function owns(project: mut<Project>, type: uint32): uint32 {
    const outer = holder(project, type, false);
    fieldPart(project.builder, 0, type);
    cleanup(project.builder, outer, 0);
    return outer;
}
export function face(project: mut<Project>): uint32 { return view(project.builder); }
export function shown(project: mut<Project>, concrete: uint32, seen: uint32, instance: uint32): uint32 {
    member(project.builder, instance);
    return delivery(project.builder, concrete, seen);
}

// Constants. An aggregate takes the parts that were added before it.
export function functionValue(project: mut<Project>, type: uint32, instance: uint32): uint32 {
    return project.builder.rows.constants.add(new CallableConstant(typeAt(type), instanceAt(instance))).position;
}
export function externalValue(project: mut<Project>, type: uint32, external: uint32): uint32 {
    return project.builder.rows.constants.add(new CallableConstant(typeAt(type), new Id<ExternalKey>(external))).position;
}
export function textValue(project: mut<Project>, value: string): uint32 {
    return project.builder.rows.constants.add(new TextConstant(value)).position;
}
export function whole(project: mut<Project>, value: uint32): uint32 { return wholeNumber(project.builder, value); }
export function part(project: mut<Project>, constant: uint32): void { project.constants.append(new Id<Constant>(constant)); }
export function aggregate(project: mut<Project>, type: uint32): uint32 {
    const parts = project.builder.rows.pool.run(project.constants);
    project.constants.clear();
    return project.builder.rows.constants.add(new AggregateConstant(typeAt(type), parts)).position;
}
export function filledWith(project: mut<Project>, type: uint32, position: uint32, value: uint32): uint32 {
    changed(project.builder, position, value);
    return filled(project.builder, type);
}
export function optional(project: mut<Project>, type: uint32): uint32 {
    const nothing = absence(project.builder);
    typeItem(project.builder, nothing);
    typeItem(project.builder, type);
    return union(project.builder);
}
export function moduleConstant(project: mut<Project>, definition: Definition, type: uint32, value: uint32): uint32 {
    const position = project.builder.rows.moduleConstants.count();
    project.builder.rows.moduleConstants.append(new ModuleConstant(definition, null, typeAt(type), new Id<Constant>(value)));
    return position;
}

// A body while it is written.
class Draft {
    code: BodyRows;
    facts: Facts;
    inputs: IdList<Slot>;
    captures: IdList<Slot>;
    taken: IdList<Taken>;
    captured: IdList<Capture>;
    operations: IdList<OperationRow>;

    constructor() {
        let code = new BodyRows();
        code.scopes.add(new ScopeMark());
        this.code = move(code);
        this.facts = new Facts();
        this.inputs = new IdList<Slot>();
        this.captures = new IdList<Slot>();
        this.taken = new IdList<Taken>();
        this.captured = new IdList<Capture>();
        this.operations = new IdList<OperationRow>();
    }
}

export function createDraft(): Draft { return new Draft(); }

function addSlot(draft: mut<Draft>, role: SlotRole, type: uint32, change: boolean): Id<Slot> {
    const content = change ? mutablePassing : ownedPassing;
    return draft.code.slots.add(new Slot(role, typeAt(type), content, null, new Id<ScopeMark>(0)));
}
export function input(draft: mut<Draft>, type: uint32, change: boolean): uint32 {
    const role = new InputSlot(draft.inputs.count());
    const slot = addSlot(draft, role, type, change);
    draft.inputs.append(slot);
    return slot.position;
}
export function captures(draft: mut<Draft>, type: uint32): void {
    const role = new CaptureSlot(draft.captures.count());
    const slot = addSlot(draft, role, type, false);
    draft.captures.append(slot);
}
export function local(draft: mut<Draft>, type: uint32): uint32 { return addSlot(draft, localSlot, type, false).position; }
export function temporary(draft: mut<Draft>, type: uint32): uint32 { return addSlot(draft, temporarySlot, type, false).position; }
export function output(draft: mut<Draft>, type: uint32, change: boolean): uint32 { return addSlot(draft, resultSlot, type, change).position; }

function add(draft: mut<Draft>, node: uint32, operation: Operation): void {
    draft.operations.append(draft.code.operations.add(new OperationRow(origin(node), operation)));
}
function place(draft: mut<Draft>, slot: uint32, type: uint32, target: boolean): Id<Place> {
    let steps = new IdList<Step>();
    if (target) steps.append(draft.code.steps.add(new TargetStep(typeAt(type))));
    const run = draft.code.pool.run(steps);
    return draft.code.places.add(new PlaceRow(slotAt(slot), run, typeAt(type)));
}

export function takeSlot(draft: mut<Draft>, slot: uint32): void { draft.taken.append(draft.code.taken.add(slotAt(slot))); }
export function takeConstant(draft: mut<Draft>, constant: uint32): void {
    draft.taken.append(draft.code.taken.add(new Id<Constant>(constant)));
}
function calls(draft: mut<Draft>, node: uint32, target: Target): void {
    const inputs = draft.code.pool.run(draft.taken);
    draft.taken.clear();
    add(draft, node, new Call(null, target, inputs));
}
// `from` is the value for a new mutex, or the mutex that is locked.
export function locks(draft: mut<Draft>, node: uint32, creates: boolean, type: uint32, from: uint32): void {
    takeSlot(draft, from);
    calls(draft, node, new BuiltInTarget(creates ? builtMutex : builtLock, typeAt(type), null));
}
export function callsInstance(draft: mut<Draft>, node: uint32, instance: uint32): void { calls(draft, node, instanceAt(instance)); }
export function callsExternal(draft: mut<Draft>, node: uint32, external: uint32): void { calls(draft, node, new Id<ExternalKey>(external)); }

// Adds the number to itself, with a check.
export function doubles(draft: mut<Draft>, node: uint32, slot: uint32, type: uint32): void {
    const value = place(draft, slot, type, false);
    const result = temporary(draft, type);
    add(draft, node, new Arithmetic(slotAt(result), new NumericOperation(opAdd, domainInt32, modeChecked), value, value, true));
}

// Replaces what the loan in the slot refers to.
export function replaces(draft: mut<Draft>, node: uint32, slot: uint32, type: uint32, value: uint32): void {
    const target = place(draft, slot, type, true);
    add(draft, node, new Write(target, slotAt(value), null));
}
export function reads(draft: mut<Draft>, node: uint32, result: uint32, constant: uint32, type: uint32): void {
    const steps = draft.code.pool.run(new IdList<Step>());
    const source = draft.code.places.add(new PlaceRow(new Id<ModuleConstantKey>(constant), steps, typeAt(type)));
    add(draft, node, new Copy(slotAt(result), source, false));
}
// Builds an arrow that owns the value in `slot`.
export function closes(draft: mut<Draft>, node: uint32, result: uint32, closure: uint32, slot: uint32): void {
    const type = draft.code.slots.at(slotAt(slot)).type.position;
    const source = place(draft, slot, type, false);
    draft.captured.append(draft.code.captures.add(new Capture(slotAt(slot), source, origin(slot))));
    const captures = draft.code.pool.run(draft.captured);
    draft.captured.clear();
    add(draft, node, new ClosureBuild(slotAt(result), new Id<ClosureKey>(closure), captures));
}
export function shows(draft: mut<Draft>, node: uint32, result: uint32, delivery: uint32, value: uint32): void {
    add(draft, node, new InterfaceBuild(slotAt(result), new Id<DeliveryKey>(delivery), slotAt(value), ownedPassing));
}
export function releases(draft: mut<Draft>, slot: uint32, type: uint32, plain: boolean): void {
    const released = place(draft, slot, type, false);
    draft.facts.releases.add(new Release(released, typeAt(type), always, plain));
}

function finish(draft: owned<Draft>, result: Id<Slot> | null): Verified {
    const root = draft.code.block(draft.operations);
    const inputs = draft.code.pool.run(draft.inputs);
    const captures = draft.code.pool.run(draft.captures);
    const noCode = new BodyRows();
    const code = move(draft.code);
    draft.code = move(noCode);
    const noFacts = new Facts();
    let facts = move(draft.facts);
    draft.facts = move(noFacts);
    plainFacts(facts, code);
    const slot = result === null ? null : code.slots.at(result);
    const given = slot === null ? null : new Result(slot.type, slot.content);
    return new Verified(new Body(move(code), inputs, captures, given, root), move(facts));
}

// `result` is one more than the position of a slot, or zero.
function signature(project: mut<Project>, draft: Draft, result: uint32): CallSignature {
    let inputs = new IdList<Input>();
    for (let position: uint32 = 0; position < draft.inputs.count(); position += 1) {
        const slot = draft.code.slots.at(draft.inputs.at(position));
        inputs.append(project.builder.rows.inputs.add(new Input(slot.type, slot.content)));
    }
    const run = project.builder.rows.pool.run(inputs);
    const empty = typeAt(nothing(project.builder));
    const binding = project.builder.types.ownedBinding();
    if (result === 0) return new CallSignature(run, false, empty, ownedPassing, binding);
    const slot = draft.code.slots.at(slotAt(result - 1));
    return new CallSignature(run, false, slot.type, slot.content, binding);
}

export function instance(project: mut<Project>, draft: owned<Draft>, definition: Definition, result: uint32, task: boolean): uint32 {
    const header = signature(project, draft, result);
    const position = project.builder.rows.instances.count();
    const slot = result === 0 ? null : slotAt(result - 1);
    project.builder.rows.instances.append(new Instance(definition, new Application(null, new Run<TypeRow>(0, 0)), task ? taskForm : ordinaryForm, header, finish(move(draft), slot)));
    return position;
}
export function define(module: uint32, name: string, node: uint32): Definition {
    return new Definition(origin(node), moduleAt(module), name);
}
export function closure(project: mut<Project>, draft: owned<Draft>, node: uint32): uint32 {
    const header = signature(project, draft, 0);
    const position = project.builder.rows.closures.count();
    // The function that is being written gets the next number.
    const owner = instanceAt(project.builder.rows.instances.count());
    project.builder.rows.closures.append(new Closure(owner, origin(node), ordinaryForm, header, finish(move(draft), null)));
    return position;
}

// An external function without a result, with one input that is a loan for change if `change` is true.
export function external(project: mut<Project>, definition: Definition, id: string, change: boolean): uint32 {
    let draft = new Draft();
    const type = numeric(project.builder, "int32");
    if (change) input(draft, type, true);
    const header = signature(project, draft, 0);
    const rules = new ExternalRules(id, false, new OperationRule(false, true, true, new OperationSupport(null, null), null), null, new InputRules(createList<ParameterRule>(), createList<PlaceRule>()));
    const position = project.builder.rows.externals.count();
    project.builder.rows.externals.append(new External(definition, new Overload(null, 0), new Application(null, new Run<TypeRow>(0, 0)), header, move(rules)));
    return position;
}

export function entry(project: mut<Project>, root: uint32, name: string, instance: uint32): uint32 {
    return project.builder.rows.entries.add(new Entry(moduleAt(root), name, instanceAt(instance))).position;
}
export function starts(project: mut<Project>, instance: uint32): void { project.main = instanceAt(instance); }

export function emit(project: owned<Project>, options: JavaScriptOptions): JavaScriptEmission { return emitJavaScript(finished(move(project)), options); }

// A program can be asked for its external functions once.
export function modulesOf(project: owned<Project>): List<ModuleRow> { return moduleRows(finished(move(project))); }
export function entriesOf(project: owned<Project>): List<EntryRow> { return entryRows(finished(move(project))); }
export function externalSites(project: owned<Project>): List<ExternalSite> { return externals(finished(move(project))); }

function finished(project: owned<Project>): Program {
    const noTypes = new Types();
    const types = move(project.builder.types);
    project.builder.types = move(noTypes);
    const noRows = new ProgramRows();
    const rows = move(project.builder.rows);
    project.builder.rows = move(noRows);
    const noSites = new Table<Node, Site>();
    const sites = move(project.sites);
    project.sites = move(noSites);
    // Each module has one line.
    let lines = createList<Lines>();
    for (let position: uint32 = 0; position < rows.modules.count(); position += 1) appendRow(lines, new Lines());
    return new Program(move(types), move(rows), move(sites), move(lines), project.main);
}
