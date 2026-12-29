import { type TypeId, Variable } from "../../types/rows/type-rows.js";
import { is, Error, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { GroupedType, TypeSequence, UnionType } from "../../syntax/nodes/type-syntax.js";
import {
    Primitive,
    primitiveSelfType,
    type StaticAtom,
    staticIntegerArgument,
    typeHeadName,
    typeNameRole,
} from "../../syntax/tokens/leaves.js";
import { Identifier } from "../../syntax/nodes/production.js";
import { contractInterface, sequenceRecord } from "../../syntax/tokens/declaration-roles.js";
import { Contract as Aggregate, TypeAlias } from "../../syntax/nodes/declaration.js";
import { boundAt, boundCount, entriesOf, requiredOf, writtenCount } from "../../names/bindings/arguments.js";
import { typeParameters, headOf } from "../../names/bindings/inputs.js";
import { typeSource, StaticInput, TypeBinder } from "../../names/declarations/symbol.js";
import { issueBIND01, issueKIND01, issueKIND02 } from "../../diagnostics/codes.js";
import { Id } from "../../base/identity/id.js";
import { chargeLiteral } from "../../diagnostics/dimensions.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { kindVariable } from "../../types/domains/domains.js";
import { grantsTransfer } from "../../types/relations/relations.js";
import { type TransferCapability } from "../../names/declarations/standard.js";
import { appendRow, createList, type List } from "../../platform/list.js";
import { type DeclarationId } from "../../names/declarations/declaration.js";
import { type NodeId, type Node } from "../../syntax/nodes/node.js";
import { Finding } from "../../diagnostics/finding.js";
import { type Reports } from "../../diagnostics/reports.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { Types } from "../../types/formation/formation.js";
import { Literal, positiveWord, readLiteral } from "../../types/domains/literals.js";

function readArity(bindings: Bindings, bound: NodeId, reports: mut<Reports>): uint32 {
    const syntax = bindings.syntax();
    const head = headOf(syntax, bound);
    const binding = bindings.coreType(head);
    if (binding === null) {
        return 0;
    }
    if (binding.isConstructorBound() && syntax.childCount(bound) === 2) {
        const argument = syntax.child(bound, 1);
        const literal = syntax.production(argument);
        if (is<StaticAtom>(literal) && literal.same(staticIntegerArgument)) {
            const span = syntax.span(argument);
            if (!reports.admitWork(chargeLiteral, span.end() - span.start(), span)) {
                return 0;
            }
            let value = new Literal(false);
            if (readLiteral(value, syntax.fileOf(argument).parsed.unit().text(), span.start(), span.end())) {
                const arity = positiveWord(value);
                if (arity !== null) {
                    return arity;
                }
            }
        }
    }
    reports.report(Finding.plain(issueKIND01, syntax.span(bound), null));
    return 0;
}

// Whether an entry names no type parameter and no `this`. False if no finding is taken any more.
function closedEntry(bindings: Bindings, entry: NodeId, reports: mut<Reports>): boolean {
    const syntax = bindings.syntax();
    for (let position = entry.position; position < syntax.subtreeEnd(entry); position += 1) {
        const node = new Id<Node>(position);
        const data = syntax.production(node);
        const self = is<Primitive>(data) && data.same(primitiveSelfType);
        const named = is<Identifier>(data) && (data.role.same(typeNameRole) || data.role.same(typeHeadName));
        if (!self && (!named || !is<TypeBinder>(bindings.sourceType(node)))) {
            continue;
        }
        if (!reports.report(Finding.plain(issueKIND01, syntax.span(node), null))) {
            return false;
        }
    }
    return true;
}

// A type parameter, an entry of `typefn<[A, B]>`, or the list of its entries with the position of the first one.
class BoundPlace implements ImplicitlyCopyable {
    readonly owner: DeclarationId;
    readonly position: uint32;
    readonly binder: NodeId;
    readonly entry: boolean;

    constructor(owner: DeclarationId, position: uint32, binder: NodeId, entry: boolean) {
        this.owner = owner;
        this.position = position;
        this.binder = binder;
        this.entry = entry;
    }
}

// The arguments of a type parameter for a type constructor, as in `F<X>`.
export class ConstructorUse implements ImplicitlyCopyable {
    readonly target: NodeId;
    readonly binder: NodeId;
    readonly parameter: Variable;

    constructor(target: NodeId, binder: NodeId, parameter: Variable) {
        this.target = target;
        this.binder = binder;
        this.parameter = parameter;
    }
}

// The arguments that a use writes, or the default of one parameter.
export class Application implements ImplicitlyCopyable {
    readonly owner: DeclarationId;
    readonly target: NodeId;
    // The parameter whose default is the target.
    private readonly slot: uint32 | null;

    constructor(owner: DeclarationId, target: NodeId, slot: uint32 | null) {
        this.owner = owner;
        this.target = target;
        this.slot = slot;
    }

    // The arguments that are written here, from the first to before the last.
    first(): uint32 {
        return this.slot ?? 0;
    }
    last(syntax: Syntax): uint32 {
        return this.slot === null ? writtenCount(syntax, this.target) : this.slot + 1;
    }
    site(syntax: Syntax, slot: uint32): NodeId {
        return this.slot === null ? syntax.child(this.target, slot + 1) : this.target;
    }
}

export class Kinds {
    applications: List<Application | ConstructorUse>;
    private constrained: PairIndex;
    private first: PairIndex;
    private arguments: PairIndex;
    private shapes: PairIndex;
    private declarations: PairIndex;
    private restricted: PairIndex;
    private requests: PairIndex;
    private statics: PairIndex;

    constructor() {
        this.applications = createList<Application | ConstructorUse>();
        this.constrained = new PairIndex();
        this.first = new PairIndex();
        this.arguments = new PairIndex();
        this.shapes = new PairIndex();
        this.declarations = new PairIndex();
        this.restricted = new PairIndex();
        this.requests = new PairIndex();
        this.statics = new PairIndex();
    }

    private extend(this: mut<Kinds>, shape: uint32, arity: uint32, domain: TypeId | null): uint32 {
        const next = this.arguments.count();
        const input = this.arguments.insert(arity, domain === null ? 0 : domain.position + 1, next) ?? next;
        const step = this.shapes.count() + 1;
        return this.shapes.insert(shape, input, step) ?? step;
    }

    // A bound that is no name of the language: a record type, a union, the name of an alias or that of an interface. False if no finding is
    // taken any more.
    private declared(
        this: mut<Kinds>,
        bindings: Bindings,
        owner: DeclarationId,
        bound: NodeId,
        reports: mut<Reports>,
    ): boolean {
        const syntax = bindings.syntax();
        const form = syntax.production(bound);
        const source = bindings.sourceType(headOf(syntax, bound));
        const declaration = source === null ? null : syntax.production(typeSource(source).site);
        // Only the formed type says whether an alias is a record, and whether a union consists of scalars.
        if (
            is<UnionType>(form) ||
            (is<TypeSequence>(form) && form.role.same(sequenceRecord)) ||
            is<TypeAlias>(declaration) ||
            (is<Aggregate>(declaration) && declaration.role.same(contractInterface))
        ) {
            this.constrained.insert(owner.position, 0, 0);
        } else if (is<Primitive>(form) || declaration !== null) {
            return reports.report(Finding.plain(issueKIND01, syntax.span(bound), null));
        }
        return true;
    }

    // The bounds of one parameter, or those of an entry.
    private bounded(
        this: mut<Kinds>,
        bindings: Bindings,
        types: mut<Types>,
        place: BoundPlace,
        reports: mut<Reports>,
    ): boolean {
        const syntax = bindings.syntax();
        const owner = place.owner;
        const bounds = boundCount(syntax, place.binder);
        const alone = bounds === 1 && !place.entry;
        let transfer: TransferCapability | null = null;
        for (let index: uint32 = 0; index < bounds; index += 1) {
            const bound = boundAt(syntax, place.binder, index);
            const head = headOf(syntax, bound);
            const role = bindings.coreType(head);
            if (role === null) {
                if (this.declared(bindings, owner, bound, reports)) {
                    continue;
                }
                return false;
            }
            // `readArity` and the static domains have them.
            if (alone && (role.isComptimeOperation() || role.isConstructorBound())) {
                continue;
            }
            if (role.operatorRequirement() !== null) {
                // Contracts form both argument types together once all binders are known.
                continue;
            }
            if (!role.isCapability() || head.position !== bound.position) {
                if (!reports.report(Finding.plain(issueKIND01, syntax.span(bound), null))) {
                    return false;
                }
                continue;
            }
            const previous = this.first.insert(place.binder.position, role.id.position, head.position);
            if (
                previous !== null &&
                !reports.report(Finding.plain(issueBIND01, syntax.span(head), syntax.span(new Id<Node>(previous))))
            ) {
                return false;
            }
            if (role.isNonNull()) {
                this.constrained.insert(owner.position, 0, 0);
                types.bounds.declareNonNull(owner, place.position);
                continue;
            }
            if (role.isPlain()) {
                this.constrained.insert(owner.position, 0, 0);
                types.bounds.declarePlain(owner, place.position);
                continue;
            }
            const thread = role.threadRequirement();
            if (thread !== null) {
                this.constrained.insert(owner.position, 0, 0);
                types.bounds.declareThread(owner, place.position, thread);
                continue;
            }
            const requirement = role.transferRequirement();
            if (requirement !== null && !grantsTransfer(transfer, requirement)) {
                transfer = requirement;
            }
        }
        if (transfer !== null) {
            this.constrained.insert(owner.position, 0, 0);
            types.bounds.declareTransfer(owner, place.position, transfer);
        }
        return true;
    }

    // The entries of `typefn<[A, B]>`, whose hidden parameters start at this position. Gives their number, and zero after a finding.
    private entries(
        this: mut<Kinds>,
        bindings: Bindings,
        types: mut<Types>,
        place: BoundPlace,
        reports: mut<Reports>,
    ): uint32 {
        const syntax = bindings.syntax();
        const count = syntax.childCount(place.binder);
        const before = reports.findingCount();
        let some = false;
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            const entry = syntax.child(place.binder, slot);
            if (boundCount(syntax, entry) !== 0) {
                some = true;
            }
            if (
                !closedEntry(bindings, entry, reports) ||
                !this.bounded(bindings, types, new BoundPlace(place.owner, place.position + slot, entry, true), reports)
            ) {
                return 0;
            }
        }
        if (!some) {
            reports.report(Finding.plain(issueKIND01, syntax.span(place.binder), null));
        }
        return reports.findingCount() === before ? count : 0;
    }

    declare(
        this: mut<Kinds>,
        bindings: Bindings,
        types: mut<Types>,
        owner: DeclarationId,
        reports: mut<Reports>,
    ): boolean {
        const syntax = bindings.syntax();
        const parameters = typeParameters(syntax, bindings.definition(owner));
        if (parameters === null) {
            return true;
        }
        let shape: uint32 = 0;
        let hidden = syntax.childCount(parameters);
        for (let position: uint32 = 0; position < syntax.childCount(parameters); position += 1) {
            const binder = syntax.child(parameters, position);
            let arity: uint32 = 0;
            const list = entriesOf(syntax, binder);
            if (boundCount(syntax, binder) !== 0) {
                this.restricted.insert(owner.position, 0, 0);
                if (!this.bounded(bindings, types, new BoundPlace(owner, position, binder, false), reports)) {
                    return false;
                }
                const bound = boundAt(syntax, binder, 0);
                const role = boundCount(syntax, binder) === 1 ? bindings.coreType(headOf(syntax, bound)) : null;
                if (role !== null && (role.isComptimeOperation() || role.isConstructorBound())) {
                    types.bounds.declareNonType(owner);
                }
                if (role !== null && role.isConstructorBound()) {
                    arity =
                        list === null
                            ? readArity(bindings, bound, reports)
                            : this.entries(bindings, types, new BoundPlace(owner, hidden, list, true), reports);
                    if (reports.stopped()) {
                        return false;
                    }
                }
                if (arity > 0) {
                    this.constrained.insert(owner.position, 0, 0);
                    types.bounds.declareKind(owner, position, arity);
                    if (list !== null) {
                        types.bounds.declareEntries(owner, position, hidden);
                    }
                }
            }
            if (list !== null) {
                hidden += syntax.childCount(list);
            }
            shape = this.extend(shape, arity, types.bounds.binderDomain(owner, position));
        }
        this.declarations.insert(owner.position, 0, shape);
        return true;
    }

    shape(owner: DeclarationId): uint32 {
        return this.declarations.lookup(owner.position, 0) ?? 0;
    }

    expect(
        this: mut<Kinds>,
        syntax: Syntax,
        types: Types,
        target: NodeId,
        owner: DeclarationId,
        reports: mut<Reports>,
    ): boolean {
        if (this.restricted.lookup(owner.position, 0) === null) {
            return true;
        }
        const parameters = typeParameters(syntax, syntax.definition(owner.position));
        if (parameters === null) {
            throw new Error("Missing kind parameters");
        }
        const count = writtenCount(syntax, target);
        if (count > syntax.childCount(parameters) || count < requiredOf(syntax, parameters)) {
            return true;
        }
        if (this.constrained.lookup(owner.position, 0) !== null) {
            appendRow<Application | ConstructorUse>(this.applications, new Application(owner, target, null));
        }
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            if (types.bounds.binderDomain(owner, slot) !== null) {
                this.statics.insert(
                    syntax.child(target, slot + 1).position,
                    0,
                    syntax.child(parameters, slot).position,
                );
                continue;
            }
            const arity = types.bounds.binderArity(owner, slot);
            if (arity === 0) {
                continue;
            }
            const binder = syntax.child(parameters, slot);
            let site = syntax.child(target, slot + 1);
            while (is<GroupedType>(syntax.production(site))) {
                site = syntax.child(site, 0);
            }
            const name = syntax.production(site);
            if (is<Identifier>(name) && name.role.same(typeNameRole)) {
                this.requests.insert(site.position, 0, binder.position);
            } else if (
                !reports.report(Finding.difference(issueKIND02, syntax.span(site), syntax.span(binder), arity, 0))
            ) {
                return false;
            }
        }
        return true;
    }

    // The default of a parameter stands where an argument for it can stand.
    expectDefault(this: mut<Kinds>, bindings: Bindings, binder: NodeId, application: Application): void {
        if (bindings.staticBound(binder) !== null) {
            this.statics.insert(application.target.position, 0, binder.position);
        }
        if (this.constrained.lookup(application.owner.position, 0) !== null) {
            appendRow<Application | ConstructorUse>(this.applications, application);
        }
    }

    staticBinder(node: NodeId): StaticInput | null {
        const index = this.statics.lookup(node.position, 0);
        return index === null ? null : new StaticInput(new Id<Node>(index));
    }

    binder(node: NodeId): NodeId | null {
        const index = this.requests.lookup(node.position, 0);
        return index === null ? null : new Id<Node>(index);
    }

    // `F<X>`. In a text of `code` the name `F` stands for a class. False if no finding is taken any more.
    apply(
        this: mut<Kinds>,
        syntax: Syntax,
        types: Types,
        use: ConstructorUse,
        constructor: TypeId,
        reports: mut<Reports>,
    ): boolean {
        if (!types.kind(constructor).same(kindVariable)) {
            return (
                types.constructorArity(constructor) === 0 ||
                this.expect(syntax, types, use.target, types.constructorInfo(constructor).declaration, reports)
            );
        }
        if (types.bounds.hasEntries(use.parameter.declaration, use.parameter.position)) {
            appendRow<Application | ConstructorUse>(this.applications, use);
        }
        return true;
    }
}
