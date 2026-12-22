import { expandOrigins } from "../types/origin-projection.js";
import { legacyArgument, legacyFieldType, legacyIsAsync, legacyIsGenerator, legacyKind, legacyParameter,
    legacyUngroup, formArrowParameter, formConstructor, formExternalFunction, formLet, formMethod,
    formParameter, formUninitializedLet } from "../syntax/legacy.js";
import { chargeAccess } from "../diagnostics/dimensions.js";
import { issueORIGIN02 } from "../diagnostics/codes.js";
import { kindCallable, kindMutex, kindSequence, kindShared, kindTask, kindVariable } from "../types/domains.js";
import { actClosure, actExternalValue, actFunctionValue, actValueCall, actConditionalFieldWrite, actConditionalLocalWrite, actConditionalParameterWrite, actFieldPlace,
    actFieldRead, actIndexPlace, actIndexRead, actInitializeField, actInitializeLocal, actInitializeParameter,
    actLocalPlace, actLocalRead, actMethodCall, actOperatorUpdate, actParameterPlace, actParameterRead,
    actPayloadPlace, actPayloadRead, actReceiver, actReplaceField, actReplaceIndex, actReplaceLocal,
    actReplaceParameter, actReplacePayload, actResourceBuild, type ActionKind } from "./action-kinds.js";
import type { Types } from "../types/formation.js";
import { valueMode } from "../types/origins.js";
import { type NodeList } from "../syntax/node.js";
import type { Bindings } from "../names/scopes.js";
import { type DeclarationId } from "../names/declaration.js";
import { type InstanceId } from "../base/ids.js";
import { type TypeId } from "../types/type-rows.js";
import { type NodeId } from "../syntax/node.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import { Error, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../base/pair-index.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import type { BodyBuilder } from "./contexts.js";
import { type InvocationTarget, invokedDefinition, opaqueTarget } from "./failures.js";
import type { Initialization } from "./initialization.js";
import type { Place } from "./places.js";
import { Loans, readCallable, ResultDestination, type Support } from "./loans.js";
import { carriedOrigins, dependencies, Requirements } from "./loan-sources.js";
import type { Action } from "./action-columns.js";

class Edge implements ImplicitlyCopyable {
    readonly formal: NodeId | null;
    readonly source: NodeId;
    readonly argument: NodeId;

    readonly conversion: boolean;

    constructor(formal: NodeId | null, source: NodeId, argument: NodeId, conversion: boolean) {
        this.conversion = conversion;
        this.formal = formal;
        this.source = source;
        this.argument = argument;
    }
}

export class Retention {
    private edges: List<Edge>;

    constructor() {
        this.edges = createList<Edge>();
    }

    mark(): uint32 { return rowCount(this.edges); }

    rewind(this: mut<Retention>, mark: uint32): void {
        while (rowCount(this.edges) > mark) popRow(this.edges);
    }

    connect(this: mut<Retention>, formal: NodeId | null, sources: NodeList, argument: NodeId,
        syntax: Syntax, reports: mut<Reports>): boolean {
        const count = sources.count();
        if (count === 0) return true;
        if (!reports.admitWork(chargeAccess, count, syntax.span(argument))) return false;
        for (let index: uint32 = 0; index < count; index += 1) {
            appendRow(this.edges, new Edge(formal, sources.at(index), argument, false));
        }
        return true;
    }

    conversion(this: mut<Retention>, parameter: NodeId, site: NodeId, retained: boolean): void {
        appendRow(this.edges, new Edge(retained ? null : parameter, parameter, site, true));
    }

    close(this: mut<Retention>, syntax: Syntax, required: mut<PairIndex>, reports: mut<Reports>): boolean {
        if (rowCount(this.edges) === 0 || reports.hasErrors()) return true;
        let pending = createList<Edge>();
        let positions = new PairIndex();
        let actuals = createList<List<Edge>>();
        for (let index: uint32 = 0; index < rowCount(this.edges); index += 1) {
            const edge = rowAt(this.edges, index);
            if (edge.formal === null) {
                appendRow(pending, edge);
                continue;
            }
            const slot = rowCount(actuals);
            const prior = positions.insert(edge.formal.position, 0, slot);
            if (prior === null) appendRow(actuals, createList<Edge>());
            appendRow(editRow(actuals, prior ?? slot), edge);
        }
        for (let index: uint32 = 0; index < rowCount(pending); index += 1) {
            const edge = rowAt(pending, index);
            const source = edge.source;
            const kind = legacyKind(syntax, source);
            if (edge.conversion || (!kind.same(formParameter) && !kind.same(formArrowParameter) && !kind.same(formMethod))) {
                return reports.report(Finding.plain(issueORIGIN02, syntax.span(edge.argument), syntax.span(source)));
            }
            if (required.insert(source.position, 0, 0) !== null) continue;
            const slot = positions.lookup(source.position, 0);
            if (slot === null) continue;
            const callers = rowAt(actuals, slot);
            if (!reports.admitWork(chargeAccess, rowCount(callers), syntax.span(source))) return false;
            for (let next: uint32 = 0; next < rowCount(callers); next += 1) appendRow(pending, rowAt(callers, next));
        }
        this.rewind(0);
        return true;
    }
}

function destination(syntax: Syntax, builder: BodyBuilder, node: NodeId, action: Action,
    reports: mut<Reports>): InvocationTarget | null {
    if (action.kind.same(actResourceBuild)) return builder.output.ops.resource.get(action).resourceKind.same(kindShared) || builder.output.ops.resource.get(action).resourceKind.same(kindMutex) ? opaqueTarget : null;
    return invokedDefinition(syntax, builder, node, action, reports);
}

function detached(syntax: Syntax, headers: Headers, target: NodeId | null, slot: uint32): boolean {
    if (target === null) return true;
    if (legacyKind(syntax, target).same(formExternalFunction)) {
        const position = headers.external.lookup(target);
        if (position === null) throw new Error("Missing external retention contract");
        return syntax.external(position).parameter(slot).retained;
    }
    return legacyIsGenerator(syntax, target);
}

// A function value may forward a dependency only when every input path is
// represented in the result. An open identity is checked again at closure.
function scopedInput(types: Types, signature: TypeId, slot: uint32, syntax: Syntax, site: NodeId,
    reports: mut<Reports>): boolean {
    const result = types.resultType(signature);
    const kind = types.kind(result);
    if (kind.same(kindTask) || kind.same(kindSequence)) return false;
    const contract = types.resultBinding(signature);
    if (!contract.access.value() || contract.count() === 0) return false;
    const input = types.parameterType(signature, slot);
    if (types.open(input)) {
        if (!types.kind(input).same(kindVariable) || result.position !== input.position || contract.count() !== 1) return false;
        const origin = contract.at(0);
        const parameter = origin.parameter;
        const depth = origin.inputDepth;
        return parameter !== null && parameter === slot && origin.carried && origin.shape.subtree()
            && depth !== null && depth === 0;
    }
    const paths = expandOrigins(types.layouts, types, input, reports, syntax.span(site));
    if (paths === null || rowCount(paths) === 0) return false;
    for (let i: uint32 = 0; i < rowCount(paths); i += 1) {
        const path = rowAt(paths, i);
        const width = path.fields.count();
        let found = false;
        for (let j: uint32 = 0; j < contract.count(); j += 1) {
            if (!reports.admitWork(chargeAccess, 1, syntax.span(site))) return false;
            const origin = contract.at(j);
            const parameter = origin.parameter;
            const depth = origin.inputDepth;
            if (parameter === null || parameter !== slot || !origin.carried || (origin.access.mutable() && !path.access.mutable())
                || (width === 0 ? depth !== null : depth === null || depth !== width) || origin.fieldCount() < width) continue;
            if (!reports.admitWork(chargeAccess, width, syntax.span(site))) return false;
            const start = origin.fieldCount() - width;
            found = true;
            for (let k: uint32 = 0; k < width; k += 1) {
                if (contract.field(j, start + k).position !== path.fields.at(k).position) {
                    found = false;
                    break;
                }
            }
            if (found) break;
        }
        if (!found) return false;
    }
    return true;
}

// Converting a definition to a value promises the same scope to unknown
// callers. Resolve that promise with the other retention edges in close().
export function recordConversion(syntax: Syntax, headers: Headers, builder: mut<BodyBuilder>, site: NodeId,
    action: Action, signature: TypeId, reports: mut<Reports>): boolean {
    const arrow = action.kind.same(actClosure);
    if (!arrow && !action.kind.same(actFunctionValue) && !action.kind.same(actExternalValue)) return true;
    const types = headers.types();
    if (types.open(signature) || !types.hasNonReadInput(signature)) return true;
    const target = arrow ? site : syntax.definition(builder.output.ops.named.get(action).declaration.position);
    const count = types.parameterCount(signature);
    if (!reports.admitWork(chargeAccess, count, syntax.span(site))) return false;
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        if (!types.parameterAccess(signature, slot).owned()) continue;
        if (!scopedInput(types, signature, slot, syntax, site, reports)) {
            if (reports.stopped()) return false;
            continue;
        }
        const retained = detached(syntax, headers, target, slot) || legacyIsAsync(syntax, target);
        if (!retained && legacyKind(syntax, target).same(formExternalFunction)) continue;
        builder.retention.conversion(legacyParameter(syntax, target, slot), site, retained);
    }
    return true;
}

function store(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
    owner: DeclarationId, writes: mut<Initialization>, argument: NodeId, formal: NodeId | null,
    type: TypeId, reports: mut<Reports>): boolean {
    const profile = builder.releases.profile(syntax, bindings, headers, builder.substitutions, type, argument, reports);
    if (profile === null) return false;
    if (!profile.canCarry()) return !reports.stopped();
    const sources = carriedOrigins(syntax, bindings, owner, headers, builder, writes, argument, reports);
    return sources !== null && builder.retention.connect(formal, sources, argument, syntax, reports);
}

export function recordHandoff(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
    owner: DeclarationId, writes: mut<Initialization>, node: NodeId, signature: TypeId, reports: mut<Reports>): boolean {
    const action = builder.action(node);
    if (action === null) throw new Error("Missing handoff operation");
    const selected = destination(syntax, builder, node, action, reports);
    if (selected === null) return !reports.stopped();
    const target = selected.definition;
    if (action.kind.same(actMethodCall) && builder.output.ops.methodCall.get(action).target.takesReceiver()) {
        const base = builder.output.ops.methodCall.get(action).target.base;
        const receiver = builder.action(builder.delivered(syntax, base));
        if (receiver === null) return false;
        const storage = receiver.type;
        if (!store(syntax, bindings, headers, builder, owner, writes, base, target, storage, reports)) return false;
    }
    for (let slot: uint32 = 0; slot < headers.types().parameterCount(signature); slot += 1) {
        if (!headers.types().parameterAccess(signature, slot).owned()) continue;
        if (target === null && action.kind.same(actValueCall)) {
            if (scopedInput(headers.types(), signature, slot, syntax, node, reports)) continue;
            if (reports.stopped()) return false;
        }
        const escape = detached(syntax, headers, target, slot);
        if (!escape && target !== null && legacyKind(syntax, target).same(formExternalFunction)) continue;
        const formal = target === null || escape ? null : legacyParameter(syntax, target, slot);
        const parameter = headers.types().parameterType(signature, slot);
        if (!store(syntax, bindings, headers, builder, owner, writes, legacyArgument(syntax, node, slot), formal, parameter, reports)) return false;
    }
    return true;
}

function writeSite(syntax: Syntax, node: NodeId, kind: ActionKind): NodeId | null {
    if (!kind.same(actReplaceParameter) && !kind.same(actConditionalParameterWrite)
        && !kind.same(actInitializeParameter) && !kind.same(actReplaceLocal)
        && !kind.same(actConditionalLocalWrite) && !kind.same(actInitializeLocal)
        && !kind.same(actInitializeField) && !kind.same(actConditionalFieldWrite) && !kind.same(actReplaceField)
        && !kind.same(actReplaceIndex) && !kind.same(actReplacePayload) && !kind.same(actOperatorUpdate)) return null;
    return legacyUngroup(syntax, syntax.child(node, 0));
}

function writeTarget(builder: BodyBuilder, site: owned<NodeId>): Action {
    const target = builder.action(site);
    if (target !== null && (target.kind.same(actParameterPlace) || target.kind.same(actLocalPlace) || target.kind.same(actFieldPlace)
            || target.kind.same(actIndexPlace) || target.kind.same(actPayloadPlace))) return target;
    throw new Error("Missing write location");
}

class WriteLifetime implements ImplicitlyCopyable {
    private readonly code: uint32;

    constructor(code: uint32) {
        if (code > 3) throw new Error("Unknown write lifetime");
        this.code = code;
    }

    persistent(): boolean { return this.code === 0; }
    installation(): boolean { return this.code === 1; }

    canInstall(writes: Initialization, root: NodeId): boolean {
        return this.installation() || (this.code === 2 && !writes.captured(root));
    }
}

const persistentStorage = new WriteLifetime(0);
const constructorStorage = new WriteLifetime(1);
const localStorage = new WriteLifetime(2);
const invariantStorage = new WriteLifetime(3);

function writeLifetime(syntax: Syntax, bindings: Bindings, headers: Headers, builder: BodyBuilder, owner: DeclarationId, node: NodeId,
    reports: mut<Reports>): WriteLifetime | null {
    let site = builder.delivered(syntax, syntax.child(node, 0));
    while (true) {
        if (!reports.admitWork(chargeAccess, 1, syntax.span(site))) return null;
        const current = builder.action(site);
        if (current === null) throw new Error("Missing storage owner");
        if (current.kind.same(actPayloadPlace) || current.kind.same(actPayloadRead)) return persistentStorage;
        if (current.kind.same(actFieldPlace) || current.kind.same(actFieldRead)) {
            const parent = bindings.parent(builder.output.ops.field.get(current).field);
            if (parent !== null && bindings.hasReferenceDecorator(parent)) return persistentStorage;
            if (headers.loanAccess(bindings, legacyFieldType(syntax, bindings.definition(builder.output.ops.field.get(current).field))).mutable()) {
                return current.kind.same(actFieldPlace) && builder.output.ops.field.get(current).installation.mutable() ? constructorStorage : invariantStorage;
            }
        } else if (current.kind.same(actParameterPlace) || current.kind.same(actParameterRead)) {
            return headers.types().parameterAccess(headers.callableType(syntax, owner), builder.output.ops.parameter.get(current).parameter).mutable()
                ? invariantStorage : localStorage;
        } else if (current.kind.same(actLocalPlace) || current.kind.same(actLocalRead)) {
            return builder.output.ops.local.get(current).access.mutable() ? invariantStorage : localStorage;
        } else if (current.kind.same(actReceiver)) {
            return legacyKind(syntax, bindings.definition(owner)).same(formConstructor) ? constructorStorage : invariantStorage;
        } else if (!current.kind.same(actIndexPlace) && !current.kind.same(actIndexRead)) {
            return invariantStorage;
        }
        site = builder.delivered(syntax, syntax.child(site, 0));
    }
}

// A source can forward the slot's carried value, or reconstruct a leaf
// from that very loan field. Borrowing the slot itself is never equivalent.
function sameBacking(writes: Initialization, syntax: Syntax, bindings: Bindings, headers: Headers, target: Place, source: Support,
    reports: mut<Reports>): boolean {
    let place = source.place;
    if (place.root.position !== target.root.position || place.uncertain !== null) return false;
    if (source.carried && place.id.index() === target.id.index()) return true;
    const path = source.path;
    if (path === null || path.fieldCount() === 0 || place.depth !== target.depth + path.fieldCount()) return false;
    if (!reports.admitWork(chargeAccess, path.fieldCount(), syntax.span(source.site))) return false;
    for (let end = path.fieldCount(); end > 0; end -= 1) {
        if (place.parent === null || (place.field === null || place.field.position !== writes.placeTable().supportField(path, end - 1).position)) return false;
        if (end === path.fieldCount() && !source.carried
            && headers.loanAccess(bindings, legacyFieldType(syntax, bindings.definition(place.field))).value()) return false;
        place = writes.placeTable().at(place.parent);
    }
    return place.id.index() === target.id.index();
}

export function recordWrite(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
    owner: DeclarationId, writes: mut<Initialization>, node: NodeId, operation: ActionKind, reports: mut<Reports>): boolean {
    const site = writeSite(syntax, node, operation);
    if (site === null) return true;
    const target = writeTarget(builder, site);
    const storage = builder.output.ops.storageOf(target);
    const value = operation.same(actOperatorUpdate) ? node : syntax.child(node, 1);
    const access = target.kind.same(actFieldPlace) ? builder.output.ops.field.get(target).installation : valueMode;
    const stored = access.value()
        ? builder.releases.profile(syntax, bindings, headers, builder.substitutions, storage, value, reports) : null;
    if (reports.stopped() || (access.value() && stored === null)) return false;
    const carries = stored === null || stored.canCarry();
    if (!carries && writes.loans === null) return true;
    const place = writes.locate(builder.output.ops, syntax, bindings.definition(owner), target);
    if (place === null) throw new Error("Missing write location");
    const tracked = writes.loans !== null && writes.loans.carries(place.root);
    if (!carries && !tracked) return true;
    const lifetime = writeLifetime(syntax, bindings, headers, builder, owner, node, reports);
    if (lifetime === null) return false;
    const owned = lifetime.canInstall(writes, place.root);
    if (tracked && writes.loans !== null && !operation.same(actOperatorUpdate)) {
        const initializing = operation.same(actInitializeLocal) || operation.same(actInitializeParameter) || operation.same(actInitializeField);
        if (!initializing) {
            const profile = stored ?? builder.releases.profile(syntax, bindings, headers, builder.substitutions, storage, node, reports);
            if (profile === null || !writes.loans.require(syntax, writes, place.root, syntax.span(node), reports, place,
                owned && !profile.usesLoans)) return false;
        }
    }
    if (!carries) return true;
    if (lifetime.persistent()) return store(syntax, bindings, headers, builder, owner, writes, value, null, storage, reports);
    if (owned) {
        const incoming = dependencies(syntax, bindings, owner, headers, builder, writes, value, storage, reports,
            Requirements.storage(access));
        if (incoming === null) return false;
        if (rowCount(incoming) === 0 && (writes.loans === null || !writes.loans.carries(place.root))) return true;
        writes.ensureLoans();
        if (lifetime.installation()) {
            const contract = headers.types().resultBinding(headers.callableType(syntax, owner));
            let result = ResultDestination.installation(place);
            if (!Loans.within(syntax, builder, headers, writes, place.root, contract, incoming, syntax.span(value), reports, result)) return false;
        }
        const kind = legacyKind(syntax, place.root);
        const mutableCallback = place.depth === 0 && (kind.same(formLet) || kind.same(formUninitializedLet))
            && headers.types().kind(storage).same(kindCallable);
        if (!mutableCallback && !readCallable(syntax, incoming, syntax.span(value), reports)) return false;
        return Loans.acquire(syntax, writes, incoming, syntax.span(value), reports, place.root)
            && Loans.install(writes, place, incoming, syntax.span(node), reports);
    }
    const sources = dependencies(syntax, bindings, owner, headers, builder, writes, value, storage, reports, Requirements.replace(place.root));
    if (sources === null || !readCallable(syntax, sources, syntax.span(value), reports)
        || !reports.admitWork(chargeAccess, rowCount(sources), syntax.span(value))) return false;
    for (let index: uint32 = 0; index < rowCount(sources); index += 1) {
        const source = rowAt(sources, index);
        if (sameBacking(writes, syntax, bindings, headers, place, source, reports)) continue;
        if (!reports.stopped()) reports.report(Finding.plain(issueORIGIN02, syntax.span(value), syntax.span(source.site)));
        return false;
    }
    return true;
}

function closedStorage(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>, source: NodeId,
    storage: TypeId, id: InstanceId, reports: mut<Reports>): boolean {
    const profile = builder.releases.profile(syntax, bindings, headers, builder.substitutions, storage, source, reports);
    if (profile === null) return false;
    if (!profile.borrows) return !reports.stopped();
    if (!reports.stopped()) reports.report(Finding.plain(issueORIGIN02,
        syntax.span(source), builder.output.instances.request(id).site));
    return false;
}

export function checkDetachedStorage(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
    id: InstanceId, node: NodeId, signature: TypeId | null, reports: mut<Reports>): boolean {
    const action = builder.action(node);
    if (action === null) throw new Error("Missing specialized operation");
    if (headers.types().open(action.type)) {
        const installed = builder.output.instances.request(id).type(headers.types(), action.type);
        if (!recordConversion(syntax, headers, builder, node, action, installed, reports)) return false;
    }
    if (signature === null || action.kind.same(actOperatorUpdate)) {
        const site = writeSite(syntax, node, action.kind);
        if (site === null) return !reports.stopped();
        const storage = builder.output.ops.storageOf(writeTarget(builder, site));
        if (!headers.types().open(storage)) return !reports.stopped();
        const declaration = builder.output.instances.request(id).declaration;
        const lifetime = writeLifetime(syntax, bindings, headers, builder, declaration, node, reports);
        if (lifetime === null) return false;
        if (!lifetime.persistent()) return !reports.stopped();
        if (!builder.output.instances.edit(id).prepare(headers.editTypes(), builder.substitutions, storage, reports, syntax.span(node))) return false;
        const installed = builder.output.instances.request(id).type(headers.types(), storage);
        return closedStorage(syntax, bindings, headers, builder, syntax.child(node, 1), installed, id, reports);
    }
    if (!headers.types().open(signature) || !headers.types().hasNonReadInput(signature)) return true;
    const selected = destination(syntax, builder, node, action, reports);
    if (selected === null) return !reports.stopped();
    const target = selected.definition;
    const closed = builder.output.instances.request(id).type(headers.types(), signature);
    for (let slot: uint32 = 0; slot < headers.types().parameterCount(closed); slot += 1) {
        if (!headers.types().parameterAccess(closed, slot).owned()
            || !headers.types().open(headers.types().parameterType(signature, slot)) || !detached(syntax, headers, target, slot)) continue;
        if (target === null && action.kind.same(actValueCall)) {
            if (scopedInput(headers.types(), closed, slot, syntax, node, reports)) continue;
            if (reports.stopped()) return false;
        }
        const parameter = headers.types().parameterType(closed, slot);
        if (!closedStorage(syntax, bindings, headers, builder, legacyArgument(syntax, node, slot), parameter, id, reports)) return false;
    }
    return true;
}
