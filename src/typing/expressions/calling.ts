import { boundExclusiveGuard } from "../../source/facts.js";
import { Siblings } from "../../syntax/nodes/children.js";
import { IdList } from "../../base/identity/list.js";
import { ungroup } from "../../names/modules/resolution.js";
import { issueBODY05, issueCALL06, issueSIG01 } from "../../diagnostics/codes.js";
import { chargeCandidate } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { CoreDeclaration } from "../../names/declarations/core.js";
import { spelling } from "../../names/declarations/declaration.js";
import { ClassValue, Family } from "../../names/declarations/symbol.js";
import { type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../../platform/list.js";
import { Arrow, Call, Construct, Member, Index } from "../../syntax/nodes/expression.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { CallableHeader, FieldHeader } from "../../signatures/types/publication.js";
import { Kind, kindNever, kindVoid } from "../../types/domains/domains.js";
import { builtLock } from "../../types/builtins/operations.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import { Collection, Subscript, measured, placed, wanted, lentElement } from "../collections/arrays.js";
import { type Brackets, brackets } from "../collections/brackets.js";
import { FunctionValue, noteFunction } from "../closures/callables.js";
import { ArrowSite } from "../closures/captures.js";
import { madeForm } from "./computed.js";
import { CheckedCall, DeclaredCall, Invocation, OpenCall, type Selection } from "../calls/calls.js";
import { PartialCall } from "../inputs/callee.js";
import type { Context } from "../context/context.js";
import { CharacterCall, ScalarCall } from "../values/conversions.js";
import { NewError } from "../branches/errors.js";
import { acknowledged, refused } from "../calls/externals.js";
import { misplacedLock } from "../branches/guards.js";
import { DefaultObject, type ExpressionId, Faulty, type TypedExpression, View } from "../rows/expressions.js";
import { Destination, faulty } from "../places/findings.js";
import { refine } from "../places/places.js";
import { present } from "../inputs/static.js";
import { Explicit } from "../places/transfers.js";
import { LeftOut, Overloads } from "../inference/overloads.js";
import { Pattern } from "../values/patterns.js";
import { Apply, type Solving } from "../calls/application.js";
import { Selector, Elements, FirstElement, Listed, Method, Ready, Replacing, Require, Settle, Through } from "./tasks.js";
import { Receiver, requiredMembers } from "../inference/interfaces.js";
import { sharedField, WrittenField } from "../places/shared-fields.js";
import { inRecord, instanceMember, member, SelectField } from "../collections/members.js";
import { domainFloat64, type NumericDomain } from "../../names/declarations/standard.js";
import { offered } from "../rows/offers.js";
import { argumentAt, hasPayload, ResourceMember, ResourceUse } from "../resources/resources.js";
import { LiteralInput, writtenNumber } from "../values/literals.js";
import { ArraySite, waiting } from "../calls/waiting.js";
import { Request } from "../choices/operands.js";
import { quoting } from "../calls/quoting.js";
import { elementNode, sourceElement, spreadAt, spreadIn, SpreadList, spreads } from "../collections/spread.js";
import { Stack } from "./stack.js";

const emptyList = "Empty brackets do not say the type of the elements. Write the type of the place, as in const names: string[] = [];";

// The element that has been evaluated before the others.
class Known implements ImplicitlyCopyable {
    readonly id: ExpressionId;
    readonly position: uint32;

    constructor(id: ExpressionId, position: uint32) {
        this.id = id;
        this.position = position;
    }
}

// The function that is called has no meaning, so it can be one that never gives control back.
function doubt(context: mut<Context>, rows: mut<TypedRows>): void {
    context.flow.doubt(rows, context.headers.types().existingPrimitive(kindNever));
}

// The steps of the calls and of the array literals in one expression.
function fixed(context: Context, family: Family): boolean {
    const header = context.headers.at(family.first);
    if (!is<CallableHeader>(header)) return false;
    const slot = header.external;
    return slot !== null && context.headers.rules(slot).effects.fixed;
}

export class Calls {
    stack: Stack;
    // The call that may take a lock.
    private readonly locking: NodeId | null;
    // Array literals inside of each other whose elements are being typed.
    private waiting: List<Brackets>;
    // Calls that were found and whose array literals are being made.
    private solving: List<Solving>;

    constructor(locking: NodeId | null) {
        this.stack = new Stack();
        this.waiting = createList<Brackets>();
        this.solving = createList<Solving>();
        this.locking = locking;
    }

    // A fixed native member uses the usual static lookup, overload selection and call lowering.
    staticValue(this: mut<Calls>, context: mut<Context>, rows: mut<TypedRows>, request: Request, data: Member,
        reports: mut<Reports>): boolean {
        const root = this.stack.base;
        if (root === null || !context.bindings.named(root)) return false;
        const binding = context.bindings.value(root);
        if (!is<ClassValue>(binding)) return false;
        const node = request.node;
        const name = data.name.of(node);
        const family = member(context, binding.owner, name, null, reports);
        if (family === null) {
            this.stack.results.append(faulty(context, rows, node));
            return true;
        }
        if (!fixed(context, family)) return false;
        const read = new Invocation(node, node, new Siblings(0, 0), request.checked, request.expected);
        const selected = read.chosen(context, family, null, null, reports);
        this.arguments(context, rows, read, selected, reports);
        return true;
    }

    call(this: mut<Calls>, context: mut<Context>, rows: mut<TypedRows>, request: Request,
        data: Call | Construct, reports: mut<Reports>): void {
        const syntax = context.bindings.syntax();
        if (!reports.admitWork(chargeCandidate, 1, syntax.span(request.node))) return;
        const invocation = new Invocation(request.node, request.node, data, request.checked, request.expected);
        if (is<Construct>(data)) this.construct(context, rows, invocation, data, reports);
        else this.invoke(context, rows, invocation, data, reports);
    }

    private construct(this: mut<Calls>, context: mut<Context>, rows: mut<TypedRows>, invocation: Invocation, data: Construct,
        reports: mut<Reports>): void {
        const selected = invocation.construct(context, rows, data, reports);
        if (!is<DefaultObject>(selected)) {
            this.arguments(context, rows, invocation, selected, reports);
            return;
        }
        if (invocation.acknowledged()) {
            const syntax = context.bindings.syntax();
            reports.report(refused(syntax, invocation.call, syntax.span(invocation.node)));
            this.stack.results.append(faulty(context, rows, invocation.node));
        } else this.stack.results.append(rows.expression(invocation.node, selected.type, selected));
    }

    private invoke(this: mut<Calls>, context: mut<Context>, rows: mut<TypedRows>, invocation: Invocation, data: Call,
        reports: mut<Reports>): void {
        const syntax = context.bindings.syntax();
        const callee = data.callee.of(invocation.call);
        const site = ungroup(syntax, callee);
        const form = syntax.production(site);
        const direct = context.bindings.named(site);
        if (direct || !is<Member>(form)) {
            const name = direct ? context.bindings.value(site) : null;
            if (!is<Family | CoreDeclaration>(name)) {
                this.stack.push(new Through(invocation, callee));
                this.stack.push(new Request(callee, null, invocation.checked,false));
                return;
            }
            if (is<CoreDeclaration>(name) && name.isUnsafeOperation()) {
                this.acknowledge(context, rows, invocation, reports);
                return;
            }
            if (is<CoreDeclaration>(name) && (name.isComptimeOperation() || name.isCodeOperation())) {
                this.request(context, rows, invocation, name.isCodeOperation(), reports);
                return;
            }
            if (is<CoreDeclaration>(name) && name.isReplaceOperation()) {
                this.replace(context, rows, invocation, reports);
                return;
            }
            const selected = invocation.select(context, callee, reports);
            if (is<Explicit>(selected) && this.taken(context, rows, invocation, selected, reports)) return;
            this.arguments(context, rows, invocation, selected, reports);
            return;
        }
        const receiver = form.receiver.of(site);
        const name = form.name.of(site);
        const root = ungroup(syntax, receiver);
        const binding = context.bindings.named(root) ? context.bindings.value(root) : null;
        if (context.bindings.indexFactory(invocation.call) !== null) {
            const selected = invocation.factory(context, callee, reports);
            this.arguments(context, rows, invocation, selected, reports);
        } else if (is<CoreDeclaration>(binding) && binding.hasMembers()) {
            const selected = invocation.named(context, binding, name, reports);
            this.arguments(context, rows, invocation, selected, reports);
        } else if (is<ClassValue>(binding)) {
            const family = member(context, binding.owner, name, null, reports);
            if (family !== null && fixed(context, family)) {
                reports.report(Finding.expected(issueBODY05, syntax.span(name), null, "Callable"));
                this.stack.results.append(faulty(context, rows, invocation.node));
                return;
            }
            if (family === null) doubt(context, rows);
            const selected = family === null ? null : invocation.chosen(context, family, null, null, reports);
            this.arguments(context, rows, invocation, selected, reports);
        } else {
            this.stack.base = root;
            this.stack.push(new Method(invocation, site, name));
            this.stack.push(new Request(receiver, null, invocation.checked,false));
        }
    }

    // `comptime(…)` and `code<F>(…)`, whose operand runs while the compiler runs.
    private request(this: mut<Calls>, context: mut<Context>, rows: mut<TypedRows>, invocation: Invocation, making: boolean,
        reports: mut<Reports>): void {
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
        this.stack.push(new Request(operand, expected, invocation.checked, false));
    }

    // `replace(place, value)`. The place comes first, because the value gets its type.
    private replace(this: mut<Calls>, context: mut<Context>, rows: mut<TypedRows>, invocation: Invocation, reports: mut<Reports>): void {
        const syntax = context.bindings.syntax();
        const callee = invocation.callee(syntax);
        const written = invocation.typeArgument(syntax);
        if (invocation.acknowledged()) reports.report(refused(syntax, invocation.call, syntax.span(invocation.node)));
        else if (invocation.replacing(syntax, callee, reports)) {
            const type = written === null ? null : argumentAt(context, written, callee, reports);
            if (written === null || type !== null) {
                this.stack.push(new Replacing(invocation, type));
                this.stack.push(new Request(invocation.argument(context.bindings, 0), null, invocation.checked, false));
                return;
            }
        }
        this.stack.results.append(faulty(context, rows, invocation.node));
    }

    // The place is there. It has its declared type here, also if a test has shown more of its value.
    replacing(this: mut<Calls>, context: mut<Context>, rows: mut<TypedRows>, task: Replacing, reports: mut<Reports>): void {
        const invocation = task.invocation;
        const given = this.stack.results.pop();
        const form = rows.expressions.at(given).meaning;
        if (is<Faulty>(form)) {
            this.stack.results.append(faulty(context, rows, invocation.node));
            return;
        }
        const place = is<View>(form) ? form.base : given;
        const type = task.type ?? rows.expressions.at(place).type;
        const prior = this.stack.checks;
        this.stack.push(new Apply(invocation, ResourceUse.replacing(type), prior));
        this.input(context, invocation, 1, Destination.builtIn(type));
        this.stack.push(new Ready(place));
    }

    // Asks for the value of an input whose type is known.
    private input(this: mut<Calls>, context: Context, invocation: Invocation, position: uint32, input: Destination): void {
        const node = invocation.argument(context.bindings, position);
        const literal = writtenNumber(context.bindings.syntax(), node);
        if (literal === null) this.stack.push(new Request(node, input.type, invocation.checked, false));
        else this.stack.push(new LiteralInput(node, input, literal));
    }

    // Evaluate receiver, then index. The mark belongs only to the last selection.
    subscript(this: mut<Calls>, request: Request, node: NodeId, data: Index, trusted: boolean): void {
        this.stack.push(new Subscript(request.node, trusted));
        this.stack.push(new Selector(request, data.index.of(node)));
        this.stack.push(request.child(data.receiver.of(node), null));
    }

    // Acknowledging a call or a read does not invoke a closure.
    private acknowledge(this: mut<Calls>, context: mut<Context>, rows: mut<TypedRows>, whole: Invocation,
        reports: mut<Reports>): void {
        const inner = acknowledged(context, whole, reports);
        const syntax = context.bindings.syntax();
        if (inner !== null && !is<Invocation>(inner)) {
            const access = syntax.production(inner);
            if (is<Index>(access)) {
                this.subscript(new Request(whole.node, whole.expected, whole.checked, false), inner, access, true);
                return;
            }
            this.stack.results.append(faulty(context, rows, whole.node));
            return;
        }
        const data = inner === null ? null : syntax.production(inner.call);
        if (inner !== null && is<Call>(data)) this.invoke(context, rows, inner, data, reports);
        else if (inner !== null && is<Construct>(data)) this.construct(context, rows, inner, data, reports);
        else this.stack.results.append(faulty(context, rows, whole.node));
    }

    // `[a, b]`. Without a type from its place, the first element that is no bare number gives the type of all.
    literal(this: mut<Calls>, context: mut<Context>, rows: mut<TypedRows>, listed: Listed,
        reports: mut<Reports>): void {
        const syntax = context.bindings.syntax();
        const request = listed.request;
        const data = listed.data;
        const node = request.node;
        const count = data.elements.count;
        const array = wanted(context.headers.types(), request.expected);
        const several = spreads(syntax, node, data);
        if (array !== null) {
            const list = several ? spreadIn(context, node, array, reports) : null;
            if (several) this.elements(context, rows, listed, list, null);
            else this.elements(context, rows, listed, placed(context, node, array, count, reports), null);
            return;
        }
        const lent = lentElement(context.headers.types(), request.expected);
        if (lent !== null) {
            this.formed(context, rows, listed, lent, null);
            return;
        }
        let domain: NumericDomain | null = null;
        for (let i: uint32 = 0; i < count; i += 1) {
            const element = syntax.child(node, data.elements.first + i);
            const number = spreadAt(syntax, element) ? null : this.stack.peers.inspect(syntax, element, reports);
            if (reports.stopped()) return;
            if (number === null) {
                this.stack.push(new FirstElement(listed, i));
                this.stack.push(request.child(elementNode(syntax, element), null));
                return;
            }
            if (domain === null || number.same(domainFloat64)) domain = number;
        }
        if (domain === null) {
            reports.report(Finding.hinted(issueCALL06, syntax.span(node), null, emptyList));
            this.stack.results.append(faulty(context, rows, node));
            return;
        }
        const element = context.headers.types().existingPrimitive(new Kind(domain));
        const target = measured(context, element, count);
        this.elements(context, rows, listed, target, null);
    }

    alike(this: mut<Calls>, context: mut<Context>, rows: mut<TypedRows>, first: FirstElement, reports: mut<Reports>): void {
        const id = this.stack.results.pop();
        const value: TypedExpression = rows.expressions.at(id);
        const nothing = context.headers.types().kind(value.type).same(kindVoid);
        if (nothing) reports.report(Finding.plain(issueSIG01, context.bindings.syntax().span(value.node), null));
        const node = first.array.request.node;
        const data = first.array.data;
        const syntax = context.bindings.syntax();
        const source = spreadAt(syntax, syntax.child(node, data.elements.first + first.position));
        const element = nothing || is<Faulty>(value.meaning) ? null : source ? sourceElement(context, value, reports) : value.type;
        const known = new Known(id, first.position);
        if (element === null) this.elements(context, rows, first.array, null, known);
        else this.formed(context, rows, first.array, element, known);
    }

    // The elements have this type, and the place asks for nothing more.
    private formed(this: mut<Calls>, context: mut<Context>, rows: mut<TypedRows>, listed: Listed, element: TypeId, known: Known | null): void {
        const data = listed.data;
        const several = spreads(context.bindings.syntax(), listed.request.node, data);
        const list = several ? SpreadList.of(context, element) : null;
        if (list !== null) this.elements(context, rows, listed, list, known);
        else {
            const target = measured(context, element, data.elements.count);
            this.elements(context, rows, listed, target, known);
        }
    }

    // Types the elements that do not wait. Their values stay on the stack, in the order of the source.
    gather(this: mut<Calls>, context: Context, rows: mut<TypedRows>, task: Elements, reports: mut<Reports>): void {
        const last = task.last;
        let array = last === null ? brackets(context, task.request.node, reports) : popRow(this.waiting);
        if (last !== null) {
            const id = this.stack.results.pop();
            const value: TypedExpression = rows.expressions.at(id);
            const nothing = !is<Faulty>(value.meaning) && context.headers.types().kind(value.type).same(kindVoid);
            if (nothing) reports.report(Finding.plain(issueSIG01, context.bindings.syntax().span(value.node), null));
            const missing = nothing || (array.source(last) && sourceElement(context, value, reports) === null);
            const given = missing ? faulty(context, rows, value.node) : id;
            array.give(context, rows, last, given);
            this.stack.results.append(given);
        }
        const next = array.next(last === null ? 0 : last + 1);
        if (next === null || reports.stopped()) return;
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
            this.stack.push(new Request(apply.invocation.argument(context.bindings, position), place, apply.invocation.checked, false));
        }
        appendRow(this.solving, move(found));
    }

    settle(this: mut<Calls>, context: mut<Context>, rows: mut<TypedRows>, reports: mut<Reports>): ExpressionId {
        const solving = popRow(this.solving);
        let made = new IdList<TypedExpression>();
        for (let i: uint32 = 0; i < solving.solution.arrayCount(); i += 1) made.append(this.stack.results.pop());
        return solving.finish(context, rows, made, reports);
    }

    private elements(this: mut<Calls>, context: Context, rows: mut<TypedRows>, listed: Listed,
        target: Collection | SpreadList | null, known: Known | null): void {
        const request = listed.request;
        const data = listed.data;
        const node = request.node;
        if (target === null) {
            this.stack.results.append(faulty(context, rows, node));
            return;
        }
        const invocation = new Invocation(node, node, data.elements, request.checked, null);
        const prior = this.stack.checks;
        this.stack.push(new Apply(invocation, target, prior));
        const lent = is<SpreadList>(target) ? target.lent : null;
        const inside = is<SpreadList>(target) ? target.input.type : target.input.type;
        for (let i = data.elements.count; i > 0; i -= 1) {
            if (known !== null && known.position === i - 1) this.stack.push(new Ready(known.id));
            else {
                const syntax = context.bindings.syntax();
                const written = syntax.child(node, data.elements.first + i - 1);
                const type = lent !== null && spreadAt(syntax, written) ? lent : inside;
                this.stack.push(request.child(elementNode(syntax, written), type));
            }
        }
    }

    // An operation of a library type. A lock needs its own place.
    private operate(this: mut<Calls>, context: mut<Context>, rows: mut<TypedRows>, task: Method, target: ResourceMember,
        reports: mut<Reports>): void {
        const call = task.invocation.call;
        let selected = task.invocation.member(context, rows, task.callee, target, reports);
        const locking = this.locking;
        if (selected !== null && target.offer.form.operation.same(builtLock) && (locking === null || !locking.same(call))) {
            misplacedLock(context, call, reports);
            selected = null;
        }
        this.arguments(context, rows, task.invocation, selected, reports);
    }

    method(this: mut<Calls>, context: mut<Context>, rows: mut<TypedRows>, task: Method,
        reports: mut<Reports>): void {
        const receiver = this.stack.results.pop();
        const value: TypedExpression = rows.expressions.at(receiver);
        const written = spelling(context.bindings.syntax(), task.name);
        const selection = new SelectField(task.callee, task.name);
        const part = selection.entry(context, rows, value, written, reports);
        if (part !== null) {
            this.stored(context, rows, task, part, reports);
            return;
        }
        const faulted = is<Faulty>(value.meaning);
        const offer = faulted ? null : offered(context.headers.types(), value.type, written);
        if (offer !== null && !offer.property) {
            this.operate(context, rows, task, new ResourceMember(offer, receiver), reports);
            return;
        }
        const inside = offer !== null || (!faulted && (hasPayload(context.headers.types(), value.type, written)
            || inRecord(context.headers.types(), value.type, written)));
        const supplied = new Receiver(receiver, value.type, null);
        const bound = faulted || inside ? null : requiredMembers(context, supplied, task.name, rows.requirements, reports);
        if (bound !== null) {
            const choices = new Overloads(bound, null, null, null, new LeftOut(null, null));
            if (bound.count() > 1) {
                this.arguments(context, rows, task.invocation, choices, reports);
                return;
            }
            const only = choices.choice(context.bindings, rows, 0);
            const call = task.invocation.declared(context, only.declaration, only.receiver, null, reports);
            this.arguments(context, rows, task.invocation, call, reports);
            return;
        }
        const common = faulted || inside ? null
            : sharedField(context, rows, new WrittenField(task.callee, task.name), receiver, reports);
        if (common !== null) {
            this.stored(context, rows, task, common, reports);
            return;
        }
        const family = faulted || inside ? null : instanceMember(context, value.type, task.name, reports);
        if (inside || (family !== null && is<FieldHeader>(context.headers.at(family.first)))) {
            const field = selection.select(context, rows, receiver, reports);
            const place = field === null ? faulty(context, rows, task.callee) : field;
            this.stored(context, rows, task, place, reports);
            return;
        }
        if (family === null) doubt(context, rows);
        const target = family === null ? null : task.invocation.chosen(context, family, supplied, null, reports);
        this.arguments(context, rows, task.invocation, target, reports);
    }

    // Calls the function that is in this field.
    private stored(this: mut<Calls>, context: mut<Context>, rows: mut<TypedRows>, task: Method, field: ExpressionId,
        reports: mut<Reports>): void {
        const refined = refine(context, rows, field, reports);
        this.stack.results.append(noteFunction(context, rows, refined));
        this.through(context, rows, new Through(task.invocation, task.callee), reports);
    }

    // Calls the value that has just been evaluated.
    through(this: mut<Calls>, context: mut<Context>, rows: mut<TypedRows>, task: Through, reports: mut<Reports>): void {
        const callee = this.stack.results.pop();
        if (is<Faulty>(rows.expressions.at(callee).meaning)) doubt(context, rows);
        const target = task.invocation.through(context, rows, task.callee, callee, reports);
        this.arguments(context, rows, task.invocation, target, reports);
    }

    // `move(arrow)` is one expression, because the arrow takes its captures.
    private taken(this: mut<Calls>, context: mut<Context>, rows: mut<TypedRows>, invocation: Invocation, target: Explicit,
        reports: mut<Reports>): boolean {
        const arrow = ungroup(context.bindings.syntax(), target.source);
        if (!target.moving || !is<Arrow>(context.bindings.syntax().production(arrow))) return false;
        this.stack.results.append(new ArrowSite(arrow, invocation.node, true).check(context, rows, invocation.expected, reports));
        return true;
    }

    private arguments(this: mut<Calls>, context: Context, rows: mut<TypedRows>, call: Invocation,
        target: Selection | null, reports: mut<Reports>): void {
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
        const prior = this.stack.checks;
        this.stack.push(new Apply(invocation, target, prior));
        for (let remaining = invocation.count(); remaining > 0; remaining -= 1) {
            const node = invocation.argument(context.bindings, remaining - 1);
            const position = remaining - 1;
            if (is<PartialCall | Overloads>(target)) {
                const waits = waiting(context, target, invocation, position);
                if (is<ArraySite>(waits)) this.stack.push(new Elements(new Request(node, null, invocation.checked, false), null));
                if (waits !== null) continue;
                const pattern = is<PartialCall>(target) ? invocation.place(context, target, position).type : null;
                const known = pattern === null || context.headers.types().open(pattern) ? null : pattern;
                this.stack.push(new Request(node, known, invocation.checked,known === null));
            } else if (is<Collection>(target)) this.stack.push(new Request(node, target.input.type, invocation.checked,false));
            else if (is<DeclaredCall | OpenCall | FunctionValue | NewError | ResourceUse>(target)) {
                const input = is<NewError>(target) ? target.input : is<ResourceUse>(target) ? target.expected(context, node, position)
                    : is<DeclaredCall | OpenCall>(target) ? invocation.place(context, target, position) : target.input(context, position);
                if (is<DeclaredCall>(target) && target.target.header.external !== null) {
                    const slot = invocation.parameterSlot(context.bindings, target.target.declaration, position);
                    const rule = context.headers.rules(target.target.header.external).parameter(slot);
                    if (rule.bound !== null && rule.bound.same(boundExclusiveGuard)) this.stack.base = node;
                }
                this.input(context, invocation, position, input);
            } else if (is<Pattern>(target)) this.stack.push(new Request(node, null, invocation.checked,false));
            else if (is<CharacterCall>(target)) this.stack.push(new Request(node, null, invocation.checked,false));
            else if (is<ScalarCall>(target)) this.stack.push(new Request(node, target.input(context, node), invocation.checked,false));
            else {
                // The type of `copy(2)` comes from its operand alone.
                const outer = is<CheckedCall>(target);
                this.stack.push(new Request(node, outer ? invocation.expected : null, outer || invocation.checked,false));
            }
        }
    }
}
