import type { Bindings } from "../binding/scopes.js";
import { type DeclarationId, NodeId, type TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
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
    writes: boolean;

    constructor(site: NodeId, place: Place, writes: boolean) {
        this.site = site;
        this.place = place;
        this.writes = writes;
    }
}

function invalid(syntax: Syntax, site: NodeId, origin: NodeId, reports: mut<Reports>): false {
    reports.report(Finding.access("ARROW02", syntax.span(site), syntax.span(origin)));
    return false;
}

function mark(uses: mut<PairIndex>, syntax: Syntax, site: NodeId, transfer: boolean): void {
    uses.insert(syntax.ungroup(site).index(), 0, transfer ? 1 : 0);
}

function writeUses(syntax: Syntax, headers: Headers, builder: BodyBuilder, arrow: NodeId, reports: mut<Reports>): PairIndex | null {
    const uses = new PairIndex();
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
        if (action.kind === "MethodCall" && action.target.access === "Mut") mark(uses, syntax, action.target.base, false);
        if (action.kind === "ValueCall" && action.invocation === "Mut") mark(uses, syntax, syntax.child(site, 0), false);
        if (action.kind === "BindLocal" && action.access === "Mut") {
            mark(uses, syntax, syntax.child(site, syntax.childCount(site) - 1), false);
        }
        const signature = selectedSignature(action);
        if (signature === null || !types.hasMutableInput(signature)) continue;
        const count = types.parameterCount(signature);
        if (!reports.admitWork("access", count, syntax.span(site))) return null;
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            if (types.parameterAccess(signature, slot) === "MutArgument") mark(uses, syntax, syntax.argument(site, slot), false);
        }
    }
    return uses;
}

export function captureStorage(action: Action): TypeId {
    switch (action.kind) {
        case "LocalRead": case "LocalCopy": case "LocalPlace":
        case "ParameterRead": case "ParameterCopy": case "ParameterPlace":
        case "IndexRead": case "IndexCopy": case "IndexPlace":
        case "PayloadRead": case "PayloadCopy": case "PayloadPlace":
        case "FieldRead": case "FieldCopy": case "FieldPlace":
            return action.storage;
        case "Receiver": case "ReceiverCopy": return action.type;
        default: throw new Error("Missing captured root");
    }
}

export function capturePlace(syntax: Syntax, builder: BodyBuilder, places: mut<Places>, root: NodeId, site: NodeId, reports: mut<Reports>): Place | null {
    let cursor = site;
    const steps = new List<Action>();
    while (true) {
        if (!reports.admitWork("access", 1, syntax.span(cursor))) return null;
        const action = builder.action(cursor);
        if (action === null) throw new Error("Missing selected capture");
        if (action.kind !== "FieldRead" && action.kind !== "FieldCopy" && action.kind !== "FieldPlace"
            && action.kind !== "PayloadRead" && action.kind !== "PayloadCopy" && action.kind !== "PayloadPlace"
            && action.kind !== "IndexRead" && action.kind !== "IndexCopy" && action.kind !== "IndexPlace") {
            let place = places.root(root, captureStorage(action));
            while (steps.count() !== 0) {
                const step = steps.pop();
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
        steps.append(action);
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
        if (action?.kind !== "Closure" || action.captures === null) throw new Error("Missing nested captures");
        const position = action.captures.position(site);
        if (position === null) throw new Error("Missing nested occurrence");
        const parent = action.captures.at(position);
        if (parent.root.index() !== root.index()) throw new Error("Crossed nested root");
        site = parent.site;
        writes = parent.grant !== "Read";
        transfer = parent.grant === "Owned";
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
            if (kind !== "GroupedExpression" && kind !== "Member" && kind !== "Index") break;
            if (syntax.child(parent, 0).index() !== cursor.index()) break;
            cursor = parent;
            if (kind === "GroupedExpression") continue;
            const projection = builder.action(parent);
            if (projection?.kind === "IndexRead" || projection?.kind === "IndexPlace" || projection?.kind === "IndexCopy") {
                if (typeof projection.index !== "number") fixed = false;
            } else if (projection?.kind !== "FieldRead" && projection?.kind !== "FieldPlace" && projection?.kind !== "FieldCopy"
                && projection?.kind !== "PayloadRead" && projection?.kind !== "PayloadCopy" && projection?.kind !== "PayloadPlace") break;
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
    if (closure?.kind !== "Closure" || builder.preparation.trial()) throw new Error("Expected committed closure");
    const count = bindings.captureCount(arrow);
    if (!reports.admitWork("access", count, syntax.span(arrow))) return false;
    const uses = count === 0 ? new PairIndex() : writeUses(syntax, headers, builder, arrow, reports);
    if (uses === null) return false;
    const demands = new List<Demand>();
    const selected = new PairIndex();
    const places = new Places();
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        const item = demand(syntax, bindings, builder, arrow, slot, uses, places, closure.moving, reports);
        if (item === null) return false;
        if (syntax.kind(item.place.root) === "Constructor") return invalid(syntax, item.site, bindings.nameNode(owner), reports);
        if (syntax.kind(item.place.root) === "Using" && (item.place.depth === 0 || closure.moving)) {
            return invalid(syntax, item.site, item.place.root, reports);
        }
        selected.insert(item.place.ordinal, 0, slot);
        demands.append(item);
    }
    const slots = new PairIndex();
    const ordered = new List<Demand>();
    const occurrences = new PairIndex();
    let writes = false;
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        const item = demands.at(slot);
        if (!reports.admitWork("access", item.place.depth + 1, syntax.span(item.site))) return false;
        let whole = item;
        for (let cursor = item.place.parent; cursor !== null; cursor = cursor.parent) {
            const prefix = selected.lookup(cursor.ordinal, 0);
            if (prefix !== null) whole = demands.at(prefix);
        }
        const next = ordered.count();
        const prior = slots.insert(whole.place.ordinal, 0, next);
        if (prior === null) ordered.append(whole);
        if (item.writes) {
            ordered.at(prior ?? next).writes = true;
            writes = true;
        }
        occurrences.insert(bindings.capture(arrow, slot).occurrence.index(), 0, prior ?? next);
    }
    const entries = new List<Capture>();
    for (let slot: uint32 = 0; slot < ordered.count(); slot += 1) {
        const item = ordered.at(slot);
        entries.append(new Capture(item.place.root, item.site, item.place.depth, closure.moving, item.writes));
    }
    builder.recordCaptures(arrow, new CapturePlan(entries, occurrences, writes));
    return true;
}

function movable(syntax: Syntax, bindings: Bindings, headers: Headers, builder: BodyBuilder,
    owner: DeclarationId, capture: Capture, place: Place): boolean {
    const root = capture.root;
    const kind = syntax.kind(root);
    if (kind === "Method") {
        if (headers.receiverAccess(owner) !== "Owned" || bindings.decorator(owner)?.kind === "FinishDecorator") return false;
    } else if (kind === "Parameter") {
        const slot = bindings.signaturePosition(owner, syntax.nameId(syntax.child(root, 0)));
        if (slot === null || headers.types().parameterAccess(headers.callableType(owner), slot) !== "OwnedArgument") return false;
    } else {
        const binding = builder.action(root);
        if (binding?.kind === "ArrowParameter") {
            if (binding.access !== "OwnedArgument") return false;
        } else if ((binding?.kind !== "BindLocal" && binding?.kind !== "CatchParameter" && binding?.kind !== "DeclareLocal") || binding.access !== "Value") return false;
    }
    if (place.depth === 0) return true;
    if (kind === "Const" || place.indexed) return false;
    let site = capture.site;
    while (true) {
        const part = builder.action(site);
        if (part?.kind === "PayloadRead" || part?.kind === "PayloadPlace" || part?.kind === "PayloadCopy") return false;
        if (part?.kind !== "FieldRead" && part?.kind !== "FieldPlace" && part?.kind !== "FieldCopy") break;
        if (syntax.readonlyField(bindings.definition(part.field))
            || headers.loanAccess(bindings, syntax.fieldType(bindings.definition(part.field))) !== "Value") return false;
        site = syntax.ungroup(syntax.child(site, 0));
    }
    return true;
}

export function capturesRestored(syntax: Syntax, bindings: Bindings, locals: LocalFlow, site: NodeId, reports: mut<Reports>): boolean {
    const arrow = locals.arrow?.site;
    const writes = locals.writes;
    if (arrow === undefined) return true;
    const span = syntax.span(site);
    const cause = writes.holes.first();
    if (cause !== null) {
        reports.report(Finding.access("MOVE02", span, cause));
        return false;
    }
    if (!writes.hasTransfers()) return true;
    const count = bindings.captureCount(arrow);
    if (!reports.admitWork("flow", count, span)) return false;
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        const root = bindings.capture(arrow, slot).root;
        if (!writes.readableLocal(root, true)) return invalid(syntax, site, root, reports);
    }
    return true;
}

export function applyCaptures(syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>,
    owner: DeclarationId, arrow: NodeId, locals: mut<LocalFlow>, reports: mut<Reports>): boolean {
    const closure = builder.action(arrow);
    if (closure?.kind !== "Closure" || closure.captures === null || builder.preparation.trial()) {
        throw new Error("Missing committed capture plan");
    }
    const writes = locals.writes;
    const captures = closure.captures;
    const site = syntax.span(arrow);
    if (!reports.admitWork("access", captures.count(), site)) return false;
    for (let slot: uint32 = 0; slot < captures.count(); slot += 1) {
        const capture = captures.at(slot);
        const place = capturePlace(syntax, builder, writes.places(), capture.root, capture.site, reports);
        if (place === null) return false;
        const origin = syntax.span(capture.root);
        const inherited = writes.captured(capture.root);
        if (!writes.readableLocal(capture.root, inherited || syntax.kind(capture.root) !== "UninitializedLet")) {
            reports.report(Finding.local("LOCAL01", site, origin));
            return false;
        }
        if (writes.live() && !writes.holes.available(place, false, site, reports)) return false;
        if (capture.grant === "Owned") {
            const duty = builder.releases.duty(syntax, bindings, headers, builder, place.storage, arrow, reports);
            if (duty === null) return false;
            if (duty === "MustFinish" || !movable(syntax, bindings, headers, builder, owner, capture, place)) {
                return invalid(syntax, capture.site, capture.root, reports);
            }
            if (place.depth === 0) {
                if (!writes.consumeRoot(capture.root, place.storage, site, reports)) return false;
            } else if (!writes.extract(place, site, syntax.span(capture.site), reports, false)) return false;
        } else if (capture.grant === "Mut" && !writes.invalidate(place, true, site, reports)) return false;
    }
    return true;
}
