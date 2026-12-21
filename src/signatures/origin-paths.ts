import type { Bindings } from "../binding/scopes.js";
import type { DeclarationId, NodeId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import type { Syntax } from "../syntax/tree.js";
import type { OriginShape, ResultAccess } from "../types/origins.js";

class Path {
    readonly parent: Path | null;
    readonly field: DeclarationId;
    readonly depth: uint32;

    constructor(parent: Path | null, field: DeclarationId) {
        this.parent = parent;
        this.field = field;
        this.depth = (parent?.depth ?? 0) + 1;
    }
}

class Arguments {
    readonly owner: DeclarationId;
    readonly application: NodeId;
    readonly outer: Arguments | null;

    constructor(owner: DeclarationId, application: NodeId, outer: Arguments | null) {
        this.owner = owner;
        this.application = application;
        this.outer = outer;
    }
}

class Cursor {
    readonly node: NodeId;
    readonly path: Path | null;
    readonly actuals: Arguments | null;
    readonly opaque: boolean;

    constructor(node: NodeId, path: Path | null, actuals: Arguments | null, opaque: boolean) {
        this.node = node;
        this.path = path;
        this.actuals = actuals;
        this.opaque = opaque;
    }
}

export class LoanPath {
    readonly fields = new List<DeclarationId>();
    readonly access: ResultAccess;

    readonly shape: OriginShape;

    constructor(path: Path | null, access: ResultAccess, shape: OriginShape) {
        this.shape = shape;
        this.access = access;
        if (path === null) return;
        for (let index: uint32 = 0; index < path.depth; index += 1) this.fields.append(path.field);
        for (let step: Path | null = path; step !== null; step = step.parent) this.fields.replace(step.depth - 1, step.field);
    }
}

function descend(syntax: Syntax, bindings: Bindings, owner: DeclarationId, actuals: Arguments | null,
    path: Path | null, opaque: boolean, pending: mut<List<Cursor>>, reports: mut<Reports>): boolean {
    if (bindings.decorator(owner)?.kind === "ReferenceDecorator") return true;
    const root = bindings.definition(owner);
    const limit = bindings.count();
    const first = owner.index() + 1;
    let end = first;
    while (end < limit && syntax.containingDeclaration(end) === owner.index()) {
        if (!reports.admitWork("headers", 1, syntax.span(root))) return false;
        end += 1;
    }
    while (end > first) {
        const field = bindings.declarationAt(--end);
        const definition = bindings.definition(field);
        if (syntax.kind(definition) !== "Field") continue;
        pending.append(new Cursor(syntax.fieldType(definition), opaque ? path : new Path(path, field), actuals, opaque));
    }
    return true;
}

export function loanPaths(syntax: Syntax, bindings: Bindings, annotation: NodeId, constructing: DeclarationId | null,
    reports: mut<Reports>): List<LoanPath> | null {
    const result = new List<LoanPath>();
    const pending = new List<Cursor>();
    if (constructing === null) pending.append(new Cursor(annotation, null, null, false));
    else if (!descend(syntax, bindings, constructing, null, null, false, pending, reports)) return null;
    const site = syntax.span(annotation);
    while (pending.count() !== 0) {
        if (!reports.admitWork("headers", 1, site)) return null;
        const cursor = pending.pop();
        const node = cursor.node;
        const kind = syntax.kind(node);
        const path = cursor.path;
        const actuals = cursor.actuals;
        if (kind === "GroupedType") {
            pending.append(new Cursor(syntax.child(node, 0), path, actuals, cursor.opaque));
            continue;
        }
        if (kind === "UnionType") {
            const count = syntax.childCount(node);
            if (!reports.admitWork("headers", count, site)) return null;
            for (let index = count; index > 0; index -= 1) pending.append(new Cursor(syntax.child(node, index - 1), path, actuals, true));
            continue;
        }
        let access: ResultAccess = "Value";
        let generic = false;
        if (kind === "TypeName" || kind === "TypeApplication") {
            const head = kind === "TypeName" ? node : syntax.child(node, 0);
            const target = bindings.typeBinding(head);
            if (target?.kind === "Source") {
                if (target.position !== null) {
                    generic = true;
                    let scope = actuals;
                    while (scope !== null && scope.owner.index() !== target.owner.index()) {
                        if (!reports.admitWork("headers", 1, site)) return null;
                        scope = scope.outer;
                    }
                    if (scope !== null && kind === "TypeName" && syntax.childCount(scope.application) > target.position + 1) {
                        pending.append(new Cursor(syntax.child(scope.application, target.position + 1), path, scope.outer, cursor.opaque));
                        continue;
                    }
                } else if (syntax.kind(target.site) !== "Interface") {
                    let recursive = false;
                    for (let scope = actuals; scope !== null; scope = scope.outer) {
                        if (!reports.admitWork("headers", 1, site)) return null;
                        if (scope.owner.index() === target.owner.index()) {
                            recursive = true;
                            break;
                        }
                    }
                    if (recursive) continue;
                    const scope = new Arguments(target.owner, node, actuals);
                    if (syntax.kind(target.site) === "TypeAlias") {
                        pending.append(new Cursor(syntax.aliasTarget(target.site), path, scope, cursor.opaque));
                    } else if (!descend(syntax, bindings, target.owner, scope, path, cursor.opaque, pending, reports)) return null;
                    continue;
                }
            } else if (target?.kind === "BorrowAccess" || target?.kind === "MutableAccess") {
                access = target.kind === "MutableAccess" ? "Mut" : "Read";
            } else if (target?.kind === "OriginContract" || target?.kind === "OwnedAccess"
                || (target?.kind === "Collection" && target.name === "FixedArray")) {
                if (syntax.childCount(node) > 1) {
                    pending.append(new Cursor(syntax.child(node, 1), path, actuals, cursor.opaque || target.kind === "Collection"));
                }
                continue;
            } else continue;
        } else if (kind !== "FunctionType") continue;
        if (!reports.admitWork("headers", path?.depth ?? 0, site)) return null;
        const previous = result.count() === 0 ? null : result.at(result.count() - 1);
        if (cursor.opaque && previous !== null && previous.fields.count() === (path?.depth ?? 0)) {
            let same = true;
            for (let step = path; step !== null; step = step.parent) {
                if (step.field.index() !== previous.fields.at(step.depth - 1).index()) same = false;
            }
            if (same) {
                if (access === "Mut" || (access === "Read" && previous.access === "Value")) {
                    result.replace(result.count() - 1, new LoanPath(path, access, "Common"));
                }
                continue;
            }
        }
        const shape = cursor.opaque ? "Common" : generic ? "Subtree" : access === "Value" ? "Common" : "Leaf";
        result.append(new LoanPath(path, access, shape));
    }
    return result;
}
