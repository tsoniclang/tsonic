import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { chargeHeaders } from "../../diagnostics/dimensions.js";
import type { Reports } from "../../diagnostics/reports.js";
import { writtenCount } from "../../names/bindings/arguments.js";
import type { Declaration, DeclarationId } from "../../names/declarations/declaration.js";
import { typeParameters } from "../../names/bindings/inputs.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { TypeBinder, typeSource } from "../../names/declarations/symbol.js";
import { is, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../../platform/list.js";
import { ruleOf } from "./categories.js";
import { HiddenStorage } from "../../source/facts.js";
import { externalClass } from "../../syntax/nodes/production.js";
import { contractInterface } from "../../syntax/tokens/declaration-roles.js";
import { Contract as Aggregate, Field, TypeAlias } from "../../syntax/nodes/declaration.js";
import type { Node, NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import {
    ArrayType,
    FunctionType,
    GroupedType,
    TypeApplication,
    TypeSequence,
    IntersectionType,
    UnionType,
} from "../../syntax/nodes/type-syntax.js";
import { insideAt, libraryKind } from "../../types/domains/domains.js";
import { mutableMode, type OriginLayouts, readMode, type ResultMode, valueMode } from "../../types/rows/origins.js";

// A loan that every value of the type can have.
export class CertainLoan implements ImplicitlyCopyable {
    readonly access: ResultMode;

    constructor(access: ResultMode) {
        this.access = access;
    }
}

// A type parameter, or its application as in `F<T>`.
export class ParameterUse implements ImplicitlyCopyable {
    readonly binder: TypeBinder;
    readonly applied: boolean;

    constructor(binder: TypeBinder, applied: boolean) {
        this.binder = binder;
        this.applied = applied;
    }
}

// A class or an alias, with the node that has the arguments.
export class DeclaredUse implements ImplicitlyCopyable {
    readonly owner: DeclarationId;
    readonly node: NodeId;

    constructor(owner: DeclarationId, node: NodeId) {
        this.owner = owner;
        this.node = node;
    }
}

export type Meeting = CertainLoan | ParameterUse | DeclaredUse;

// What stands at this node of a type below a container. Adds the types inside of it to `parts`. A parameter whose values are numbers
// has no loan.
export function meet(
    bindings: Bindings,
    layouts: OriginLayouts,
    node: NodeId,
    parts: mut<IdList<Node>>,
): Meeting | null {
    const syntax = bindings.syntax();
    const data = syntax.production(node);
    if (is<FunctionType>(data)) {
        return new CertainLoan(valueMode);
    }
    if (is<GroupedType | IntersectionType>(data)) {
        parts.append(syntax.child(node, 0));
    } else if (is<ArrayType>(data)) {
        parts.append(data.element.of(node));
    } else if (is<UnionType>(data)) {
        for (let position: uint32 = 0; position < syntax.childCount(node); position += 1) {
            parts.append(syntax.child(node, position));
        }
    } else if (is<TypeSequence>(data)) {
        // Without names it is not a record, or one that has a finding.
        if (layouts.sites.at(node) === null) {
            return null;
        }
        for (let position: uint32 = 0; position < syntax.childCount(node); position += 1) {
            parts.append(syntax.child(syntax.child(node, position), 1));
        }
    } else {
        return named(bindings, layouts, node, parts);
    }
    return null;
}

export function fieldMode(bindings: Bindings, annotation: NodeId): ResultMode {
    const syntax = bindings.syntax();
    let site = annotation;
    while (is<GroupedType>(syntax.production(site))) {
        site = syntax.child(site, 0);
    }
    const form = syntax.production(site);
    if (!is<TypeApplication>(form)) {
        return valueMode;
    }
    const role = bindings.coreType(form.head.of(site));
    if (role === null) {
        return valueMode;
    }
    return role.isMutableAccess() ? mutableMode : role.isBorrowAccess() ? readMode : valueMode;
}

function named(bindings: Bindings, layouts: OriginLayouts, node: NodeId, parts: mut<IdList<Node>>): Meeting | null {
    const syntax = bindings.syntax();
    const data = syntax.production(node);
    const applied = is<TypeApplication>(data);
    const head = is<TypeApplication>(data) ? data.head.of(node) : node;
    const target = bindings.sourceType(head);
    if (target !== null) {
        if (is<TypeBinder>(target)) {
            return layouts.loanless(target.declaration.owner, target.position)
                ? null
                : new ParameterUse(target, applied);
        }
        const source = typeSource(target);
        const declaration = syntax.production(source.site);
        if (is<Aggregate>(declaration) && declaration.role.same(contractInterface)) {
            return new CertainLoan(valueMode);
        }
        return new DeclaredUse(source.owner, node);
    }
    const role = bindings.coreType(head);
    if (role === null) {
        return null;
    }
    if (role.isBorrowAccess()) {
        return new CertainLoan(readMode);
    }
    if (role.isMutableAccess()) {
        return new CertainLoan(mutableMode);
    }
    const inside = insideOf(bindings, node);
    if (inside !== null) {
        parts.append(inside);
    } else if ((role.isOriginContract() || role.isOwnedAccess() || role.isOnce()) && syntax.childCount(node) > 1) {
        parts.append(syntax.child(node, 1));
    }
    return null;
}

// The written type of the values in a map, a set or another library type that has values inside.
export function insideOf(bindings: Bindings, node: NodeId): NodeId | null {
    const syntax = bindings.syntax();
    const data = syntax.production(node);
    if (!is<TypeApplication>(data)) {
        return null;
    }
    const role = bindings.coreType(data.head.of(node));
    if (role === null || !role.isLibrary()) {
        return null;
    }
    const at = insideAt(libraryKind(role));
    return at === null || syntax.childCount(node) <= at + 1 ? null : syntax.child(node, at + 1);
}

// The type that stands for a parameter at a use.
export class Given implements ImplicitlyCopyable {
    readonly node: NodeId;
    // It is the default, whose names belong to the declaration. Its type parameters stand for the arguments of the same use.
    readonly omitted: boolean;

    constructor(node: NodeId, omitted: boolean) {
        this.node = node;
        this.omitted = omitted;
    }
}

// Null if nothing stands for it, because the use or the default has a finding.
export function givenAt(
    syntax: Syntax,
    layouts: OriginLayouts,
    use: NodeId,
    binder: NodeId,
    slot: uint32,
): Given | null {
    if (slot < writtenCount(syntax, use)) {
        return new Given(syntax.child(use, slot + 1), false);
    }
    const written = layouts.defaultNode(binder);
    return written === null ? null : new Given(written, true);
}

// A use that leaves arguments out. Its own arguments stand in the frame `outer`, and zero is no frame.
class Frame implements ImplicitlyCopyable {
    readonly use: NodeId;
    readonly outer: uint32;

    constructor(use: NodeId, outer: uint32) {
        this.use = use;
        this.outer = outer;
    }
}

// A type that stands in a class or an alias, or in a default that a use there takes.
class Site implements ImplicitlyCopyable {
    readonly owner: DeclarationId;
    readonly node: NodeId;
    readonly frame: uint32;

    constructor(owner: DeclarationId, node: NodeId, frame: uint32) {
        this.owner = owner;
        this.node = node;
        this.frame = frame;
    }
}

// One of the places that name a declaration. They are a chain, in which zero is the end.
class Naming implements ImplicitlyCopyable {
    readonly site: Site;
    readonly next: uint32;

    constructor(site: Site, next: uint32) {
        this.site = site;
        this.next = next;
    }
}

class Discovery {
    private pending: List<Site>;
    private seen: PairIndex;
    private namings: List<Naming>;
    private firsts: Uint32Vector;
    private frames: List<Frame>;
    private framed: PairIndex;
    // The declarations with a new answer, for those that name them.
    private changed: IdList<Declaration>;

    constructor(declarations: uint32) {
        this.pending = createList<Site>();
        this.seen = new PairIndex();
        this.namings = createList<Naming>();
        this.firsts = zeros(declarations);
        this.frames = createList<Frame>();
        this.framed = new PairIndex();
        this.changed = new IdList<Declaration>();
    }

    // A node of a default is visited in each frame that reads it.
    visit(this: mut<Discovery>, site: Site): void {
        if (this.seen.insert(site.node.position, site.frame, 0) === null) {
            appendRow(this.pending, site);
        }
    }

    // Visits what stands for this parameter at a use in the owner.
    private given(
        this: mut<Discovery>,
        syntax: Syntax,
        layouts: OriginLayouts,
        use: Site,
        binder: NodeId,
        slot: uint32,
    ): void {
        const given = givenAt(syntax, layouts, use.node, binder, slot);
        if (given === null) {
            return;
        }
        if (!given.omitted) {
            this.visit(new Site(use.owner, given.node, use.frame));
            return;
        }
        const next = rowCount(this.frames);
        const known = this.framed.insert(use.node.position, use.frame, next);
        if (known === null) {
            appendRow(this.frames, new Frame(use.node, use.frame));
        }
        this.visit(new Site(use.owner, given.node, (known ?? next) + 1));
    }

    private note(this: mut<Discovery>, owner: DeclarationId, grown: boolean): void {
        if (grown) {
            this.changed.append(owner);
        }
    }

    // False if the work is not admitted.
    finish(this: mut<Discovery>, bindings: Bindings, layouts: mut<OriginLayouts>, reports: mut<Reports>): boolean {
        const syntax = bindings.syntax();
        let parts = new IdList<Node>();
        while (true) {
            if (rowCount(this.pending) !== 0) {
                const site = popRow(this.pending);
                if (!reports.admitWork(chargeHeaders, 1, syntax.span(site.node))) {
                    return false;
                }
                parts.clear();
                const meeting = meet(bindings, layouts, site.node, parts);
                for (let position: uint32 = 0; position < parts.count(); position += 1) {
                    this.visit(new Site(site.owner, parts.at(position), site.frame));
                }
                if (meeting !== null) {
                    this.meeting(syntax, layouts, site, meeting);
                }
            } else if (this.changed.count() !== 0) {
                const owner = this.changed.pop();
                let next = this.firsts.at(owner.position);
                while (next !== 0) {
                    const naming: Naming = rowAt(this.namings, next - 1);
                    if (!reports.admitWork(chargeHeaders, 1, syntax.span(naming.site.node))) {
                        return false;
                    }
                    this.pass(syntax, layouts, owner, naming.site);
                    next = naming.next;
                }
            } else {
                return true;
            }
        }
    }

    private meeting(
        this: mut<Discovery>,
        syntax: Syntax,
        layouts: mut<OriginLayouts>,
        site: Site,
        meeting: Meeting,
    ): void {
        const owner = site.owner;
        if (is<CertainLoan>(meeting)) {
            this.note(owner, layouts.contents.addLoan(owner, meeting.access));
        } else if (is<ParameterUse>(meeting)) {
            const binder = meeting.binder;
            if (site.frame !== 0 && !meeting.applied) {
                const frame: Frame = rowAt(this.frames, site.frame - 1);
                this.given(
                    syntax,
                    layouts,
                    new Site(owner, frame.use, frame.outer),
                    binder.declaration.site,
                    binder.position,
                );
                return;
            }
            const known = !meeting.applied && typeSource(binder).owner.same(owner);
            this.note(
                owner,
                known
                    ? layouts.contents.addParameter(owner, binder.position, false)
                    : layouts.contents.addApplied(owner),
            );
        } else {
            const target = meeting.owner;
            appendRow(this.namings, new Naming(site, this.firsts.at(target.position)));
            this.firsts.replace(target.position, rowCount(this.namings));
            this.pass(syntax, layouts, target, site);
        }
    }

    // What the declaration has inside is inside of the one that names it here, with the arguments filled in.
    private pass(
        this: mut<Discovery>,
        syntax: Syntax,
        layouts: mut<OriginLayouts>,
        target: DeclarationId,
        site: Site,
    ): void {
        const owner = site.owner;
        const loan = layouts.contents.loan(target);
        if (loan !== null) {
            this.note(owner, layouts.contents.addLoan(owner, loan));
        }
        if (layouts.contents.applied(target)) {
            this.note(owner, layouts.contents.addApplied(owner));
        }
        const list = typeParameters(syntax, syntax.definition(target.position));
        for (let slot: uint32 = 0; list !== null && slot < syntax.childCount(list); slot += 1) {
            if (layouts.contents.parameter(target, slot)) {
                this.given(syntax, layouts, site, syntax.child(list, slot), slot);
            }
        }
    }
}

// Finds the contents of all classes and aliases. False if the work is not admitted.
export function declareContents(bindings: Bindings, layouts: mut<OriginLayouts>, reports: mut<Reports>): boolean {
    const syntax = bindings.syntax();
    let discovery = new Discovery(bindings.count());
    for (let position: uint32 = 0; position < bindings.count(); position += 1) {
        const id = bindings.declarationAt(position);
        const node = bindings.definition(id);
        const data = syntax.production(node);
        if (externalClass(data)) {
            const place = syntax.items.placed(node.position);
            const list = typeParameters(syntax, node);
            if (place !== null && list !== null) {
                const item = syntax.items.at(place);
                // Copying a handle names the same allocation. Its independently
                // retained payload is not a loan of the handle copy.
                const rule = ruleOf(bindings, id);
                const handle = rule !== null && rule.handle();
                if (!reports.admitWork(chargeHeaders, item.count(), syntax.span(node))) {
                    return false;
                }
                for (let i: uint32 = 0; i < item.count(); i += 1) {
                    const row = item.at(i);
                    const slot = row.position;
                    const fact = row.fact;
                    if (
                        is<HiddenStorage>(fact) &&
                        fact.holds() &&
                        !(handle && fact.stored()) &&
                        slot < syntax.childCount(list) &&
                        !layouts.loanless(id, slot)
                    ) {
                        layouts.contents.addParameter(id, slot, true);
                    }
                }
            }
        }
        if (is<TypeAlias>(data)) {
            discovery.visit(new Site(id, data.target.of(node), 0));
        }
        if (!is<Field>(data)) {
            continue;
        }
        const owner = bindings.parent(id);
        if (owner === null || bindings.hasReferenceDecorator(owner)) {
            continue;
        }
        discovery.visit(new Site(owner, data.annotation.of(node), 0));
    }
    return discovery.finish(bindings, layouts, reports);
}
