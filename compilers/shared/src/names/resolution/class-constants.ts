import { ambientFinding, type AmbientProblem } from "../bindings/ambient.js";
import { type Inputs, typeParameterCount } from "../bindings/inputs.js";
import type { LexicalNames } from "../bindings/locals.js";
import { BehindModule } from "../modules/namespaces.js";
import { issueBIND02, issueFIELD02, issueCONST03 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type borrow, is, move, type mut, type uint32 } from "../../platform/core.js";
import { ModuleConstant } from "../../syntax/nodes/declaration.js";
import type { NodeId, Node } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import {
    type DeclarationId,
    type PointedName,
    spelling,
    type Declaration,
    beside,
    nameId,
    definitionName,
} from "../declarations/declaration.js";
import type { Links } from "../modules/links.js";
import type { Declarations } from "../bindings/members.js";
import { ClassValue, ConstantValue, LocalValue, Targets, BinderValue, TypeBinder } from "../declarations/symbol.js";
import { Member } from "../../syntax/nodes/expression.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { IdList } from "../../base/identity/list.js";
import { Id } from "../../base/identity/id.js";
import type { Resolution } from "../modules/resolution.js";

// The names that lead to a constant of a class: `Math.PI`, and `uint8[Packet.size]`.
export class ClassConstants {
    private readonly syntax: borrow<Syntax, syntax>;
    private readonly links: borrow<Links, links>;
    private readonly declared: borrow<Declarations, declared>;

    constructor(syntax: Syntax, links: Links, declared: Declarations) {
        this.syntax = syntax;
        this.links = links;
        this.declared = declared;
    }

    // Try a module and a class before treating the name as a field of a constant record.
    input(inputs: mut<Inputs>, locals: LexicalNames, written: PointedName, site: NodeId, binder: NodeId | null): void {
        const constant =
            new BehindModule(this.syntax, this.links, this.declared.heads).constant(site, written) ??
            this.written(site, written);
        if (constant !== null) {
            inputs.add(site, constant, binder);
            return;
        }
        const base = this.syntax.file(this.syntax.homeOf(site)).findName(written.space);
        if (base === null) {
            return;
        }
        const local = locals.resolve(base);
        const record = local === null ? this.links.value(this.declared.heads, base, false) : new LocalValue(local);
        if (!is<LocalValue | ConstantValue>(record)) {
            return;
        }
        inputs.add(site, record, binder);
        inputs.expression(this.syntax, site);
    }

    // Null if the class has no constant with this name.
    named(owner: DeclarationId, label: string): ConstantValue | null {
        const id = this.declared.members.shared(this.syntax, owner, label);
        return id !== null && is<ModuleConstant>(this.syntax.production(this.syntax.definition(id.position)))
            ? new ConstantValue(id)
            : null;
    }

    // The class before the point in the place of a type. No local name can hide it there.
    private head(site: NodeId, written: PointedName): ClassValue | AmbientProblem | null {
        const home = this.syntax.homeOf(site);
        const key = this.syntax.file(home).findName(written.space);
        const known = key === null ? null : this.links.value(this.declared.heads, key, false);
        if (
            known !== null ||
            (key !== null && (this.links.broken(key, false) || this.links.importedType(key) !== null))
        ) {
            return is<ClassValue>(known) ? known : null;
        }
        const match = this.links.ambient(this.syntax, this.declared.heads, home, written.space, false);
        if (!is<Targets>(match)) {
            return match;
        }
        return is<ClassValue>(match.value) ? match.value : null;
    }

    written(site: NodeId, written: PointedName): ConstantValue | null {
        const head = this.head(site, written);
        return is<ClassValue>(head) ? this.named(head.owner, written.name) : null;
    }

    // Preserve the finding on an ambient class before trying a module name.
    missing(site: NodeId, written: PointedName, reports: mut<Reports>): boolean {
        const head = this.head(site, written);
        if (head === null) {
            return false;
        }
        if (!is<ClassValue>(head)) {
            const finding = ambientFinding(head, this.syntax.span(site), written.space);
            if (finding !== null) {
                reports.report(move(finding));
            }
            return true;
        }
        const name = this.syntax.span(this.declared.rows.at(head.owner).name);
        reports.report(Finding.named(issueBIND02, this.syntax.span(site), spelling(this.syntax, site), name));
        return true;
    }

    // Reports a private constant that is used outside of its class. `user` is the declaration with the name.
    accessible(user: DeclarationId, value: ConstantValue, name: NodeId, reports: mut<Reports>): boolean {
        const row = this.declared.rows.at(value.owner);
        const data = this.syntax.production(row.definition);
        const around = this.declared.rows.at(user).parent;
        const inside = around !== null && row.parent !== null && around.same(row.parent);
        if (inside || !is<ModuleConstant>(data) || !data.restricted) {
            return true;
        }
        reports.report(Finding.plain(issueFIELD02, this.syntax.span(name), this.syntax.span(row.name)));
        return false;
    }
}

// Track every dependent constant and the final path selected at each use.
export class Associations {
    dependent: PairIndex;
    uses: IdList<Node>;

    constructor() {
        this.dependent = new PairIndex();
        this.uses = new IdList<Node>();
    }

    private selection(
        this: mut<Associations>,
        tree: Syntax,
        paths: mut<PairIndex>,
        root: DeclarationId,
        use: NodeId,
    ): void {
        let site = use;
        let identity = tree.definition(root.position).position;
        while (site.position !== 0) {
            const parent = new Id<Node>(site.position - 1);
            const data = tree.production(parent);
            if (!is<Member>(data) || !data.receiver.of(parent).same(site)) {
                break;
            }
            const key = nameId(tree, data.name.of(parent));
            identity = paths.insert(identity, key.position, parent.position) ?? parent.position;
            site = parent;
        }
        this.uses.append(site);
        this.dependent.insert(site.position, 1, root.position);
        this.dependent.insert(site.position, 2, identity);
    }

    // Index the uses first. Forward references and chains then take one visit per edge.
    private needed(tree: Syntax, declared: Declarations): boolean {
        for (let i: uint32 = 0; i < declared.rows.count(); i += 1) {
            const id = new Id<Declaration>(i);
            if (!is<ModuleConstant>(tree.production(tree.definition(id.position)))) {
                continue;
            }
            const parent = declared.rows.at(id).parent;
            if (parent !== null && typeParameterCount(tree, tree.definition(parent.position)) !== 0) {
                return true;
            }
        }
        return false;
    }

    collect(
        this: mut<Associations>,
        tree: Syntax,
        declared: Declarations,
        rows: mut<Resolution>,
        reports: mut<Reports>,
    ): boolean {
        if (!this.needed(tree, declared)) {
            return true;
        }
        let paths = new PairIndex();
        let users = new PairIndex();
        let counts = new Uint32Vector(declared.rows.count());
        counts.extend(declared.rows.count());
        let pending = new IdList<Declaration>();
        for (let i: uint32 = 0; i < tree.count(); i += 1) {
            const site = new Id<Node>(i);
            const value = rows.named(tree, site) ? rows.values.at(site) : rows.inputs.source(tree, site);
            if (is<ConstantValue>(value)) {
                if (declared.rows.at(value.owner).parent === null) {
                    continue;
                }
                const number = counts.at(value.owner.position);
                users.insert(value.owner.position, number, i);
                counts.replace(value.owner.position, number + 1);
            }
            if (!is<BinderValue>(value) && !is<TypeBinder>(rows.inputs.types.at(site))) {
                continue;
            }
            const owner = rows.owners.at(site);
            if (
                owner !== null &&
                is<ModuleConstant>(tree.production(tree.definition(owner.position))) &&
                this.dependent.insert(owner.position, 0, 0) === null
            ) {
                pending.append(owner);
            }
        }
        for (let index: uint32 = 0; index < pending.count(); index += 1) {
            const constant = pending.at(index);
            const definition = tree.definition(constant.position);
            this.dependent.insert(definition.position, 1, constant.position);
            const parent = declared.rows.at(constant).parent;
            if (parent === null) {
                continue;
            }
            for (let j: uint32 = 0; ; j += 1) {
                const use = users.lookup(constant.position, j);
                if (use === null) {
                    break;
                }
                const site = new Id<Node>(use);
                this.selection(tree, paths, constant, site);
                const owner = rows.owners.at(site);
                if (owner === null) {
                    continue;
                }
                rows.required.insert(owner.position, 0, 0);
                const outer = declared.rows.at(owner).parent;
                const data = tree.production(tree.definition(owner.position));
                const local = outer !== null && outer.same(parent);
                if (local && is<ModuleConstant>(data)) {
                    if (this.dependent.insert(owner.position, 0, 0) === null) {
                        pending.append(owner);
                    }
                } else if (!owner.same(parent) && (!local || beside(data))) {
                    this.noOwner(tree, site, constant, reports);
                }
            }
        }
        return !reports.stopped();
    }

    noOwner(tree: Syntax, site: NodeId, constant: DeclarationId, reports: mut<Reports>): void {
        const note = "This constant needs the static arguments of its class.";
        reports.report(
            Finding.hinted(
                issueCONST03,
                tree.span(site),
                tree.span(definitionName(tree, tree.definition(constant.position))),
                note,
            ),
        );
    }
}
