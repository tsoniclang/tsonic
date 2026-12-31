import { TypeApplication } from "../../syntax/nodes/type-syntax.js";
import { wordCall, wordInit } from "../resources/words.js";
import {
    type Primitive,
    libraryWord,
    primInit,
    primCompareExchange,
    primAllocate,
    primEnclose,
} from "../../names/declarations/standard.js";
import { Siblings } from "../../syntax/nodes/children.js";
import { IdList } from "../../base/identity/list.js";
import { ungroup } from "../../names/modules/resolution.js";
import {
    issueBODY05,
    issueBOUND01,
    issueCALL06,
    issueSIG01,
    issueSIG03,
    issueUNSAFE01,
} from "../../diagnostics/codes.js";
import { chargeCandidate } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { CoreDeclaration } from "../../names/declarations/core.js";
import { spelling } from "../../names/declarations/declaration.js";
import { BinderValue, ClassValue, Family } from "../../names/declarations/symbol.js";
import { is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../../platform/list.js";
import { Arrow, Call, Construct, Member, Index } from "../../syntax/nodes/expression.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { CallableHeader, FieldHeader } from "../../signatures/types/publication.js";
import { Scalar } from "../../types/domains/value.js";
import { Kind, kindNominal, kindInterface, kindNever, kindUInt32, kindVoid } from "../../types/domains/domains.js";
import type { TypedRows } from "../rows/body.js";
import { Collection } from "../collections/arrays.js";
import { type Brackets, brackets } from "../collections/brackets.js";
import { FunctionValue, noteFunction } from "../closures/callables.js";
import { ArrowSite } from "../closures/captures.js";
import { madeForm } from "./computed.js";
import { DeclaredCall, Invocation, OpenCall, type Selection } from "../calls/calls.js";
import { PartialCall } from "../inputs/callee.js";
import type { Context } from "../context/context.js";
import { CharacterCall, ScalarCall } from "../values/conversions.js";
import { NewError } from "../branches/errors.js";
import { acknowledged, refused } from "../calls/externals.js";
import {
    IdentityRead,
    DefaultObject,
    type ExpressionId,
    Faulty,
    type TypedExpression,
    View,
} from "../rows/expressions.js";
import { Destination, faulty, operandMismatch, term } from "../places/findings.js";
import { refine } from "../places/places.js";
import { writtenType, present } from "../inputs/static.js";
import { Explicit } from "../places/transfers.js";
import { LeftOut, Overloads } from "../inference/overloads.js";
import { Pattern } from "../values/patterns.js";
import { Apply, type Solving } from "../calls/application.js";
import {
    Selector,
    Elements,
    FirstElement,
    Listed,
    Method,
    Ready,
    FirstInput,
    WrappingInput,
    Require,
    Settle,
    Through,
} from "./tasks.js";
import { type BoundFamily, Receiver, requiredMembers } from "../inference/interfaces.js";
import { sharedField, WrittenField } from "../places/shared-fields.js";
import { Projector, inRecord, instanceMember, member, receiverFunction, SelectField } from "../collections/members.js";
import { offered } from "../rows/offers.js";
import { argumentAt, ResourceMember, ResourceUse } from "../resources/resources.js";
import { LiteralInput, writtenNumber } from "../values/literals.js";
import { ArraySite, waiting } from "../calls/waiting.js";
import { opNegate, opPower } from "../../syntax/tokens/operators.js";
import { arithmetic, ArithmeticRequest, secondType } from "../values/operators.js";
import { NumericResult, Request } from "../choices/operands.js";
import { quoting } from "../calls/quoting.js";
import { sourceElement } from "../collections/spread.js";
import { Stack } from "./stack.js";

// The function that is called has no meaning, so it can be one that never gives control back.
function doubt(context: mut<Context>, rows: mut<TypedRows>): void {
    const never = context.headers.types().existingPrimitive(kindNever);
    context.flow.doubt(rows, context.headers.editTypes().bounds.identify(never));
}

// The steps of the calls and of the array literals in one expression.
function fixed(context: Context, family: Family): boolean {
    const header = context.headers.at(family.first);
    if (!is<CallableHeader>(header)) {
        return false;
    }
    const slot = header.external;
    return slot !== null && context.headers.rules(slot).effects.fixed;
}

export class Calls {
    stack: Stack;
    // Array literals inside of each other whose elements are being typed.
    private waiting: List<Brackets>;
    // Calls that were found and whose array literals are being made.
    private solving: List<Solving>;

    constructor() {
        this.stack = new Stack();
        this.waiting = createList<Brackets>();
        this.solving = createList<Solving>();
    }

    // A fixed native member uses the usual static lookup, overload selection and call lowering.
    staticValue(
        this: mut<Calls>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        request: Request,
        data: Member,
        reports: mut<Reports>,
    ): boolean {
        const root = this.stack.base;
        if (root === null || !context.bindings.named(root)) {
            return false;
        }
        const binding = context.bindings.value(root);
        if (!is<ClassValue>(binding)) {
            return false;
        }
        const node = request.node;
        const name = data.name.of(node);
        const family = member(context, binding.owner, name, null, reports);
        if (family === null) {
            this.stack.results.append(faulty(context, rows, node));
            return true;
        }
        if (!fixed(context, family)) {
            return false;
        }
        const read = new Invocation(node, node, new Siblings(0, 0), request.expected);
        const selected = read.chosen(context, family, null, null, reports);
        this.arguments(context, rows, read, selected, reports);
        return true;
    }

    call(
        this: mut<Calls>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        request: Request,
        data: Call | TypeApplication | Construct,
        reports: mut<Reports>,
    ): void {
        const syntax = context.bindings.syntax();
        if (!reports.admitWork(chargeCandidate, 1, syntax.span(request.node))) {
            return;
        }
        if (is<TypeApplication>(data)) {
            const role = context.bindings.coreType(data.head.of(request.node));
            if (role !== null && role.isWhere()) {
                const name = syntax.child(request.node, 1);
                const family = context.bindings.pointed(name) ? context.bindings.value(name) : null;
                if (!is<Family>(family)) {
                    reports.report(Finding.expected(issueBODY05, syntax.span(name), null, "Callable"));
                    this.stack.results.append(faulty(context, rows, request.node));
                    return;
                }
                const inputs = new Siblings(2, data.inputs.count - 1);
                const call = new Invocation(request.node, request.node, inputs, null);
                const selected = call.chosen(context, family, null, null, reports);
                this.arguments(context, rows, call, selected, reports);
                return;
            }
        }
        const invocation = new Invocation(request.node, request.node, data, request.expected);
        if (is<Construct>(data)) {
            this.construct(context, rows, invocation, data, reports);
        } else if (is<TypeApplication>(data)) {
            const selected = invocation.select(context, data.head.of(request.node), reports);
            this.arguments(context, rows, invocation, selected, reports);
        } else {
            this.invoke(context, rows, invocation, data, reports);
        }
    }

    private construct(
        this: mut<Calls>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        invocation: Invocation,
        data: Construct,
        reports: mut<Reports>,
    ): void {
        const selected = invocation.construct(context, rows, data, reports);
        if (!is<DefaultObject>(selected)) {
            this.arguments(context, rows, invocation, selected, reports);
            return;
        }
        if (invocation.acknowledged()) {
            const syntax = context.bindings.syntax();
            reports.report(refused(syntax, invocation.call, syntax.span(invocation.node)));
            this.stack.results.append(faulty(context, rows, invocation.node));
        } else {
            this.stack.results.append(rows.expression(invocation.node, selected.type, selected));
        }
    }

    private core(
        this: mut<Calls>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        invocation: Invocation,
        name: CoreDeclaration,
        reports: mut<Reports>,
    ): boolean {
        const wrapping = name.wrapping();
        if (wrapping !== null) {
            const syntax = context.bindings.syntax();
            const head = invocation.callee(syntax);
            const unary = wrapping.operator.same(opNegate);
            if (invocation.acknowledged()) {
                reports.report(refused(syntax, invocation.call, syntax.span(head)));
            } else if (invocation.primitiveArity(syntax, head, unary ? 1 : 2, 1, reports)) {
                const written = invocation.typeArgument(syntax);
                const type = written === null ? null : argumentAt(context, written, head, reports);
                if (written === null || type !== null) {
                    const left = invocation.argument(context.bindings, 0);
                    const tree = context.bindings.syntax();
                    const bare = type === null && this.stack.peers.inspect(tree, left, reports) !== null;
                    const rightFirst =
                        bare &&
                        !unary &&
                        !wrapping.operator.same(opPower) &&
                        this.stack.peers.inspect(tree, invocation.argument(context.bindings, 1), reports) === null;
                    const input = rightFirst ? invocation.argument(context.bindings, 1) : left;
                    const expected = bare && !rightFirst ? invocation.expected : type;
                    this.stack.push(new WrappingInput(invocation, wrapping, type, rightFirst, null));
                    this.stack.push(new Request(input, expected, false));
                    return true;
                }
            }
            this.stack.results.append(faulty(context, rows, invocation.node));
        } else if (name.isTypeIdentity()) {
            const syntax = context.bindings.syntax();
            const head = invocation.callee(syntax);
            const site = invocation.typeArgument(syntax);
            const ok = invocation.primitiveArity(syntax, head, 0, 1, reports);
            if (ok && site === null) {
                reports.report(Finding.difference(issueSIG03, syntax.span(invocation.call), syntax.span(head), 1, 0));
            }
            if (invocation.acknowledged()) {
                reports.report(refused(syntax, invocation.call, syntax.span(head)));
            }
            const subject = ok && site !== null ? writtenType(context, site, head, null, reports) : null;
            const result = context.headers.types().existingPrimitive(kindUInt32);
            if (subject === null) {
                this.stack.results.append(faulty(context, rows, invocation.node));
            } else {
                // A closed body may go straight to evaluation, without template relocation.
                const key: IdentityRead | Scalar = context.headers.types().open(subject)
                    ? new IdentityRead(subject)
                    : Scalar.typeKey(subject.position);
                this.stack.results.append(rows.expression(invocation.node, result, key));
            }
        } else if (name.isUnsafeOperation()) {
            this.acknowledge(context, rows, invocation, reports);
        } else if (name.isComptimeOperation() || name.isCodeOperation()) {
            this.request(context, rows, invocation, name.isCodeOperation(), reports);
        } else {
            const op = name.primitive();
            if (op !== null && op.carrier.same(libraryWord) && (!op.same(primInit) || invocation.supplied !== null)) {
                const use = this.word(context, invocation, op, reports);
                this.arguments(context, rows, invocation, use, reports);
            } else if (op !== null || name.isReplaceOperation()) {
                this.primitive(context, rows, new FirstInput(invocation, null, op), reports);
            } else {
                return false;
            }
        }
        return true;
    }

    private word(
        context: mut<Context>,
        invocation: Invocation,
        op: Primitive,
        reports: mut<Reports>,
    ): ResourceUse | null {
        const syntax = context.bindings.syntax();
        const head = invocation.callee(syntax);
        const count: uint32 = op.same(primInit) ? 1 : op.same(primCompareExchange) ? 3 : 2;
        if (!invocation.primitiveArity(syntax, head, op.count, count, reports)) {
            return null;
        }
        const supplied = invocation.supplied;
        if (supplied === null) {
            reports.report(Finding.difference(issueSIG03, syntax.span(invocation.call), syntax.span(head), count, 0));
            return null;
        }
        return wordCall(context, supplied, head, op, reports);
    }

    private invoke(
        this: mut<Calls>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        invocation: Invocation,
        data: Call,
        reports: mut<Reports>,
    ): void {
        const syntax = context.bindings.syntax();
        const callee = data.callee.of(invocation.call);
        const site = ungroup(syntax, callee);
        const form = syntax.production(site);
        const direct = context.bindings.named(site);
        if (direct || !is<Member>(form)) {
            const name = direct ? context.bindings.value(site) : null;
            const binder = is<BinderValue>(name) ? context.headers.typeAt(name.site) : null;
            const typeHead = binder !== null && context.headers.types().staticDomain(binder) === null;
            if (!is<Family | CoreDeclaration>(name) && !typeHead) {
                this.stack.push(new Through(invocation, callee));
                this.stack.push(new Request(callee, null, false));
                return;
            }
            if (is<CoreDeclaration>(name) && this.core(context, rows, invocation, name, reports)) {
                return;
            }
            const selected = invocation.select(context, callee, reports);
            if (is<Explicit>(selected) && this.taken(context, rows, invocation, selected, reports)) {
                return;
            }
            this.arguments(context, rows, invocation, selected, reports);
            return;
        }
        const receiver = form.receiver.of(site);
        const name = form.name.of(site);
        const root = ungroup(syntax, receiver);
        const binding = context.bindings.named(root) ? context.bindings.value(root) : null;
        if (is<BinderValue>(binding)) {
            const type = context.headers.typeAt(binding.site);
            if (type !== null && context.headers.types().staticDomain(type) === null) {
                const place = syntax.span(name);
                const origin = syntax.span(binding.site);
                const subject = new Receiver(null, type, null);
                const bound = requiredMembers(context, subject, name, rows, reports);
                if (bound === null) {
                    if (!reports.stopped()) {
                        reports.report(Finding.plain(issueBOUND01, place, origin));
                    }
                    this.stack.results.append(faulty(context, rows, invocation.node));
                    return;
                }
                const target = this.requirement(context, rows, invocation, bound, reports);
                this.arguments(context, rows, invocation, target, reports);
                return;
            }
        }
        if (is<ClassValue>(binding)) {
            const family = member(context, binding.owner, name, null, reports);
            if (family !== null && fixed(context, family)) {
                reports.report(Finding.expected(issueBODY05, syntax.span(name), null, "Callable"));
                this.stack.results.append(faulty(context, rows, invocation.node));
                return;
            }
            if (family === null) {
                doubt(context, rows);
            }
            const selected = family === null ? null : invocation.chosen(context, family, null, null, reports);
            this.arguments(context, rows, invocation, selected, reports);
        } else {
            this.stack.method(context, rows, new Method(invocation, site, name, null), receiver, reports);
        }
    }

    // `comptime(…)` and `code<F>(…)`, whose operand runs while the compiler runs.
    private request(
        this: mut<Calls>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        invocation: Invocation,
        making: boolean,
        reports: mut<Reports>,
    ): void {
        const callee = invocation.callee(context.bindings.syntax());
        const made = making ? madeForm(context, invocation, callee, reports) : null;
        const syntax = context.bindings.syntax();
        const spread = made !== null && invocation.refusesSpread(syntax, null, reports);
        if (spread || (making ? made === null : !invocation.arity(syntax, callee, 1, reports))) {
            this.stack.results.append(faulty(context, rows, invocation.node));
            return;
        }
        const operand = invocation.argument(context.bindings, 0);
        if (!present(context, operand, reports)) {
            this.stack.results.append(faulty(context, rows, invocation.node));
            return;
        }
        const expected = made === null ? invocation.expected : made.argument;
        this.stack.push(new Require(invocation.node, rows.expressions.count(), made));
        this.stack.push(new Request(operand, expected, false));
    }

    // The acknowledgement is for this operation only. A declaration fixes both arities.
    private primitive(
        this: mut<Calls>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        task: FirstInput,
        reports: mut<Reports>,
    ): void {
        const invocation = task.invocation;
        const primitive = task.primitive;
        const syntax = context.bindings.syntax();
        const callee = invocation.callee(syntax);
        const raw = primitive !== null && primitive.raw;
        const count: uint32 = primitive === null ? 2 : primitive.count;
        if (raw !== invocation.acknowledged()) {
            if (raw) {
                reports.report(Finding.plain(issueUNSAFE01, syntax.span(invocation.call), syntax.span(callee)));
            } else {
                reports.report(refused(syntax, invocation.call, syntax.span(invocation.node)));
            }
        } else if (invocation.primitiveArity(syntax, callee, count, 1, reports)) {
            const written = invocation.typeArgument(syntax);
            const type = written === null ? null : argumentAt(context, written, callee, reports);
            if (written === null || type !== null) {
                if (primitive !== null && primitive.same(primAllocate)) {
                    const expected = invocation.expected;
                    const types = context.headers.types();
                    const inferred =
                        expected !== null && types.kind(expected).same(new Kind(primitive.carrier))
                            ? types.argument(expected, 0)
                            : null;
                    const element = type ?? inferred;
                    if (element !== null) {
                        const target = ResourceUse.carrier(context, primitive, element);
                        this.arguments(context, rows, invocation, target, reports);
                        return;
                    }
                    const tree = context.bindings.syntax();
                    reports.report(Finding.plain(issueCALL06, tree.span(invocation.call), tree.span(callee)));
                } else {
                    this.stack.push(new FirstInput(invocation, type, primitive));
                    const first = invocation.argument(context.bindings, 0);
                    if (primitive !== null && primitive.same(primEnclose) && type !== null) {
                        this.input(context, invocation, 0, Destination.builtIn(type));
                    } else {
                        const goal = invocation.expected;
                        const types = context.headers.types();
                        const expected =
                            primitive !== null &&
                            primitive.same(primInit) &&
                            goal !== null &&
                            types.kind(goal).same(new Kind(libraryWord))
                                ? types.argument(goal, 0)
                                : null;
                        // replace prepares a writable place before evaluating the new value.
                        this.stack.push(
                            primitive === null ? Request.destination(first) : new Request(first, expected, false),
                        );
                    }
                    return;
                }
            }
        }
        this.stack.results.append(faulty(context, rows, invocation.node));
    }

    // A replacement uses the declared place even under a refinement. Other calls use the actual input.
    wrappingInput(
        this: mut<Calls>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        task: WrappingInput,
        reports: mut<Reports>,
    ): void {
        const invocation = task.invocation;
        const given = this.stack.results.pop();
        const input = rows.expressions.at(given);
        const types = context.headers.types();
        const explicit = task.type;
        if (is<Faulty>(input.meaning)) {
            this.stack.results.append(faulty(context, rows, invocation.node));
            return;
        }
        const first = task.first;
        if (
            first === null &&
            explicit !== null &&
            !input.type.same(explicit) &&
            !types.kind(input.type).same(kindNever)
        ) {
            reports.report(operandMismatch(context, input.node, input.type, term(context, explicit), null));
            this.stack.results.append(faulty(context, rows, invocation.node));
            return;
        }
        const operator = task.declaration.operator;
        if (first === null && !operator.same(opNegate)) {
            const other = invocation.argument(context.bindings, task.rightFirst ? 0 : 1);
            const expected = secondType(context, operator, explicit ?? input.type);
            this.stack.push(new WrappingInput(invocation, task.declaration, explicit, task.rightFirst, given));
            this.stack.push(new Request(other, expected, false));
            return;
        }
        const left = first === null || task.rightFirst ? given : first;
        const right = first === null || task.rightFirst ? first : given;
        const request = new ArithmeticRequest(invocation.node, task.declaration, explicit ?? invocation.expected);
        const operation = arithmetic(
            context,
            request,
            rows.expressions.at(left),
            right === null ? null : rows.expressions.at(right),
            reports,
        );
        if (operation === null) {
            this.stack.results.append(faulty(context, rows, invocation.node));
        } else {
            this.stack.results.append(
                new NumericResult(invocation.node, operation, left, right, false).record(context, rows, reports),
            );
        }
    }

    firstInput(
        this: mut<Calls>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        task: FirstInput,
        reports: mut<Reports>,
    ): void {
        const invocation = task.invocation;
        const primitive = task.primitive;
        const given = this.stack.results.pop();
        const form = rows.expressions.at(given).meaning;
        if (is<Faulty>(form)) {
            this.stack.results.append(faulty(context, rows, invocation.node));
            return;
        }
        const first = primitive === null && is<View>(form) ? form.base : given;
        const type = rows.expressions.at(first).type;
        let element = task.type;
        if (element === null && primitive !== null && !primitive.same(primEnclose) && !primitive.same(primInit)) {
            const types = context.headers.types();
            if (!types.kind(type).same(new Kind(primitive.carrier))) {
                const syntax = context.bindings.syntax();
                reports.report(
                    Finding.plain(
                        issueCALL06,
                        syntax.span(rows.expressions.at(first).node),
                        syntax.span(invocation.call),
                    ),
                );
                this.stack.results.append(faulty(context, rows, invocation.node));
                return;
            }
            element = types.argument(type, 0);
        }
        const use =
            primitive === null
                ? ResourceUse.replacing(element ?? type)
                : primitive.same(primInit)
                  ? wordInit(context, rows.expressions.at(first).node, type, reports)
                  : ResourceUse.carrier(context, primitive, element ?? type);
        if (use === null) {
            this.stack.results.append(faulty(context, rows, invocation.node));
            return;
        }
        this.stack.push(new Apply(invocation, use));
        for (let remaining = invocation.count(); remaining > 1; remaining -= 1) {
            this.input(context, invocation, remaining - 1, use.expected(remaining - 1));
        }
        this.stack.push(new Ready(first));
    }

    // Asks for the value of an input whose type is known.
    private input(
        this: mut<Calls>,
        context: Context,
        invocation: Invocation,
        position: uint32,
        input: Destination,
    ): void {
        const node = invocation.argument(context.bindings, position);
        const literal = writtenNumber(context.bindings.syntax(), node);
        if (literal === null) {
            let request = new Request(node, input.type, false);
            request.changing = input.storage.mutable();
            this.stack.push(request);
        } else {
            this.stack.push(new LiteralInput(node, input, literal));
        }
    }

    // Evaluate receiver, then index. The mark belongs only to the last selection.
    subscript(this: mut<Calls>, request: Request, node: NodeId, data: Index, trusted: boolean): void {
        this.stack.push(new Selector(request, data.index.of(node), trusted));
        this.stack.push(request.receiver(data.receiver.of(node)));
    }

    // Keep the evaluated base and use the normal overload, argument and loan checks.
    project(
        this: mut<Calls>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        task: Selector | SelectField,
        reports: mut<Reports>,
    ): boolean {
        if (is<Selector>(task) ? task.trusted : spelling(context.bindings.syntax(), task.name) !== "value") {
            return false;
        }
        const node = is<Selector>(task) ? task.request.node : task.node;
        const writing = is<Selector>(task) ? task.request.changing : task.changing;
        const request = new Projector(node, is<Selector>(task), writing);
        const receiver = this.stack.results.at(this.stack.results.count() - 1);
        const value = rows.expressions.at(receiver);
        if (is<Faulty>(value.meaning)) {
            return false;
        }
        const base = new Receiver(receiver, value.type, null);
        const family = request.family(context, rows, base, reports);
        if (family === null) {
            return false;
        }
        this.stack.results.pop();
        const invocation = new Invocation(node, node, new Siblings(1, request.index ? 1 : 0), null);
        // As for an ordinary call, a temporary lives through this expression.
        // The use of the result determines whether the loan must last longer.
        const target = is<Family>(family)
            ? invocation.chosen(context, family, base, null, reports)
            : new Overloads(family, null, null, null, new LeftOut(null, null));
        this.arguments(context, rows, invocation, target, reports);
        return true;
    }

    // Acknowledging a call or a read does not invoke a closure.
    private acknowledge(
        this: mut<Calls>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        whole: Invocation,
        reports: mut<Reports>,
    ): void {
        const inner = acknowledged(context, whole, reports);
        const syntax = context.bindings.syntax();
        if (inner !== null && !is<Invocation>(inner)) {
            const access = syntax.production(inner);
            if (is<Index>(access)) {
                this.subscript(new Request(whole.node, whole.expected, false), inner, access, true);
                return;
            }
            this.stack.results.append(faulty(context, rows, whole.node));
            return;
        }
        const data = inner === null ? null : syntax.production(inner.call);
        if (inner !== null && is<Call>(data)) {
            this.invoke(context, rows, inner, data, reports);
        } else if (inner !== null && is<Construct>(data)) {
            this.construct(context, rows, inner, data, reports);
        } else {
            this.stack.results.append(faulty(context, rows, whole.node));
        }
    }

    literal(
        this: mut<Calls>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        listed: Listed,
        reports: mut<Reports>,
    ): void {
        this.stack.literal(context, rows, listed, reports);
    }

    alike(
        this: mut<Calls>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        first: FirstElement,
        reports: mut<Reports>,
    ): void {
        this.stack.alike(context, rows, first, reports);
    }

    // Types the elements that do not wait. Their values stay on the stack, in the order of the source.
    gather(this: mut<Calls>, context: Context, rows: mut<TypedRows>, task: Elements, reports: mut<Reports>): void {
        const last = task.last;
        let array = last === null ? brackets(context, task.request.node, reports) : popRow(this.waiting);
        if (last !== null) {
            const id = this.stack.results.pop();
            const value: TypedExpression = rows.expressions.at(id);
            const nothing = !is<Faulty>(value.meaning) && context.headers.types().kind(value.type).same(kindVoid);
            if (nothing) {
                reports.report(Finding.plain(issueSIG01, context.bindings.syntax().span(value.node), null));
            }
            const missing = nothing || (array.source(last) && sourceElement(context, value, reports) === null);
            const given = missing ? faulty(context, rows, value.node) : id;
            array.give(context, rows, last, given);
            this.stack.results.append(given);
        }
        const next = array.next(last === null ? 0 : last + 1);
        if (next === null || reports.stopped()) {
            return;
        }
        this.stack.push(new Elements(task.request, next));
        this.stack.push(task.request.child(array.node(next), array.expected(next)));
        appendRow(this.waiting, move(array));
    }

    // An element that was typed while its literal waited for its place.
    typed(node: NodeId): ExpressionId | null {
        const count = rowCount(this.solving);
        return count === 0 ? null : rowAt(this.solving, count - 1).solution.typed(node);
    }

    // Finds the call, then asks for its array literals, whose places are known now.
    solve(this: mut<Calls>, context: mut<Context>, rows: mut<TypedRows>, apply: Apply, reports: mut<Reports>): void {
        const found = apply.solving(context, rows, this.stack.results, reports);
        if (found === null) {
            this.stack.results.append(faulty(context, rows, apply.invocation.node));
            return;
        }
        this.stack.push(new Settle());
        for (let i: uint32 = 0; i < found.solution.arrayCount(); i += 1) {
            const position = found.solution.placeOf(i);
            const place = apply.invocation.place(context, found.call, position).type;
            this.stack.push(new Request(apply.invocation.argument(context.bindings, position), place, false));
        }
        appendRow(this.solving, move(found));
    }

    settle(this: mut<Calls>, context: mut<Context>, rows: mut<TypedRows>, reports: mut<Reports>): ExpressionId {
        const solving = popRow(this.solving);
        let made = new IdList<TypedExpression>();
        for (let i: uint32 = 0; i < solving.solution.arrayCount(); i += 1) {
            made.append(this.stack.results.pop());
        }
        return solving.finish(context, rows, made, reports);
    }

    private requirement(
        context: mut<Context>,
        rows: TypedRows,
        invocation: Invocation,
        bound: BoundFamily,
        reports: mut<Reports>,
    ): Selection | null {
        const choices = new Overloads(bound, null, null, null, new LeftOut(null, null));
        if (bound.count() > 1) {
            return choices;
        }
        const only = choices.choice(context.bindings, rows, 0);
        return invocation.declared(context, only.declaration, only.receiver, null, reports);
    }

    private selected(
        this: mut<Calls>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        task: Method,
        target: Selection | null,
        reports: mut<Reports>,
    ): void {
        const apply = target === null ? null : new Apply(task.invocation, target);
        if (!this.stack.replay(context, rows, task, apply, reports)) {
            this.arguments(context, rows, task.invocation, target, reports);
        }
    }

    private operate(
        this: mut<Calls>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        task: Method,
        target: ResourceMember,
        reports: mut<Reports>,
    ): void {
        const selected = task.invocation.member(context, rows, task.callee, target, reports);
        this.selected(context, rows, task, selected, reports);
    }

    private duplicate(
        this: mut<Calls>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        task: Method,
        supplied: Receiver,
        reports: mut<Reports>,
    ): boolean {
        if (!context.bindings.cloneReceiver(task.callee)) {
            return false;
        }
        const receiver = supplied.id;
        if (receiver === null) {
            return false;
        }
        const value = rows.expressions.at(receiver);
        const types = context.headers.types();
        const kind = types.kind(value.type);
        if (kind.same(kindNominal) || kind.same(kindInterface)) {
            const owner = types.nominalOwner(value.type);
            if (context.bindings.instanceMember(owner, task.name) !== null) {
                return false;
            }
        }
        const call = task.invocation;
        const copy = new Explicit(call.node, task.name, value.node, false);
        if (this.stack.replay(context, rows, task, null, reports)) {
            return true;
        }
        const ok = call.primitiveArity(context.bindings.syntax(), task.name, 0, 0, reports);
        if (call.acknowledged()) {
            reports.report(refused(context.bindings.syntax(), call.call, context.bindings.syntax().span(task.name)));
        }
        const result = ok ? copy.select(context, rows, receiver, reports) : null;
        this.stack.results.append(result === null ? faulty(context, rows, call.node) : result);
        return true;
    }

    method(this: mut<Calls>, context: mut<Context>, rows: mut<TypedRows>, task: Method, reports: mut<Reports>): void {
        const receiver = this.stack.results.pop();
        const value: TypedExpression = rows.expressions.at(receiver);
        const written = spelling(context.bindings.syntax(), task.name);
        const selection = new SelectField(task.callee, task.name, false);
        const faulted = is<Faulty>(value.meaning);
        const offer = faulted ? null : offered(context.headers.types(), value.type, written);
        if (offer !== null && !offer.property) {
            this.operate(context, rows, task, new ResourceMember(offer, receiver), reports);
            return;
        }
        const inside = offer !== null || (!faulted && inRecord(context.headers.types(), value.type, written));
        const supplied = new Receiver(receiver, value.type, null);
        const bound = faulted || inside ? null : requiredMembers(context, supplied, task.name, rows, reports);
        if (bound !== null) {
            const call = this.requirement(context, rows, task.invocation, bound, reports);
            this.selected(context, rows, task, call, reports);
            return;
        }
        const common =
            faulted || inside
                ? null
                : sharedField(context, rows, new WrittenField(task.callee, task.name), receiver, reports);
        if (common !== null) {
            this.stored(context, rows, task, common, reports);
            return;
        }
        const extension = faulted || inside ? null : receiverFunction(context, value.type, task.callee, task.name);
        if (extension !== null) {
            const call = task.invocation.withBase(context.bindings.syntax(), task.callee, receiver);
            const selected = call.chosen(context, extension, null, null, reports);
            const apply = selected === null ? null : new Apply(call, selected);
            if (!this.stack.replay(context, rows, task, apply, reports)) {
                this.arguments(context, rows, call, selected, reports);
            }
            return;
        }
        if (!faulted && !inside && this.duplicate(context, rows, task, supplied, reports)) {
            return;
        }
        const family = faulted || inside ? null : instanceMember(context, value.type, task.name, reports);
        if (inside || (family !== null && is<FieldHeader>(context.headers.at(family.first)))) {
            const field = selection.select(context, rows, receiver, reports);
            const place = field === null ? faulty(context, rows, task.callee) : field;
            this.stored(context, rows, task, place, reports);
            return;
        }
        if (family === null) {
            doubt(context, rows);
        }
        const target = family === null ? null : task.invocation.chosen(context, family, supplied, null, reports);
        this.selected(context, rows, task, target, reports);
    }

    // Calls the function that is in this field.
    private stored(
        this: mut<Calls>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        task: Method,
        field: ExpressionId,
        reports: mut<Reports>,
    ): void {
        if (this.stack.replay(context, rows, task, null, reports)) {
            return;
        }
        const refined = refine(context, rows, field, reports);
        this.stack.results.append(noteFunction(context, rows, refined));
        this.through(context, rows, new Through(task.invocation, task.callee), reports);
    }

    // Calls the value that has just been evaluated.
    through(this: mut<Calls>, context: mut<Context>, rows: mut<TypedRows>, task: Through, reports: mut<Reports>): void {
        const callee = this.stack.results.pop();
        if (is<Faulty>(rows.expressions.at(callee).meaning)) {
            doubt(context, rows);
        }
        const target = task.invocation.through(context, rows, task.callee, callee, reports);
        this.arguments(context, rows, task.invocation, target, reports);
    }

    // `move(arrow)` is one expression, because the arrow takes its captures.
    private taken(
        this: mut<Calls>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        invocation: Invocation,
        target: Explicit,
        reports: mut<Reports>,
    ): boolean {
        const arrow = ungroup(context.bindings.syntax(), target.source);
        if (!target.moving || !is<Arrow>(context.bindings.syntax().production(arrow))) {
            return false;
        }
        this.stack.results.append(
            new ArrowSite(arrow, invocation.node, true).check(context, rows, invocation.expected, reports),
        );
        return true;
    }

    private arguments(
        this: mut<Calls>,
        context: Context,
        rows: mut<TypedRows>,
        call: Invocation,
        target: Selection | null,
        reports: mut<Reports>,
    ): void {
        const invocation = target === null ? call : quoting(context, rows, call, target, reports);
        if (invocation === null) {
            this.stack.results.append(faulty(context, rows, call.node));
            return;
        }
        const builtIn = target !== null && !is<PartialCall | Overloads | DeclaredCall | OpenCall>(target);
        const spread = builtIn && invocation.refusesSpread(context.bindings.syntax(), null, reports);
        const wrong = spread || (builtIn && invocation.acknowledged());
        if (wrong && !spread) {
            const syntax = context.bindings.syntax();
            reports.report(refused(syntax, invocation.call, syntax.span(invocation.node)));
        }
        if (target === null || wrong) {
            this.stack.results.append(faulty(context, rows, invocation.node));
            return;
        }
        const apply = new Apply(invocation, target);
        const first = apply.begin(this.stack.results);
        this.stack.push(move(apply));
        for (let remaining = invocation.count(); remaining > first; remaining -= 1) {
            const node = invocation.argument(context.bindings, remaining - 1);
            const position = remaining - 1;
            if (is<PartialCall | Overloads>(target)) {
                const waits = waiting(context, target, invocation, position);
                if (is<ArraySite>(waits)) {
                    this.stack.push(new Elements(new Request(node, null, false), null));
                }
                if (waits !== null) {
                    continue;
                }
                const place = is<PartialCall>(target) ? invocation.place(context, target, position) : null;
                const known = place === null || context.headers.types().open(place.type) ? null : place.type;
                let request = new Request(node, known, known === null);
                request.changing = place !== null && place.storage.mutable();
                this.stack.push(request);
            } else if (is<Collection>(target)) {
                this.stack.push(new Request(node, target.input.type, false));
            } else if (is<DeclaredCall | OpenCall | FunctionValue | NewError | ResourceUse>(target)) {
                const input = is<NewError>(target)
                    ? target.input
                    : is<ResourceUse>(target)
                      ? target.expected(position)
                      : is<DeclaredCall | OpenCall>(target)
                        ? invocation.place(context, target, position)
                        : target.input(context, position);
                this.input(context, invocation, position, input);
            } else if (is<Pattern>(target)) {
                this.stack.push(new Request(node, null, false));
            } else if (is<CharacterCall>(target)) {
                this.stack.push(new Request(node, target.codeInput(context, node), false));
            } else if (
                is<ScalarCall>(target) &&
                target.target !== null &&
                writtenNumber(context.bindings.syntax(), node) !== null
            ) {
                const request = new Request(node, context.headers.types().representation(target.target), false);
                this.stack.results.append(request.number(context, rows, reports, true));
            } else {
                this.stack.push(new Request(node, null, false));
            }
        }
    }
}
