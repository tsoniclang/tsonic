import { Id } from "../../base/identity/id.js";
import { Local } from "../../syntax/nodes/statement.js";
import { localConst } from "../../syntax/tokens/operation-roles.js";
import { LocalValue } from "../declarations/symbol.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Table } from "../../base/identity/table.js";
import { is, type mut, type uint32 } from "../../platform/core.js";
import { Member, Unary } from "../../syntax/nodes/expression.js";
import { valueNameRole } from "../../syntax/tokens/leaves.js";
import type { Node, NodeId } from "../../syntax/nodes/node.js";
import { unaryGroupedExpression } from "../../syntax/tokens/operation-roles.js";
import { Identifier } from "../../syntax/nodes/production.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { Captures } from "../declarations/captures.js";
import type { CoreDeclaration } from "../declarations/core.js";
import { spelling, type Declaration, type DeclarationId } from "../declarations/declaration.js";
import { Inputs } from "../bindings/inputs.js";
import { Operators } from "../bindings/members.js";
import { QuotedInputs } from "../bindings/quoted.js";
import type { ValueBinding } from "../declarations/symbol.js";

export function ungroup(syntax: Syntax, site: NodeId): NodeId {
    let node = site;
    while (true) {
        const data = syntax.production(node);
        if (!is<Unary>(data) || !data.operator.same(unaryGroupedExpression)) return node;
        node = data.operand.of(node);
    }
}

export function variableName(syntax: Syntax, node: NodeId): boolean {
    const data = syntax.production(node);
    return is<Identifier>(data) && data.role.same(valueNameRole);
}

// What the names of the program lead to. Only this outlives the walk of the resolver.
export class Resolution {
    owners: Table<Node, DeclarationId | null>;
    inputs: Inputs;
    quoted: QuotedInputs;
    values: Table<Node, ValueBinding | null>;
    // The places of `n.read`, `n.File` and `new n.File`.
    pointed: PairIndex;
    required: PairIndex;
    captures: Captures;
    operators: Operators;
    decorators: Table<Declaration, CoreDeclaration | null>;
    // The first name of the program that leads to the source of the language. A text of `code` can use all of it.
    language: NodeId | null;
    // Whether a name of the program leads to `code`.
    makes: boolean;

    constructor(syntax: Syntax) {
        this.owners = new Table<Node, DeclarationId | null>();
        this.inputs = new Inputs();
        this.quoted = new QuotedInputs();
        this.values = new Table<Node, ValueBinding | null>();
        this.pointed = new PairIndex();
        this.required = new PairIndex();
        this.captures = new Captures();
        this.operators = new Operators();
        this.decorators = new Table<Declaration, CoreDeclaration | null>();
        this.language = null;
        this.makes = false;
    }

    // A needed initializer can in turn read other immutable locals. Each local enters the queue once.
    dependencies(this: mut<Resolution>, syntax: Syntax, first: uint32): void {
        for (let i = first; i < this.inputs.required.count(); i += 1) {
            const site = this.inputs.required.at(i);
            const owner = this.owners.at(site);
            if (owner !== null) this.required.insert(owner.position, 0, 0);
            const data = syntax.production(site);
            if (is<Local>(data) && !data.role.same(localConst)) continue;
            const start = is<Local>(data) ? data.value.of(site) : site;
            const end = syntax.subtreeEnd(start);
            for (let n = start.position; n < end; n += 1) {
                const value = this.values.at(new Id<Node>(n));
                if (is<LocalValue>(value) && value.site.position < start.position) this.inputs.require(value.site, site);
            }
        }
    }

    callTarget(syntax: Syntax, call: NodeId): ValueBinding | null {
        const site = ungroup(syntax, syntax.child(call, 0));
        return this.named(syntax, site) ? this.values.at(site) : null;
    }

    // The answer for `n.read`, `n.File` or `new n.File`. Null after a finding.
    behind(this: mut<Resolution>, site: NodeId, value: ValueBinding | null): void {
        this.pointed.insert(site.position, 0, 0);
        this.values.exchange(site, value);
    }

    // Whether the node is a name for a value: `read`, or `n.read` with a module `n`.
    named(syntax: Syntax, site: NodeId): boolean {
        return variableName(syntax, site) || this.pointed.lookup(site.position, 0) !== null;
    }

    indexFactory(syntax: Syntax, call: NodeId): CoreDeclaration | null {
        const node = ungroup(syntax, syntax.child(call, 0));
        const member = syntax.production(node);
        if (!is<Member>(member) || spelling(syntax, member.name.of(node)) !== "from") return null;
        const base = ungroup(syntax, member.receiver.of(node));
        if (!variableName(syntax, base)) return null;
        const value = this.values.at(base);
        return is<CoreDeclaration>(value) && value.isIndex() ? value : null;
    }
}
