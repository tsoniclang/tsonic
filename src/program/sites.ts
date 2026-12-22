import type { Arena } from "../base/arena.js";
import { IdList } from "../base/id-list.js";
import { Id } from "../base/id.js";
import { Table } from "../base/table.js";
import { type Constant, type ConstantId, ScalarConstant } from "../core/constant.js";
import type { Field } from "../core/layout.js";
import type { Origin } from "../core/origin.js";
import { chargePublication } from "../diagnostics/dimensions.js";
import type { Reports } from "../diagnostics/reports.js";
import { Error, is, move, type borrow, type mut, type uint32 } from "../platform/core.js";
import type { ModuleKey } from "../source/project.js";
import { Span } from "../source/span.js";
import { Member } from "../syntax/expression.js";
import { Assignment, Local, Uninitialized } from "../syntax/statement.js";
import type { Node } from "../syntax/node.js";
import type { Syntax } from "../syntax/tree.js";
import { ungroup } from "../typing/calls.js";
import type { TypeId } from "../types/type-rows.js";
import type { Duty, Evidence } from "../verify/evidence.js";
import type { Layouts } from "./layouts.js";
import type { DeclarationId } from "../names/declaration.js";
import { Module, Site } from "./boundary.js";

export function sites(syntax: Syntax, modules: mut<Table<ModuleKey, Module>>, reports: mut<Reports>): Table<Node, Site> | null {
    if (!syntax.admitPass(chargePublication, reports)) return null;
    let rows = new Table<Node, Site>();
    for (let i: uint32 = 0; i < syntax.fileCount(); i += 1) {
        const file = syntax.file(i);
        const unit = file.parsed.unit();
        const key = unit.key();
        modules.append(new Module(key.instance, key.module, unit.diagnosticPath()));
        const module = new Id<ModuleKey>(i);
        const end = file.end();
        for (let n = file.start; n < end; n += 1) {
            const span = syntax.span(new Id<Node>(n));
            rows.append(new Site(module, span.start(), span.end()));
        }
    }
    return move(rows);
}

export class BodyEvidence implements Evidence {
    private readonly syntax: borrow<Syntax, syntax>;
    private readonly constants: borrow<Arena<Constant>, constants>;
    private readonly layouts: borrow<Layouts, layouts>;
    private readonly finishing: boolean;

    constructor(syntax: Syntax, constants: Arena<Constant>, layouts: Layouts, declaration: DeclarationId) {
        this.layouts = layouts;
        this.finishing = layouts.terminal(declaration);
        this.syntax = syntax;
        this.constants = constants;
    }

    span(origin: Origin): Span {
        const span = this.syntax.span(origin.node);
        return new Span(span.key(), origin.start(span.start(), span.end()), span.end());
    }

    private projection(origin: Origin, depth: uint32 | null): Span {
        let node = origin.node;
        const written = this.syntax.production(node);
        if (is<Assignment>(written)) node = written.target.of(node);
        let names = new IdList<Node>();
        while (true) {
            node = ungroup(this.syntax, node);
            const part = this.syntax.production(node);
            if (!is<Member>(part)) break;
            if (depth !== null) names.append(part.name.of(node));
            node = part.receiver.of(node);
        }
        if (depth === null) return node.same(origin.node) ? this.span(origin) : this.syntax.span(node);
        if (depth >= names.count()) return this.span(origin);
        return this.syntax.span(names.at(names.count() - 1 - depth));
    }

    root(origin: Origin): Span { return this.projection(origin, null); }
    member(origin: Origin, depth: uint32): Span { return this.projection(origin, depth); }

    declaration(name: Origin): Span {
        // Local names are the first child in preorder. Parameter origins already cover the parameter.
        if (name.node.position === 0) return this.span(name);
        const previous = new Id<Node>(name.node.position - 1);
        const data = this.syntax.production(previous);
        if (is<Local>(data) && data.name.of(previous).same(name.node)) return this.syntax.span(previous);
        if (is<Uninitialized>(data) && data.name.of(previous).same(name.node)) return this.syntax.span(previous);
        return this.span(name);
    }

    truth(constant: ConstantId): boolean {
        const row = this.constants.at(constant);
        if (!is<ScalarConstant>(row)) throw new Error("Non-scalar constant test");
        const value = row.value.booleanValue();
        if (value === null) throw new Error("Non-Boolean constant test");
        return value;
    }

    terminal(): boolean { return this.finishing; }
    duty(type: TypeId): Duty { return this.layouts.duty(type); }
    fieldCount(type: TypeId): uint32 { return this.layouts.fieldCount(type); }
    field(type: TypeId, position: uint32): Field { return this.layouts.field(type, position); }
}
