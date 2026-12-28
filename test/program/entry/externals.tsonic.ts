import { appendRow, createList, rowCount } from "../../../src/platform/list.js";
import { kindString } from "../../../src/types/domains/domains.js";
import { activeType, bindingType, FieldPart, InputPart, optionalPayload, ResultPart,
    TypeContents } from "../../../src/program/types/type-contents.js";
import { Callers } from "../../../src/program/targets/callers.js";
import { ById, type Choice, select, SelectionIssue } from "../../../src/program/targets/selection/selection.js";
import type { Entry } from "../../../src/program/rows/boundary.js";
import { Id } from "../../../src/base/identity/id.js";
import { CallableConstant, type Constant } from "../../../src/core/storage/constant.js";
import { ExternalKey, type ModuleConstantKey } from "../../../src/core/storage/key.js";
import type { TypeRow } from "../../../src/types/rows/type-rows.js";
import { type borrow, Error, is, type uint32 } from "../../../src/platform/core.js";
import type { External } from "../../../src/program/rows/boundary.js";
import type { Program } from "../../../src/program/rows/program.js";
import { textOfType } from "../../../src/program/types/type-text.js";

function at(program: Program, position: uint32): borrow<External, program> { return program.rows.externals.at(new Id<ExternalKey>(position)); }

export function externalCount(program: Program): uint32 { return program.rows.externals.count(); }
export function externalName(program: Program, position: uint32): string { return at(program, position).name; }
export function externalLink(program: Program, position: uint32): string { return at(program, position).rules.id; }
export function externalOwner(program: Program, position: uint32): string | null {
    const owner = at(program, position).application.owner;
    return owner === null ? null : textOfType(program, owner);
}
export function argumentCount(program: Program, position: uint32): uint32 { return at(program, position).application.actuals.count; }
export function argumentText(program: Program, position: uint32, slot: uint32): string {
    return textOfType(program, program.rows.pool.at(at(program, position).application.actuals, slot));
}
export function inputCount(program: Program, position: uint32): uint32 { return at(program, position).signature.inputs.count; }
export function inputText(program: Program, position: uint32, slot: uint32): string {
    return textOfType(program, program.rows.inputs.at(program.rows.pool.at(at(program, position).signature.inputs, slot)).type);
}
export function resultText(program: Program, position: uint32): string { return textOfType(program, at(program, position).signature.result); }
export function runtimeRole(program: Program, position: uint32): string | null { return at(program, position).rules.effects.runtime; }
export function foreignLink(program: Program, field: uint32): string {
    const link = at(program, 0).rules.effects.foreign;
    if (link === null) return "";
    return field === 0 ? link.symbol : link.archive;
}
export function requestCount(program: Program): uint32 { return program.moduleRequests(); }
export function requestClass(program: Program, index: uint32, input: uint32, field: uint32): string {
    const request = program.moduleRequest(index);
    const type = program.types.parameterType(request.signature, input);
    const form = program.classForm(type);
    if (form === null) return "none";
    const layout = program.classLayout(type);
    const id = form.external ?? "local";
    if (layout !== null && (layout.form.external ?? "local") !== id) throw new Error("Conflicting declaration identity");
    const role = form.runtime ?? "";
    const mode = program.types.open(type) ? "open" : "closed";
    return field === 0 ? id : field === 1 ? role : mode;
}

export function moduleRequest(program: Program, index: uint32, field: uint32): string {
    const row = program.moduleRequest(index);
    const link = row.rules.effects.foreignModule;
    if (link === null || row.rules.effects.foreign !== null) return "";
    if (field === 0) return row.rules.id;
    const input = program.types.parameterType(row.signature, 0);
    const position = row.parameter(program.types, input);
    const kind = position === null ? "fixed" : row.plain(program.types, position) ? "plain" : "type";
    if (field === 1) return link.module;
    if (field === 2) return link.name;
    return field === 3 ? row.name : kind;
}
export function appliedModule(program: Program, index: uint32, field: uint32): string {
    const link = at(program, index).rules.effects.foreignModule;
    if (link === null) return "";
    return field === 0 ? link.module : link.name;
}
export function countInput(program: Program, slot: uint32): uint32 | null {
    return at(program, 0).rules.parameter(slot).byteCount;
}
export function externalEnds(program: Program, position: uint32): boolean { return at(program, position).rules.effects.ends ?? true; }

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
        if (!is<CallableConstant>(row)) continue;
        const target = row.target;
        if (is<Id<ExternalKey>>(target) && target.position === position) count += 1;
    }
    return count;
}

export function closedType(program: Program, name: string): uint32 {
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        if (!program.types.open(type) && !program.types.at(type).patterned && textOfType(program, type) === name) return i;
    }
    throw new Error("Missing closed type");
}

export function instanceCount(program: Program): uint32 { return program.rows.instances.count(); }

export function canSend(program: Program, position: uint32): boolean {
    return program.sendable(new Id<TypeRow>(position));
}

export function canShare(program: Program, position: uint32): boolean {
    return program.shareable(new Id<TypeRow>(position));
}

export function startsTask(program: Program): boolean {
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ById(new Id<Entry>(0)));
    const selected = select(program, choices);
    if (is<SelectionIssue>(selected)) throw new Error("Expected one valid entry");
    const calls = new Callers(program, selected);
    return calls.startsTask().body(selected.bodies.instance(program.entry(0).instance));
}

export function selectedBody(program: Program): boolean {
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ById(new Id<Entry>(0)));
    const selected = select(program, choices);
    if (is<SelectionIssue>(selected)) return false;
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
        if (!is<FieldPart>(path) || path.position !== 0 || !field.owned) return false;
        type = field.type;
    }
    const first = contents.first(type);
    const input = contents.edge(first).path;
    if (!is<InputPart>(input) || input.position !== 0) return false;
    const second = contents.next(first);
    const next = contents.edge(second).path;
    const owner = input.requirement;
    if (!method) return owner === null && is<ResultPart>(next) && next.requirement === null;
    // A method has its receiver before the written input.
    const layout = program.interfaceLayout(type);
    if (layout === null || owner === null || !owner.same(program.at(layout.requirements, 0))) return false;
    if (!is<InputPart>(next) || next.position !== 1) return false;
    const result = contents.edge(contents.next(second)).path;
    if (!is<ResultPart>(result)) return false;
    const written = next.requirement;
    const output = result.requirement;
    return written !== null && owner.same(written) && output !== null && owner.same(output);
}

export function activeText(program: Program): boolean {
    if (program.constants() !== 1) return false;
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
    if (payload === null || original === null || !root.same(original)) return false;
    appendRow<uint32>(path, 0);
    const list = bindingType(program, root, path);
    if (list === null || !payload.same(list)) return false;
    appendRow<uint32>(path, 0);
    const item = bindingType(program, root, path);
    if (item === null || !program.types.kind(item).same(kindString)) return false;
    appendRow<uint32>(path, 0);
    let bad = createList<uint32>();
    appendRow<uint32>(bad, 1);
    return bindingType(program, root, path) === null && bindingType(program, root, bad) === null;
}

export function entryFailure(program: Program): boolean { return at(program, 0).rules.effects.mayFail; }
export function executionFailure(program: Program): boolean { return at(program, 0).rules.effects.executionMayFail; }
export function closeFailure(program: Program): boolean { return at(program, 0).rules.effects.closeMayFail; }
