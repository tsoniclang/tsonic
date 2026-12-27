import { fit } from "../../types/formation/static.js";
import { is, type mut, type uint32 } from "../../platform/core.js";
import { WrittenRange } from "./requests.js";
import { NamedTypes } from "./named-types.js";
import { isStaticLiteral, staticLiteral } from "../inputs/static.js";
import { sequenceRecordField } from "../../syntax/tokens/declaration-roles.js";
import { TypeApplication, TypeSequence } from "../../syntax/nodes/type-syntax.js";
import { type Primitive, type StaticAtom, openExtent, staticMagnitude, bindingNameRole, memberNameRole, receiverNameRole, typeHeadName,
    typeNameRole, primitiveSelfType } from "../../syntax/tokens/leaves.js";
import { Identifier, type Production } from "../../syntax/nodes/production.js";
import { sameTypeId, type TypeId, type TypeList } from "../../types/rows/type-rows.js";
import { type TypeBinder, typeSource, extentInput } from "../../names/declarations/symbol.js";
import { kindVariable } from "../../types/domains/domains.js";
import { Id } from "../../base/identity/id.js";
import { issueKIND03, issueSIG09 } from "../../diagnostics/codes.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type NodeId, type Node } from "../../syntax/nodes/node.js";
import { Finding } from "../../diagnostics/finding.js";
import { type Reports } from "../../diagnostics/reports.js";
import type { Types } from "../../types/formation/formation.js";
import { Kinds } from "../inputs/kinds.js";
import { inputPosition, lentPosition, storagePosition, type ValuePosition } from "../../types/relations/requirements.js";
import { Substitutions } from "../../types/relations/substitution.js";
import { Annotations, TypeReader } from "../inputs/type-syntax.js";

// A name, a field of a record type or a number that only its parent reads. It is no type of its own.
function partOnly(kind: Production): boolean {
    if (is<Identifier>(kind)) {
        return kind.role.same(bindingNameRole) || kind.role.same(receiverNameRole) || kind.role.same(memberNameRole)
            || kind.role.same(typeHeadName);
    }
    if (is<TypeSequence>(kind)) return kind.role.same(sequenceRecordField);
    return is<StaticAtom>(kind) && (kind.same(staticMagnitude) || kind.same(openExtent));
}

// A prepared annotation uses the same type and kind rules in a signature and in a body.
export class Ranges {
    private annotations: mut<Annotations, annotations>;
    private substitutions: mut<Substitutions, substitutions>;
    private kinds: mut<Kinds, kinds>;
    private items: mut<TypeList, items>;

    constructor(annotations: mut<Annotations>, substitutions: mut<Substitutions>, kinds: mut<Kinds>, items: mut<TypeList>) {
        this.annotations = annotations;
        this.substitutions = substitutions;
        this.kinds = kinds;
        this.items = items;
    }

    private translate(this: mut<Ranges>, bindings: Bindings, node: NodeId, types: mut<Types>,
        reports: mut<Reports>): TypeId | null {
        let reader = new TypeReader(bindings, this.annotations, this.items, this.substitutions.requirements());
        return reader.resolve(node, types, reports);
    }

    private named(this: mut<Ranges>, bindings: Bindings, types: mut<Types>, node: NodeId,
        direct: NodeId | null, reports: mut<Reports>): TypeId | null {
        let names = new NamedTypes(bindings, this.annotations, this.kinds, this.substitutions, this.items);
        return names.named(node, types, direct !== null && direct.same(node), reports);
    }

    private position(site: NodeId, local: boolean): ValuePosition {
        if (!local) return inputPosition;
        return this.annotations.loans.access(site).value() ? storagePosition : lentPosition;
    }

    form(this: mut<Ranges>, bindings: Bindings, types: mut<Types>,
        written: WrittenRange, reports: mut<Reports>): boolean {
        const syntax = bindings.syntax();
        const start = written.root.position;
        const direct = written.direct;
        const pattern = written.pattern(syntax);
        const behind: uint32 = pattern === null ? 0 : syntax.subtreeEnd(pattern);
        for (let after = written.end; after > start; after -= 1) {
            if (pattern !== null && after === behind) after = pattern.position;
            const extent = bindings.beforeExtent(after);
            if (extent !== null && extent >= start) {
                after = extent + 1;
                continue;
            }
            const node = new Id<Node>(after - 1);
            const kind = syntax.production(node);
            if (bindings.originTerm(node) || partOnly(kind)) continue;
            const input = bindings.extentArgument(node) ? extentInput : this.kinds.staticBinder(node) ?? bindings.staticInput(node);
            if (input !== null) {
                if (this.annotations.get(node) !== null) continue;
                if (bindings.wildcardOwner(node) !== null) {
                    this.annotations.assign(node, types.wildcard());
                    continue;
                }
                const named = is<Identifier>(kind) && kind.role.same(typeNameRole);
                const target = named ? bindings.typeTarget(node) : null;
                if (named && target === null && bindings.inputSource(node) === null) continue;
                const domain = this.annotations.inputDomain(types, input);
                const term = domain === null ? null
                    : isStaticLiteral(syntax, node) ? staticLiteral(syntax, types, node, domain, reports)
                    : target !== null && is<TypeBinder>(target) ? this.annotations.get(typeSource(target).site) : null;
                if (reports.stopped()) return false;
                if (term !== null && sameTypeId(types.staticDomain(term), domain)) this.annotations.assign(node, term);
                else if (term !== null && types.staticDomain(term) !== null) {
                    const fitted = fit(types, term, domain, syntax.span(node), reports);
                    if (fitted !== null) this.annotations.assign(node, fitted);
                }
                else if (!reports.report(Finding.plain(issueKIND03,
                    syntax.span(node), input.binder === null ? null : syntax.span(input.binder)))) return false;
                continue;
            }
            if (isStaticLiteral(syntax, node)) {
                if ((direct === null || direct.position !== node.position) && !reports.report(Finding.plain(issueKIND03,
                    syntax.span(node), null))) return false;
                continue;
            }
            if ((is<Primitive>(kind) && kind.same(primitiveSelfType))) {
                if (written.self !== null) this.annotations.assign(node, written.self);
                else if (!reports.report(Finding.plain(issueSIG09, syntax.span(node), null))) return false;
                continue;
            }
            const type = (is<Identifier>(kind) && kind.role.same(typeNameRole)) || is<TypeApplication>(kind)
                ? this.named(bindings, types, node, direct, reports)
                : this.translate(bindings, node, types, reports);
            if (reports.stopped()) return false;
            if (type !== null) this.annotations.assign(node, type);
        }
        return this.check(bindings, types, written, reports);
    }

    private check(this: mut<Ranges>, bindings: Bindings, types: mut<Types>, written: WrittenRange, reports: mut<Reports>): boolean {
        const role = written.role;
        const syntax = bindings.syntax();
        if (role !== null && (role.local() || role.pattern())) {
            const site = written.root;
            const type = this.annotations.get(site);
            if (type !== null && (role.local() || types.kind(type).same(kindVariable))) {
                const position = this.position(site, role.local());
                this.substitutions.requirements().value(types, type, position, reports, syntax.span(site));
                if (reports.stopped()) return false;
            }
        }
        return true;
    }
}
