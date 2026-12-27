import { ambientFinding, type AmbientProblem } from "../bindings/ambient.js";
import type { Inputs } from "../bindings/inputs.js";
import type { LexicalNames } from "../bindings/locals.js";
import { BehindModule } from "../modules/namespaces.js";
import { issueBIND02, issueFIELD02 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type borrow, is, move, type mut } from "../../platform/core.js";
import { ModuleConstant } from "../../syntax/nodes/declaration.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { type DeclarationId, type PointedName, spelling } from "../declarations/declaration.js";
import type { Links } from "../modules/links.js";
import type { Declarations } from "../bindings/members.js";
import { ClassValue, ConstantValue, LocalValue, Targets } from "../declarations/symbol.js";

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
        const constant = new BehindModule(this.syntax, this.links, this.declared.heads).constant(site, written)
            ?? this.written(site, written);
        if (constant !== null) {
            inputs.add(site, constant, binder);
            return;
        }
        const base = this.syntax.file(this.syntax.homeOf(site)).findName(written.space);
        if (base === null) return;
        const local = locals.resolve(base);
        const record = local === null ? this.links.value(this.declared.heads, base, false) : new LocalValue(local);
        if (!is<LocalValue | ConstantValue>(record)) return;
        inputs.add(site, record, binder);
        inputs.expression(this.syntax, site);
    }

    // Null if the class has no constant with this name.
    named(owner: DeclarationId, label: string): ConstantValue | null {
        const id = this.declared.members.shared(this.syntax, owner, label);
        return id !== null && is<ModuleConstant>(this.syntax.production(this.syntax.definition(id.position))) ? new ConstantValue(id) : null;
    }

    // The class before the point in the place of a type. No local name can hide it there.
    private head(site: NodeId, written: PointedName): ClassValue | AmbientProblem | null {
        const home = this.syntax.homeOf(site);
        const key = this.syntax.file(home).findName(written.space);
        const known = key === null ? null : this.links.value(this.declared.heads, key, false);
        if (known !== null || (key !== null && (this.links.broken(key, false) || this.links.importedType(key) !== null))) {
            return is<ClassValue>(known) ? known : null;
        }
        const match = this.links.ambient(this.syntax, this.declared.heads, home, written.space, false);
        if (!is<Targets>(match)) return match;
        return is<ClassValue>(match.value) ? match.value : null;
    }

    written(site: NodeId, written: PointedName): ConstantValue | null {
        const head = this.head(site, written);
        return is<ClassValue>(head) ? this.named(head.owner, written.name) : null;
    }

    // Preserve the finding on an ambient class before trying a module name.
    missing(site: NodeId, written: PointedName, reports: mut<Reports>): boolean {
        const head = this.head(site, written);
        if (head === null) return false;
        if (!is<ClassValue>(head)) {
            const finding = ambientFinding(head, this.syntax.span(site), written.space);
            if (finding !== null) reports.report(move(finding));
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
        if (inside || !is<ModuleConstant>(data) || !data.restricted) return true;
        reports.report(Finding.plain(issueFIELD02, this.syntax.span(name), this.syntax.span(row.name)));
        return false;
    }
}
