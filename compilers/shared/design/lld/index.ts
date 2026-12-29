/** [lld]
 * Owns: The entry functions exposed to the host
 * Excludes: Decisions of a checking stage
 */

import { design } from "./design.js";
import { type mut, type owned, type uint32 } from "./platform/core.js";
import type { InputBytes } from "./platform/input.js";
import { type List } from "./platform/list.js";
import { type Assembly, Program } from "./program/rows/program.js";
import { SettingsSpan } from "./project/input-data.js";
import { SourceProject } from "./project/project.js";
import type { NativeSlots } from "./source/facts.js";
import { Check } from "./public/check.js";
import { type EntryRow, type ModuleRow } from "./public/program.js";
import { Wanted } from "./public/wanted.js";

import type { Inspection } from "./project/check.js";
import { type Types, InspectionView, type FileRow, type TokenRow, type NodeRow } from "./public/inspect.js";
import { type NameRow, type DeclarationRow } from "./public/references.js";
import { type ContextRow, type TypeInfoRow } from "./public/meanings.js";

/** [lld] The caller retains the accepted check and passes its own assembly to the target. */
export type { Assembly, Check, NativeSlots };

export function createProject(application: boolean): SourceProject {
    design();
}

export function nativeEnding(project: mut<SourceProject>, extension: string): void {
    design();
}

export function nativeSlots(project: mut<SourceProject>, slots: NativeSlots | null): void {
    design();
}

export function limitSource(
    project: mut<SourceProject>,
    modules: uint32,
    bytes: uint32,
    nodes: uint32,
    diagnostics: uint32,
): void {
    design();
}

export function limitAnalysis(project: mut<SourceProject>, depth: uint32, work: uint32, instances: uint32): void {
    design();
}

export function limitEvaluation(project: mut<SourceProject>, steps: uint32, frames: uint32, bytes: uint32): void {
    design();
}

export function addModule(
    project: mut<SourceProject>,
    instance: string,
    module: string,
    bytes: owned<InputBytes>,
): void {
    design();
}

export function addForm(project: mut<SourceProject>, instance: string, module: string, bytes: owned<InputBytes>): void {
    design();
}

export function nameModule(project: mut<SourceProject>, logical: string, physical: string, diagnostic: string): void {
    design();
}

export function shareModule(project: mut<SourceProject>): void {
    design();
}

export function addRoot(project: mut<SourceProject>, instance: string, module: string): void {
    design();
}

export function includeModule(project: mut<SourceProject>, instance: string, module: string): void {
    design();
}

export function addDriver(
    project: mut<SourceProject>,
    slot: string,
    instance: string,
    module: string,
    exported: string,
): void {
    design();
}

export function reservedLibraryReason(name: string): string | null {
    design();
}

export function mapModule(
    project: mut<SourceProject>,
    owner: string,
    specifier: string,
    instance: string,
    module: string,
): void {
    design();
}

export function settingsSpan(start: uint32, end: uint32): SettingsSpan {
    design();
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
    design();
}

export function beginAutoImports(
    project: mut<SourceProject>,
    instance: string,
    path: string,
    start: uint32,
    end: uint32,
): void {
    design();
}

export function useAmbient(
    project: mut<SourceProject>,
    instance: string,
    specifier: string,
    path: string,
    start: uint32,
    end: uint32,
): void {
    design();
}

export function useTarget(project: mut<SourceProject>, instance: string, module: string, target: string): void {
    design();
}

export function offerTarget(
    project: mut<SourceProject>,
    instance: string,
    text: string,
    library: boolean,
    target: string,
): void {
    design();
}

export function answerUnavailable(
    project: mut<SourceProject>,
    instance: string,
    text: string,
    library: boolean,
    reason: string,
): void {
    design();
}

export function wantedModules(project: mut<SourceProject>): Wanted {
    design();
}

export function activeModules(project: mut<SourceProject>, linux: boolean): Wanted {
    design();
}

export function spelledMembers(project: mut<SourceProject>): List<string> {
    design();
}

export function answerMissing(project: mut<SourceProject>, instance: string, path: string): void {
    design();
}

export function answerUnknown(project: mut<SourceProject>, instance: string, specifier: string, reason: string): void {
    design();
}

export function answerSeveral(project: mut<SourceProject>, instance: string, specifier: string, reason: string): void {
    design();
}

export function describeModule(
    project: mut<SourceProject>,
    instance: string,
    module: string,
    native: string,
    content: string,
): void {
    design();
}

export function declareBinding(
    project: mut<SourceProject>,
    id: string,
    owner: string | null,
    name: string,
    form: string,
    arity: uint32,
): void {
    design();
}

export function declareItem(project: mut<SourceProject>, id: string, name: string, native: string, text: string): void {
    design();
}

export function declareType(project: mut<SourceProject>, id: string, name: string, native: string, head: string): void {
    design();
}

export function declareMember(project: mut<SourceProject>, id: string, native: string, text: string): void {
    design();
}

export function referTo(project: mut<SourceProject>, name: string, id: string): void {
    design();
}

export function referSource(
    project: mut<SourceProject>,
    name: string,
    instance: string,
    module: string,
    exported: string,
): void {
    design();
}

export function passOn(project: mut<SourceProject>, name: string, id: string): void {
    design();
}

export function omitItem(
    project: mut<SourceProject>,
    id: string,
    owner: string | null,
    name: string,
    count: uint32 | null,
    reason: string,
): void {
    design();
}

export function omittedInput(project: mut<SourceProject>, id: string, position: uint32, type: string): void {
    design();
}

export function omittedKind(project: mut<SourceProject>, id: string, position: uint32, name: string): void {
    design();
}

export function stateFact(
    project: mut<SourceProject>,
    id: string,
    subject: string,
    position: uint32,
    fact: string,
    value: string,
): void {
    design();
}

export function stateWrites(
    project: mut<SourceProject>,
    id: string,
    subject: string,
    position: uint32,
    success: string,
    error: string,
): void {
    design();
}

export function stateCalls(
    project: mut<SourceProject>,
    id: string,
    subject: string,
    position: uint32,
    how: string,
): void {
    design();
}

export function stateRequires(
    project: mut<SourceProject>,
    id: string,
    subject: string,
    position: uint32,
    condition: string,
    text: string | null,
): void {
    design();
}

export function stateThread(project: mut<SourceProject>, id: string, place: string, position: uint32): void {
    design();
}

export function stateText(project: mut<SourceProject>, id: string, position: uint32, value: string): void {
    design();
}

export function stateNumber(project: mut<SourceProject>, id: string, position: uint32, value: string): void {
    design();
}

export function stateTruth(project: mut<SourceProject>, id: string, position: uint32, value: boolean): void {
    design();
}

/** [lld] Transfer the successful assembly into Check. Program queries borrow its immutable program. */
export function checkSource(project: mut<SourceProject>): Check {
    design();
}

export function programModules(program: Program): List<ModuleRow> {
    design();
}
export function programEntries(program: Program): List<EntryRow> {
    design();
}

export function createInspectionProject(application: boolean): SourceProject {
    design();
}

export function parseFile(path: string, bytes: owned<InputBytes>): InspectionView {
    design();
}

export function inspectProject(project: mut<SourceProject>): InspectionView {
    design();
}

export function inspectionFiles(view: InspectionView): List<FileRow> {
    design();
}

export function inspectionText(view: InspectionView, file: uint32): string | null {
    design();
}

export function inspectionTokens(view: InspectionView, file: uint32): List<TokenRow> | null {
    design();
}

export function inspectionNode(view: InspectionView, node: uint32): NodeRow | null {
    design();
}

export function inspectionNames(view: InspectionView): List<NameRow> | null {
    design();
}

export function inspectionDeclarations(view: InspectionView): List<DeclarationRow> | null {
    design();
}

export function inspectionContexts(view: InspectionView, node: uint32): List<ContextRow> | null {
    design();
}

// [lld] Finish the transfer of an accepted inspection while preserving writer program immutability.
export function inspectionChecked(source: owned<Inspection>, types: owned<Types>): InspectionView {
    design();
}

// [lld] Apply the receiver arguments to a declared member using the signature owner's cache.
export function inspectionMemberType(view: mut<InspectionView>, receiver: uint32, template: uint32): uint32 | null {
    design();
}

export function inspectionType(view: InspectionView, type: uint32): TypeInfoRow | null {
    design();
}

export function inspectionMessage(code: string): string {
    design();
}
