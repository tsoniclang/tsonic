import { astName } from "../declarations/language.js";
import { Id } from "../../base/identity/id.js";
import { Local } from "../../syntax/nodes/statement.js";
import { localConst, unaryGroupedExpression } from "../../syntax/tokens/operation-roles.js";
import {
    DeclaredType,
    GraphNames,
    Targets,
    LocalValue,
    type ValueBinding,
    BinderValue,
    Family,
    NamespaceValue,
    ParameterValue,
    firstSource,
    type TypeTarget,
} from "../declarations/symbol.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Table } from "../../base/identity/table.js";
import { is, type mut, type uint32, Error, type borrow } from "../../platform/core.js";
import { Member, Unary } from "../../syntax/nodes/expression.js";
import { valueNameRole } from "../../syntax/tokens/leaves.js";
import type { Node, NodeId } from "../../syntax/nodes/node.js";
import { Identifier } from "../../syntax/nodes/production.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { Captures } from "../declarations/captures.js";
import { CoreDeclaration } from "../declarations/core.js";
import { spelling, type Declaration, type DeclarationId, nameId } from "../declarations/declaration.js";
import { Inputs, moduleReceiver } from "../bindings/inputs.js";
import { Operators, type Declarations } from "../bindings/members.js";
import { QuotedInputs } from "../bindings/quoted.js";
import { issueLINK07, issueOP01 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { Contract, Routine } from "../../syntax/nodes/declaration.js";
import { contractClass, routineMethod } from "../../syntax/tokens/declaration-roles.js";
import { operatorKey } from "../../syntax/tokens/operators.js";
import { ambientType, implicitValue, internalName, missingValue } from "./ambient-names.js";
import type { Links } from "./links.js";
import { LexicalNames } from "../bindings/locals.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";

export function ungroup(syntax: Syntax, site: NodeId): NodeId {
    let node = site;
    while (true) {
        const data = syntax.production(node);
        if (!is<Unary>(data) || !data.operator.same(unaryGroupedExpression)) {
            return node;
        }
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
    graph: GraphNames | null;
    missingGraph: boolean;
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
        this.graph = null;
        this.missingGraph = false;
        this.makes = false;
    }

    // A needed initializer can in turn read other immutable locals. Each local enters the queue once.
    dependencies(this: mut<Resolution>, syntax: Syntax, first: uint32): void {
        for (let i = first; i < this.inputs.required.count(); i += 1) {
            const site = this.inputs.required.at(i);
            const owner = this.owners.at(site);
            if (owner !== null) {
                this.required.insert(owner.position, 0, 0);
            }
            const data = syntax.production(site);
            if (is<Local>(data) && !data.role.same(localConst)) {
                continue;
            }
            const start = is<Local>(data) ? data.value.of(site) : site;
            const end = syntax.subtreeEnd(start);
            for (let n = start.position; n < end; n += 1) {
                const value = this.values.at(new Id<Node>(n));
                if (is<LocalValue>(value) && value.site.position < start.position) {
                    this.inputs.require(value.site, site);
                }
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
}

// Lexical answers available while the resolver walks this source.
export class VisibleNames {
    readonly syntax: borrow<Syntax, syntax>;
    readonly links: borrow<Links, links>;
    declared: mut<Declarations, declared>;
    rows: mut<Resolution, rows>;
    reports: mut<Reports, reports>;
    locals: LexicalNames;
    private families: PairIndex;
    private methods: List<Family | null>;

    constructor(
        syntax: Syntax,
        declared: mut<Declarations>,
        links: Links,
        rows: mut<Resolution>,
        reports: mut<Reports>,
    ) {
        this.syntax = syntax;
        this.declared = declared;
        this.links = links;
        this.rows = rows;
        this.reports = reports;
        this.locals = new LexicalNames();
        this.families = new PairIndex();
        this.methods = createList<Family | null>();
    }

    moduleValue(site: NodeId): ValueBinding | null {
        const name = nameId(this.syntax, site);
        const value = this.links.value(this.declared.heads, name, false);
        if (value !== null || this.links.broken(name, false) || this.links.importedType(name) !== null) {
            return value;
        }
        return implicitValue(this.syntax, this.links, this.declared.heads, site);
    }

    operator(this: mut<VisibleNames>, method: DeclarationId, site: NodeId): boolean {
        const syntax: borrow<Syntax> = this.syntax;
        const table = this.moduleValue(site);
        this.rows.values.exchange(site, table);
        const row = this.declared.rows.at(method);
        const owner = row.parent;
        if (owner === null) {
            throw new Error("Operator outside a class");
        }
        if (table === null) {
            missingValue(syntax, this.links, this.declared.heads, site, this.reports);
            return !this.reports.stopped();
        }
        if (!is<CoreDeclaration>(table) || !table.isOperatorTable()) {
            const first = firstSource(table);
            const original = first === null ? null : syntax.span(this.declared.rows.at(first).name);
            return this.reports.report(Finding.plain(issueOP01, syntax.span(site), original));
        }
        const slot = operatorKey(spelling(syntax, row.name));
        if (slot === null) {
            return this.reports.report(Finding.plain(issueOP01, syntax.span(row.name), syntax.span(site)));
        }
        this.rows.operators.register(this.declared.heads, owner, method, slot);
        return true;
    }

    decorator(this: mut<VisibleNames>, owner: DeclarationId, site: NodeId): boolean {
        const value = this.moduleValue(site);
        this.rows.values.exchange(site, value);
        const syntax: borrow<Syntax> = this.syntax;
        const target = syntax.production(syntax.definition(owner.position));
        const reference = is<Contract>(target) && target.role.same(contractClass);
        const method = is<Routine>(target) && target.modifiers.role.same(routineMethod);
        if (
            is<CoreDeclaration>(value) &&
            ((reference && value.isReferenceDecorator()) ||
                (method && (value.isDropDecorator() || value.isFinishDecorator())))
        ) {
            this.rows.decorators.exchange(owner, value);
            return true;
        }
        const name = nameId(syntax, site);
        if (this.links.broken(name, false)) {
            return true;
        }
        const first = firstSource(value);
        const origin = first !== null ? this.declared.rows.at(first).name : this.links.importedType(name);
        return this.reports.report(
            Finding.invalidDecorator(
                syntax.span(site),
                spelling(syntax, site),
                origin === null ? null : syntax.span(origin),
            ),
        );
    }

    // The module that a name before a point denotes, unless a local name hides it.
    spaceOf(owner: DeclarationId, node: NodeId): NamespaceValue | null {
        const value = variableName(this.syntax, node) ? this.value(owner, node) : null;
        return is<NamespaceValue>(value) ? value : null;
    }

    behindModule(owner: DeclarationId, node: NodeId): boolean {
        const data = this.syntax.production(node);
        return is<Member>(data) && this.spaceOf(owner, data.receiver.of(node)) !== null;
    }

    // What a name of a type means where it stands. Nothing is reported.
    typeMeaning(owner: DeclarationId, site: NodeId): TypeTarget | null {
        const name = nameId(this.syntax, site);
        const known = this.rows.inputs.variable(this.syntax, owner, name) ?? this.links.type(this.declared.heads, name);
        if (known !== null || this.links.broken(name, false)) {
            return known;
        }
        if (!internalName(this.syntax, site)) {
            return ambientType(this.syntax, this.links, this.declared.heads, site);
        }
        const label = spelling(this.syntax, site);
        const graph = this.rows.graph;
        if (graph !== null && this.syntax.fileOf(site).parsed.unit().key().language()) {
            if (label === "TypeReference") {
                return graph.reference;
            }
            if (label === "TypeAst") {
                return graph.result;
            }
        }
        const own = this.declared.heads.language(label);
        return own === null ? null : own.type;
    }

    private graphType(home: uint32, label: string): DeclaredType | null {
        const name = this.syntax.file(home).findName(label);
        if (name !== null) {
            const explicit = this.links.type(this.declared.heads, name);
            if (is<DeclaredType>(explicit)) {
                return explicit;
            }
            if (explicit !== null || this.links.broken(name, false)) {
                return null;
            }
        }
        const found = this.links.ambient(this.syntax, this.declared.heads, home, label, true);
        return is<Targets>(found) && is<DeclaredType>(found.type) ? found.type : null;
    }

    private requestGraph(this: mut<VisibleNames>, site: NodeId): void {
        if (this.rows.missingGraph) {
            return;
        }
        const file = this.syntax.homeOf(site);
        const home = this.syntax.outlined(site) ? this.syntax.inForce(file) : file;
        const previous = this.rows.graph;
        if (previous !== null && this.syntax.homeOf(previous.site) === home) {
            return;
        }
        const result = this.graphType(home, "TypeAst");
        const reference = this.graphType(home, "TypeReference");
        const arrow = this.graphType(home, "FunctionAst");
        if (result !== null && reference !== null && arrow !== null) {
            const family = new GraphNames(site, result, reference, arrow);
            if (previous === null) {
                this.rows.graph = family;
            }
            if (previous === null || previous.same(family)) {
                return;
            }
        }
        this.rows.missingGraph = true;
        this.reports.report(
            Finding.unavailable(
                issueLINK07,
                this.syntax.span(site),
                "ast",
                "Import TypeAst, TypeReference and FunctionAst from one graph schema.",
            ),
        );
    }

    // Only uses of the graph vocabulary need the embedded signatures.
    quote(this: mut<VisibleNames>, site: NodeId): void {
        this.requestGraph(site);
        if (this.rows.language === null) {
            this.rows.language = site;
        }
    }

    value(owner: DeclarationId, site: NodeId): ValueBinding | null {
        const name = nameId(this.syntax, site);
        const local = this.locals.resolve(name);
        if (local !== null) {
            return new LocalValue(local);
        }
        const definition = this.syntax.definition(owner.position);
        const slot = this.rows.inputs.parameters.lookup(definition.position, name.position);
        if (slot !== null) {
            return this.rows.quoted.value(this.syntax, definition, slot);
        }
        const binder = this.rows.inputs.staticParameter(this.syntax, owner, name);
        return binder === null ? this.moduleValue(site) : new BinderValue(binder.site);
    }

    // Notes that the declaration needs an answer while the compiler runs.
    /** [lld] Give a description operand the same visible graph and ast family as an explicit call. */
    description(this: mut<VisibleNames>, site: NodeId): void {
        this.quote(site);
        const file = this.syntax.language();
        const name = file === null ? null : this.syntax.file(file).findName(astName);
        const family = name === null ? null : this.declared.heads.value(name, true);
        if (!is<Family>(family)) {
            throw new Error("Missing ast signatures");
        }
        this.rows.behind(site, family);
    }

    asks(this: mut<VisibleNames>, owner: DeclarationId, site: NodeId, value: CoreDeclaration): void {
        // The computed-text check reports forbidden requests at the written name.
        if (this.syntax.computed(site)) {
            return;
        }
        if (value.isQuotedAccess()) {
            this.description(site);
            return;
        }
        if (!value.isComptimeOperation() && !value.isCodeOperation()) {
            return;
        }
        this.rows.required.insert(owner.position, 0, 0);
        if (!value.isCodeOperation()) {
            return;
        }
        this.quote(site);
        this.rows.makes = true;
    }

    // In a text of `code` a type parameter stands for a closed type, which can be a class.
    constructing(owner: DeclarationId, site: NodeId): ValueBinding | null {
        const value = this.value(owner, site);
        if (!this.syntax.computed(site) || is<LocalValue | ParameterValue>(value)) {
            return value;
        }
        const binder = this.rows.inputs.variable(this.syntax, owner, nameId(this.syntax, site));
        return binder === null ? value : new BinderValue(binder.declaration.site);
    }

    receiverFamily(this: mut<VisibleNames>, owner: DeclarationId, site: NodeId, name: NodeId): void {
        const value = this.value(owner, name);
        if (is<CoreDeclaration>(value) && value.isCloneOperation()) {
            this.rows.values.exchange(site, value);
            return;
        }
        if (!is<Family>(value)) {
            return;
        }
        if (value.count() === 1) {
            if (moduleReceiver(this.syntax, this.syntax.definition(value.first.position))) {
                this.rows.values.exchange(site, value);
            }
            return;
        }
        const next = rowCount(this.methods);
        const index = this.families.insert(value.first.position, value.count(), next);
        if (index === null) {
            let selected: Family | null = null;
            for (let i: uint32 = 0; i < value.count(); i += 1) {
                const id = this.declared.heads.families.at(value, i);
                if (!moduleReceiver(this.syntax, this.syntax.definition(id.position))) {
                    continue;
                }
                selected = selected === null ? Family.single(id) : this.declared.heads.families.extend(selected, id);
            }
            appendRow(this.methods, selected);
        }
        this.rows.values.exchange(site, rowAt(this.methods, index ?? next));
    }
}
