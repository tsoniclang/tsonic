import { Id } from "../base/id.js";
import { PairIndex } from "../base/pair-index.js";
import { chargeDependency } from "../diagnostics/dimensions.js";
import type { Reports } from "../diagnostics/reports.js";
import { CoreDeclaration } from "../names/core.js";
import type { DeclarationId } from "../names/declaration.js";
import { parameters } from "../names/inputs.js";
import { bodyOf } from "../names/locals.js";
import type { Bindings } from "../names/scopes.js";
import { BinderValue, ConstantValue, Family, LocalValue, ParameterValue, TypeBinder } from "../names/symbol.js";
import { type borrow, is, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../platform/list.js";
import type { HeaderTasks } from "../signatures/headers.js";
import { NeedHeader } from "../signatures/inputs.js";
import { Binary, Call, Conditional, Member } from "../syntax/expression.js";
import { Routine } from "../syntax/declaration.js";
import { Literal, literalThis, typeHeadName, typeNameRole, valueNameRole } from "../syntax/leaves.js";
import type { Node, NodeId } from "../syntax/node.js";
import { binaryLogicalAnd, binaryLogicalOr, localConst } from "../syntax/operation-roles.js";
import { Identifier } from "../syntax/production.js";
import { Branch, ForLoop, Local, WhileLoop } from "../syntax/statement.js";
import type { Syntax } from "../syntax/tree.js";
import { kindBoolean } from "../types/domains.js";
import type { TypeId } from "../types/type-rows.js";
import type { TypedRows } from "../typing/body.js";
import { DirectCall, FunctionReference, ModuleRead, Shown, type TypedExpression } from "../typing/expressions.js";
import { requirements } from "./deliveries.js";
import { Helper, NeedResult, NeedType, Question, Reach, type Step, Useful } from "./dependencies.js";
import type { Initializers } from "./initializers.js";

// What decides whether another part is reached.
function testOf(syntax: Syntax, node: NodeId): NodeId | null {
    const data = syntax.production(node);
    if (is<Branch>(data)) return data.test.of(node);
    if (is<WhileLoop>(data)) return data.test.of(node);
    if (is<ForLoop>(data)) return data.test === null ? null : data.test.of(node);
    if (is<Conditional>(data)) return data.test.of(node);
    if (!is<Binary>(data)) return null;
    return data.operator.same(binaryLogicalAnd) || data.operator.same(binaryLogicalOr) ? data.left.of(node) : null;
}

function requests(bindings: Bindings, call: NodeId): boolean {
    const target = bindings.callTarget(call);
    return is<CoreDeclaration>(target) && target.isComptimeOperation();
}

// A name for a value in an expression, also behind the name of a module.
function names(bindings: Bindings, node: NodeId): boolean {
    const data = bindings.syntax().production(node);
    return is<Identifier>(data) ? data.role.same(valueNameRole) : bindings.pointed(node);
}

function immutable(syntax: Syntax, node: NodeId): boolean {
    const data = syntax.production(node);
    return is<Local>(data) && data.role.same(localConst);
}

// Only these values can decide a test or stand in a type.
export function decides(tasks: HeaderTasks, type: TypeId): boolean {
    const kind = tasks.types().kind(type);
    return kind.numeric() || kind.same(kindBoolean);
}

// A function that does not write its result and has none yet, also if its inputs are not formed yet or its body was refused.
function unwritten(tasks: HeaderTasks, bindings: Bindings, id: DeclarationId): boolean {
    const data = bindings.syntax().production(bindings.definition(id));
    return tasks.at(id) === null && is<Routine>(data) && data.result === null;
}

// The call whose callee stands here, or the place itself.
function around(syntax: Syntax, site: NodeId): NodeId {
    const parent = new Id<Node>(site.position - 1);
    const operation = syntax.production(parent);
    return is<Call>(operation) && operation.callee.of(parent).same(site) ? parent : site;
}

// Whether a call with this number of inputs is one of the function. Another number excludes it before any type is known.
function fits(bindings: Bindings, id: DeclarationId, site: NodeId): boolean {
    const syntax = bindings.syntax();
    const call = syntax.production(site);
    const inputs = parameters(syntax, bindings.definition(id));
    return !is<Call>(call) || inputs === null || inputs.count === call.inputs.count;
}

// Finds what a part of a source needs before its types are checked.
export class Needs {
    private readonly owner: DeclarationId;
    private tests: PairIndex;
    private found: List<Step>;

    constructor(owner: DeclarationId) {
        this.owner = owner;
        this.tests = new PairIndex();
        this.found = createList<Step>();
    }

    private header(this: mut<Needs>, bindings: Bindings, tasks: HeaderTasks, id: DeclarationId, site: NodeId): void {
        const key = tasks.dependency(id);
        if (key !== null) appendRow<Step>(this.found, new NeedHeader(site, key));
        if (unwritten(tasks, bindings, id) && fits(bindings, id, site)) appendRow<Step>(this.found, new NeedResult(site, id, true));
    }

    // The type of the object decides which method this is. One of the same class with this name is a good guess.
    private member(this: mut<Needs>, bindings: Bindings, tasks: HeaderTasks, site: NodeId, name: NodeId): void {
        const owner = bindings.parent(this.owner);
        if (owner === null) return;
        const method = bindings.instanceMember(owner, name) ?? bindings.staticMember(owner, name);
        if (method === null || !tasks.waitsForResult(method) || !fits(bindings, method, around(bindings.syntax(), site))) return;
        appendRow<Step>(this.found, new NeedResult(name, method, true));
    }

    // Prepare the signature of every candidate before an ordinary selection sees the family.
    private family(this: mut<Needs>, bindings: Bindings, tasks: HeaderTasks, value: Family, site: NodeId): void {
        const call = around(bindings.syntax(), site);
        for (let i: uint32 = 0; i < value.count(); i += 1) this.header(bindings, tasks, bindings.overload(value, i), call);
    }

    private typeName(this: mut<Needs>, tasks: HeaderTasks, site: NodeId): void {
        const need = tasks.input(site);
        if (need !== null) appendRow<Step>(this.found, need);
    }

    private name(this: mut<Needs>, bindings: Bindings, tasks: HeaderTasks, site: NodeId, tested: boolean): void {
        const syntax = bindings.syntax();
        const value = bindings.value(site);
        if (is<Family>(value)) this.family(bindings, tasks, value, site);
        if (is<ConstantValue>(value)) {
            if (!tasks.resolved(syntax, value.owner)) appendRow<Step>(this.found, new NeedType(site, bindings.whole(value.owner)));
            if (tested && tasks.term(value.owner) === null) appendRow<Step>(this.found, new Useful(site, value.owner));
        }
        if (tested && is<LocalValue>(value) && immutable(syntax, value.site)) this.ask(bindings, tasks, value.site, false);
    }

    // The checker finds a value that needs nothing by itself.
    private ask(this: mut<Needs>, bindings: Bindings, tasks: HeaderTasks, node: NodeId, needed: boolean): void {
        if (outlook(bindings, tasks, node) !== waiting) return;
        appendRow<Step>(this.found, new Question(node, this.owner, needed));
    }

    // A question by itself has no local of its function at hand.
    locals(this: mut<Needs>, bindings: Bindings, first: uint32, end: uint32, needed: boolean): void {
        const syntax = bindings.syntax();
        for (let i = first; i < end; i += 1) {
            const node = new Id<Node>(i);
            if (!names(bindings, node)) continue;
            const value = bindings.value(node);
            if (!is<LocalValue>(value) || !immutable(syntax, value.site)) continue;
            const position = value.site.position;
            if (position < first || position >= end) appendRow<Step>(this.found, new Question(value.site, this.owner, needed));
        }
    }

    // Nodes come in the order of the source, so a test starts after the node that it belongs to.
    scan(this: mut<Needs>, bindings: Bindings, tasks: HeaderTasks, first: uint32, end: uint32): void {
        const syntax = bindings.syntax();
        let inside = first;
        for (let i = first; i < end; i += 1) {
            const node = new Id<Node>(i);
            const last = this.tests.lookup(i, 0);
            if (last !== null && last > inside) inside = last;
            const tested = i < inside;
            const test = tested ? null : testOf(syntax, node);
            if (test !== null) this.tests.insert(test.position, 0, syntax.subtreeEnd(test));
            const data = syntax.production(node);
            if (names(bindings, node)) this.name(bindings, tasks, node, tested);
            else if (is<Identifier>(data)) this.typeName(tasks, node);
            else if (is<Member>(data)) this.member(bindings, tasks, node, data.name.of(node));
            else if (is<Local>(data)) {
                if (data.role.same(localConst) && bindings.inputLocal(node)) this.ask(bindings, tasks, node, true);
            } else if (tested && is<Call>(data) && requests(bindings, node)) this.ask(bindings, tasks, node, false);
        }
    }

    // The first need is on top of the work.
    push(work: mut<List<Step>>): void {
        for (let i = rowCount(this.found); i > 0; i -= 1) appendRow<Step>(work, rowAt(this.found, i - 1));
    }

    // Whether a test here waits for a value.
    waits(): boolean {
        for (let i: uint32 = 0; i < rowCount(this.found); i += 1) if (is<Useful | Question>(rowAt(this.found, i))) return true;
        return false;
    }
}

// Finds the code that checked rows can run.
export class Walk {
    private readonly bindings: borrow<Bindings, bindings>;
    private readonly tasks: borrow<HeaderTasks, tasks>;
    private readonly inputs: borrow<Initializers, inputs>;

    constructor(bindings: Bindings, tasks: HeaderTasks, inputs: Initializers) {
        this.bindings = bindings;
        this.tasks = tasks;
        this.inputs = inputs;
    }

    // Whoever gets the interface value can call every function behind it. Nobody knows which one here.
    private shown(row: TypedExpression, value: Shown, work: mut<List<Step>>, reports: mut<Reports>): boolean {
        const members = requirements(this.bindings, this.tasks.types().nominalOwner(row.type));
        if (!reports.admitWork(chargeDependency, members.count(), this.bindings.syntax().span(row.node))) return false;
        for (let i = members.count(); i > 0; i -= 1) {
            const method = this.tasks.implementation(value.head, members.at(i - 1));
            if (method !== null) appendRow<Step>(work, new Helper(row.node, method));
        }
        return true;
    }

    // Follow only the declarations chosen by committed calls, and the constants that are read. A requirement has no body of its
    // own, and an external operation has none here.
    follow(rows: TypedRows, work: mut<List<Step>>, reports: mut<Reports>): boolean {
        for (let i = rowCount(rows.arrows); i > 0; i -= 1) {
            const inner: borrow<TypedRows> = rowAt(rows.arrows, i - 1).rows;
            if (!this.follow(inner, work, reports)) return false;
        }
        const syntax = this.bindings.syntax();
        for (let i = rows.expressions.count(); i > 0; i -= 1) {
            const row = rows.expressions.at(rows.expressionAt(i - 1));
            const value = row.meaning;
            if (is<ModuleRead>(value) && value.value === null) {
                if (!reports.admitWork(chargeDependency, 1, syntax.span(row.node))) return false;
                appendRow<Step>(work, new Reach(row.node, this.bindings.whole(this.inputs.at(value.position))));
            }
            if (is<Shown>(value) && !this.shown(row, value, work, reports)) return false;
            if (!is<DirectCall | FunctionReference>(value)) continue;
            const target = is<DirectCall>(value) ? value.target : value.target;
            if (target.bound !== null || target.header.external !== null) continue;
            if (bodyOf(syntax, this.bindings.definition(target.declaration)) === null) continue;
            if (!reports.admitWork(chargeDependency, 1, syntax.span(row.node))) return false;
            appendRow<Step>(work, new Helper(row.node, target.declaration));
        }
        return true;
    }
}

// The value of a local or a request can depend on running code, follow from the source alone, or wait for another value.
export const running: uint32 = 0;
const settled: uint32 = 1;
const waiting: uint32 = 2;

export function outlook(bindings: Bindings, tasks: HeaderTasks, node: NodeId): uint32 {
    const syntax = bindings.syntax();
    const source = syntax.production(node);
    const first = is<Local>(source) ? source.value.of(node).position : node.position;
    const end = syntax.subtreeEnd(node);
    let request = first;
    let open = false;
    for (let i = first; i < end; i += 1) {
        const site = new Id<Node>(i);
        const data = syntax.production(site);
        if (is<Literal>(data) && data.same(literalThis)) return running;
        if (is<Call>(data)) {
            if (requests(bindings, site)) {
                open = true;
                const last = syntax.subtreeEnd(site);
                if (last > request) request = last;
            } else if (i >= request && !is<CoreDeclaration>(bindings.callTarget(site))) return running;
        }
        if (is<Identifier>(data) && (data.role.same(typeNameRole) || data.role.same(typeHeadName))) {
            if (is<TypeBinder>(bindings.typeTarget(site))) return running;
            continue;
        }
        if (!names(bindings, site)) continue;
        const value = bindings.value(site);
        if (is<ParameterValue | BinderValue>(value)) return running;
        if (is<ConstantValue>(value) && tasks.term(value.owner) === null) open = true;
        if (!is<LocalValue>(value)) continue;
        const position = value.site.position;
        if (position >= first && position < end) continue;
        if (!immutable(syntax, value.site)) return running;
        open = true;
    }
    return open ? waiting : settled;
}
