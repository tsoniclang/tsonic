import { IdList } from "../base/id-list.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import { chargeHeaders } from "../diagnostics/dimensions.js";
import type { Reports } from "../diagnostics/reports.js";
import type { DeclarationId } from "../names/declaration.js";
import { headOf, typeParameterCount, typeParameters } from "../names/inputs.js";
import type { Bindings } from "../names/scopes.js";
import { TypeBinder } from "../names/symbol.js";
import { Error, is, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../platform/list.js";
import { TypeAlias } from "../syntax/declaration.js";
import { Primitive, primitiveNeverType } from "../syntax/leaves.js";
import type { Node, NodeId } from "../syntax/node.js";
import { GroupedType, TypeApplication, UnionType } from "../syntax/type-syntax.js";
import { scalarDomain } from "../types/domains.js";
import type { Types } from "../types/formation.js";
import { noNumbers, type NumberSet } from "../types/open-numbers.js";

// An alias that the bound names, with the node of its arguments and the frame in which they stand. Zero is the bound itself, and
// other frames are counted from one.
class Frame implements ImplicitlyCopyable {
    readonly owner: DeclarationId;
    readonly application: NodeId;
    readonly outer: uint32;

    constructor(owner: DeclarationId, application: NodeId, outer: uint32) {
        this.owner = owner;
        this.application = application;
        this.outer = outer;
    }
}

// Reads the bound of one type parameter before any type is formed. What is no numeric type makes the answer null, also if it has
// an error that is reported later.
class Members {
    private frames: List<Frame>;
    private nodes: IdList<Node>;
    // The frame of each node.
    private places: Uint32Vector;

    constructor() {
        this.frames = createList<Frame>();
        this.nodes = new IdList<Node>();
        this.places = new Uint32Vector(0xffff_ffff);
    }

    private ask(this: mut<Members>, node: NodeId, frame: uint32): void {
        this.nodes.append(node);
        this.places.append(frame);
    }

    private at(frame: uint32): Frame { return rowAt(this.frames, frame - 1); }

    private enters(owner: DeclarationId, from: uint32): boolean {
        let frame = from;
        while (frame !== 0) {
            if (this.at(frame).owner.same(owner)) return true;
            frame = this.at(frame).outer;
        }
        return false;
    }

    // What a name stands for. False if that is no numeric type.
    private name(this: mut<Members>, bindings: Bindings, node: NodeId, from: uint32): boolean {
        const syntax = bindings.syntax();
        const target = bindings.sourceType(headOf(syntax, node));
        if (target === null) return false;
        const count: uint32 = is<TypeApplication>(syntax.production(node)) ? syntax.childCount(node) - 1 : 0;
        if (is<TypeBinder>(target)) {
            if (from === 0 || count !== 0) return false;
            const frame: Frame = this.at(from);
            if (!frame.owner.same(target.declaration.owner)) return false;
            this.ask(syntax.child(frame.application, target.position + 1), frame.outer);
            return true;
        }
        const declaration = syntax.production(target.site);
        if (!is<TypeAlias>(declaration) || this.enters(target.owner, from)) return false;
        if (count !== typeParameterCount(syntax, target.site)) return false;
        appendRow(this.frames, new Frame(target.owner, node, from));
        const inside = rowCount(this.frames);
        this.ask(declaration.target.of(target.site), inside);
        return true;
    }

    read(this: mut<Members>, bindings: Bindings, bound: NodeId, reports: mut<Reports>): NumberSet | null {
        const syntax = bindings.syntax();
        let result = noNumbers;
        this.ask(bound, 0);
        while (this.nodes.count() !== 0) {
            const node = this.nodes.pop();
            const frame = this.places.pop();
            if (!reports.admitWork(chargeHeaders, 1, syntax.span(node))) return null;
            const data = syntax.production(node);
            if (is<GroupedType>(data)) this.ask(syntax.child(node, 0), frame);
            else if (is<UnionType>(data)) {
                for (let slot: uint32 = 0; slot < syntax.childCount(node); slot += 1) this.ask(syntax.child(node, slot), frame);
            } else if (is<Primitive>(data)) {
                if (!data.same(primitiveNeverType)) return null;
            } else {
                const core = bindings.coreType(headOf(syntax, node));
                if (core !== null) {
                    if (!core.isScalar() || is<TypeApplication>(data)) return null;
                    result = result.joined(scalarDomain(core));
                } else if (!this.name(bindings, node, frame)) return null;
            }
        }
        return result;
    }
}

// Finds the type parameters whose bound is a union of numeric types. The rest of what a bound can be is formed with the
// signatures. False if the work is refused.
export function declareNumbers(bindings: Bindings, types: mut<Types>, reports: mut<Reports>): boolean {
    const syntax = bindings.syntax();
    for (let position: uint32 = 0; position < bindings.count(); position += 1) {
        const owner = bindings.declarationAt(position);
        const parameters = typeParameters(syntax, bindings.definition(owner));
        if (parameters === null) continue;
        for (let slot: uint32 = 0; slot < syntax.childCount(parameters); slot += 1) {
            const binder = syntax.child(parameters, slot);
            if (syntax.childCount(binder) !== 2) continue;
            let members = new Members();
            const set = members.read(bindings, syntax.child(binder, 1), reports);
            if (reports.stopped()) return false;
            if (set === null || !set.several()) continue;
            types.bounds.declareNumbers(owner, slot, set);
            types.layouts.declareLoanless(owner, slot);
        }
    }
    return true;
}
