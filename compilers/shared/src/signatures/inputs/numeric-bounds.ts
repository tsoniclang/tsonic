import { IdList } from "../../base/identity/list.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { chargeHeaders } from "../../diagnostics/dimensions.js";
import type { Reports } from "../../diagnostics/reports.js";
import { boundAt, boundCount, entriesOf, requiredCount, writtenCount } from "../../names/bindings/arguments.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { headOf, typeParameterCount, typeParameters } from "../../names/bindings/inputs.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type DeclaredType, TypeBinder } from "../../names/declarations/symbol.js";
import type { TypeStep } from "../../names/resolution/type-order.js";
import {
    type borrow,
    is,
    type ImplicitlyCopyable,
    move,
    type mut,
    type owned,
    type uint32,
} from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import { TypeAlias } from "../../syntax/nodes/declaration.js";
import {
    Primitive,
    primitiveNeverType,
    primitiveBooleanType,
    primitiveStringType,
} from "../../syntax/tokens/leaves.js";
import type { Node, NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { GroupedType, TypeApplication, UnionType } from "../../syntax/nodes/type-syntax.js";
import { kindBoolean, kindString, scalarDomain } from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import { noScalars, ScalarSet } from "../../types/builtins/open-numbers.js";
import type { OriginLayouts } from "../../types/rows/origins.js";
import { Variable } from "../../types/rows/type-rows.js";
import { givenAt } from "./loan-contents.js";

// An alias that the bound names, with the node of its arguments and the frame in which they stand. Zero is the bound itself, and
// other frames are counted from one.
class Frame implements ImplicitlyCopyable {
    readonly owner: DeclarationId;
    readonly application: NodeId;
    readonly outer: uint32;
    // The place of the text that is read in the frame: the alias, or the defaults of its parameters.
    readonly rank: uint32;

    constructor(owner: DeclarationId, application: NodeId, outer: uint32, rank: uint32) {
        this.owner = owner;
        this.application = application;
        this.outer = outer;
        this.rank = rank;
    }
}

// Resolves the names in one bound before any type is formed. Formation reports malformed applications later.
class Members {
    private frames: List<Frame>;
    private nodes: IdList<Node>;
    // The frame of each node.
    private places: Uint32Vector;
    // The place of each alias, and behind them that of its defaults, in the order in which one that is named comes before the one
    // that names it.
    private readonly ranks: borrow<Uint32Vector, ranks>;

    constructor(ranks: Uint32Vector) {
        this.ranks = ranks;
        this.frames = createList<Frame>();
        this.nodes = new IdList<Node>();
        this.places = new Uint32Vector(0xffff_ffff);
    }

    private ask(this: mut<Members>, node: NodeId, frame: uint32): void {
        this.nodes.append(node);
        this.places.append(frame);
    }

    private at(frame: uint32): Frame {
        return rowAt(this.frames, frame - 1);
    }

    // The alias that a name in this frame stands for. Null for everything else. An alias that names itself has a finding already.
    private alias(syntax: Syntax, target: DeclaredType, frame: uint32): DeclaredType | null {
        if (!is<TypeAlias>(syntax.production(target.site))) {
            return null;
        }
        const last = frame === 0 ? null : this.at(frame);
        return last === null || this.ranks.at(target.owner.position) < last.rank ? target : null;
    }

    // The alias that is applied at this node. A type parameter for a type constructor stands for the name that was given for it.
    private applied(bindings: Bindings, node: NodeId, from: uint32): DeclaredType | null {
        const syntax = bindings.syntax();
        let name = headOf(syntax, node);
        let place = from;
        while (true) {
            const target = bindings.sourceType(name);
            if (target === null) {
                return null;
            }
            if (!is<TypeBinder>(target)) {
                return this.alias(syntax, target, place);
            }
            if (place === 0) {
                return null;
            }
            const frame: Frame = this.at(place);
            if (
                !frame.owner.same(target.declaration.owner) ||
                target.position >= writtenCount(syntax, frame.application)
            ) {
                return null;
            }
            name = syntax.child(frame.application, target.position + 1);
            place = frame.outer;
        }
    }

    // Continue through an alias or its parameter. False for a name that cannot be expanded here.
    private name(this: mut<Members>, bindings: Bindings, layouts: OriginLayouts, node: NodeId, from: uint32): boolean {
        const syntax = bindings.syntax();
        const count = writtenCount(syntax, node);
        const head = bindings.sourceType(headOf(syntax, node));
        if (is<TypeBinder>(head) && count === 0) {
            if (from === 0) {
                return false;
            }
            const frame: Frame = this.at(from);
            if (!frame.owner.same(head.declaration.owner)) {
                return false;
            }
            const given = givenAt(syntax, layouts, frame.application, head.declaration.site, head.position);
            if (given === null) {
                return false;
            }
            if (given.omitted) {
                const rank = this.ranks.at(frame.owner.position + this.ranks.count() / 2);
                appendRow(this.frames, new Frame(frame.owner, frame.application, frame.outer, rank));
            }
            const inside = given.omitted ? rowCount(this.frames) : frame.outer;
            this.ask(given.node, inside);
            return true;
        }
        const target = this.applied(bindings, node, from);
        if (
            target === null ||
            count > typeParameterCount(syntax, target.site) ||
            count < requiredCount(syntax, target.site)
        ) {
            return false;
        }
        const declaration = syntax.production(target.site);
        if (!is<TypeAlias>(declaration)) {
            return false;
        }
        appendRow(this.frames, new Frame(target.owner, node, from, this.ranks.at(target.owner.position)));
        const inside = rowCount(this.frames);
        this.ask(declaration.target.of(target.site), inside);
        return true;
    }

    // Only a bare parameter after expansion acquires the result constraint. In particular,
    // an argument that a class never stores need not be independent.
    result(
        this: mut<Members>,
        bindings: Bindings,
        layouts: OriginLayouts,
        output: NodeId,
        reports: mut<Reports>,
    ): TypeBinder | null {
        const syntax = bindings.syntax();
        this.ask(output, 0);
        while (this.nodes.count() !== 0) {
            const node = this.nodes.pop();
            const frame = this.places.pop();
            if (!reports.admitWork(chargeHeaders, 1, syntax.span(node))) {
                return null;
            }
            if (is<GroupedType>(syntax.production(node))) {
                this.ask(syntax.child(node, 0), frame);
            } else {
                const name = bindings.sourceType(node);
                if (frame === 0 && is<TypeBinder>(name)) {
                    return name;
                }
                if (!this.name(bindings, layouts, node, frame)) {
                    return null;
                }
            }
        }
        return null;
    }

    read(
        this: mut<Members>,
        bindings: Bindings,
        layouts: OriginLayouts,
        bound: NodeId,
        reports: mut<Reports>,
    ): ScalarSet | null {
        const syntax = bindings.syntax();
        let result = noScalars;
        this.ask(bound, 0);
        while (this.nodes.count() !== 0) {
            const node = this.nodes.pop();
            const frame = this.places.pop();
            if (!reports.admitWork(chargeHeaders, 1, syntax.span(node))) {
                return null;
            }
            const data = syntax.production(node);
            if (is<GroupedType>(data)) {
                this.ask(syntax.child(node, 0), frame);
            } else if (is<UnionType>(data)) {
                for (let slot: uint32 = 0; slot < syntax.childCount(node); slot += 1) {
                    this.ask(syntax.child(node, slot), frame);
                }
            } else if (is<Primitive>(data)) {
                if (data.same(primitiveNeverType)) {
                    continue;
                }
                if (!data.same(primitiveBooleanType) && !data.same(primitiveStringType)) {
                    return null;
                }
                const member = ScalarSet.member(data.same(primitiveBooleanType) ? kindBoolean : kindString);
                if (member === null) {
                    return null;
                }
                result = result.withMembers(member);
            } else {
                const core = bindings.coreType(headOf(syntax, node));
                if (core !== null) {
                    if (!core.isScalar() || is<TypeApplication>(data)) {
                        return null;
                    }
                    result = result.joined(scalarDomain(core));
                } else if (!this.name(bindings, layouts, node, frame)) {
                    return null;
                }
            }
        }
        return result;
    }
}

// Finds the sets of type parameters and of the entries of `typefn<[A, B]>`.
class Sets {
    private readonly ranks: Uint32Vector;

    constructor(ranks: owned<Uint32Vector>) {
        this.ranks = move(ranks);
    }

    // False if the work is refused.
    declare(
        bindings: Bindings,
        binder: NodeId,
        parameter: Variable,
        types: mut<Types>,
        reports: mut<Reports>,
    ): boolean {
        const syntax = bindings.syntax();
        const count = boundCount(syntax, binder);
        for (let index: uint32 = 0; index < count; index += 1) {
            const claim = boundAt(syntax, binder, index);
            const role = bindings.coreType(headOf(syntax, claim));
            if (role === null) {
                continue;
            }
            const arity = writtenCount(syntax, claim);
            if (role.isPlain() || (role.operatorRequirement() !== null && arity === 0)) {
                types.layouts.declareLoanless(parameter.declaration, parameter.position);
            } else if (role.operatorRequirement() !== null && arity === 2) {
                let aliases = new Members(this.ranks);
                const result = aliases.result(bindings, types.layouts, syntax.child(claim, 2), reports);
                if (reports.stopped()) {
                    return false;
                }
                if (result !== null && result.declaration.owner.same(parameter.declaration)) {
                    types.layouts.declareLoanless(parameter.declaration, result.position);
                }
            }
        }
        if (count !== 1) {
            return true;
        }
        let members = new Members(this.ranks);
        const set = members.read(bindings, types.layouts, boundAt(syntax, binder, 0), reports);
        if (reports.stopped()) {
            return false;
        }
        if (set === null || !set.several()) {
            return true;
        }
        types.bounds.declareNumbers(parameter.declaration, parameter.position, set);
        types.layouts.declareLoanless(parameter.declaration, parameter.position);
        return true;
    }
}

// Finds scalar sets and parameters that cannot carry loans. The remaining bounds are formed with the signatures.
export function declareNumbers(
    bindings: Bindings,
    order: List<TypeStep>,
    types: mut<Types>,
    reports: mut<Reports>,
): boolean {
    const syntax = bindings.syntax();
    let ranks = zeros(bindings.count() * 2);
    for (let rank: uint32 = 0; rank < rowCount(order); rank += 1) {
        const step = rowAt(order, rank);
        const place = step.declaration.position;
        ranks.replace(step.defaults ? place + bindings.count() : place, rank);
    }
    const sets = new Sets(move(ranks));
    for (let position: uint32 = 0; position < bindings.count(); position += 1) {
        const owner = bindings.declarationAt(position);
        const parameters = typeParameters(syntax, bindings.definition(owner));
        if (parameters === null) {
            continue;
        }
        let hidden = syntax.childCount(parameters);
        for (let slot: uint32 = 0; slot < syntax.childCount(parameters); slot += 1) {
            const binder = syntax.child(parameters, slot);
            if (!sets.declare(bindings, binder, new Variable(owner, slot, false), types, reports)) {
                return false;
            }
            const list = entriesOf(syntax, binder);
            if (list === null) {
                continue;
            }
            for (let entry: uint32 = 0; entry < syntax.childCount(list); entry += 1) {
                const parameter = new Variable(owner, hidden + entry, false);
                if (!sets.declare(bindings, syntax.child(list, entry), parameter, types, reports)) {
                    return false;
                }
            }
            hidden += syntax.childCount(list);
        }
    }
    return true;
}
