import { is, Error, type mut, type uint32 } from "../platform/core.js";
import { type ConstantValue } from "../names/symbol.js";
import { legacyConstantValue, legacyKind, legacyLocalType, formArrow, formBlock, formIndex, formShiftLeft,
    formShiftRight, formValueName } from "../syntax/legacy.js";
import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { chargeConstant } from "../diagnostics/dimensions.js";
import { issueBODY02, issueLOCAL03 } from "../diagnostics/codes.js";
import { kindVoid } from "../types/domains.js";
import { typeName } from "../types/type-names.js";
import { actArithmetic, actIndexCopy, actIndexRead } from "./action-kinds.js";
import { valueMode } from "../types/origins.js";
import { type NodeList } from "../syntax/node.js";
import { checkIndex } from "./indexing.js";
import type { Bindings } from "../names/scopes.js";
import { ScalarFacts } from "../evaluate/constants.js";
import { type DeclarationId } from "../names/declaration.js";
import { type NodeId, type Node } from "../syntax/node.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import { shift } from "../syntax/operators.js";
import type { Initializer } from "./preparation.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { checkCount } from "./arithmetic.js";
import type { BodyBuilder } from "./contexts.js";

export function settleInitializer(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
    owner: DeclarationId, reports: mut<Reports>): boolean {
    const definition = bindings.definition(owner);
    const annotation = legacyLocalType(syntax, definition);
    const root = legacyConstantValue(syntax, definition);
    const source = builder.actionType(root);
    if (source === null) throw new Error("Missing constant initializer");
    if (annotation === null) {
        if (headers.types().kind(source).same(kindVoid)) {
            reports.report(Finding.plain(issueLOCAL03, syntax.span(root), syntax.span(bindings.nameNode(owner))));
            return false;
        }
        headers.inferConstant(syntax, owner, source);
        return true;
    }
    const destination = headers.declaredType(syntax, owner);
    if (builder.fit(syntax, headers, root, destination, source, valueMode, reports)) return true;
    if (!reports.stopped()) reports.report(Finding.difference(issueBODY02, syntax.span(root),
        syntax.span(annotation), typeName(headers.types().kind(destination)), typeName(headers.types().kind(source))));
    return false;
}

export class ModuleValues {
    private counts: NodeList;
    private facts: ScalarFacts;

    constructor() {
        this.counts = new IdList<Node>();
        this.facts = ScalarFacts.forInitializers();
    }

    prepare(this: mut<ModuleValues>, syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
        frame: mut<Initializer>, reports: mut<Reports>): boolean {
        const owner = frame.declaration;
        const end = bindings.extent(owner);
        while (frame.next < end) {
            const site = new Id<Node>(frame.next);
            if (!reports.admitWork(chargeConstant, 1, syntax.span(site))) return false;
            frame.next += 1;
            const form = legacyKind(syntax, site);
            if (!form.same(formValueName)) {
                if (form.same(formBlock) && frame.firstBlock === null) frame.firstBlock = site;
                if (form.same(formArrow) && site.position >= frame.arrowEnd) frame.arrowEnd = syntax.subtreeEnd(site);
                if (site.position >= frame.arrowEnd && (form.same(formIndex) || form.same(formShiftLeft) || form.same(formShiftRight))) {
                    this.counts.append(site);
                }
                continue;
            }
            const target = bindings.expressionValue(owner, site);
            const constant = is<ConstantValue>(target) ? target.owner : null;
            if (constant === null || headers.resolved(syntax, constant)) continue;
            if (legacyLocalType(syntax, bindings.definition(constant)) !== null) continue;
            builder.preparation.needType(syntax, constant, site, reports, null);
            if (reports.stopped() || builder.preparation.pending()) return !reports.stopped();
        }
        return true;
    }

    unavailable(this: mut<ModuleValues>, root: NodeId): void {
        this.facts.unavailable(root);
    }

    evaluate(this: mut<ModuleValues>, syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
        owner: DeclarationId, reports: mut<Reports>): void {
        const definition = bindings.definition(owner);
        const value = this.facts.require(syntax, builder, headers, definition, reports);
        if (value !== null) {
            const action = builder.output.ops.addModuleConstant(headers.declaredType(syntax, owner), value);
            builder.decide(definition, action);
        }
    }

    request(this: mut<ModuleValues>, syntax: Syntax, headers: mut<Headers>, builder: mut<BodyBuilder>, site: NodeId,
        reports: mut<Reports>): void {
        this.facts.request(syntax, builder, headers, site, reports);
    }

    checkBounds(this: mut<ModuleValues>, syntax: Syntax, headers: mut<Headers>, builder: mut<BodyBuilder>, reports: mut<Reports>): boolean {
        for (let position: uint32 = 0; position < this.counts.count(); position += 1) {
            const site = this.counts.at(position);
            const action = builder.action(site);
            if (action === null) continue;
            if ((action.kind.same(actIndexRead) || action.kind.same(actIndexCopy)) && builder.output.ops.index.get(action).dynamic()) {
                if (!checkIndex(syntax, builder, headers, this.facts, site, null, reports) && reports.stopped()) return false;
                continue;
            }
            if (action.kind.same(actArithmetic) && shift(builder.output.ops.arithmetic.get(action).operator)) {
                const domain = builder.output.ops.arithmetic.get(action).domain;
                if (!checkCount(syntax, builder, headers, this.facts, site, domain, reports) && reports.stopped()) return false;
            }
        }
        return true;
    }
}
