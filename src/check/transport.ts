import { legacyArrowBody, legacyBody, legacyIsAsync, legacyKind, legacyParameter, legacyParameterCount,
    formArrow, formConst, formExternalFunction, formParameter, formThrow } from "../syntax/legacy.js";
import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { chargeAccess, chargeFlow } from "../diagnostics/dimensions.js";
import { issueCLOSE01, issueFINISH02, issueSEND01, issueSUSPEND03 } from "../diagnostics/codes.js";
import { kindCallable, kindInterface, kindVoid } from "../types/domains.js";
import { sendable } from "../names/standard.js";
import { actAwait, actBindLocal, actClosure, actConditionalLocalWrite, actConditionalParameterWrite, actConstruct,
    actDeclareLocal, actInitializeLocal, actInitializeParameter, actLocalCopy, actLocalPlace, actLocalRead,
    actMethodCall, actOperatorCall, actOperatorUpdate, actParameterCopy, actParameterPlace, actParameterRead,
    actReplaceLocal, actReplaceParameter, actSourceCall, actYield } from "./action-kinds.js";
import { exitThrow, exitReturn } from "./control.js";

import type { Bindings } from "../names/scopes.js";
import { type NodeId, type Node } from "../syntax/node.js";
import { instanceKey, type InstanceId } from "../base/ids.js";
import { type TypeId } from "../types/type-rows.js";
import { type DeclarationId } from "../names/declaration.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import { Error, type borrow, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../base/pair-index.js";
import { ThreadUse } from "../signatures/threads.js";
import { captureStorage } from "./captures.js";
import type { Support } from "./loans.js";
import type { Capture, CapturePlan } from "./environment.js";
import { callableSource, type InvocationTarget, invokedDefinition } from "./failures.js";
import type { Handlers } from "./handlers.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import type { BodyBuilder } from "./contexts.js";
import type { Initialization } from "./initialization.js";

function provider(syntax: Syntax, builder: BodyBuilder, source: NodeId, reports: mut<Reports>): InvocationTarget | null {
    const value = legacyKind(syntax, source).same(formConst) ? syntax.child(source, syntax.childCount(source) - 1) : source;
    return callableSource(syntax, builder, value, reports);
}

function captureSource(capture: Capture): NodeId {
    return capture.depth === 0 ? capture.root : capture.site;
}

function independentClosure(syntax: Syntax, headers: mut<Headers>, builder: BodyBuilder,
    source: NodeId, reports: mut<Reports>): boolean {
    const site = syntax.span(source);
    let pending = new IdList<Node>();
    let seen = new PairIndex();
    pending.append(source);
    while (pending.count() !== 0) {
        const selected = provider(syntax, builder, pending.pop(), reports);
        if (selected === null || selected.definition === null) return false;
        const initializer = selected.definition;
        if (seen.insert(initializer.position, 0, 0) !== null) continue;
        const kind = legacyKind(syntax, initializer);
        if (kind.same(formExternalFunction)) {
            const position = headers.external.lookup(initializer);
            if (position === null || !syntax.external(position).effects.independent) return false;
            continue;
        }
        appendRow(headers.threadUses, new ThreadUse(site, initializer));
        if (!kind.same(formArrow)) continue;
        const action = builder.action(initializer);
        if (action === null || !action.kind.same(actClosure)) throw new Error("Missing closure action");
        const captures: borrow<CapturePlan | null> = builder.output.ops.closure.get(action).captures;
        if (captures === null) continue;
        if (!reports.admitWork(chargeAccess, captures.count(), site)) return false;
        for (let slot: uint32 = 0; slot < captures.count(); slot += 1) {
            const entry = captures.at(slot);
            const projected = builder.action(entry.site);
            if (!builder.output.ops.closure.get(action).moving || projected === null) return false;
            const storage = captureStorage(builder.output.ops, projected);
            if (headers.types().kind(storage).same(kindCallable)) pending.append(captureSource(entry));
            else if (!headers.permitsThread(syntax, storage, sendable, reports, site)) return false;
        }
    }
    return true;
}

export function checkTransfer(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: BodyBuilder,
    owner: DeclarationId, writes: Initialization, site: NodeId, source: NodeId, storage: TypeId, reports: mut<Reports>): boolean {
    const at = syntax.span(site);
    const origin = syntax.span(source);
    const binding = writes.loans === null ? null : writes.loans.position(source);
    if (writes.loans !== null && binding !== null) {
        const loan = writes.loans.binding(binding);
        const selected = loan.filtered(writes, null, at, reports);
        if (reports.stopped()) return false;
        const retained: borrow<List<Support>> = selected ?? loan.sources;
        if (!reports.admitWork(chargeAccess, rowCount(retained), at)) return false;
        for (let index: uint32 = 0; index < rowCount(retained); index += 1) {
            // A symbolic owned input still gets the structural transfer
            // check below. A local grant cannot cross the cut.
            if (rowAt(retained, index).carried) continue;
            reports.report(Finding.plain(issueSUSPEND03, at, origin));
            return false;
        }
    }
    if (legacyKind(syntax, source).same(formParameter) && legacyIsAsync(syntax, bindings.definition(owner))
        && !headers.parameterAccess(syntax, source).owned()) {
        reports.report(Finding.plain(issueSUSPEND03, at, origin));
        return false;
    }
    if (headers.types().kind(storage).same(kindCallable) ? independentClosure(syntax, headers, builder, source, reports)
        : headers.permitsThread(syntax, storage, sendable, reports, at)) return true;
    if (!reports.stopped()) reports.report(Finding.plain(issueSEND01, at, origin));
    return false;
}

export function retainPrepared(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
    owner: DeclarationId, writes: Initialization, cut: NodeId, source: NodeId, reports: mut<Reports>): boolean {
    const actual = builder.action(builder.delivered(syntax, source));
    if (actual === null) throw new Error("Missing prepared operand");
    if (headers.types().kind(actual.type).same(kindVoid)) return true;
    if (!checkTransfer(syntax, bindings, headers, builder, owner, writes, cut, source, actual.type, reports)) return false;
    builder.continuations.retainPrepared(cut, source);
    return true;
}

export function suspendFinalizers(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
    owner: DeclarationId, writes: Initialization, cut: NodeId, handlers: Handlers, reports: mut<Reports>): boolean {
    const site = syntax.span(cut);
    for (let depth = handlers.count(); depth > 0; depth -= 1) {
        const current = handlers.at(depth - 1);
        if (!reports.admitWork(chargeFlow, 1, site)) return false;
        if (!current.finalizing()) continue;
        if (current.onClose()) {
            reports.report(Finding.plain(issueCLOSE01, site, syntax.span(current.site)));
            return false;
        }
        const held = current.protectedOwner();
        if (held !== null) {
            reports.report(Finding.plain(issueFINISH02, site, syntax.span(held)));
            return false;
        }
        const count = rowCount(current.transfers);
        if (!reports.admitWork(chargeFlow, count, site)) return false;
        for (let index: uint32 = 0; index < count; index += 1) {
            const exit = rowAt(current.transfers, index).exit;
            if (!exit.kind.same(exitReturn) && (!exit.kind.same(exitThrow) || !legacyKind(syntax, exit.source).same(formThrow))) continue;
            if (syntax.childCount(exit.source) !== 0 && !retainPrepared(syntax, bindings, headers, builder, owner,
                writes, cut, syntax.child(exit.source, 0), reports)) return false;
        }
    }
    return true;
}

function carried(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>, owner: DeclarationId,
    writes: mut<Initialization>, node: NodeId, source: NodeId, storage: TypeId, reports: mut<Reports>): boolean {
    let crossed = writes.journal.crossings(source);
    if (crossed === null) return true;
    if (!checkTransfer(syntax, bindings, headers, builder, owner, writes, node, source, storage, reports)) return false;
    while (crossed !== null) {
        if (!reports.admitWork(chargeFlow, 1, syntax.span(node))) return false;
        const row = writes.journal.crossing(crossed);
        builder.continuations.retainBinding(row.cut, source);
        crossed = row.previous;
    }
    return true;
}

export function continuation(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
    owner: DeclarationId, writes: mut<Initialization>, node: NodeId, reports: mut<Reports>): boolean {
    const action = builder.action(node);
    if (action === null) throw new Error("Missing continuation operation");
    if (action.kind.same(actAwait) || action.kind.same(actYield)) {
        const guard = writes.lastGuard();
        if (guard !== null) {
            reports.report(Finding.plain(issueSUSPEND03, syntax.span(node), syntax.span(guard)));
            return false;
        }
        return writes.journal.suspend(node, syntax.span(node), reports);
    }
    if (action.kind.same(actBindLocal) || action.kind.same(actReplaceLocal) || action.kind.same(actInitializeLocal)
        || action.kind.same(actConditionalLocalWrite)) {
        if (builder.output.ops.local.get(action).access.value() || action.kind.same(actBindLocal)) writes.journal.establish(builder.output.ops.local.get(action).local);
        return true;
    }
    if (action.kind.same(actReplaceParameter) || action.kind.same(actInitializeParameter)
        || action.kind.same(actConditionalParameterWrite)) {
        const source = legacyParameter(syntax, bindings.definition(owner), builder.output.ops.parameter.get(action).parameter);
        if (headers.parameterAccess(syntax, source).owned()) writes.journal.establish(source);
        return true;
    }
    if (action.kind.same(actParameterRead) || action.kind.same(actParameterCopy) || action.kind.same(actParameterPlace)) {
        const source = legacyParameter(syntax, bindings.definition(owner), builder.output.ops.parameter.get(action).parameter);
        if (action.kind.same(actParameterPlace) && headers.parameterAccess(syntax, source).owned()) return true;
        const storage = builder.output.ops.parameter.get(action).storage;
        return carried(syntax, bindings, headers, builder, owner, writes, node, source, storage, reports);
    }
    if (action.kind.same(actLocalPlace) || action.kind.same(actLocalRead) || action.kind.same(actLocalCopy)) {
        if (action.kind.same(actLocalPlace) && builder.output.ops.local.get(action).access.value()) return true;
        const source = builder.output.ops.local.get(action).local;
        const storage = builder.output.ops.local.get(action).storage;
        return carried(syntax, bindings, headers, builder, owner, writes, node, source, storage, reports);
    }
    if (action.kind.same(actClosure)) {
        const captures: borrow<CapturePlan | null> = builder.output.ops.closure.get(action).captures;
        if (captures === null) return true;
        const count = captures.count();
        if (!reports.admitWork(chargeAccess, count, syntax.span(node))) return false;
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            const root = builder.captureAt(node, slot).root;
            if (writes.journal.crossings(root) === null) continue;
            const binding = builder.action(root);
            const storage = binding !== null && (binding.kind.same(actBindLocal) || binding.kind.same(actDeclareLocal))
                ? builder.output.ops.local.get(binding).storage : headers.typeAt(root);
            if (storage === null) throw new Error("Missing captured root type");
            if (!carried(syntax, bindings, headers, builder, owner, writes, node, root, storage, reports)) return false;
        }
        return true;
    }
    return true;
}

class Invocation {
    readonly definition: NodeId;
    readonly specialization: InstanceId | null;

    constructor(definition: NodeId, specialization: InstanceId | null) {
        this.definition = definition;
        this.specialization = specialization;
    }
}

class Affinity {
    pending: List<Invocation>;
    private visited: PairIndex;
    private released: PairIndex;
    private environments: PairIndex;
    private owned: List<Capture>;
    unproven: NodeId | null;

    constructor() {
        this.pending = createList<Invocation>();
        this.visited = new PairIndex();
        this.released = new PairIndex();
        this.environments = new PairIndex();
        this.owned = createList<Capture>();
        this.unproven = null;
    }

    call(this: mut<Affinity>, definition: NodeId, instance: InstanceId | null): void {
        if (this.visited.insert(definition.position, instanceKey(instance), 0) === null) {
            appendRow(this.pending, new Invocation(definition, instance));
        }
    }

    cleanup(this: mut<Affinity>, syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
        source: NodeId, instance: InstanceId | null, reports: mut<Reports>): boolean {
        const slot = builder.releaseAt(source, instance);
        if (slot === null || slot.duty.guard()) return true;
        if (!this.storage(syntax, bindings, headers, builder, source, slot.storage, instance, reports)) return false;
        while (rowCount(this.owned) !== 0) {
            const capture = popRow(this.owned);
            const selected = builder.action(capture.site);
            if (selected === null) throw new Error("Missing captured place");
            const storage = captureStorage(builder.output.ops, selected);
            const actual = instance === null ? storage : builder.output.instances.request(instance).type(headers.types(), storage);
            const origin = captureSource(capture);
            if (!this.storage(syntax, bindings, headers, builder, origin, actual, instance, reports)) return false;
        }
        return true;
    }

    private storage(this: mut<Affinity>, syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
        source: NodeId, storage: TypeId, instance: InstanceId | null, reports: mut<Reports>): boolean {
        if (headers.types().kind(storage).same(kindCallable)) {
            const selected = provider(syntax, builder, source, reports);
            if (selected === null) return false;
            const target = selected.definition;
            if (target === null) {
                if (this.unproven === null) this.unproven = source;
                return true;
            }
            if (!legacyKind(syntax, target).same(formArrow) || this.environments.insert(target.position, instanceKey(instance), 0) !== null) return true;
            const closure = builder.action(target);
            if (closure === null || !closure.kind.same(actClosure)) throw new Error("Missing callable environment");
            const captures: borrow<CapturePlan | null> = builder.output.ops.closure.get(closure).captures;
            if (captures === null) return true;
            if (!reports.admitWork(chargeFlow, captures.count(), syntax.span(source))) return false;
            if (!builder.output.ops.closure.get(closure).moving) return true;
            for (let index: uint32 = 0; index < captures.count(); index += 1) {
                appendRow(this.owned, captures.at(index));
            }
            return true;
        }
        let actual = storage;
        if (legacyKind(syntax, source).same(formConst) && headers.types().kind(storage).same(kindInterface)) {
            const value = syntax.child(source, syntax.childCount(source) - 1);
            const witness = builder.output.instances.interfaces.witness(instance, value);
            if (witness !== null) actual = builder.output.instances.interfaces.table(witness).source;
        }
        if (this.released.insert(actual.position, 0, 0) !== null) return true;
        const effects = builder.releases.effects(syntax, bindings, headers, builder.substitutions, actual, source, reports);
        if (effects === null || !reports.admitWork(chargeFlow, effects.count, syntax.span(source))) return false;
        if (effects.opaquePayload && this.unproven === null) this.unproven = source;
        for (let index: uint32 = 0; index < effects.count; index += 1) {
            const hook = builder.releases.hook(effects, index);
            const key = headers.types().sequence(null, hook.receiver);
            const target = key === null ? null : builder.output.instances.find(hook.hook, key);
            this.call(bindings.definition(hook.hook), target);
        }
        return true;
    }
}

export function checkAffinity(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
    skipped: PairIndex, reports: mut<Reports>): boolean {
    let graph = new Affinity();
    for (let index: uint32 = 0; index < rowCount(headers.threadUses); index += 1) {
        const root: ThreadUse = rowAt(headers.threadUses, index);
        graph.call(root.definition, null);
        while (rowCount(graph.pending) !== 0) {
            const invocation = popRow(graph.pending);
            const source = invocation.definition;
            const instance = invocation.specialization;
            const body = legacyKind(syntax, source).same(formArrow) ? legacyArrowBody(syntax, source) : legacyBody(syntax, source);
            const cleanup = builder.hasReleases(body, instance);
            if (cleanup) {
                const count = legacyParameterCount(syntax, source);
                if (!reports.admitWork(chargeFlow, count, root.site)
                    || !graph.cleanup(syntax, bindings, headers, builder, source, instance, reports)) return false;
                for (let slot: uint32 = 0; slot < count; slot += 1) {
                    if (!graph.cleanup(syntax, bindings, headers, builder, legacyParameter(syntax, source, slot), instance, reports)) return false;
                }
            }
            const end = syntax.subtreeEnd(body);
            if (!reports.admitWork(chargeFlow, end - body.position, root.site)) return false;
            for (let position = body.position; position < end; position += 1) {
                const node = new Id<Node>(position);
                const action = builder.action(node);
                if (action === null) continue;
                if (action.kind.same(actClosure)) {
                    position = syntax.subtreeEnd(node) - 1;
                    continue;
                }
                if (skipped.lookup(position, 0) !== null) continue;
                if (cleanup && !graph.cleanup(syntax, bindings, headers, builder, node, instance, reports)) return false;
                if (action.kind.same(actSourceCall) || action.kind.same(actConstruct) || action.kind.same(actMethodCall)
                    || action.kind.same(actOperatorCall) || action.kind.same(actOperatorUpdate)) {
                    const linked = builder.output.instances.target(invocation.specialization, node);
                    if (linked !== null) {
                        graph.call(bindings.definition(linked.declaration), linked.specialization);
                        continue;
                    }
                }
                const selected = invokedDefinition(syntax, builder, node, action, reports);
                if (reports.stopped()) return false;
                if (selected === null) continue;
                const target = selected.definition;
                if (target !== null && !legacyKind(syntax, target).same(formExternalFunction)) {
                    graph.call(target, legacyKind(syntax, target).same(formArrow) ? invocation.specialization : null);
                    continue;
                }
                if (target !== null) {
                    const position = headers.external.lookup(target);
                    if (position !== null && syntax.external(position).effects.independent) continue;
                }
                return reports.report(Finding.plain(issueSEND01, root.site, syntax.span(node)));
            }
            if (graph.unproven !== null) return reports.report(Finding.plain(issueSEND01,
                root.site, syntax.span(graph.unproven)));
        }
    }
    while (rowCount(headers.threadUses) > 0) popRow(headers.threadUses);
    return true;
}
