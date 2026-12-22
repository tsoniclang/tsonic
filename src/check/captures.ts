import { formConst, formConstructor, formGroupedExpression, formIndex, formMember, formMethod, formParameter,
    formUninitializedLet, formUsing } from "../syntax/forms.js";
import type { Bindings } from "../binding/scopes.js";
import { NodeList } from "../model/id-lists.js";
import { type DeclarationId, NodeId, type TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import { Error, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, replaceRow, rowAt, rowCount } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import type { BodyBuilder } from "./contexts.js";
import { Capture, CapturePlan } from "./environment.js";
import type { LocalFlow } from "./locals.js";
import { type Action, selectedSignature } from "./operations.js";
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
    reports.report(Finding.access("ARROW02", syntax.span(site), syntax.span(origin)));
    return false;
}

function mark(uses: mut<PairIndex>, syntax: Syntax, site: NodeId, transfer: boolean): void {
    uses.insert(syntax.ungroup(site).index(), 0, transfer ? 1 : 0);
}

function writeUses(syntax: Syntax, headers: Headers, builder: BodyBuilder, arrow: NodeId, reports: mut<Reports>): PairIndex | null {
    let uses = new PairIndex();
    const types = headers.types();
    const body = syntax.arrowBody(arrow);
    const end = syntax.subtreeEnd(body);
    for (let position = body.index(); position < end; position += 1) {
        const site = new NodeId(position);
        if (!reports.admitWork("access", 1, syntax.span(site))) return null;
        const action = builder.action(site);
        if (action === null) continue;
        if (action.kind === "Closure") {
            position = syntax.subtreeEnd(site) - 1;
            continue;
        }
        if (action.kind === "ExplicitMove") {
            mark(uses, syntax, syntax.argument(site, 0), true);
            continue;
        }
        if (action.kind === "MethodCall" && action.target.mutatesReceiver()) mark(uses, syntax, action.target.base, false);
        if (action.kind === "ValueCall" && action.exclusiveCount() !== 0) {
            if (!reports.admitWork("access", action.exclusiveCount(), syntax.span(site))) return null;
            for (let slot: uint32 = 0; slot < action.exclusiveCount(); slot += 1) mark(uses, syntax, action.exclusiveAt(slot), false);
        }
        if (action.kind === "BindLocal" && action.access.mutable()) {
            mark(uses, syntax, syntax.child(site, syntax.childCount(site) - 1), false);
        }
        const signature = selectedSignature(action);
        if (signature === null || !types.hasMutableInput(signature)) continue;
        const count = types.parameterCount(signature);
        if (!reports.admitWork("access", count, syntax.span(site))) return null;
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            if (types.parameterAccess(signature, slot).mutable()) mark(uses, syntax, syntax.argument(site, slot), false);
        }
    }
    return uses;
}

export function captureStorage(action: Action): TypeId {
    if (action.kind === "LocalRead" || action.kind === "LocalCopy" || action.kind === "LocalPlace"
        || action.kind === "ParameterRead" || action.kind === "ParameterCopy" || action.kind === "ParameterPlace"
        || action.kind === "IndexRead" || action.kind === "IndexCopy" || action.kind === "IndexPlace"
        || action.kind === "PayloadRead" || action.kind === "PayloadCopy" || action.kind === "PayloadPlace"
        || action.kind === "FieldRead" || action.kind === "FieldCopy" || action.kind === "FieldPlace") {
        return action.storage;
    }
    if (action.kind === "Receiver" || action.kind === "ReceiverCopy") return action.type;
    throw new Error("Missing captured root");
}

export function capturePlace(syntax: Syntax, builder: BodyBuilder, places: mut<Places>, root: NodeId, site: NodeId, reports: mut<Reports>): Place | null {
    let cursor = site;
    let steps = new NodeList();
    while (true) {
        if (!reports.admitWork("access", 1, syntax.span(cursor))) return null;
        const action = builder.action(cursor);
        if (action === null) throw new Error("Missing selected capture");
        if (action.kind !== "FieldRead" && action.kind !== "FieldCopy" && action.kind !== "FieldPlace"
            && action.kind !== "PayloadRead" && action.kind !== "PayloadCopy" && action.kind !== "PayloadPlace"
            && action.kind !== "IndexRead" && action.kind !== "IndexCopy" && action.kind !== "IndexPlace") {
            let place = places.root(root, captureStorage(action));
            while (steps.count() !== 0) {
                const step = builder.action(steps.pop());
                if (step === null) throw new Error("Missing capture projection");
                if (step.kind === "FieldRead" || step.kind === "FieldCopy" || step.kind === "FieldPlace") {
                    place = places.project(place, step.field, step.storage);
                } else if (step.kind === "IndexRead" || step.kind === "IndexCopy" || step.kind === "IndexPlace") {
                    place = places.element(place, step.index, step.storage);
                } else if (step.kind === "PayloadRead" || step.kind === "PayloadPlace" || step.kind === "PayloadCopy") {
                    if (step.guard !== null && step.guard.index() !== root.index()) throw new Error("Crossed guard");
                    place = places.payload(place, step.storage);
                } else throw new Error("Crossed capture projection");
            }
            return place;
        }
        steps.append(cursor);
        cursor = syntax.ungroup(syntax.child(cursor, 0));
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
        if (action === null || action.kind !== "Closure" || action.captures === null) throw new Error("Missing nested captures");
        const position = action.captures.position(site);
        if (position === null) throw new Error("Missing nested occurrence");
        const parent = action.captures.at(position);
        if (parent.root.index() !== root.index()) throw new Error("Crossed nested root");
        site = parent.site;
        transfer = action.moving;
        writes = transfer || parent.writes;
    } else {
        let cursor = site;
        let fixed = true;
        while (cursor.index() > arrow.index()) {
            if (!reports.admitWork("access", 1, syntax.span(cursor))) return null;
            const action = builder.action(cursor);
            if (action === null) throw new Error("Unchecked capture");
            if (action.kind === "LocalPlace" || action.kind === "ParameterPlace"
                || action.kind === "FieldPlace" || action.kind === "IndexPlace" || action.kind === "PayloadPlace") writes = true;
            const grant = uses.lookup(cursor.index(), 0);
            if (grant !== null) {
                writes = true;
                transfer = grant === 1;
            }
            const parent = new NodeId(cursor.index() - 1);
            const kind = syntax.kind(parent);
            if (!kind.same(formGroupedExpression) && !kind.same(formMember) && !kind.same(formIndex)) break;
            if (syntax.child(parent, 0).index() !== cursor.index()) break;
            cursor = parent;
            if (kind.same(formGroupedExpression)) continue;
            const projection = builder.action(parent);
            if (projection !== null && (projection.kind === "IndexRead" || projection.kind === "IndexPlace"
                    || projection.kind === "IndexCopy")) {
                if (projection.index === null) fixed = false;
            } else if (projection === null || (projection.kind !== "FieldRead" && projection.kind !== "FieldPlace"
                           && projection.kind !== "FieldCopy" && projection.kind !== "PayloadRead"
                           && projection.kind !== "PayloadCopy"
                           && projection.kind !== "PayloadPlace")) break;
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
    if (closure === null || closure.kind !== "Closure" || builder.preparation.trial()) throw new Error("Expected committed closure");
    const count = bindings.captureCount(arrow);
    if (!reports.admitWork("access", count, syntax.span(arrow))) return false;
    const uses = count === 0 ? new PairIndex() : writeUses(syntax, headers, builder, arrow, reports);
    if (uses === null) return false;
    let demands = createList<Demand>();
    let selected = new PairIndex();
    let places = new Places();
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        const item = demand(syntax, bindings, builder, arrow, slot, uses, places, closure.moving, reports);
        if (item === null) return false;
        if (syntax.kind(item.place.root).same(formConstructor)) return invalid(syntax, item.site, bindings.nameNode(owner), reports);
        if (syntax.kind(item.place.root).same(formUsing) && (item.place.depth === 0 || closure.moving)) {
            return invalid(syntax, item.site, item.place.root, reports);
        }
        selected.insert(item.place.id.index(), 0, slot);
        appendRow(demands, item);
    }
    let slots = new PairIndex();
    let entries = createList<Capture>();
    let occurrences = new PairIndex();
    let writes = false;
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        const item = rowAt(demands, slot);
        if (!reports.admitWork("access", item.place.depth + 1, syntax.span(item.site))) return false;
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
        occurrences.insert(bindings.capture(arrow, slot).occurrence.index(), 0, prior ?? next);
    }
    builder.recordCaptures(arrow, new CapturePlan(entries, occurrences, writes));
    return true;
}

function movable(syntax: Syntax, bindings: Bindings, headers: Headers, builder: BodyBuilder,
    owner: DeclarationId, capture: Capture, place: Place): boolean {
    const root = capture.root;
    const kind = syntax.kind(root);
    if (kind.same(formMethod)) {
        if (!headers.receiverAccess(syntax, owner).owned() || bindings.hasDecorator(owner, "FinishDecorator")) return false;
    } else if (kind.same(formParameter)) {
        const slot = bindings.signaturePosition(owner, syntax.nameId(syntax.child(root, 0)));
        if (slot === null || !headers.types().parameterAccess(headers.callableType(syntax, owner), slot).owned()) return false;
    } else {
        const binding = builder.action(root);
        if (binding !== null && binding.kind === "ArrowParameter") {
            if (!binding.access.owned()) return false;
        } else if ((binding === null || (binding.kind !== "BindLocal" && binding.kind !== "CatchParameter"
                        && binding.kind !== "DeclareLocal")) || !binding.access.value()) return false;
    }
    if (place.depth === 0) return true;
    if (kind.same(formConst) || place.indexed) return false;
    let site = capture.site;
    while (true) {
        const part = builder.action(site);
        if (part !== null && (part.kind === "PayloadRead" || part.kind === "PayloadPlace" || part.kind === "PayloadCopy")) return false;
        if (part === null || (part.kind !== "FieldRead" && part.kind !== "FieldPlace" && part.kind !== "FieldCopy")) break;
        if (syntax.readonlyField(bindings.definition(part.field))
            || !headers.loanAccess(bindings, syntax.fieldType(bindings.definition(part.field))).value()) return false;
        site = syntax.ungroup(syntax.child(site, 0));
    }
    return true;
}

export function applyCaptures(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
    owner: DeclarationId, arrow: NodeId, locals: mut<LocalFlow>, reports: mut<Reports>): boolean {
    const closure = builder.action(arrow);
    if (closure === null || closure.kind !== "Closure" || closure.captures === null || builder.preparation.trial()) {
        throw new Error("Missing committed capture plan");
    }
    const count = closure.captures.count();
    const moving = closure.moving;
    const site = syntax.span(arrow);
    if (!reports.admitWork("access", count, site)) return false;
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        const capture = builder.captureAt(arrow, slot);
        const place = capturePlace(syntax, builder, locals.writes.places(), capture.root, capture.site, reports);
        if (place === null) return false;
        const origin = syntax.span(capture.root);
        const inherited = locals.writes.captured(capture.root);
        if (!locals.writes.readableLocal(capture.root, inherited || !syntax.kind(capture.root).same(formUninitializedLet))) {
            reports.report(Finding.local("LOCAL01", site, origin));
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
