import { legacyKind, legacyLocalType, formConst, formUninitializedLet, formUsing } from "../syntax/legacy.js";
import { issueACCESS01, issueBODY02, issueBODY04, issueLOAN01, issueLOCAL01, issueLOCAL02, issueLOCAL03, issueLOCK01 } from "../diagnostics/codes.js";
import { kindVoid } from "../model/type-kinds.js";
import { typeName } from "../model/type-names.js";
import { implicitCopy } from "../model/core.js";
import { actArrowParameter, actBindLocal, actCatchParameter, actConditionalLocalWrite, actDeclareLocal,
    actInitializeLocal, actLocalCopy, actLocalName, actLocalPlace, actLocalRead, actReplaceLocal } from "./action-kinds.js";
import { type ResultMode, valueMode } from "../types/origins.js";
import type { ExpressionPosition } from "./position.js";
import type { Resources } from "./release.js";
import { OperandExits } from "./operand-exits.js";
import { Handlers } from "./handlers.js";
import type { Bindings } from "../binding/scopes.js";
import { ScalarFacts } from "../evaluate/constants.js";
import { type DeclarationId } from "../names/declaration.js";
import { type TypeId } from "../base/ids.js";
import { type NodeId } from "../syntax/node.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import { Error, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import type { Types } from "../types/formation.js";
import { supportsCopy } from "../types/relations.js";
import { Initialization } from "./initialization.js";
import type { BodyBuilder } from "./contexts.js";
import type { Action } from "./action-columns.js";
import { selectedSignature } from "./call-targets.js";

export function declareLocal(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>, node: NodeId,
    reports: mut<Reports>): Action | null {
    const name = syntax.child(node, 0);
    const annotation = legacyLocalType(syntax, node);
    const declared = annotation === null ? null : headers.typeAt(annotation);
    if (annotation !== null && declared === null) return null;
    const empty = legacyKind(syntax, node).same(formUninitializedLet);
    const source = empty ? null : syntax.child(node, syntax.childCount(node) - 1);
    const value = source === null ? null : builder.actionType(source);
    if (source !== null && value === null) return null;
    const type = declared ?? value;
    if (type === null) throw new Error("Missing local type");
    if (headers.types().kind(type).same(kindVoid)) {
        if (source !== null && annotation === null) reports.report(Finding.plain(issueLOCAL03,
            syntax.span(source), syntax.span(name)));
        return null;
    }
    const annotated = annotation === null ? null : headers.loanAccess(bindings, annotation);
    if (value !== null && source !== null && !builder.fit(syntax, headers, source, type, value, annotated ?? valueMode, reports)) {
        if (!reports.stopped()) reports.report(Finding.difference(issueBODY02, syntax.span(source),
            syntax.span(annotation ?? name), typeName(headers.types().kind(type)), typeName(headers.types().kind(value))));
        return null;
    }
    const base = source === null ? null : builder.action(builder.delivered(syntax, source));
    const signature = base === null ? null : selectedSignature(builder.output.ops, base);
    const access = annotated ?? (signature === null ? valueMode : headers.types().resultBinding(signature).access);
    if (empty && !access.value()) {
        reports.report(Finding.plain(issueLOAN01, syntax.span(node), null));
        return null;
    }
    const localName = builder.output.ops.addLocalAction(actLocalName, type, node, type, access);
    builder.decide(name, localName);
    return builder.output.ops.addLocalAction(empty ? actDeclareLocal : actBindLocal, type, node, type, access);
}

export class ArrowBody implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly result: TypeId;

    constructor(site: NodeId, result: TypeId) {
        this.site = site;
        this.result = result;
    }
}

export class LocalFlow {
    handlers: Handlers;
    exits: OperandExits | null;
    resources: Resources | null;
    readonly arrow: ArrowBody | null;
    writes: Initialization;
    private facts: ScalarFacts | null;

    constructor(syntax: Syntax, owner: DeclarationId | null, arrow: ArrowBody | null) {
        this.handlers = new Handlers();
        this.exits = null;
        this.resources = null;
        this.facts = null;
        this.writes = new Initialization(owner, syntax, arrow === null ? null : arrow.site);
        this.arrow = arrow;
    }

    recordExit(this: mut<LocalFlow>, node: NodeId, boundary: NodeId, close: boolean): uint32 {
        if (this.exits === null) this.exits = new OperandExits();
        return this.exits.record(node, boundary, close);
    }

    forgetConstants(this: mut<LocalFlow>): void { this.facts = null; }

    beginTest(this: mut<LocalFlow>): void { if (this.facts !== null) this.facts.beginTest(); }
    pendingTruth(): boolean { return this.facts === null ? false : this.facts.pendingTruth(); }

    constants(this: mut<LocalFlow>): mut<ScalarFacts> {
        if (this.facts === null) this.facts = ScalarFacts.forBody(null);
        return this.facts;
    }

    access(this: mut<LocalFlow>, syntax: Syntax, types: Types, builder: mut<BodyBuilder>, node: NodeId, local: NodeId,
        position: ExpressionPosition, owned: boolean, reports: mut<Reports>): Action | null {
        const binding = builder.action(local);
        const origin = syntax.child(local, 0);
        const trial = builder.preparation.trial();
        const captured = this.writes.captured(local);
        if (!trial && legacyKind(syntax, local).same(formUsing) && (captured || position.destination() || !position.receiver())) {
            reports.report(Finding.plain(issueLOCK01, syntax.span(node), syntax.span(origin)));
            return null;
        }
        if (binding === null || (!trial && !position.write()
            && !this.writes.readableLocal(local, captured || binding.kind.same(actCatchParameter) || binding.kind.same(actBindLocal) || binding.kind.same(actArrowParameter)))) {
            reports.report(Finding.plain(issueLOCAL01, syntax.span(node), syntax.span(origin)));
            return null;
        }
        let access: ResultMode;
        if (binding.kind.same(actArrowParameter)) access = builder.output.ops.arrow.get(binding).access.local();
        else if (binding.kind.same(actBindLocal) || binding.kind.same(actDeclareLocal) || binding.kind.same(actCatchParameter)) access = builder.output.ops.local.get(binding).access;
        else throw new Error("Missing local binding");
        if (!trial && position.destination() && access.read()) {
            reports.report(Finding.plain(issueACCESS01, syntax.span(node), syntax.span(origin)));
            return null;
        }
        if (!trial && position.destination() && legacyKind(syntax, local).same(formConst)) {
            reports.report(Finding.plain(issueLOCAL02, syntax.span(node), syntax.span(origin)));
            return null;
        }
        if (!position.receiver() && !position.write()
            && !this.writes.availableRoot(local, binding.type, syntax.span(node), reports)) return null;
        const type = position.write() ? binding.type : this.writes.rootView(local, binding.type);
        if (!trial && owned && !supportsCopy(types, type, implicitCopy, reports, syntax.span(node))) {
            if (!reports.stopped()) reports.report(Finding.difference(issueBODY04, syntax.span(node),
                syntax.span(origin), "ImplicitlyCopyable", typeName(types.kind(type))));
            return null;
        }
        return builder.output.ops.addLocalAction(position.destination() ? actLocalPlace : owned ? actLocalCopy : actLocalRead, type, local, binding.type, access);
    }

    assign(this: mut<LocalFlow>, syntax: Syntax, headers: mut<Headers>, builder: mut<BodyBuilder>, node: NodeId,
        site: NodeId, reports: mut<Reports>): Action | null {
        const place = builder.action(site);
        if (place === null || !place.kind.same(actLocalPlace)) throw new Error("Missing local destination");
        const type = place.type;
        const storage = builder.output.ops.local.get(place).storage;
        const access = builder.output.ops.local.get(place).access;
        const right = syntax.child(node, 1);
        const value = builder.actionType(right);
        if (value === null) return null;
        const local = builder.output.ops.local.get(place).local;
        if (!builder.fit(syntax, headers, right, type, value, valueMode, reports)) {
            if (!reports.stopped()) reports.report(Finding.difference(issueBODY02, syntax.span(right),
                syntax.span(syntax.child(local, 0)), typeName(headers.types().kind(type)), typeName(headers.types().kind(value))));
            return null;
        }
        if (!this.writes.availableRoot(local, storage, syntax.span(node), reports)) return null;
        const binding = builder.action(local);
        const initialized = binding !== null && (binding.kind.same(actCatchParameter) || binding.kind.same(actBindLocal)
            || binding.kind.same(actArrowParameter)) || this.writes.captured(local);
        const state = this.writes.installLocal(local, initialized);
        const action = state.empty() ? actInitializeLocal : state.partial() ? actConditionalLocalWrite : actReplaceLocal;
        if (!this.writes.invalidateBinding(local, storage, syntax.span(node), reports)) return null;
        return builder.output.ops.addLocalAction(action, headers.editTypes().primitive(kindVoid), local, storage, access);
    }
}
