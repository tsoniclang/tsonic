import { legacyArgument, legacyArrowBody, legacyFieldType, legacyKind, legacyNameId, legacyReadonlyField,
    legacyUngroup, formConst, formConstructor, formGroupedExpression, formIndex, formMember, formMethod,
    formParameter, formUninitializedLet, formUsing } from "../syntax/legacy.js";
import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { chargeAccess } from "../diagnostics/dimensions.js";
import { issueARROW02, issueLOCAL01 } from "../diagnostics/codes.js";
import { actArrowParameter, actBindLocal, actCatchParameter, actClosure, actDeclareLocal, actExplicitMove,
    actFieldCopy, actFieldPlace, actFieldRead, actIndexCopy, actIndexPlace, actIndexRead, actLocalCopy, actLocalPlace,
    actLocalRead, actMethodCall, actParameterCopy, actParameterPlace, actParameterRead, actPayloadCopy,
    actPayloadPlace, actPayloadRead, actReceiver, actReceiverCopy, actValueCall } from "./action-kinds.js";
import type { Bindings } from "../names/scopes.js";

import { type DeclarationId } from "../names/declaration.js";
import { type TypeId } from "../types/type-rows.js";
import { type NodeId, type Node } from "../syntax/node.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import { move, Error, type borrow, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, replaceRow, rowAt, rowCount } from "../platform/list.js";
import { PairIndex } from "../base/pair-index.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import type { BodyBuilder } from "./contexts.js";
import { Capture, CapturePlan } from "./environment.js";
import type { LocalFlow } from "./locals.js";
import { selectedSignature } from "./call-targets.js";
import type { Action } from "./action-columns.js";
import type { Actions } from "./operations.js";
import { type Place, Places } from "./places.js";

class Demand {
    readonly site: NodeId;
    readonly place: Place;
    readonly writes: boolean;

    constructor(site: NodeId, place: Place, writes: boolean) {
        this.site = site;
        this.place = place;
        this.writes = writes;
    }
}

function invalid(syntax: Syntax, site: NodeId, origin: NodeId, reports: mut<Reports>): boolean {
    reports.report(Finding.plain(issueARROW02, syntax.span(site), syntax.span(origin)));
    return false;
}

function mark(uses: mut<PairIndex>, syntax: Syntax, site: NodeId, transfer: boolean): void {
    uses.insert(legacyUngroup(syntax, site).position, 0, transfer ? 1 : 0);
}

function writeUses(syntax: Syntax, headers: Headers, builder: BodyBuilder, arrow: NodeId, reports: mut<Reports>): PairIndex | null {
    let uses = new PairIndex();
    const types = headers.types();
    const body = legacyArrowBody(syntax, arrow);
    const end = syntax.subtreeEnd(body);
    for (let position = body.position; position < end; position += 1) {
        const site = new Id<Node>(position);
        if (!reports.admitWork(chargeAccess, 1, syntax.span(site))) return null;
        const action = builder.action(site);
        if (action === null) continue;
        if (action.kind.same(actClosure)) {
            position = syntax.subtreeEnd(site) - 1;
            continue;
        }
        if (action.kind.same(actExplicitMove)) {
            mark(uses, syntax, legacyArgument(syntax, site, 0), true);
            continue;
        }
        if (action.kind.same(actMethodCall) && builder.output.ops.methodCall.get(action).target.mutatesReceiver()) mark(uses, syntax, builder.output.ops.methodCall.get(action).target.base, false);
        if (action.kind.same(actValueCall) && builder.output.ops.valueCall.get(action).exclusiveCount() !== 0) {
            if (!reports.admitWork(chargeAccess, builder.output.ops.valueCall.get(action).exclusiveCount(), syntax.span(site))) return null;
            for (let slot: uint32 = 0; slot < builder.output.ops.valueCall.get(action).exclusiveCount(); slot += 1) mark(uses, syntax, builder.output.ops.valueCall.get(action).exclusiveAt(slot), false);
        }
        if (action.kind.same(actBindLocal) && builder.output.ops.local.get(action).access.mutable()) {
            mark(uses, syntax, syntax.child(site, syntax.childCount(site) - 1), false);
        }
        const signature = selectedSignature(builder.output.ops, action);
        if (signature === null || !types.hasMutableInput(signature)) continue;
        const count = types.parameterCount(signature);
        if (!reports.admitWork(chargeAccess, count, syntax.span(site))) return null;
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            if (types.parameterAccess(signature, slot).mutable()) mark(uses, syntax, legacyArgument(syntax, site, slot), false);
        }
    }
    return move(uses);
}

export function captureStorage(ops: Actions, action: Action): TypeId {
    if (action.kind.same(actLocalRead) || action.kind.same(actLocalCopy) || action.kind.same(actLocalPlace)
        || action.kind.same(actParameterRead) || action.kind.same(actParameterCopy) || action.kind.same(actParameterPlace)
        || action.kind.same(actIndexRead) || action.kind.same(actIndexCopy) || action.kind.same(actIndexPlace)
        || action.kind.same(actPayloadRead) || action.kind.same(actPayloadCopy) || action.kind.same(actPayloadPlace)
        || action.kind.same(actFieldRead) || action.kind.same(actFieldCopy) || action.kind.same(actFieldPlace)) {
        return ops.storageOf(action);
    }
    if (action.kind.same(actReceiver) || action.kind.same(actReceiverCopy)) return action.type;
    throw new Error("Missing captured root");
}

export function capturePlace(syntax: Syntax, builder: BodyBuilder, places: mut<Places>, root: NodeId, site: NodeId, reports: mut<Reports>): Place | null {
    let cursor = site;
    let steps = new IdList<Node>();
    while (true) {
        if (!reports.admitWork(chargeAccess, 1, syntax.span(cursor))) return null;
        const action = builder.action(cursor);
        if (action === null) throw new Error("Missing selected capture");
        if (!action.kind.same(actFieldRead) && !action.kind.same(actFieldCopy) && !action.kind.same(actFieldPlace)
            && !action.kind.same(actPayloadRead) && !action.kind.same(actPayloadCopy) && !action.kind.same(actPayloadPlace)
            && !action.kind.same(actIndexRead) && !action.kind.same(actIndexCopy) && !action.kind.same(actIndexPlace)) {
            let place = places.root(root, captureStorage(builder.output.ops, action));
            while (steps.count() !== 0) {
                const step = builder.action(steps.pop());
                if (step === null) throw new Error("Missing capture projection");
                if (step.kind.same(actFieldRead) || step.kind.same(actFieldCopy) || step.kind.same(actFieldPlace)) {
                    place = places.project(place, builder.output.ops.field.get(step).field, builder.output.ops.field.get(step).storage);
                } else if (step.kind.same(actIndexRead) || step.kind.same(actIndexCopy) || step.kind.same(actIndexPlace)) {
                    place = places.element(place, builder.output.ops.index.get(step).index, builder.output.ops.index.get(step).storage);
                } else if (step.kind.same(actPayloadRead) || step.kind.same(actPayloadPlace) || step.kind.same(actPayloadCopy)) {
                    const guard = builder.output.ops.payload.get(step).guard;
                    if (guard !== null && guard.position !== root.position) throw new Error("Crossed guard");
                    place = places.payload(place, builder.output.ops.payload.get(step).storage);
                } else throw new Error("Crossed capture projection");
            }
            return place;
        }
        steps.append(cursor);
        cursor = legacyUngroup(syntax, syntax.child(cursor, 0));
    }
}

function demand(syntax: Syntax, bindings: Bindings, builder: BodyBuilder, arrow: NodeId, slot: uint32,
    uses: PairIndex, places: mut<Places>, moving: boolean, reports: mut<Reports>): Demand | null {
    const use = bindings.capture(arrow, slot);
    const root = use.root;
    let site = use.occurrence;
    let writes = false;
    let transfer = false;
    if (use.through !== null) {
        const action = builder.action(use.through);
        if (action === null || !action.kind.same(actClosure)) throw new Error("Missing nested closure");
        const captures: borrow<CapturePlan | null> = builder.output.ops.closure.get(action).captures;
        if (captures === null) throw new Error("Missing nested captures");
        const position = captures.position(site);
        if (position === null) throw new Error("Missing nested occurrence");
        const parent = captures.at(position);
        if (parent.root.position !== root.position) throw new Error("Crossed nested root");
        site = parent.site;
        transfer = builder.output.ops.closure.get(action).moving;
        writes = transfer || parent.writes;
    } else {
        let cursor = site;
        let fixed = true;
        while (cursor.position > arrow.position) {
            if (!reports.admitWork(chargeAccess, 1, syntax.span(cursor))) return null;
            const action = builder.action(cursor);
            if (action === null) throw new Error("Unchecked capture");
            if (action.kind.same(actLocalPlace) || action.kind.same(actParameterPlace)
                || action.kind.same(actFieldPlace) || action.kind.same(actIndexPlace) || action.kind.same(actPayloadPlace)) writes = true;
            const grant = uses.lookup(cursor.position, 0);
            if (grant !== null) {
                writes = true;
                transfer = grant === 1;
            }
            const parent = new Id<Node>(cursor.position - 1);
            const kind = legacyKind(syntax, parent);
            if (!kind.same(formGroupedExpression) && !kind.same(formMember) && !kind.same(formIndex)) break;
            if (syntax.child(parent, 0).position !== cursor.position) break;
            cursor = parent;
            if (kind.same(formGroupedExpression)) continue;
            const projection = builder.action(parent);
            if (projection !== null && (projection.kind.same(actIndexRead) || projection.kind.same(actIndexPlace)
                    || projection.kind.same(actIndexCopy))) {
                if (builder.output.ops.index.get(projection).index === null) fixed = false;
            } else if (projection === null || (!projection.kind.same(actFieldRead) && !projection.kind.same(actFieldPlace)
                           && !projection.kind.same(actFieldCopy) && !projection.kind.same(actPayloadRead)
                           && !projection.kind.same(actPayloadCopy)
                           && !projection.kind.same(actPayloadPlace))) break;
            if (fixed) site = cursor;
        }
    }
    if (transfer && !moving) {
        invalid(syntax, site, root, reports);
        return null;
    }
    const place = capturePlace(syntax, builder, places, root, site, reports);
    return place === null ? null : new Demand(site, place, writes);
}

export function summarizeCaptures(syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>,
    owner: DeclarationId, arrow: NodeId, reports: mut<Reports>): boolean {
    const closure = builder.action(arrow);
    if (closure === null || !closure.kind.same(actClosure) || builder.preparation.trial()) throw new Error("Expected committed closure");
    const count = bindings.captureCount(arrow);
    if (!reports.admitWork(chargeAccess, count, syntax.span(arrow))) return false;
    const uses = count === 0 ? new PairIndex() : writeUses(syntax, headers, builder, arrow, reports);
    if (uses === null) return false;
    let demands = createList<Demand>();
    let selected = new PairIndex();
    let places = new Places();
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        const item = demand(syntax, bindings, builder, arrow, slot, uses, places, builder.output.ops.closure.get(closure).moving, reports);
        if (item === null) return false;
        if (legacyKind(syntax, item.place.root).same(formConstructor)) return invalid(syntax, item.site, bindings.nameNode(owner), reports);
        if (legacyKind(syntax, item.place.root).same(formUsing) && (item.place.depth === 0 || builder.output.ops.closure.get(closure).moving)) {
            return invalid(syntax, item.site, item.place.root, reports);
        }
        selected.insert(item.place.id.index(), 0, slot);
        appendRow(demands, move(item));
    }
    let slots = new PairIndex();
    let entries = createList<Capture>();
    let occurrences = new PairIndex();
    let writes = false;
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        const item = rowAt(demands, slot);
        if (!reports.admitWork(chargeAccess, item.place.depth + 1, syntax.span(item.site))) return false;
        let chosen = slot;
        for (let cursor = places.parent(item.place); cursor !== null; cursor = places.parent(cursor)) {
            const prefix = selected.lookup(cursor.id.index(), 0);
            if (prefix !== null) chosen = prefix;
        }
        const whole = rowAt(demands, chosen);
        const next = rowCount(entries);
        const prior = slots.insert(whole.place.id.index(), 0, next);
        if (prior === null) {
            appendRow(entries, new Capture(whole.place.root, whole.site, whole.place.depth, item.writes));
        } else if (item.writes) {
            const first = rowAt(entries, prior);
            if (!first.writes) {
                const writing = new Capture(first.root, first.site, first.depth, true);
                replaceRow(entries, prior, writing);
            }
        }
        if (item.writes) writes = true;
        occurrences.insert(bindings.capture(arrow, slot).occurrence.position, 0, prior ?? next);
    }
    builder.recordCaptures(arrow, new CapturePlan(move(entries), move(occurrences), writes));
    return true;
}

function movable(syntax: Syntax, bindings: Bindings, headers: Headers, builder: BodyBuilder,
    owner: DeclarationId, capture: Capture, place: Place): boolean {
    const root = capture.root;
    const kind = legacyKind(syntax, root);
    if (kind.same(formMethod)) {
        if (!headers.receiverAccess(syntax, owner).owned() || bindings.hasFinishDecorator(owner)) return false;
    } else if (kind.same(formParameter)) {
        const slot = bindings.signaturePosition(owner, legacyNameId(syntax, syntax.child(root, 0)));
        if (slot === null || !headers.types().parameterAccess(headers.callableType(syntax, owner), slot).owned()) return false;
    } else {
        const binding = builder.action(root);
        if (binding !== null && binding.kind.same(actArrowParameter)) {
            if (!builder.output.ops.arrow.get(binding).access.owned()) return false;
        } else if ((binding === null || (!binding.kind.same(actBindLocal) && !binding.kind.same(actCatchParameter)
                        && !binding.kind.same(actDeclareLocal))) || !builder.output.ops.local.get(binding).access.value()) return false;
    }
    if (place.depth === 0) return true;
    if (kind.same(formConst) || place.indexed) return false;
    let site = capture.site;
    while (true) {
        const part = builder.action(site);
        if (part !== null && (part.kind.same(actPayloadRead) || part.kind.same(actPayloadPlace) || part.kind.same(actPayloadCopy))) return false;
        if (part === null || (!part.kind.same(actFieldRead) && !part.kind.same(actFieldPlace) && !part.kind.same(actFieldCopy))) break;
        if (legacyReadonlyField(syntax, bindings.definition(builder.output.ops.field.get(part).field))
            || !headers.loanAccess(bindings, legacyFieldType(syntax, bindings.definition(builder.output.ops.field.get(part).field))).value()) return false;
        site = legacyUngroup(syntax, syntax.child(site, 0));
    }
    return true;
}

export function applyCaptures(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
    owner: DeclarationId, arrow: NodeId, locals: mut<LocalFlow>, reports: mut<Reports>): boolean {
    const closure = builder.action(arrow);
    if (closure === null || !closure.kind.same(actClosure) || builder.preparation.trial()) {
        throw new Error("Missing committed capture plan");
    }
    const count = builder.capturePlan(arrow).count();
    const moving = builder.output.ops.closure.get(closure).moving;
    const site = syntax.span(arrow);
    if (!reports.admitWork(chargeAccess, count, site)) return false;
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        const capture = builder.captureAt(arrow, slot);
        const place = capturePlace(syntax, builder, locals.writes.places(), capture.root, capture.site, reports);
        if (place === null) return false;
        const origin = syntax.span(capture.root);
        const inherited = locals.writes.captured(capture.root);
        if (!locals.writes.readableLocal(capture.root, inherited || !legacyKind(syntax, capture.root).same(formUninitializedLet))) {
            reports.report(Finding.plain(issueLOCAL01, site, origin));
            return false;
        }
        if (locals.writes.live() && !locals.writes.available(place, false, site, reports)) return false;
        if (moving) {
            const profile = builder.releases.profile(syntax, bindings, headers, builder.substitutions, place.storage, arrow, reports);
            if (profile === null) return false;
            if (profile.needsFinish() || !movable(syntax, bindings, headers, builder, owner, capture, place)) {
                return invalid(syntax, capture.site, capture.root, reports);
            }
            if (place.depth === 0) {
                if (!locals.writes.consumeRoot(capture.root, place.storage, site, reports)) return false;
            } else if (!locals.writes.extract(place, site, syntax.span(capture.site), reports, false)) return false;
        } else if (capture.writes && !locals.writes.invalidate(place, true, site, reports, null)) return false;
    }
    return true;
}
