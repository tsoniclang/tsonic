import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { zeros, type Uint32Vector } from "../../base/identity/uint32-vector.js";
import { issueBIND03 } from "../../diagnostics/codes.js";
import { chargeDependency } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { is, move, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../../platform/list.js";
import { TypeAlias } from "../../syntax/nodes/declaration.js";
import { typeHeadName, typeNameRole } from "../../syntax/tokens/leaves.js";
import type { NodeId, Node } from "../../syntax/nodes/node.js";
import { Identifier } from "../../syntax/nodes/production.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { ConditionalType, GroupedType, TypeApplication } from "../../syntax/nodes/type-syntax.js";
import { boundCount, defaultOf, nextBinder, writtenCount } from "../bindings/arguments.js";
import type { DeclarationId } from "../declarations/declaration.js";
import { headOf, typeParameters } from "../bindings/inputs.js";
import type { Bindings } from "./scopes.js";
import type { DeclaredType } from "../declarations/symbol.js";

// The application that a name is the head of, or the name itself.
function useOf(syntax: Syntax, name: NodeId): NodeId {
    const data = syntax.production(name);
    if (!is<Identifier>(data) || !data.role.same(typeHeadName) || name.position === 0) {
        return name;
    }
    const before = new Id<Node>(name.position - 1);
    return is<TypeApplication>(syntax.production(before)) ? before : name;
}

// The names that stand for a type constructor, because the declaration asks for one there. They leave no arguments out.
export class ConstructorPlaces {
    private sites: PairIndex;

    constructor() {
        this.sites = new PairIndex();
    }

    // Whether the name leaves arguments out that have a default. The names of a type are asked in the order of the text.
    leavesOut(this: mut<ConstructorPlaces>, bindings: Bindings, name: NodeId): boolean {
        const syntax = bindings.syntax();
        const target = bindings.typeTarget(name);
        if (!is<DeclaredType>(target)) {
            return false;
        }
        const list = typeParameters(syntax, target.site);
        if (list === null) {
            return false;
        }
        const use = useOf(syntax, name);
        const written = writtenCount(syntax, use);
        for (let slot: uint32 = 0; slot < written && slot < syntax.childCount(list); slot += 1) {
            const binder = syntax.child(list, slot);
            if (boundCount(syntax, binder) !== 1) {
                continue;
            }
            const role = bindings.coreType(headOf(syntax, syntax.child(binder, 1)));
            if (role === null || !role.isConstructorBound()) {
                continue;
            }
            let site = syntax.child(use, slot + 1);
            while (is<GroupedType>(syntax.production(site))) {
                site = syntax.child(site, 0);
            }
            this.sites.insert(site.position, 0, 0);
        }
        return written < syntax.childCount(list) && this.sites.lookup(name.position, 0) === null;
    }
}

// The constraints of a declaration and the target of an alias, or the default types of its parameters.
export class TypeStep implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly defaults: boolean;

    constructor(declaration: DeclarationId, defaults: boolean) {
        this.declaration = declaration;
        this.defaults = defaults;
    }
}

const notVisited: uint32 = 0;
const onPath: uint32 = 1;
const finished: uint32 = 2;
// Its defaults need themselves.
const refused: uint32 = 3;

function indexOf(step: TypeStep): uint32 {
    const first = step.declaration.position * 2;
    return step.defaults ? first + 1 : first;
}

// Enumerate only the annotations needed to form this declaration. A reference
// inside a body, including a recursive call, is never a dependency here.
class Dependencies {
    readonly step: TypeStep;
    private readonly parameters: NodeId | null;
    private alias: NodeId | null;
    private parameter: uint32;
    private position: uint32;
    private end: uint32;
    private results: PairIndex | null;

    constructor(step: TypeStep, syntax: Syntax) {
        const definition = syntax.definition(step.declaration.position);
        const data = syntax.production(definition);
        this.step = step;
        this.parameters = typeParameters(syntax, definition);
        this.alias = is<TypeAlias>(data) && !step.defaults ? data.target.of(definition) : null;
        this.parameter = this.parameters === null ? 0 : this.parameters.position;
        this.position = 0;
        this.end = 0;
        this.results = null;
    }

    private annotation(this: mut<Dependencies>, bindings: Bindings): NodeId | null {
        const syntax = bindings.syntax();
        const list = this.parameters;
        while (list !== null) {
            const binder = nextBinder(syntax, list, this.parameter);
            if (binder === null) {
                break;
            }
            this.parameter = binder.position + 1;
            if (this.step.defaults) {
                const written = defaultOf(syntax, binder);
                if (written !== null) {
                    return written;
                }
                continue;
            }
            const bound = bindings.staticBound(binder);
            if (bound !== null && syntax.childCount(bound) === 2) {
                return syntax.child(bound, 1);
            }
        }
        const target = this.alias;
        this.alias = null;
        return target;
    }

    next(this: mut<Dependencies>, bindings: Bindings): NodeId | null {
        const syntax = bindings.syntax();
        while (true) {
            while (this.position < this.end) {
                const suspended = this.results === null ? null : this.results.lookup(this.position, 0);
                if (suspended !== null) {
                    this.position = suspended;
                    continue;
                }
                const site = new Id<Node>(this.position);
                this.position += 1;
                const data = syntax.production(site);
                if (is<ConditionalType>(data)) {
                    // Result applications become dependencies only after selection.
                    if (this.results === null) {
                        this.results = new PairIndex();
                    }
                    this.results.insert(data.yes.of(site).position, 0, syntax.subtreeEnd(site));
                }
                if (is<Identifier>(data) && (data.role.same(typeNameRole) || data.role.same(typeHeadName))) {
                    return site;
                }
            }
            const root = this.annotation(bindings);
            if (root === null) {
                return null;
            }
            this.position = root.position;
            this.end = syntax.subtreeEnd(root);
        }
    }
}

function needed(syntax: Syntax, definition: NodeId): boolean {
    return is<TypeAlias>(syntax.production(definition)) || typeParameters(syntax, definition) !== null;
}

function hasDefaults(syntax: Syntax, definition: NodeId): boolean {
    const list = typeParameters(syntax, definition);
    for (let slot: uint32 = 0; list !== null && slot < syntax.childCount(list); slot += 1) {
        if (defaultOf(syntax, syntax.child(list, slot)) !== null) {
            return true;
        }
    }
    return false;
}

// The defaults on a circle are not in the order. An alias on one is, because a finding does not end the check.
export function typeOrder(bindings: Bindings, reports: mut<Reports>): List<TypeStep> | null {
    const syntax = bindings.syntax();
    if (reports.stopped()) {
        return null;
    }
    let order = createList<TypeStep>();
    let states = zeros(bindings.count() * 2);
    let places = new ConstructorPlaces();
    let path = createList<Dependencies>();
    for (let index: uint32 = 0; index < bindings.count() * 2; index += 1) {
        const id = bindings.declarationAt(index / 2);
        const start = new TypeStep(id, index % 2 === 1);
        const definition = bindings.definition(id);
        if (
            states.at(index) !== notVisited ||
            !needed(syntax, definition) ||
            (start.defaults && !hasDefaults(syntax, definition))
        ) {
            continue;
        }
        states.replace(index, onPath);
        appendRow(path, new Dependencies(start, syntax));
        while (rowCount(path) !== 0) {
            let frame = popRow(path);
            const from = frame.step;
            const base = indexOf(new TypeStep(from.declaration, false));
            // The defaults of a declaration can mention the declaration itself.
            if (from.defaults && states.at(base) === notVisited) {
                states.replace(base, onPath);
                appendRow(path, move(frame));
                appendRow(path, new Dependencies(new TypeStep(from.declaration, false), syntax));
                continue;
            }
            const site = frame.next(bindings);
            if (site === null) {
                if (states.at(indexOf(from)) === onPath) {
                    states.replace(indexOf(from), finished);
                    appendRow(order, from);
                }
                continue;
            }
            if (!reports.admitWork(chargeDependency, 1, syntax.span(site))) {
                return null;
            }
            appendRow(path, move(frame));
            const partial = places.leavesOut(bindings, site);
            if (bindings.staticInput(site) !== null) {
                continue;
            }
            const binding = bindings.typeTarget(site);
            if (!is<DeclaredType>(binding) || !needed(syntax, binding.site)) {
                continue;
            }
            // Even a partial application needs the target before it can use its defaults.
            const head = new TypeStep(binding.owner, false);
            const target =
                partial && states.at(indexOf(head)) !== onPath && hasDefaults(syntax, binding.site)
                    ? new TypeStep(binding.owner, true)
                    : head;
            const status = states.at(indexOf(target));
            if (status === notVisited) {
                states.replace(indexOf(target), onPath);
                appendRow(path, new Dependencies(target, syntax));
            } else if (status === onPath) {
                const first = syntax.span(bindings.nameNode(target.declaration));
                refuse(path, target, states);
                if (!reports.report(Finding.plain(issueBIND03, syntax.span(site), first))) {
                    return null;
                }
            }
        }
    }
    return move(order);
}

// The steps from the target on form a circle.
function refuse(path: List<Dependencies>, target: TypeStep, states: mut<Uint32Vector>): void {
    for (let index = rowCount(path); index > 0; index -= 1) {
        const step = rowAt(path, index - 1).step;
        if (step.defaults) {
            states.replace(indexOf(step), refused);
        }
        if (indexOf(step) === indexOf(target)) {
            return;
        }
    }
}
