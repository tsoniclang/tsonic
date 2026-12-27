import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Result } from "@core/bodies/body";
import { AbsentConstant, AggregateConstant, CallableConstant, ChangedElement, type Constant, FilledConstant, ScalarConstant, TextConstant } from "@core/storage/constant";
import type { ExternalKey, InstanceKey } from "@core/storage/key";
import { Origin, roleWritten } from "@core/storage/origin";
import { Run } from "@core/storage/run";
import type { Declaration } from "@names/declarations/declaration";
import { domainFloat16, domainBFloat16, domainFloat32, domainFloat64, domainInt16, domainInt32, domainInt64, domainInt8, domainUInt16, domainUInt32, domainUInt64,
    domainUInt8, type NumericDomain } from "@names/declarations/standard";
import { createList } from "@platform/list";
import { Delivery } from "@core/storage/delivery";
import { Entry, External, Module, ModuleConstant, Overload } from "@program/rows/boundary";
import { Application, type BodyForm, Closure, Instance, ordinaryForm, sequenceForm, taskForm } from "@core/bodies/function";
import { ArmPart, ClassForm, ClassLayout, Cleanup, type CleanupPart, ElementsPart, Field, FieldDeclaration, FieldPart, InterfaceLayout, Requirement, PayloadPart, RecordLayout } from "@core/storage/layout";
import { Counter } from "@diagnostics/counter";
import { budgetWork } from "@diagnostics/dimensions";
import { Reports } from "@diagnostics/reports";
import { ProgramRows } from "@program/rows/program";
import { CallSignature, Definition, Input } from "@core/storage/signature";
import { ExternalRules, InputRules, OperationRule, OperationSupport, type ParameterRule, type PlaceRule } from "@source/external";
import { AnalysisLimits, EvaluationLimits, ProjectLimits, SourceLimits } from "@source/limits";
import { ModuleKey } from "@source/project";
import { Span } from "@source/span";
import type { Node } from "@syntax/nodes/node";
import { kindAbsence, kindAtomic, kindBoolean, kindError, kindArray, kindGuard, kindInterface, kindList, kindMap, kindMutex, kindNominal, kindShared, kindSlice,
    kindString, kindSequence, kindTask, kindVoid, kindWeak, Kind } from "@types/domains/domains";
import { Types } from "@types/formation/formation";
import { leafOrigin, mutableMode, Provider, readMode, ResultBinding, type ResultBindingId } from "@types/rows/origins";
import { RecordFields } from "@types/rows/records";
import type { LoanStep } from "@types/domains/steps";
import { mutablePassing, ownedPassing, ParameterList, type PassingMode, readPassing, type TypeId, type TypeRow } from "@types/rows/type-rows";
import { NumericBits } from "@platform/bits";
import { Scalar } from "@types/domains/value";
import { move, type mut, type owned, type uint32 } from "tsonic/core";
import { Error } from "tsonic/resources";
import { accessNamed, formNative, LibraryExport, SuppliedLinks } from "../../src/selection/library.js";
import { Draft, finish } from "./body.js";


// Writes a program from plain numbers. A list is gathered first and taken by the next row that needs it.
// A mode is 0 for a loan to read, 1 for a loan to change and 2 for a value.
export class Builder {
    types: Types;
    rows: ProgramRows;
    typeList: IdList<TypeRow>;
    parameters: ParameterList;
    fields: IdList<Field>;
    parts: IdList<CleanupPart>;
    components: IdList<Constant>;
    changes: IdList<ChangedElement>;
    functions: IdList<InstanceKey>;
    declarations: uint32;
    // The module of what is added now.
    module: uint32;
    links: SuppliedLinks;
    worker: boolean;
    // Whether the next class has `@reference`.
    reference: boolean;

    constructor() {
        this.types = new Types();
        this.rows = new ProgramRows();
        this.typeList = new IdList<TypeRow>();
        this.parameters = new ParameterList();
        this.fields = new IdList<Field>();
        this.parts = new IdList<CleanupPart>();
        this.components = new IdList<Constant>();
        this.changes = new IdList<ChangedElement>();
        this.functions = new IdList<InstanceKey>();
        this.declarations = 0;
        this.module = 0;
        this.links = new SuppliedLinks();
        this.worker = false;
        this.reference = false;
    }
}

export function passing(mode: uint32): PassingMode {
    if (mode === 0) return readPassing;
    return mode === 1 ? mutablePassing : ownedPassing;
}

export function typeAt(position: uint32): TypeId { return new Id<TypeRow>(position); }
export function origin(): Origin { return new Origin(new Id<Node>(0), roleWritten); }
function definition(builder: Builder, name: string): Definition { return new Definition(origin(), new Id<ModuleKey>(builder.module), name); }

// Whether the classes that follow have `@reference`.
export function byReference(builder: mut<Builder>, reference: boolean): void { builder.reference = reference; }
// The output is for a worker.
export function forWorker(builder: mut<Builder>): void { builder.worker = true; }
// A program with one module.
export function createBuilder(): Builder {
    let builder = new Builder();
    builder.rows.modules.append(new Module("app", "main", "src/main.ts"));
    return move(builder);
}

// Types.
function plain(builder: mut<Builder>, kind: Kind): uint32 { return builder.types.primitive(kind).position; }
export function domain(name: string): NumericDomain {
    if (name === "int8") return domainInt8;
    if (name === "int16") return domainInt16;
    if (name === "int32") return domainInt32;
    if (name === "int64") return domainInt64;
    if (name === "uint8") return domainUInt8;
    if (name === "uint16") return domainUInt16;
    if (name === "uint32") return domainUInt32;
    if (name === "uint64") return domainUInt64;
    if (name === "float16") return domainFloat16;
    if (name === "bfloat16") return domainBFloat16;
    if (name === "float32") return domainFloat32;
    if (name === "float64") return domainFloat64;
    throw new Error("Unknown type");
}
export function numeric(builder: mut<Builder>, name: string): uint32 { return plain(builder, new Kind(domain(name))); }
export function truth(builder: mut<Builder>): uint32 { return plain(builder, kindBoolean); }
export function text(builder: mut<Builder>): uint32 { return plain(builder, kindString); }
export function absence(builder: mut<Builder>): uint32 { return plain(builder, kindAbsence); }
export function nothing(builder: mut<Builder>): uint32 { return plain(builder, kindVoid); }

export function typeItem(builder: mut<Builder>, type: uint32): void { builder.typeList.append(typeAt(type)); }
export function parameter(builder: mut<Builder>, type: uint32, mode: uint32): void {
    builder.parameters.append(typeAt(type), passing(mode));
}

export function union(builder: mut<Builder>): uint32 {
    const type = builder.types.sortedUnion(builder.typeList);
    builder.typeList.clear();
    return type.position;
}

export function array(builder: mut<Builder>, element: uint32, length: uint32): uint32 {
    const size = builder.types.constant(Scalar.number(domainUInt32, new NumericBits(0, length)));
    let actuals = new IdList<TypeRow>();
    actuals.append(typeAt(element));
    actuals.append(size);
    return builder.types.library(kindArray, actuals).position;
}

function resource(builder: mut<Builder>, kind: Kind, payload: uint32): uint32 {
    let actuals = new IdList<TypeRow>();
    actuals.append(typeAt(payload));
    return builder.types.library(kind, actuals).position;
}

export function shared(builder: mut<Builder>, payload: uint32): uint32 { return resource(builder, kindShared, payload); }
export function growing(builder: mut<Builder>, element: uint32): uint32 { return resource(builder, kindList, element); }
export function slice(builder: mut<Builder>, element: uint32): uint32 { return resource(builder, kindSlice, element); }
export function mapping(builder: mut<Builder>, key: uint32, element: uint32): uint32 {
    let actuals = new IdList<TypeRow>();
    actuals.append(typeAt(key));
    actuals.append(typeAt(element));
    return builder.types.library(kindMap, actuals).position;
}
export function weak(builder: mut<Builder>, payload: uint32): uint32 { return resource(builder, kindWeak, payload); }
export function atomic(builder: mut<Builder>, payload: uint32): uint32 { return resource(builder, kindAtomic, payload); }
export function mutex(builder: mut<Builder>, payload: uint32): uint32 { return resource(builder, kindMutex, payload); }
export function guard(builder: mut<Builder>, payload: uint32): uint32 { return resource(builder, kindGuard, payload); }
export function task(builder: mut<Builder>, payload: uint32): uint32 { return resource(builder, kindTask, payload); }
export function sequence(builder: mut<Builder>, payload: uint32): uint32 { return resource(builder, kindSequence, payload); }
export function failure(builder: mut<Builder>): uint32 { return builder.types.library(kindError, new IdList<TypeRow>()).position; }

// A loan as the result comes from the first input.
function resultBinding(builder: mut<Builder>, mode: uint32): ResultBindingId {
    if (mode === 2) return builder.types.ownedBinding();
    const access = mode === 1 ? mutableMode : readMode;
    let binding = new ResultBinding(access);
    binding.append(0, new IdList<LoanStep>(), new Provider(0, false, null), access, leafOrigin);
    return builder.types.internBinding(move(binding));
}

export function callable(builder: mut<Builder>, result: uint32, mode: uint32): uint32 {
    const binding = resultBinding(builder, mode);
    const type = builder.types.callable(builder.parameters, typeAt(result), binding);
    builder.parameters.clear();
    return type.position;
}

export function declared(builder: mut<Builder>, kind: Kind): TypeId {
    const declaration = new Id<Declaration>(builder.declarations);
    builder.declarations += 1;
    const none = new IdList<TypeRow>();
    return builder.types.nominal(declaration, none, kind);
}

export function view(builder: mut<Builder>): uint32 {
    builder.rows.addName(new Id<Declaration>(builder.declarations), "View", origin());
    return declared(builder, kindInterface).position;
}

export function field(builder: mut<Builder>, name: string, type: uint32, mode: uint32, frozen: boolean): void {
    const declaration = new FieldDeclaration(origin(), frozen, false);
    builder.fields.append(builder.rows.fields.add(new Field(declaration, name, typeAt(type), passing(mode))));
}

export function record(builder: mut<Builder>, name: string): uint32 {
    const declaration = new Id<Declaration>(builder.declarations);
    builder.rows.addName(declaration, name, origin());
    const type = declared(builder, kindNominal);
    layoutOf(builder, type, name);
    return type.position;
}

// A record type of the gathered fields, whose names stand in their order.
export function shape(builder: mut<Builder>): uint32 {
    const limits = new ProjectLimits(new SourceLimits(1, 4096, 1024, 50), new AnalysisLimits(128, 10000, 100), new EvaluationLimits(100, 100, 100));
    let reports = new Reports(limits, new Counter(budgetWork, 10000));
    let names = new RecordFields();
    for (let position: uint32 = 0; position < builder.fields.count(); position += 1) {
        const field = builder.rows.fields.at(builder.fields.at(position));
        names.append(field.name, field.type);
    }
    const type = builder.types.record(names, reports, new Span(new ModuleKey("app", "main", 0), 0, 0));
    if (type === null) throw new Error("Too many fields");
    const fields = builder.rows.pool.run(builder.fields);
    builder.fields.clear();
    builder.rows.addRecord(new RecordLayout(type, fields));
    return type.position;
}

export function uncopied(builder: mut<Builder>, type: uint32): void { builder.rows.addCopy(typeAt(type), false); }

// Gives the fields to a class that is declared.
export function layoutOf(builder: mut<Builder>, type: TypeId, name: string): void {
    const fields = builder.rows.pool.run(builder.fields);
    builder.fields.clear();
    builder.rows.addClass(new ClassLayout(origin(), type, name, new ClassForm(builder.reference, null, builder.reference, null, null), fields));
}

export function fieldPart(builder: mut<Builder>, position: uint32, type: uint32): void {
    builder.parts.append(builder.rows.parts.add(new FieldPart(position, typeAt(type))));
}

// `hook` is one more than the position of a function, or zero.
export function armPart(builder: mut<Builder>, type: uint32): void { builder.parts.append(builder.rows.parts.add(new ArmPart(typeAt(type)))); }
export function elementsPart(builder: mut<Builder>, type: uint32): void { builder.parts.append(builder.rows.parts.add(new ElementsPart(typeAt(type)))); }
export function payloadPart(builder: mut<Builder>, type: uint32): void { builder.parts.append(builder.rows.parts.add(new PayloadPart(typeAt(type)))); }
export function cleanup(builder: mut<Builder>, type: uint32, hook: uint32): void {
    const parts = builder.rows.pool.run(builder.parts);
    builder.parts.clear();
    builder.rows.addCleanup(new Cleanup(typeAt(type), hook === 0 ? null : new Id<InstanceKey>(hook - 1), parts));
}

// Functions. `result` is one more than the position of a slot, or zero.
export function functionResult(type: uint32, mode: uint32): Result { return new Result(typeAt(type), passing(mode)); }

function signature(builder: mut<Builder>, draft: Draft, output: Result): CallSignature {
    let inputs = new IdList<Input>();
    for (let position: uint32 = 0; position < draft.inputSlots.count(); position += 1) {
        const slot = draft.code.slots.at(draft.inputSlots.at(position));
        inputs.append(builder.rows.inputs.add(new Input(slot.type, slot.content)));
    }
    const run = builder.rows.pool.run(inputs);
    return new CallSignature(run, false, output.type, output.content, builder.types.ownedBinding());
}

function bodyForm(number: uint32): BodyForm {
    if (number === 0) return ordinaryForm;
    return number === 1 ? taskForm : sequenceForm;
}

export function instance(builder: mut<Builder>, draft: owned<Draft>, name: string, result: uint32, output: Result): uint32 {
    const form = bodyForm(draft.form);
    const header = signature(builder, draft, output);
    const position = builder.rows.instances.count();
    const named = definition(builder, name);
    builder.rows.instances.append(new Instance(named, new Application(null, new Run<TypeRow>(0, 0)), form, header, finish(move(draft), result)));
    return position;
}

export function closure(builder: mut<Builder>, draft: owned<Draft>, result: uint32, type: uint32, mode: uint32): uint32 {
    const form = bodyForm(draft.form);
    const header = signature(builder, draft, functionResult(type, mode));
    const position = builder.rows.closures.count();
    builder.rows.closures.append(new Closure(new Id<InstanceKey>(0), origin(), form, header, finish(move(draft), result)));
    return position;
}

export function member(builder: mut<Builder>, instance: uint32): void { builder.functions.append(new Id<InstanceKey>(instance)); }

// A requirement takes the interface as receiver. The concrete implementation supplies the other inputs and result.
function requirement(builder: mut<Builder>, seen: TypeId, member: CallSignature): Id<Requirement> {
    let inputs = new IdList<Input>();
    for (let i: uint32 = 0; i < member.inputs.count; i += 1) {
        const id = builder.rows.pool.at(member.inputs, i);
        if (i === 0) {
            const receiver = new Input(seen, builder.rows.inputs.at(id).content);
            inputs.append(builder.rows.inputs.add(receiver));
        } else inputs.append(id);
    }
    const contract = new CallSignature(builder.rows.pool.run(inputs), true, member.result, member.content, member.origins);
    return builder.rows.requirements.add(new Requirement(null, contract));
}

function layoutView(builder: mut<Builder>, seen: TypeId, members: IdList<Requirement>): void {
    const run = builder.rows.pool.run(members);
    builder.rows.addInterface(new InterfaceLayout(origin(), seen, "View", null, run));
}

// A requirement without an implementing class is given directly by a draft signature.
export function unimplemented(builder: mut<Builder>, seen: uint32, draft: Draft, result: Result): void {
    let members = new IdList<Requirement>();
    const header = signature(builder, draft, result);
    members.append(requirement(builder, typeAt(seen), header));
    layoutView(builder, typeAt(seen), members);
}

export function delivery(builder: mut<Builder>, concrete: uint32, seen: uint32): uint32 {
    if (builder.rows.interfaceLayout(typeAt(seen)) === null) {
        let members = new IdList<Requirement>();
        for (let i: uint32 = 0; i < builder.functions.count(); i += 1) {
            const header = builder.rows.instances.at(builder.functions.at(i)).signature;
            members.append(requirement(builder, typeAt(seen), header));
        }
        layoutView(builder, typeAt(seen), members);
    }
    const functions = builder.rows.pool.run(builder.functions);
    builder.functions.clear();
    const position = builder.rows.deliveries.count();
    builder.rows.deliveries.append(new Delivery(typeAt(concrete), typeAt(seen), functions));
    return position;
}

export function entry(builder: mut<Builder>, name: string, instance: uint32): void {
    builder.rows.entries.add(new Entry(new Id<ModuleKey>(0), name, new Id<InstanceKey>(instance)));
}

// Constants. An aggregate takes the parts that were added before it.
export function wholeNumber(builder: mut<Builder>, value: uint32): uint32 { return numberValue(builder, "int32", 0, value); }
export function numberValue(builder: mut<Builder>, name: string, high: uint32, low: uint32): uint32 {
    const type = builder.types.primitive(new Kind(domain(name)));
    return builder.rows.constants.add(new ScalarConstant(type, Scalar.number(domain(name), new NumericBits(high, low)))).position;
}
export function truthValue(builder: mut<Builder>, value: boolean): uint32 {
    const type = builder.types.primitive(kindBoolean);
    return builder.rows.constants.add(new ScalarConstant(type, Scalar.logical(value))).position;
}
export function textValue(builder: mut<Builder>, value: string): uint32 { return builder.rows.constants.add(new TextConstant(value)).position; }
export function absentValue(builder: mut<Builder>): uint32 {
    const type = builder.types.primitive(kindAbsence);
    return builder.rows.constants.add(new AbsentConstant(type)).position;
}
export function functionValue(builder: mut<Builder>, type: uint32, instance: uint32): uint32 {
    return builder.rows.constants.add(new CallableConstant(typeAt(type), new Id<InstanceKey>(instance))).position;
}
export function externalValue(builder: mut<Builder>, type: uint32, external: uint32): uint32 {
    return builder.rows.constants.add(new CallableConstant(typeAt(type), new Id<ExternalKey>(external))).position;
}
export function component(builder: mut<Builder>, constant: uint32): void { builder.components.append(new Id<Constant>(constant)); }
export function aggregate(builder: mut<Builder>, type: uint32): uint32 {
    const parts = builder.rows.pool.run(builder.components);
    builder.components.clear();
    return builder.rows.constants.add(new AggregateConstant(typeAt(type), parts)).position;
}
// An array of zeros, except for the elements that were changed before it.
export function changed(builder: mut<Builder>, position: uint32, constant: uint32): void {
    builder.changes.append(builder.rows.changes.add(new ChangedElement(position, new Id<Constant>(constant))));
}
export function filled(builder: mut<Builder>, type: uint32): uint32 {
    const run = builder.rows.pool.run(builder.changes);
    builder.changes.clear();
    return builder.rows.constants.add(new FilledConstant(typeAt(type), run)).position;
}
export function moduleConstant(builder: mut<Builder>, name: string, type: uint32, value: uint32): uint32 {
    const position = builder.rows.moduleConstants.count();
    const named = definition(builder, name);
    builder.rows.moduleConstants.append(new ModuleConstant(named, null, typeAt(type), new Id<Constant>(value)));
    return position;
}

// A second module. What follows is defined in it.
export function module(builder: mut<Builder>, name: string): void {
    builder.module = builder.rows.modules.count();
    builder.rows.modules.append(new Module("app", name, name));
}

// A function that a module of the platform supplies. The inputs of the draft are its inputs.
export function external(builder: mut<Builder>, draft: Draft, name: string, specifier: string, output: Result): uint32 {
    const header = signature(builder, draft, output);
    const rules = new ExternalRules(name, false, new OperationRule(false, true, true, new OperationSupport(null, null), null), null, new InputRules(createList<ParameterRule>(), createList<PlaceRule>()));
    const position = builder.rows.externals.count();
    const named = definition(builder, name);
    builder.rows.externals.append(new External(named, new Overload(null, 0), new Application(null, new Run<TypeRow>(0, 0)), header, move(rules)));
    const target = new LibraryExport(specifier, accessNamed, name);
    builder.links.add(name, formNative, target);
    return position;
}
