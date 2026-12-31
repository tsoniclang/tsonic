import { IdList } from "../../base/identity/list.js";
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Table } from "../../base/identity/table.js";
import { issueBIND01 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { is, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../../platform/list.js";
import type { Siblings } from "../../syntax/nodes/children.js";
import {
    ComputedFunction,
    Constructor,
    Contract,
    ModuleConstant,
    Parameter,
    Routine,
    TypeAlias,
} from "../../syntax/nodes/declaration.js";
import { routineFunction, restParameter } from "../../syntax/tokens/declaration-roles.js";
import { Identifier } from "../../syntax/nodes/production.js";
import { receiverNameRole } from "../../syntax/tokens/leaves.js";
import { Arrow } from "../../syntax/nodes/expression.js";
import type { NameId, Node, NodeId, NodeList } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import {
    Entry,
    FunctionType,
    GroupedType,
    IntersectionType,
    TypeApplication,
    TypeParameter,
} from "../../syntax/nodes/type-syntax.js";
import type { CoreDeclaration } from "../declarations/core.js";
import { beside, nameId, type DeclarationId } from "../declarations/declaration.js";
import {
    DeclaredType,
    LocalValue,
    StaticInput,
    TypeBinder,
    type InputSource,
    type TypeTarget,
} from "../declarations/symbol.js";

// The names in `<…>`. Those of a text stand for closed types, so such a function is not generic.
export function typeNames(syntax: Syntax, node: NodeId): NodeId | null {
    const data = syntax.production(node);
    if (is<ComputedFunction>(data)) {
        return data.names === null ? null : data.names.of(node);
    }
    return typeParameters(syntax, node);
}

export function typeParameters(syntax: Syntax, node: NodeId): NodeId | null {
    const data = syntax.production(node);
    if (is<Contract>(data)) {
        return data.header.parameters === null ? null : data.header.parameters.of(node);
    }
    if (is<Routine>(data)) {
        const list = data.parameters.typeParameters;
        return list === null ? null : list.of(node);
    }
    if (is<TypeAlias>(data) && data.parameters !== null) {
        return data.parameters.of(node);
    }
    return null;
}

export function typeParameterCount(syntax: Syntax, node: NodeId): uint32 {
    const list = typeParameters(syntax, node);
    return list === null ? 0 : syntax.childCount(list);
}

export function parameters(syntax: Syntax, node: NodeId): Siblings | null {
    const data = syntax.production(node);
    if (is<Constructor>(data)) {
        return data.parameters;
    }
    if (is<Routine>(data)) {
        return data.parameters.inputs;
    }
    if (is<Arrow>(data)) {
        return data.parameters;
    }
    if (is<ComputedFunction>(data)) {
        return data.parameters;
    }
    if (is<FunctionType>(data)) {
        return data.parameters;
    }
    return null;
}

// A module receiver keeps input position zero, also in a call by the function name.
export function moduleReceiver(syntax: Syntax, definition: NodeId): boolean {
    const data = syntax.production(definition);
    if (!is<Routine>(data) || !data.modifiers.role.same(routineFunction) || data.parameters.inputs.count === 0) {
        return false;
    }
    const first = syntax.child(definition, data.parameters.inputs.first);
    const name = syntax.production(syntax.child(first, 0));
    return is<Identifier>(name) && name.role.same(receiverNameRole);
}

// Whether the last input takes the remaining arguments of a call.
export function takesRest(syntax: Syntax, node: NodeId): boolean {
    const list = parameters(syntax, node);
    if (list === null || list.count === 0) {
        return false;
    }
    const last = syntax.production(syntax.child(node, list.first + list.count - 1));
    return is<Parameter>(last) && last.role.same(restParameter);
}

function boundOf(syntax: Syntax, binder: NodeId): NodeId | null {
    const data = syntax.production(binder);
    if (is<Entry>(data)) {
        return data.domain.of(binder);
    }
    if (!is<TypeParameter>(data) || data.bounds.count !== 1) {
        return null;
    }
    return syntax.child(binder, data.bounds.first);
}

// Resume at the end of the atom. Grouping around a whole conjunction
// belongs to none of its individual terms.
export class Conjunct implements ImplicitlyCopyable {
    readonly atom: NodeId;
    readonly written: NodeId;

    constructor(syntax: Syntax, start: uint32) {
        let node = new Id<Node>(start);
        let written = node;
        while (is<IntersectionType | GroupedType>(syntax.production(node))) {
            const split = is<IntersectionType>(syntax.production(node));
            node = syntax.child(node, 0);
            if (split) {
                written = node;
            }
        }
        this.atom = node;
        this.written = written;
    }
}

export function headOf(syntax: Syntax, bound: NodeId): NodeId {
    const data = syntax.production(bound);
    return is<TypeApplication>(data) ? data.head.of(bound) : bound;
}

// A type argument can name a value. Its formal parameter may be declared
// later in the file, so retain both answers until all bounds have been read.
export class Inputs {
    types: Table<Node, TypeTarget | null>;
    parameters: PairIndex;
    origins: PairIndex;
    private variables: PairIndex;
    private binders: List<TypeBinder>;
    private candidates: PairIndex;
    private locals: PairIndex;
    private sources: List<InputSource>;
    private formals: PairIndex;
    private extents: PairIndex;
    private expressions: PairIndex;
    required: NodeList;
    private holes: PairIndex;
    private wildcards: PairIndex;
    // The type parameter around a text, by the node that stands for it there.
    private outer: PairIndex;

    constructor() {
        this.types = new Table<Node, TypeTarget | null>();
        this.parameters = new PairIndex();
        this.origins = new PairIndex();
        this.variables = new PairIndex();
        this.binders = createList<TypeBinder>();
        this.candidates = new PairIndex();
        this.locals = new PairIndex();
        this.sources = createList<InputSource>();
        this.formals = new PairIndex();
        this.extents = new PairIndex();
        this.expressions = new PairIndex();
        this.required = new IdList<Node>();
        this.holes = new PairIndex();
        this.wildcards = new PairIndex();
        this.outer = new PairIndex();
    }

    // Behind the names that a text writes are those of the function around.
    surround(this: mut<Inputs>, syntax: Syntax, list: NodeId, own: uint32, binders: NodeList): void {
        for (let slot: uint32 = 0; slot < binders.count(); slot += 1) {
            this.outer.insert(syntax.child(list, own + slot).position, 0, binders.at(slot).position);
        }
    }

    private bound(syntax: Syntax, binder: NodeId): NodeId | null {
        const outer = this.outer.lookup(binder.position, 0);
        return boundOf(syntax, outer === null ? binder : new Id<Node>(outer));
    }

    declare(this: mut<Inputs>, syntax: Syntax, owner: DeclarationId, list: NodeId, reports: mut<Reports>): boolean {
        for (let slot: uint32 = 0; slot < syntax.childCount(list); slot += 1) {
            const site = syntax.child(list, slot);
            const name = syntax.child(site, 0);
            const key = nameId(syntax, name);
            const prior = this.variables.insert(owner.position, key.position, rowCount(this.binders));
            if (prior === null) {
                appendRow(this.binders, new TypeBinder(new DeclaredType(owner, site), slot));
            } else {
                const first = syntax.child(rowAt(this.binders, prior).declaration.site, 0);
                if (!reports.report(Finding.plain(issueBIND01, syntax.span(name), syntax.span(first)))) {
                    return false;
                }
            }
        }
        return true;
    }

    variable(syntax: Syntax, owner: DeclarationId, name: NameId): TypeBinder | null {
        const local = this.variables.lookup(owner.position, name.position);
        if (local !== null) {
            return rowAt(this.binders, local);
        }
        const parent = syntax.containingDeclaration(owner.position);
        if (parent === null) {
            return null;
        }
        const member = syntax.production(syntax.definition(owner.position));
        const outer = this.variables.lookup(parent, name.position);
        if (outer === null) {
            return null;
        }
        const binder = rowAt(this.binders, outer);
        if (!beside(member)) {
            return binder;
        }
        return is<ModuleConstant>(member) && this.staticBound(syntax, binder.declaration.site) !== null ? binder : null;
    }

    staticBound(syntax: Syntax, binder: NodeId): NodeId | null {
        const bound = this.bound(syntax, binder);
        if (bound === null) {
            return null;
        }
        const end = syntax.subtreeEnd(bound);
        for (let next = bound.position; next < end;) {
            const atom = new Conjunct(syntax, next).atom;
            const head = headOf(syntax, atom);
            if (head.position >= this.types.count()) {
                return null;
            }
            const type = this.types.at(head);
            if (is<CoreDeclaration>(type) && type.isComptimeOperation()) {
                return atom;
            }
            next = syntax.subtreeEnd(atom);
        }
        return null;
    }

    staticParameter(syntax: Syntax, owner: DeclarationId, name: NameId): DeclaredType | null {
        const variable = this.variable(syntax, owner, name);
        if (variable === null || this.staticBound(syntax, variable.declaration.site) === null) {
            return null;
        }
        return variable.declaration;
    }

    hidesConstant(syntax: Syntax, owner: DeclarationId, name: NameId): boolean {
        const variable = this.variable(syntax, owner, name);
        if (variable === null) {
            return false;
        }
        const site = variable.declaration.site;
        const bound = this.bound(syntax, site);
        return (
            bound !== null &&
            (headOf(syntax, bound).position >= this.types.count() || this.staticBound(syntax, site) !== null)
        );
    }

    // A number between `<` and `>` of the function itself. An input or a local cannot have its name.
    ownStatic(syntax: Syntax, owner: DeclarationId, name: NameId): NodeId | null {
        const input = this.staticParameter(syntax, owner, name);
        if (input === null || !input.owner.same(owner) || this.outer.lookup(input.site.position, 0) !== null) {
            return null;
        }
        return input.site;
    }

    valueParameter(syntax: Syntax, owner: DeclarationId, name: NameId): NodeId | null {
        const definition = syntax.definition(owner.position);
        const slot = this.parameters.lookup(definition.position, name.position);
        const list = parameters(syntax, definition);
        if (slot !== null && list !== null) {
            return syntax.child(definition, list.first + slot);
        }
        return this.ownStatic(syntax, owner, name);
    }

    markWildcard(this: mut<Inputs>, site: NodeId, call: NodeId): void {
        this.wildcards.insert(site.position, 0, call.position);
    }

    // Preserve holes for signature formation separately from pattern wildcards.
    markHole(this: mut<Inputs>, site: NodeId): void {
        this.holes.insert(site.position, 0, 0);
    }

    hole(site: NodeId): boolean {
        return this.holes.lookup(site.position, 0) !== null;
    }

    wildcard(site: NodeId): NodeId | null {
        const call = this.wildcards.lookup(site.position, 0);
        return call === null ? null : new Id<Node>(call);
    }

    application(this: mut<Inputs>, site: NodeId, binder: NodeId): void {
        this.formals.insert(site.position, 0, binder.position);
    }

    add(this: mut<Inputs>, site: NodeId, source: InputSource, binder: NodeId | null): void {
        if (binder !== null) {
            this.application(site, binder);
        }
        if (is<LocalValue>(source)) {
            this.require(source.site, site);
        }
        this.candidates.insert(site.position, 0, rowCount(this.sources));
        appendRow(this.sources, source);
    }

    require(this: mut<Inputs>, local: NodeId, from: NodeId): void {
        if (this.locals.insert(local.position, 0, from.position) === null) {
            this.required.append(local);
        }
    }

    expression(this: mut<Inputs>, syntax: Syntax, site: NodeId): void {
        if (this.expressions.insert(site.position, 0, 0) !== null) {
            return;
        }
        this.expressions.insert(syntax.subtreeEnd(site), 1, site.position);
        this.required.append(site);
    }

    before(end: uint32): uint32 | null {
        return this.expressions.lookup(end, 1);
    }
    computed(site: NodeId): boolean {
        return this.expressions.lookup(site.position, 0) !== null;
    }

    markCheckInput(this: mut<Inputs>, site: NodeId): void {
        this.extents.insert(site.position, 1, 0);
    }

    checkInput(site: NodeId): boolean {
        return this.extents.lookup(site.position, 1) !== null;
    }

    markExtent(this: mut<Inputs>, site: NodeId): void {
        this.extents.insert(site.position, 0, site.position);
    }
    extent(site: NodeId): boolean {
        return this.extents.lookup(site.position, 0) !== null;
    }
    pending(site: NodeId): boolean {
        return this.formals.lookup(site.position, 0) !== null;
    }

    caller(site: NodeId): NodeId | null {
        const from = this.locals.lookup(site.position, 0);
        return from === null ? null : new Id<Node>(from);
    }

    hasCandidates(): boolean {
        return this.candidates.count() !== 0 || this.expressions.count() !== 0;
    }

    staticInput(syntax: Syntax, site: NodeId): StaticInput | null {
        if (this.computed(site) && !this.pending(site)) {
            return new StaticInput(null);
        }
        if (this.extent(site)) {
            return this.candidates.lookup(site.position, 0) === null ? null : new StaticInput(null);
        }
        const target = this.formals.lookup(site.position, 0);
        if (target === null) {
            return null;
        }
        const binder = new Id<Node>(target);
        return this.staticBound(syntax, binder) === null ? null : new StaticInput(binder);
    }

    source(syntax: Syntax, site: NodeId): InputSource | null {
        const index = this.candidates.lookup(site.position, 0);
        if (index === null || (this.pending(site) && this.staticInput(syntax, site) === null)) {
            return null;
        }
        return rowAt(this.sources, index);
    }
}
