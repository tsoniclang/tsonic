import type { Types } from "../../types/formation/formation.js";
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { CoreDeclaration } from "../../names/declarations/core.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { parameters } from "../../names/bindings/inputs.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import {
    BinderValue,
    ClassValue,
    ConstantValue,
    Family,
    LocalValue,
    ParameterValue,
    QuotedValue,
    TypeBinder,
} from "../../names/declarations/symbol.js";
import { is, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { HeaderTasks } from "../../signatures/headers/headers.js";
import { NeedHeader } from "../../signatures/inputs/inputs.js";
import { Binary, Call, Conditional, Construct, Index, Member } from "../../syntax/nodes/expression.js";
import { ArrayType } from "../../syntax/nodes/type-syntax.js";
import { ModuleConstant, Routine } from "../../syntax/nodes/declaration.js";
import { Literal, literalThis, typeHeadName, typeNameRole } from "../../syntax/tokens/leaves.js";
import type { Node, NodeId } from "../../syntax/nodes/node.js";
import {
    andAssign,
    orAssign,
    binaryDivide,
    binaryLogicalAnd,
    binaryLogicalOr,
    binaryRemainder,
    binaryShiftLeft,
    binaryShiftRight,
    binaryShiftRightUnsigned,
    localConst,
    percentAssign,
    shiftLeftAssign,
    shiftRightAssign,
    shiftRightUnsignedAssign,
    slashAssign,
} from "../../syntax/tokens/operation-roles.js";
import { Identifier } from "../../syntax/nodes/production.js";
import { Assignment, Branch, DoLoop, ForLoop, Local, WhileLoop } from "../../syntax/nodes/statement.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { kindBoolean } from "../../types/domains/domains.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { Question } from "../applications/translation.js";
import { NeedResult, NeedType, type Step, Useful } from "./dependencies.js";

// What decides whether another part is reached.
function testOf(syntax: Syntax, node: NodeId): NodeId | null {
    const data = syntax.production(node);
    if (is<Branch>(data)) {
        return data.test.of(node);
    }
    if (is<WhileLoop>(data)) {
        return data.test.of(node);
    }
    if (is<DoLoop>(data)) {
        return data.test.of(node);
    }
    if (is<ForLoop>(data)) {
        return data.test === null ? null : data.test.of(node);
    }
    if (is<Conditional>(data)) {
        return data.test.of(node);
    }
    if (is<Assignment>(data)) {
        return data.operator.same(andAssign) || data.operator.same(orAssign) ? data.target.of(node) : null;
    }
    if (!is<Binary>(data)) {
        return null;
    }
    return data.operator.same(binaryLogicalAnd) || data.operator.same(binaryLogicalOr) ? data.left.of(node) : null;
}

// What decides whether an operation can fail: a divisor, a shift count and an index.
function measureOf(syntax: Syntax, node: NodeId): NodeId | null {
    const data = syntax.production(node);
    if (is<Index>(data)) {
        return data.index.of(node);
    }
    if (is<Assignment>(data)) {
        const written = data.operator;
        const divides = written.same(slashAssign) || written.same(percentAssign);
        return divides ||
            written.same(shiftLeftAssign) ||
            written.same(shiftRightAssign) ||
            written.same(shiftRightUnsignedAssign)
            ? data.value.of(node)
            : null;
    }
    if (!is<Binary>(data)) {
        return null;
    }
    const operator = data.operator;
    const divides = operator.same(binaryDivide) || operator.same(binaryRemainder);
    return divides ||
        operator.same(binaryShiftLeft) ||
        operator.same(binaryShiftRight) ||
        operator.same(binaryShiftRightUnsigned)
        ? data.right.of(node)
        : null;
}

function requests(bindings: Bindings, call: NodeId): boolean {
    const target = bindings.callTarget(call);
    return is<CoreDeclaration>(target) && target.isComptimeOperation();
}

function immutable(syntax: Syntax, node: NodeId): boolean {
    const data = syntax.production(node);
    return is<Local>(data) && data.role.same(localConst);
}

// Whether the value of the local can be known at this position. It is not in its own initializer, nor before its declaration.
function ready(syntax: Syntax, local: NodeId, position: uint32): boolean {
    return immutable(syntax, local) && syntax.subtreeEnd(local) <= position;
}

// Only these values can decide a test or stand in a type.
export function decides(types: Types, type: TypeId): boolean {
    const kind = types.kind(type);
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
    private measures: PairIndex;
    private found: List<Step>;

    constructor(owner: DeclarationId) {
        this.owner = owner;
        this.tests = new PairIndex();
        this.measures = new PairIndex();
        this.found = createList<Step>();
    }

    private header(this: mut<Needs>, bindings: Bindings, tasks: HeaderTasks, id: DeclarationId, site: NodeId): void {
        const key = tasks.dependency(id);
        if (key !== null) {
            appendRow<Step>(this.found, new NeedHeader(site, key));
        }
        if (unwritten(tasks, bindings, id) && fits(bindings, id, site)) {
            appendRow<Step>(this.found, new NeedResult(site, id, true));
        }
    }

    // The type of the object decides which method this is. One of the same class with this name is a good guess.
    private member(this: mut<Needs>, bindings: Bindings, tasks: HeaderTasks, site: NodeId, name: NodeId): void {
        const owner = bindings.parent(this.owner);
        if (owner === null) {
            return;
        }
        const method = bindings.instanceMember(owner, name) ?? bindings.staticMember(owner, name);
        if (
            method === null ||
            !tasks.waitsForResult(method) ||
            !fits(bindings, method, around(bindings.syntax(), site))
        ) {
            return;
        }
        appendRow<Step>(this.found, new NeedResult(name, method, true));
    }

    // Prepare the signature of every candidate before an ordinary selection sees the family.
    private family(this: mut<Needs>, bindings: Bindings, tasks: HeaderTasks, value: Family, site: NodeId): void {
        const call = around(bindings.syntax(), site);
        for (let i: uint32 = 0; i < value.count(); i += 1) {
            this.header(bindings, tasks, bindings.overload(value, i), call);
        }
    }

    private typeName(this: mut<Needs>, tasks: HeaderTasks, site: NodeId): void {
        const need = tasks.input(site);
        if (need !== null) {
            appendRow<Step>(this.found, need);
        }
    }

    private construction(
        this: mut<Needs>,
        bindings: Bindings,
        tasks: HeaderTasks,
        site: NodeId,
        call: Construct,
    ): void {
        const syntax = bindings.syntax();
        const target = call.target.of(site);
        if (is<ArrayType>(syntax.production(target))) {
            return;
        }
        const value = bindings.value(syntax.child(target, 0));
        if (!is<ClassValue>(value)) {
            return;
        }
        this.header(bindings, tasks, value.owner, site);
        const defaults = tasks.defaultsOf(value.owner);
        if (defaults !== null && syntax.childCount(target) - 1 < bindings.typeCount(value.owner)) {
            appendRow<Step>(this.found, new NeedHeader(site, defaults));
        }
    }

    private name(
        this: mut<Needs>,
        bindings: Bindings,
        tasks: HeaderTasks,
        site: NodeId,
        tested: boolean,
        measured: boolean,
    ): void {
        const syntax = bindings.syntax();
        const value = bindings.value(site);
        if (is<Family>(value)) {
            this.family(bindings, tasks, value, site);
        }
        if (is<ConstantValue>(value)) {
            if (bindings.associated(value.owner) !== null) {
                if (tasks.term(value.owner) === null) {
                    appendRow<Step>(this.found, new NeedType(site, value.owner));
                }
                return;
            }
            if (!tasks.resolved(syntax, value.owner)) {
                appendRow<Step>(this.found, new NeedType(site, bindings.whole(value.owner)));
            }
            if ((tested || measured) && tasks.term(value.owner) === null) {
                appendRow<Step>(this.found, new Useful(site, value.owner));
            }
        }
        if (tested && is<LocalValue>(value) && ready(syntax, value.site, site.position)) {
            this.ask(bindings, tasks, value.site, false);
        }
    }

    // The checker finds a value that needs nothing by itself.
    private ask(this: mut<Needs>, bindings: Bindings, tasks: HeaderTasks, node: NodeId, needed: boolean): void {
        const state = outlook(bindings, tasks, node, needed);
        if (state !== waiting && (!needed || state === running)) {
            return;
        }
        appendRow<Step>(this.found, new Question(node, this.owner, needed, null));
    }

    question(
        this: mut<Needs>,
        bindings: Bindings,
        tasks: HeaderTasks,
        step: Question,
        subject: NodeId,
        end: uint32,
    ): void {
        const data = bindings.syntax().production(subject);
        const first = is<Local>(data)
            ? data.value.of(subject).position
            : is<ModuleConstant>(data)
              ? data.value.of(subject).position
              : subject.position;
        this.scan(bindings, tasks, first, end);
        this.locals(bindings, first, end, step.needed);
        if (step.size === null) {
            return;
        }
        for (let i = first; i < end; i += 1) {
            const site = new Id<Node>(i);
            const id = bindings.memberAt(site);
            const use = bindings.memberSite(site);
            if (id !== null && use !== null) {
                appendRow<Step>(this.found, new Question(use, id, true, step.size));
            }
        }
    }

    // A question by itself has no local of its function at hand.
    locals(this: mut<Needs>, bindings: Bindings, first: uint32, end: uint32, needed: boolean): void {
        const syntax = bindings.syntax();
        for (let i = first; i < end; i += 1) {
            const node = new Id<Node>(i);
            const value = bindings.reads(node) ? bindings.value(node) : bindings.inputSource(node);
            if (is<LocalValue>(value) && ready(syntax, value.site, first)) {
                appendRow<Step>(this.found, new Question(value.site, this.owner, needed, null));
            }
        }
    }

    // Nodes come in the order of the source, so a test starts after the node that it belongs to.
    scan(this: mut<Needs>, bindings: Bindings, tasks: HeaderTasks, first: uint32, end: uint32): void {
        const syntax = bindings.syntax();
        let inside = first;
        let part = first;
        for (let i = first; i < end; i += 1) {
            const node = new Id<Node>(i);
            const last = this.tests.lookup(i, 0);
            if (last !== null && last > inside) {
                inside = last;
            }
            const tested = i < inside;
            const test = tested ? null : testOf(syntax, node);
            if (test !== null) {
                this.tests.insert(test.position, 0, syntax.subtreeEnd(test));
            }
            const measure = this.measures.lookup(i, 0);
            if (measure !== null && measure > part) {
                part = measure;
            }
            const next = measureOf(syntax, node);
            if (next !== null) {
                this.measures.insert(next.position, 0, syntax.subtreeEnd(next));
            }
            const data = syntax.production(node);
            if (bindings.computedExtent(node) && node.position !== first) {
                this.ask(bindings, tasks, node, true);
            }
            if (is<Construct>(data)) {
                this.construction(bindings, tasks, node, data);
            } else if (bindings.reads(node)) {
                this.name(bindings, tasks, node, tested, i < part);
            } else if (is<Identifier>(data)) {
                this.typeName(tasks, node);
            } else if (is<Member>(data)) {
                this.member(bindings, tasks, node, data.name.of(node));
            } else if (is<Local>(data)) {
                if (data.role.same(localConst) && bindings.inputLocal(node)) {
                    this.ask(bindings, tasks, node, true);
                }
            } else if (tested && is<Call>(data) && requests(bindings, node)) {
                this.ask(bindings, tasks, node, false);
            }
        }
    }

    // The project is refused, so nobody asks these questions any more.
    refuse(tasks: mut<HeaderTasks>): void {
        for (let i: uint32 = 0; i < rowCount(this.found); i += 1) {
            const step: Step = rowAt(this.found, i);
            if (is<Question>(step) && step.needed) {
                tasks.refuseAnswer(step.node);
            }
        }
    }

    // The first need is on top of the work.
    push(work: mut<List<Step>>): void {
        for (let i = rowCount(this.found); i > 0; i -= 1) {
            appendRow<Step>(work, rowAt(this.found, i - 1));
        }
    }
}

// The value of a local or a request can depend on running code, follow from the source alone, or wait for another value.
export const running: uint32 = 0;
const settled: uint32 = 1;
const waiting: uint32 = 2;

export function outlook(bindings: Bindings, tasks: HeaderTasks, node: NodeId, needed: boolean): uint32 {
    const syntax = bindings.syntax();
    const source = syntax.production(node);
    const first = is<Local>(source) ? source.value.of(node).position : node.position;
    const end = syntax.subtreeEnd(node);
    let request = first;
    let open = false;
    for (let i = first; i < end; i += 1) {
        const site = new Id<Node>(i);
        const data = syntax.production(site);
        if (is<Literal>(data) && data.same(literalThis)) {
            return running;
        }
        if (is<Call>(data)) {
            const target = bindings.callTarget(site);
            // `code` gives a function, and no function is made while the compiler runs.
            if (is<CoreDeclaration>(target) && target.isCodeOperation()) {
                return running;
            }
            if (requests(bindings, site)) {
                open = true;
                const last = syntax.subtreeEnd(site);
                if (last > request) {
                    request = last;
                }
            } else if (i >= request && !is<CoreDeclaration>(target)) {
                if (!needed) {
                    return running;
                }
                open = true;
            }
        }
        if (
            is<Identifier>(data) &&
            !bindings.computedExtent(site) &&
            (data.role.same(typeNameRole) || data.role.same(typeHeadName))
        ) {
            if (is<TypeBinder>(bindings.typeTarget(site))) {
                return running;
            }
            if (bindings.inputSource(site) === null) {
                continue;
            }
        }
        const value = bindings.reads(site) ? bindings.value(site) : bindings.inputSource(site);
        if (is<ParameterValue | QuotedValue | BinderValue>(value)) {
            return running;
        }
        if (is<ConstantValue>(value) && bindings.quotedConstant(bindings.definition(value.owner))) {
            continue;
        }
        if (is<LocalValue>(value) && bindings.quotedConstant(value.site)) {
            continue;
        }
        if (is<ConstantValue>(value) && bindings.associated(value.owner) !== null) {
            return running;
        }
        if (is<ConstantValue>(value) && tasks.term(value.owner) === null) {
            open = true;
        }
        if (!is<LocalValue>(value)) {
            continue;
        }
        const position = value.site.position;
        if (position >= first && position < end) {
            continue;
        }
        if (!immutable(syntax, value.site)) {
            return running;
        }
        open = true;
    }
    return open ? waiting : settled;
}
