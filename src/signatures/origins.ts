import type { Bindings } from "../binding/scopes.js";
import { type DeclarationId, NodeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Syntax } from "../syntax/tree.js";
import type { ParameterList, ReceiverAccess, Types } from "../types/formation.js";
import { Origin, type ResultAccess, type ResultBinding } from "../types/origins.js";

export function conventionRoot(syntax: Syntax, annotation: NodeId): NodeId {
    let root = annotation;
    while (syntax.kind(root) === "GroupedType") root = syntax.child(root, 0);
    return root;
}

export class LoanPositions {
    private readonly positions = new PairIndex();

    authorize(this: mut<LoanPositions>, syntax: Syntax, bindings: Bindings, annotation: NodeId, result: boolean): void {
        const application = conventionRoot(syntax, annotation);
        if (syntax.kind(application) !== "TypeApplication") return;
        const role = bindings.typeBinding(syntax.child(application, 0));
        if (role?.kind === "OriginContract") {
            if (result) this.positions.insert(application.index(), 0, 2);
            return;
        }
        if (role?.kind !== "BorrowAccess" && role?.kind !== "MutableAccess") return;
        this.positions.insert(application.index(), 0, result ? 1 : 0);
    }

    permits(syntax: Syntax, application: NodeId): boolean {
        const qualified = this.positions.lookup(application.index(), 0);
        if (qualified === null) return false;
        const count = syntax.childCount(application);
        return qualified === 2 ? count === 3 : count === 2 || (count === 3 && qualified === 1);
    }

    access(syntax: Syntax, bindings: Bindings, annotation: NodeId): ResultAccess {
        const application = conventionRoot(syntax, annotation);
        const position = this.positions.lookup(application.index(), 0);
        if (position === null || position === 2) return "Value";
        return bindings.typeBinding(syntax.child(application, 0))?.kind === "MutableAccess" ? "Mut" : "Read";
    }
}

function eligible(receiver: ReceiverAccess | null, parameters: ParameterList, slot: uint32, access: ResultAccess): boolean {
    if (slot === 0) return receiver === "Mut" || (receiver === "Read" && access !== "Mut");
    const mode = parameters.access(slot - 1);
    return mode === "MutArgument" || (mode === "ReadArgument" && access !== "Mut");
}

function invalid(syntax: Syntax, site: NodeId, reports: mut<Reports>): null {
    reports.report(Finding.access("ORIGIN01", syntax.span(site), null));
    return null;
}

export function resultBinding(syntax: Syntax, bindings: Bindings, types: mut<Types>, positions: LoanPositions,
    signature: NodeId, receiver: ReceiverAccess | null, parameters: ParameterList, callableResult: boolean, reports: mut<Reports>): ResultBinding | null {
    if (syntax.kind(signature) === "Constructor") return types.bindings.owned;
    const annotation = syntax.kind(signature) === "Arrow" ? syntax.arrowResult(signature) : syntax.result(signature);
    if (annotation === null) throw new Error("Missing declared result");
    const access = positions.access(syntax, bindings, annotation);
    const application = conventionRoot(syntax, annotation);
    const annotated = positions.permits(syntax, application);
    if (access === "Value" && !callableResult) return annotated ? invalid(syntax, application, reports) : types.bindings.owned;
    const term = annotated && syntax.childCount(application) === 3 ? syntax.child(application, 2) : null;
    const count = parameters.types.count();
    if (!reports.admitWork("headers", count + 1, syntax.span(annotation))) return null;
    const chosen = new PairIndex();
    if (term !== null) {
        const end = syntax.subtreeEnd(term);
        if (!reports.admitWork("headers", end - term.index(), syntax.span(term))) return null;
        for (let position = term.index(); position < end; position += 1) {
            const leaf = new NodeId(position);
            const kind = syntax.kind(leaf);
            if (kind === "GroupedType" || kind === "UnionType") continue;
            const parameter = kind === "TypeName" ? bindings.originParameter(signature, leaf) : null;
            if (kind !== "SelfType" && parameter === null) return invalid(syntax, leaf, reports);
            const slot = parameter === null ? 0 : parameter + 1;
            if (!eligible(receiver, parameters, slot, access) || chosen.insert(slot, 0, position) !== null) {
                return invalid(syntax, leaf, reports);
            }
        }
    }
    const origins = new List<Origin>();
    const root = new List<DeclarationId>();
    for (let slot: uint32 = 0; slot <= count; slot += 1) {
        if (term === null ? eligible(receiver, parameters, slot, access) : chosen.lookup(slot, 0) !== null) {
            origins.append(new Origin(root, slot === 0 ? null : slot - 1));
        }
    }
    if (access === "Value" && term === null && origins.count() === 0) return types.bindings.owned;
    if (origins.count() === 0 || (term === null && origins.count() !== 1)) return invalid(syntax, annotation, reports);
    return types.bindings.intern(access, origins);
}
