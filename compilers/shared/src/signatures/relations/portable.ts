// Part 13 §4. Every public common export must have a portable signature, even without a replacement.
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { Graph } from "../../base/order/graph.js";
import { issueLINK08 } from "../../diagnostics/codes.js";
import { chargeRelation } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { typeParameters } from "../../names/bindings/inputs.js";
import { type Declaration, type DeclarationId, spelling } from "../../names/declarations/declaration.js";
import { DeclaredType, Family, firstSource } from "../../names/declarations/symbol.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { is, type mut, type uint32 } from "../../platform/core.js";
import type { Node, NodeId } from "../../syntax/nodes/node.js";
import {
    children,
    singleChild,
    StaticCalculation,
    SelectedCall,
    type TypeRange,
    ClassType,
    ConstructorType,
    InterfaceType,
    type TypeId,
    type TypeRow,
    Variable,
} from "../../types/rows/type-rows.js";
import { ConstructorInput, StaticInput } from "../../types/formation/bounds.js";
import { rowAt, rowCount } from "../../platform/list.js";
import type { Headers } from "../contracts/completed.js";
import {
    AliasHeader,
    CallableHeader,
    ClassHeader,
    ConstantHeader,
    FieldHeader,
    InterfaceHeader,
} from "../types/publication.js";
import { publicMember } from "./form.js";

// Declarations precede types. A dependency points back to each signature that uses it.
// Carry one native declaration back through cycles and report once per exported name.
class Surface {
    private readonly base: uint32;
    private uses: Graph;
    private pending: Uint32Vector;
    private seen: Uint32Vector;
    private origins: Uint32Vector;
    private native: Uint32Vector;
    private sites: IdList<Node>;
    private roots: IdList<Declaration>;

    constructor(declarations: uint32, types: uint32) {
        this.base = declarations;
        const count = declarations + types;
        this.uses = new Graph(count);
        this.pending = new Uint32Vector(count);
        this.seen = zeros(count);
        this.origins = zeros(count);
        this.native = new Uint32Vector(count);
        this.sites = new IdList<Node>();
        this.roots = new IdList<Declaration>();
    }

    private visit(this: mut<Surface>, node: uint32): void {
        if (this.seen.at(node) !== 0) {
            return;
        }
        this.seen.replace(node, 1);
        this.pending.append(node);
    }

    private dependency(this: mut<Surface>, user: uint32, node: uint32): void {
        this.uses.connect(node, user);
        this.visit(node);
    }

    private type(this: mut<Surface>, user: uint32, type: TypeId | null): void {
        if (type === null) {
            return;
        }
        const node = this.base + type.position;
        this.dependency(user, node);
    }

    private root(this: mut<Surface>, site: NodeId, owner: DeclarationId | null): void {
        if (owner === null) {
            return;
        }
        this.sites.append(site);
        this.roots.append(owner);
        this.visit(owner.position);
    }

    collect(this: mut<Surface>, bindings: Bindings, file: uint32): void {
        const source = bindings.syntax().file(file);
        for (let word: uint32 = 0; word < source.parsed.rows.words.count(); word += 1) {
            const name = new Id<string>(source.nameBase + word);
            const site = bindings.exportSite(name);
            if (site === null) {
                continue;
            }
            const type = bindings.exportedType(name);
            if (is<DeclaredType>(type)) {
                this.root(site, type.owner);
            }
            const value = bindings.exportedValue(name);
            if (is<Family>(value)) {
                for (let i: uint32 = 0; i < value.count(); i += 1) {
                    this.root(site, bindings.overload(value, i));
                }
            } else {
                this.root(site, firstSource(value));
            }
        }
    }

    private parameters(this: mut<Surface>, bindings: Bindings, headers: Headers, owner: DeclarationId): void {
        const syntax = bindings.syntax();
        const list = typeParameters(syntax, bindings.definition(owner));
        if (list === null) {
            return;
        }
        for (let slot: uint32 = 0; slot < syntax.childCount(list); slot += 1) {
            this.type(owner.position, headers.typeAt(syntax.child(list, slot)));
        }
    }

    private declaration(this: mut<Surface>, bindings: Bindings, headers: Headers, owner: DeclarationId): void {
        const node = owner.position;
        const header = headers.at(owner);
        const syntax = bindings.syntax();
        if (
            is<ClassHeader | InterfaceHeader>(header) &&
            syntax.fileOf(bindings.definition(owner)).parsed.unit().described()
        ) {
            this.origins.replace(node, node + 1);
            this.native.append(node);
            return;
        }
        this.parameters(bindings, headers, owner);
        if (is<CallableHeader>(header)) {
            this.type(node, header.signature);
        } else if (is<AliasHeader>(header)) {
            this.type(node, header.target);
        } else if (is<FieldHeader>(header)) {
            this.type(node, header.type);
        } else if (is<ConstantHeader>(header)) {
            this.type(node, header.type);
        } else if (is<ClassHeader | InterfaceHeader>(header)) {
            if (is<ClassHeader>(header)) {
                this.type(node, header.type);
            } else {
                this.type(node, header.self);
            }
            for (let i = node + 1; i < bindings.count() && syntax.belongsTo(i, node); i += 1) {
                if (publicMember(bindings, bindings.declarationAt(i))) {
                    this.dependency(node, i);
                }
            }
        }
    }

    private variable(this: mut<Surface>, headers: Headers, node: uint32, variable: Variable): void {
        const types = headers.types();
        const owner = variable.declaration;
        const slot = variable.position;
        const domain = types.bounds.domain(owner, slot);
        if (is<StaticInput>(domain)) {
            this.type(node, domain.domain);
        } else if (is<ConstructorInput>(domain)) {
            this.type(node, domain.promise);
            this.range(headers, node, domain.entries);
        }
        this.type(node, types.bounds.defaultType(owner, slot));
        const formal = types.parameterAt(owner, slot);
        if (formal !== null) {
            const conditions = types.bounds.conditions(formal);
            for (let i: uint32 = 0; i < rowCount(conditions); i += 1) {
                this.type(node, rowAt(conditions, i).predicate);
            }
        }
    }

    private range(this: mut<Surface>, headers: Headers, node: uint32, parts: TypeRange): void {
        for (let slot: uint32 = 0; slot < parts.count; slot += 1) {
            this.type(node, headers.types().argument(parts, slot));
        }
    }

    private contents(this: mut<Surface>, headers: Headers, node: uint32): void {
        const types = headers.types();
        const type = new Id<TypeRow>(node - this.base);
        const shape = types.at(type).shape;
        if (is<ClassType>(shape)) {
            this.dependency(node, shape.declaration.position);
        } else if (is<InterfaceType>(shape)) {
            this.dependency(node, shape.declaration.position);
        } else if (is<ConstructorType>(shape)) {
            this.dependency(node, shape.declaration.position);
            this.range(headers, node, shape.entries);
        } else if (is<Variable>(shape)) {
            this.variable(headers, node, shape);
        } else if (is<StaticCalculation>(shape)) {
            const op = shape.operation;
            if (is<SelectedCall>(op)) {
                this.dependency(node, op.target.position);
                this.range(headers, node, op.actuals);
            }
        }
        this.type(node, singleChild(shape));
        const parts = children(shape);
        if (parts !== null) {
            this.range(headers, node, parts);
        }
        for (let i: uint32 = 0; i < headers.claimCount(type); i += 1) {
            const claim = headers.claim(type, i).environment;
            this.dependency(node, claim.owner.position);
            for (let slot: uint32 = 0; slot < claim.count; slot += 1) {
                this.type(node, types.argument(claim.actuals, slot));
            }
        }
    }

    private spread(this: mut<Surface>): void {
        for (let i: uint32 = 0; i < this.native.count(); i += 1) {
            const node = this.native.at(i);
            const origin = this.origins.at(node);
            for (let edge = this.uses.first(node); edge !== 0; edge = this.uses.next(edge)) {
                const user = this.uses.target(edge);
                if (this.origins.at(user) !== 0) {
                    continue;
                }
                this.origins.replace(user, origin);
                this.native.append(user);
            }
        }
    }

    check(this: mut<Surface>, bindings: Bindings, headers: Headers, reports: mut<Reports>): boolean {
        if (this.sites.count() === 0) {
            return true;
        }
        const syntax = bindings.syntax();
        const start = syntax.span(this.sites.at(0));
        while (this.pending.count() !== 0) {
            if (!reports.admitWork(chargeRelation, 1, start)) {
                return false;
            }
            const node = this.pending.pop();
            if (node < this.base) {
                this.declaration(bindings, headers, bindings.declarationAt(node));
            } else {
                this.contents(headers, node);
            }
        }
        this.spread();
        let last: NodeId | null = null;
        for (let i: uint32 = 0; i < this.roots.count(); i += 1) {
            const source = this.origins.at(this.roots.at(i).position);
            const site = this.sites.at(i);
            if (source === 0 || (last !== null && last.same(site))) {
                continue;
            }
            last = site;
            const related = bindings.nameNode(bindings.declarationAt(source - 1));
            if (
                !reports.report(
                    Finding.named(issueLINK08, syntax.span(site), spelling(syntax, site), syntax.span(related)),
                )
            ) {
                return false;
            }
        }
        return true;
    }
}

export function checkPublicForms(bindings: Bindings, headers: Headers, reports: mut<Reports>): boolean {
    const syntax = bindings.syntax();
    let surface: Surface | null = null;
    for (let i: uint32 = 0; i < syntax.formEnd(); i += 1) {
        if (!syntax.file(i).parsed.unit().shared) {
            continue;
        }
        if (surface === null) {
            surface = new Surface(bindings.count(), headers.types().count());
        }
        surface.collect(bindings, i);
    }
    return surface === null || surface.check(bindings, headers, reports);
}
