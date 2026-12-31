import { sentenceOf } from "./public/messages.js";
import { Required } from "./source/conditions.js";
// Everything that JavaScript can call. A project is written from top to bottom: a function that adds to a module or to a
// description adds to the last one. A statement names its declaration by id, so its order does not matter.
import { Diagnostics } from "./diagnostics/diagnostics.js";
import { InputIssue } from "./diagnostics/input.js";
import { is, move, type mut, type owned, type uint32 } from "./platform/core.js";
import type { InputBytes } from "./platform/input.js";
import { appendRow, type List } from "./platform/list.js";
import { Assembly, type Program } from "./program/rows/program.js";
import { checkProject, Inspection, inspectSource, type Outcome, readFileSyntax } from "./project/check.js";
import { itemMember, itemType, itemWhole, NativeBinding } from "./source/items.js";
import {
    AmbientInput,
    TargetInput,
    DescribedInput,
    ItemInput,
    OmissionInput,
    OmittedRow,
    ReferenceInput,
    Refusal,
    SettingsSpan,
    SlashInput,
    StatementInput,
} from "./project/input-data.js";
import { SourceProject } from "./project/project.js";
import { Check } from "./public/check.js";
import { type EntryRow, entryRows, type ModuleRow, moduleRows } from "./public/program.js";
import { Wanted } from "./public/wanted.js";
import { Route } from "./source/catalog.js";
import {
    AllowedNumber,
    AllowedText,
    AllowedTruth,
    callTimeNamed,
    type Fact,
    type NativeSlots,
    factNamed,
    Requires,
    requiresNamed,
    Statement,
    type Subject,
    subjectInput,
    subjectNamed,
    subjectWhole,
    threadNamed,
    writesNamed,
} from "./source/facts.js";
import { AnalysisLimits, EvaluationLimits, SourceLimits } from "./source/limits.js";
import { DriverInput, libraryReservation, ModuleKey, SourcePaths } from "./source/project.js";

import {
    inspectionFiles as readFiles,
    inspectionText as readText,
    inspectionTokens as readTokens,
    inspectionNode as readNode,
    type Types,
    InspectionView,
    type FileRow,
    type TokenRow,
    type NodeRow,
} from "./public/inspect.js";
import {
    inspectionNames as readNames,
    inspectionDeclarations as readDeclarations,
    type NameRow,
    type DeclarationRow,
} from "./public/references.js";
import {
    inspectionContexts as readContexts,
    inspectionMemberType as readMemberType,
    inspectionType as readType,
    type ContextRow,
    type TypeInfoRow,
} from "./public/meanings.js";

export type { Assembly, Check, NativeSlots };

export function createProject(application: boolean): SourceProject {
    return new SourceProject(application);
}

// An explicit relative import with this ending goes to the platform reader.
export function nativeEnding(project: mut<SourceProject>, extension: string): void {
    project.input.nativeEnding(extension);
}

export function nativeSlots(project: mut<SourceProject>, slots: NativeSlots | null): void {
    project.input.nativeSlots(slots);
}

export function limitSource(
    project: mut<SourceProject>,
    modules: uint32,
    bytes: uint32,
    nodes: uint32,
    diagnostics: uint32,
): void {
    project.input.limit().source = new SourceLimits(modules, bytes, nodes, diagnostics);
}

export function limitAnalysis(project: mut<SourceProject>, depth: uint32, work: uint32, instances: uint32): void {
    project.input.limit().analysis = new AnalysisLimits(depth, work, instances);
}

export function limitEvaluation(project: mut<SourceProject>, steps: uint32, frames: uint32, bytes: uint32): void {
    project.input.limit().evaluation = new EvaluationLimits(steps, frames, bytes);
}

// The bytes must not change before the project is checked.
export function addModule(
    project: mut<SourceProject>,
    instance: string,
    module: string,
    bytes: owned<InputBytes>,
): void {
    project.input.module(new ModuleKey(instance, module, 0), move(bytes), false);
}

// The file for all targets of a module that has a file for this target. Both have the same logical path. Only the headers
// of this one are used, to compare them.
export function addForm(project: mut<SourceProject>, instance: string, module: string, bytes: owned<InputBytes>): void {
    project.input.module(new ModuleKey(instance, module, 0), move(bytes), true);
}

export function nameModule(project: mut<SourceProject>, logical: string, physical: string, diagnostic: string): void {
    let input = project.input.lastModule();
    input.paths = new SourcePaths(logical, physical, diagnostic);
}

// The preceding source or form supplies a public contract shared across targets.
export function shareModule(project: mut<SourceProject>): void {
    let input = project.input.lastModule();
    input.shared = true;
}

export function addRoot(project: mut<SourceProject>, instance: string, module: string): void {
    project.input.root(new ModuleKey(instance, module, 0));
}

// A native reader needs this source before it can describe its own types.
export function includeModule(project: mut<SourceProject>, instance: string, module: string): void {
    project.input.include(new ModuleKey(instance, module, 0));
}

// Driver inputs do not add user-visible entries.
export function addDriver(
    project: mut<SourceProject>,
    slot: string,
    instance: string,
    module: string,
    exported: string,
): void {
    project.input.driver(new DriverInput(slot, new ModuleKey(instance, module, 0), exported));
}

export function reservedLibraryReason(name: string): string | null {
    return libraryReservation(name);
}

// In the package `owner` the specifier means this module.
export function mapModule(
    project: mut<SourceProject>,
    owner: string,
    specifier: string,
    instance: string,
    module: string,
): void {
    project.input.mapping(new Route(owner, specifier, new ModuleKey(instance, module, 0)));
}

export function settingsSpan(start: uint32, end: uint32): SettingsSpan {
    return new SettingsSpan(start, end);
}

export function useSlash(
    project: mut<SourceProject>,
    instance: string,
    specifier: string,
    exported: string,
    path: string,
    moduleSpan: SettingsSpan,
    nameSpan: SettingsSpan,
): void {
    project.input.slash(new SlashInput(new ModuleKey(instance, path, 0), specifier, exported, moduleSpan, nameSpan));
}

// The presence of an explicit list distinguishes no imports from the package default.
export function beginAutoImports(
    project: mut<SourceProject>,
    instance: string,
    path: string,
    start: uint32,
    end: uint32,
): void {
    project.input.ambient(new AmbientInput(new ModuleKey(instance, path, 0), null, start, end));
}

// Every file of the package can use the exports of this module without an import. The place is in the settings of the package.
export function useAmbient(
    project: mut<SourceProject>,
    instance: string,
    specifier: string,
    path: string,
    start: uint32,
    end: uint32,
): void {
    project.input.ambient(new AmbientInput(new ModuleKey(instance, path, 0), specifier, start, end));
}

export function useTarget(project: mut<SourceProject>, instance: string, module: string, target: string): void {
    project.input.target(new TargetInput(new ModuleKey(instance, module, 0), null, target));
}

export function offerTarget(
    project: mut<SourceProject>,
    instance: string,
    text: string,
    library: boolean,
    target: string,
): void {
    project.input.target(new TargetInput(new ModuleKey(instance, text, 0), library, target));
}

export function answerUnavailable(
    project: mut<SourceProject>,
    instance: string,
    text: string,
    library: boolean,
    reason: string,
): void {
    project.input.refuse(new Refusal(instance, text, library, reason, false));
}

export function wantedModules(project: mut<SourceProject>): Wanted {
    return new Wanted(project.wanted());
}

export function activeModules(project: mut<SourceProject>, linux: boolean): Wanted {
    return new Wanted(project.active(linux));
}

// Every name behind a point in the sources that were found so far.
export function spelledMembers(project: mut<SourceProject>): List<string> {
    return project.spelled();
}

export function answerMissing(project: mut<SourceProject>, instance: string, path: string): void {
    project.input.refuse(new Refusal(instance, path, false, null, false));
}

export function answerUnknown(project: mut<SourceProject>, instance: string, specifier: string, reason: string): void {
    project.input.refuse(new Refusal(instance, specifier, true, reason, false));
}

// More than one library has this name.
export function answerSeveral(project: mut<SourceProject>, instance: string, specifier: string, reason: string): void {
    project.input.refuse(new Refusal(instance, specifier, true, reason, true));
}

// A module of a library. `native` is its name for messages, and `content` is the state of the library that was read.
export function describeModule(
    project: mut<SourceProject>,
    instance: string,
    module: string,
    native: string,
    content: string,
): void {
    project.input.describe(new DescribedInput(new ModuleKey(instance, module, 0), native, content));
}

// A native export usable only by an authored contract. Members follow their class.
export function declareBinding(
    project: mut<SourceProject>,
    id: string,
    owner: string | null,
    name: string,
    form: string,
    arity: uint32,
): void {
    let module = project.input.lastDescribed();
    appendRow(module.bindings, new NativeBinding(id, owner, name, form, arity));
}

// `name` is the name that the text declares, `native` the one in the library.
export function declareItem(project: mut<SourceProject>, id: string, name: string, native: string, text: string): void {
    let module = project.input.lastDescribed();
    appendRow(module.items, new ItemInput(id, name, native, text, itemWhole));
}

// A class or an interface. `head` is its text without the braces and what is in them.
export function declareType(project: mut<SourceProject>, id: string, name: string, native: string, head: string): void {
    let module = project.input.lastDescribed();
    appendRow(module.items, new ItemInput(id, name, native, head, itemType));
}

// A member of the type that was declared last.
export function declareMember(project: mut<SourceProject>, id: string, native: string, text: string): void {
    let module = project.input.lastDescribed();
    appendRow(module.items, new ItemInput(id, native, native, text, itemMember));
}

// In this module the name is the type with this id.
export function referTo(project: mut<SourceProject>, name: string, id: string): void {
    let module = project.input.lastDescribed();
    appendRow(module.references, ReferenceInput.declaration(name, id, false));
}

// Import an exported type of a project source under a local name.
export function referSource(
    project: mut<SourceProject>,
    name: string,
    instance: string,
    module: string,
    exported: string,
): void {
    let description = project.input.lastDescribed();
    appendRow(description.references, ReferenceInput.source(name, new ModuleKey(instance, module, 0), exported));
}

// This module exports the declaration with this id under this name.
export function passOn(project: mut<SourceProject>, name: string, id: string): void {
    let module = project.input.lastDescribed();
    appendRow(module.references, ReferenceInput.declaration(name, id, true));
}

export function omitItem(
    project: mut<SourceProject>,
    id: string,
    owner: string | null,
    name: string,
    count: uint32 | null,
    reason: string,
): void {
    let module = project.input.lastDescribed();
    appendRow(module.omissions, new OmissionInput(id, owner, name, count, reason));
}

export function omittedInput(project: mut<SourceProject>, id: string, position: uint32, type: string): void {
    project.input.know(new OmittedRow(id, position, type, true));
}

export function omittedKind(project: mut<SourceProject>, id: string, position: uint32, name: string): void {
    project.input.know(new OmittedRow(id, position, name, false));
}

// Something that is not known has no row, and the check refuses it.
function state(project: mut<SourceProject>, id: string, name: string, row: Statement | null): void {
    project.input.state(new StatementInput(id, name, row));
}

function stated(subject: Subject | null, position: uint32, fact: owned<Fact | null>): Statement | null {
    return subject === null || fact === null ? null : new Statement(subject, position, move(fact));
}

export function stateFact(
    project: mut<SourceProject>,
    id: string,
    subject: string,
    position: uint32,
    fact: string,
    value: string,
): void {
    state(project, id, fact, stated(subjectNamed(subject), position, factNamed(fact, value)));
}

export function stateWrites(
    project: mut<SourceProject>,
    id: string,
    subject: string,
    position: uint32,
    success: string,
    error: string,
): void {
    state(project, id, "writes", stated(subjectNamed(subject), position, writesNamed(success, error)));
}

// One row for each time at which a function that is passed can be called, or one that says that it is never called.
export function stateCalls(
    project: mut<SourceProject>,
    id: string,
    subject: string,
    position: uint32,
    how: string,
): void {
    state(project, id, "calls", stated(subjectNamed(subject), position, callTimeNamed(how)));
}

export function stateRequires(
    project: mut<SourceProject>,
    id: string,
    subject: string,
    position: uint32,
    condition: string,
    text: string | null,
): void {
    const rule =
        condition === "required" && text === null ? new Requires(new Required()) : requiresNamed(condition, text);
    state(project, id, "requires", stated(subjectNamed(subject), position, move(rule)));
}

export function stateThread(project: mut<SourceProject>, id: string, place: string, position: uint32): void {
    state(project, id, "thread", stated(subjectWhole, 0, threadNamed(place, position)));
}

// One more value that the input can have. Without such a row it can have every value.
export function stateText(project: mut<SourceProject>, id: string, position: uint32, value: string): void {
    state(project, id, "values", stated(subjectInput, position, new AllowedText(value)));
}

export function stateNumber(project: mut<SourceProject>, id: string, position: uint32, value: string): void {
    state(project, id, "values", stated(subjectInput, position, AllowedNumber.read(value)));
}

export function stateTruth(project: mut<SourceProject>, id: string, position: uint32, value: boolean): void {
    state(project, id, "values", stated(subjectInput, position, new AllowedTruth(value)));
}

export function checkSource(project: mut<SourceProject>): Check {
    return checked(checkProject(project));
}

function checked(outcome: owned<Outcome>): Check {
    if (is<Assembly>(outcome)) {
        return Check.accepted(move(outcome));
    }
    if (is<InputIssue>(outcome)) {
        return Check.invalid(outcome);
    }
    if (is<Diagnostics>(outcome)) {
        return Check.rejected(outcome);
    }
    return Check.limited(outcome);
}

export function programModules(program: Program): List<ModuleRow> {
    return moduleRows(program);
}
export function programEntries(program: Program): List<EntryRow> {
    return entryRows(program);
}

export function createInspectionProject(application: boolean): SourceProject {
    let project = new SourceProject(application);
    project.observe();
    return move(project);
}

export function parseFile(path: string, bytes: owned<InputBytes>): InspectionView {
    let project = createInspectionProject(false);
    limitSource(project, 1, 67108864, 4000000, 10000);
    limitAnalysis(project, 512, 500000000, 100000);
    limitEvaluation(project, 1000000, 128, 8000000);
    addModule(project, "file", path, move(bytes));
    addRoot(project, "file", path);
    let view = new Inspection();
    const result = readFileSyntax(project, view);
    if (result === null) {
        return new InspectionView(move(view), null);
    }
    return new InspectionView(move(view), checked(move(result)));
}

export function inspectProject(project: mut<SourceProject>): InspectionView {
    project.observe();
    let view = new Inspection();
    const result = inspectSource(project, view);
    return new InspectionView(move(view), checked(move(result)));
}

export function inspectionFiles(view: InspectionView): List<FileRow> {
    return readFiles(view);
}

export function inspectionText(view: InspectionView, file: uint32): string | null {
    return readText(view, file);
}

export function inspectionTokens(view: InspectionView, file: uint32): List<TokenRow> | null {
    return readTokens(view, file);
}

export function inspectionNode(view: InspectionView, node: uint32): NodeRow | null {
    return readNode(view, node);
}

export function inspectionNames(view: InspectionView): List<NameRow> | null {
    return readNames(view);
}

export function inspectionDeclarations(view: InspectionView): List<DeclarationRow> | null {
    return readDeclarations(view);
}

export function inspectionContexts(view: InspectionView, node: uint32): List<ContextRow> | null {
    return readContexts(view, node);
}

export function inspectionChecked(source: owned<Inspection>, types: owned<Types>): InspectionView {
    let view = move(source);
    view.evidence.types = move(types);
    return new InspectionView(move(view), null);
}

export function inspectionMemberType(view: mut<InspectionView>, receiver: uint32, template: uint32): uint32 | null {
    return readMemberType(view, receiver, template);
}

export function inspectionType(view: InspectionView, type: uint32): TypeInfoRow | null {
    return readType(view, type);
}

export function inspectionMessage(code: string): string {
    return sentenceOf(code);
}
