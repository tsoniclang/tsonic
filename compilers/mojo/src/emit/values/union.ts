import type { ImplicitlyCopyable } from "@platform/core";
import { runtimeEmptyChange } from "../../runtime/catalog.js";
import { objectOrigins } from "../frame/origins.js";
import { Id } from "@base/identity/id";
import {
    Associated,
    originRead,
    conventionOwn,
    LoanOrigin,
    PlaceType,
    Outcome,
    Parameter,
    readOrigin,
    Type,
} from "../../tree/type.js";
import {
    intrinsicOptional,
    intrinsicRebind,
    intrinsicStringSpan,
    intrinsicStaticOrigin,
} from "../../tree/intrinsic.js";
import { hasStorage } from "../adapters/apply.js";
import { plainInvoke } from "../adapters/view.js";
import { convertView } from "./view.js";
import { Choice, Reference, Subscript } from "../../tree/expression.js";
import { Binding, temporary } from "../../tree/binding.js";
import { FunctionItem } from "../../tree/item.js";
import { Routine } from "../../tree/routine.js";
import {
    reference,
    binary,
    integer,
    invoke0,
    invoke1,
    shown,
    member,
    negated,
    truth,
    typeValue,
    type ExpressionId,
} from "../frame/expression.js";
import { type borrow, is, type uint32, Error, type mut } from "@platform/core";
import { BindingRef } from "@core/bodies/structure";
import { Read, type ExpressionKind, type TypeTest } from "@core/bodies/expressions";
import type { Suspension, Use } from "@program/targets/control/events";
import type { Invocation } from "@program/targets/control/bodies";
import { type Frame } from "../frame/frame.js";
import { heldRead, holding, originOf, rebound } from "../frame/held.js";
import { followed } from "../slots/moved.js";
import type { Reading } from "../frame/source.js";
import { fieldChoice } from "./fields.js";
import { rowAt, rowCount } from "@platform/list";
import { kindUnion } from "@types/domains/domains";
import { dispatched, absence, onlyArm } from "../../layout/union.js";
import { loanForm, loanUnion, loanWide, loanMaybe, loanValue } from "../../layout/loan.js";
import { Evaluate, Inferred, Return, type Statement } from "../../tree/statement.js";
import { IdList } from "@base/identity/list";
import { absent } from "../../tree/literal.js";
import { operatorEqual, operatorIs, operatorIsNot, operatorNotEqual, operatorOr } from "../../tree/operator.js";
import { armOut, widenValue } from "./arm.js";
import type { Link } from "../frame/link.js";
import { armPlace, UnionBase } from "./unions.js";
import {
    viewPosition,
    hasArm,
    nativeChoice,
    recordChoice,
    testChoice,
    makeChoice,
    readChoice,
    makeRead,
    readWith,
} from "./choice.js";
import {
    loanRecord,
    usesOrigin,
    ownReads,
    openInput,
    readFrom,
    unionInputs,
    lent,
    spanArm,
    loanType,
    valueType,
} from "../types/typing.js";
import type { TypeId } from "@types/rows/type-rows";

export function test(
    reading: Reading,
    frame: mut<Frame>,
    node: TypeTest<Use>,
    value: ExpressionId,
    borrowed: boolean,
): ExpressionId {
    const subject = reading.body.expression(node.value.expression);
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = subject.kind;
    let type = subject.type;
    let root: BindingRef | null = node.value.save;
    if (root === null && is<Read>(kind) && is<BindingRef>(kind.root)) {
        root = kind.root;
    }
    if (root !== null) {
        const binding = reading.body.binding(root);
        type = binding.type;
    }
    const count = rowCount(node.types);
    if (!reading.program.types.kind(type).same(kindUnion) || count === 0) {
        frame.statement(new Evaluate(value, false));
        for (let i: uint32 = 0; i < count; i += 1) {
            if (type.same(rowAt(node.types, i))) {
                return truth(frame.link.tree, true);
            }
        }
        return truth(frame.link.tree, false);
    }
    const first = rowAt(node.types, 0);
    if (onlyArm(frame.link.program, type) !== null) {
        let empty = false;
        let present = false;
        const payload = onlyArm(frame.link.program, type);
        for (let i: uint32 = 0; i < count; i += 1) {
            const arm = rowAt(node.types, i);
            if (absence(frame.link.program, arm)) {
                empty = true;
            } else if (payload !== null && payload.same(arm)) {
                present = true;
            }
        }
        if (present === empty) {
            frame.statement(new Evaluate(value, false));
            return truth(frame.link.tree, present);
        }
        const none = frame.link.tree.addExpression(absent);
        return binary(frame.link.tree, empty ? operatorIs : operatorIsNot, value, none);
    }
    const view = borrowed && fieldChoice(frame.link, type);
    const variant = nativeChoice(frame.link, type) || view || recordChoice(frame.link, type);
    let tag = variant ? value : member(frame.link.tree, value, "tag");
    if (count > 1 && !(variant && followed(frame.link.tree, tag))) {
        tag = frame.temporary(tag, variant);
    }
    const native = variant ? view : null;
    let answer = testArm(frame.link, type, tag, first, native);
    for (let i: uint32 = 1; i < count; i += 1) {
        const next = testArm(frame.link, type, tag, rowAt(node.types, i), native);
        answer = binary(frame.link.tree, operatorOr, answer, next);
    }
    return answer;
}

export class InputType implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly declared: TypeId | null;

    constructor(type: TypeId, declared: TypeId | null) {
        this.type = type;
        this.declared = declared;
    }
}

export function widen(
    frame: mut<Frame>,
    from: TypeId,
    input: InputType,
    owned: boolean,
    value: ExpressionId,
): ExpressionId {
    const result = input.type;
    if (frame.link.program.types.representation(from).same(frame.link.program.types.representation(result))) {
        return value;
    }
    const kind = frame.link.program.types.kind(result);
    const given = frame.link.program.types.kind(from);
    if (kind.same(kindUnion) || given.same(kindUnion) || (dispatched(kind) && given.same(kind))) {
        return typedInput(frame, from, input, owned, value);
    }
    const form = valueType(frame.link, result);
    const make = typeValue(frame.link.tree, form);
    return invoke1(frame.link.tree, make, value);
}

// Whether a union with `null` has a value. `read` tells the read of an owned union from its owner.
export function presentTest(link: mut<Link>, type: TypeId, value: ExpressionId, read: boolean): ExpressionId {
    if (onlyArm(link.program, type) !== null) {
        const none = link.tree.addExpression(absent);
        return binary(link.tree, operatorIsNot, value, none);
    }
    const view = read && fieldChoice(link, type);
    if (nativeChoice(link, type) || view || recordChoice(link, type)) {
        for (let i: uint32 = 0; i < link.program.types.memberCount(type); i += 1) {
            const arm = link.program.types.member(type, i);
            if (absence(link.program, arm)) {
                const empty = testChoice(link, type, value, arm, view);
                return negated(link.tree, empty);
            }
        }
        throw new Error("Expected a union with an absent arm");
    }
    const tag = member(link.tree, value, "tag");
    const zero = integer(link.tree, 0);
    return binary(link.tree, operatorNotEqual, tag, zero);
}

function testArm(link: mut<Link>, union: TypeId, value: ExpressionId, arm: TypeId, view: boolean | null): ExpressionId {
    if (view !== null) {
        return testChoice(link, union, value, arm, view);
    }
    const number = integer(link.tree, link.names.families.tag(link.program, union, arm));
    return binary(link.tree, operatorEqual, value, number);
}

// The pointer supplies its own origin and the pointee supplies each stored change independently.
function behindLoan(link: mut<Link>, from: TypeId, type: Id<Type>, binding: Id<Binding>): Id<Type> {
    if (!loanRecord(link, from) || link.names.families.applied(from)) {
        return type;
    }
    const owner = link.plain(new PlaceType(binding, null, true));
    let exact = type;
    if (usesOrigin(link, type, false) && ownReads(link, from)) {
        const read = link.plain(new Associated(owner, originRead.name));
        exact = readFrom(link, type, read, null);
    }
    return usesOrigin(link, exact, true) && link.names.families.changes.count(from) !== 0
        ? objectOrigins(link, from, exact, owner)
        : exact;
}

// An empty arm has no address. Keep the type of a single evaluated loan for every other arm.
function injection(link: mut<Link>, from: TypeId, to: TypeId, value: ExpressionId): Id<Type> {
    const row = link.tree.expressions.at(value);
    if (loanForm(link.program, from, false).whole) {
        const fromEmpty = link.plain(intrinsicStaticOrigin);
        const empty = lent(link, to, false, fromEmpty);
        return readFrom(link, empty, fromEmpty, null);
    }
    if (!is<Reference>(row)) {
        throw new Error("The origin of an injected loan needs its evaluated binding");
    }
    const fromLoan = link.plain(new LoanOrigin(row.binding, false, null));
    const form = lent(link, to, false, fromLoan);
    if (
        onlyArm(link.program, to) === null &&
        link.names.families.changes.count(to) !== link.names.families.changes.count(from)
    ) {
        if (link.names.families.changes.count(from) === 0) {
            const empty = link.runtimeType(runtimeEmptyChange);
            return readFrom(link, form, null, empty);
        }
        return form;
    }
    return behindLoan(link, from, form, row.binding);
}

function projection(link: mut<Link>, from: TypeId, arm: TypeId, value: ExpressionId): Id<Type> {
    if (!hasArm(link, from, arm) || loanForm(link.program, arm, false).whole) {
        return link.plain(intrinsicStaticOrigin);
    }
    const row = link.tree.expressions.at(value);
    if (!is<Reference>(row)) {
        throw new Error("A projected origin needs a bound union");
    }
    if (onlyArm(link.program, from) !== null) {
        return link.plain(new LoanOrigin(row.binding, true, null));
    }
    const position = viewPosition(link, from, arm);
    if (position === null) {
        throw new Error("A borrowed union arm needs its origin slot");
    }
    return link.plain(new LoanOrigin(row.binding, false, readOrigin(position)));
}

// All branches use the same projected arguments. Reorder them by the target declaration.
function destination(link: mut<Link>, from: TypeId, to: TypeId, value: ExpressionId): Id<Type> {
    const only = onlyArm(link.program, to);
    if (only !== null) {
        const origin = projection(link, from, only, value);
        return lent(link, to, false, origin);
    }
    if (!fieldChoice(link, to)) {
        return loanType(link, to, false);
    }
    const name = link.names.structs.at(to).readName;
    if (name === null) {
        throw new Error("No companion for a union view");
    }
    const binding = link.companion(to, name);
    let inputs = unionInputs(link, to, null);
    const representative = link.names.families.groups.layout(to);
    let any = false;
    for (let i: uint32 = 0; i < link.program.types.memberCount(representative); i += 1) {
        const payload = link.program.types.member(representative, i);
        const arm = representative.same(to) ? payload : link.names.families.source.arm(to, payload);
        if (arm === null) {
            throw new Error("A union conversion lost its shared arm");
        }
        if (viewPosition(link, to, arm) !== null) {
            const origin = projection(link, from, arm, value);
            inputs.append(origin);
            any = true;
        }
    }
    if (!any) {
        inputs.append(link.plain(intrinsicStaticOrigin));
    }
    const run = link.tree.types.run(inputs);
    return link.tree.types.add(new Type(binding, run));
}

// StatementRead[origin_of(owner)](lend(owner)). A loan with a name of its own would count as used until the last use of
// an erased origin, and its owner could not be moved before that.
function companionOf(link: mut<Link>, to: TypeId, value: ExpressionId): ExpressionId {
    const name = link.names.structs.at(to).readName;
    if (name === null) {
        throw new Error("No companion for a union view");
    }
    const origin = originOf(link, value);
    const binding = link.companion(to, name);
    const companion = reference(link.tree, binding);
    return link.tree.addExpression(new Subscript(companion, origin));
}

// Every tagged union has a read companion, so the remaining target is a value or an optional.
function widenLoan(link: mut<Link>, from: TypeId, to: TypeId, value: ExpressionId): ExpressionId {
    if (
        fieldChoice(link, to) &&
        !loanForm(link.program, from, false).whole &&
        !is<Reference>(link.tree.expressions.at(value))
    ) {
        const shell = companionOf(link, to, value);
        return readWith(link, to, shell, from, value);
    }
    if (fieldChoice(link, to)) {
        const form = injection(link, from, to, value);
        const arm = carryingLoan(link, from, value, true);
        return makeRead(link, to, form, from, arm);
    }
    const wanted = loanForm(link.program, to, false);
    const narrow = onlyArm(link.program, to);
    if (absence(link.program, from) && narrow !== null && loanRecord(link, narrow)) {
        // Mojo infers no origins from None.
        const empty = wanted.same(loanMaybe) ? injection(link, from, to, value) : valueType(link, to);
        const make = typeValue(link.tree, empty);
        return invoke0(link.tree, make);
    }
    if (wanted.same(loanValue) && loanForm(link.program, from, false).same(loanValue)) {
        return widenValue(link, from, to, value, null);
    }
    if (!wanted.same(loanMaybe)) {
        throw new Error("A loan of a tagged union needs its read companion");
    }
    if (absence(link.program, from)) {
        const empty = injection(link, from, to, value);
        const make = typeValue(link.tree, empty);
        return invoke0(link.tree, make);
    }
    // Mojo makes one conversion by itself: from the loan of the arm, or from its origin, and not both.
    if (onlyArm(link.program, from) !== null) {
        return value;
    }
    if (loanForm(link.program, from, false).whole || !loanRecord(link, from)) {
        return plainInvoke(link, intrinsicOptional, value);
    }
    const type = injection(link, from, to, value);
    const callee = typeValue(link.tree, type);
    const arm = carryingLoan(link, from, value, false);
    return invoke1(link.tree, callee, arm);
}

// The loan of a record with loans in the type of the union or optional that takes it. A view has one origin for the loan
// and for the loans inside the record. These last at least as long.
function carryingLoan(link: mut<Link>, from: TypeId, value: ExpressionId, view: boolean): ExpressionId {
    const row = link.tree.expressions.at(value);
    if (!loanRecord(link, from) || loanForm(link.program, from, false).whole || !is<Reference>(row)) {
        return value;
    }
    const origin = link.plain(new LoanOrigin(row.binding, false, null));
    const erased = lent(link, from, false, origin);
    const type = view ? readFrom(link, erased, origin, null) : erased;
    const exact = behindLoan(link, from, type, row.binding);
    return rebound(link, intrinsicRebind, exact, value);
}

// A conversion carries just the common, active alternative. Both an Optional
// and a native Variant must be tested before reading their payload.
function eachArm(link: mut<Link>, from: TypeId, through: TypeId, to: TypeId, value: ExpressionId): ExpressionId {
    const view = fieldChoice(link, from);
    const optional = onlyArm(link.program, from) !== null;
    const narrow = onlyArm(link.program, to) !== null;
    const target = destination(link, from, to, value);
    let result: ExpressionId | null = null;
    for (let i = link.program.types.memberCount(from); i > 0; i -= 1) {
        const arm = link.program.types.member(from, i - 1);
        if (!hasArm(link, to, arm) || (!from.same(through) && !hasArm(link, through, arm))) {
            continue;
        }
        const empty = absence(link.program, arm);
        let item: ExpressionId;
        if (empty) {
            item = link.tree.addExpression(absent);
        } else {
            item = optional ? shown(link.tree, value, "value") : readChoice(link, from, value, arm, view);
        }
        let one: ExpressionId;
        if (narrow) {
            const make = typeValue(link.tree, target);
            one = empty ? invoke0(link.tree, make) : invoke1(link.tree, make, item);
        } else {
            one = fieldChoice(link, to) ? makeRead(link, to, target, arm, item) : makeChoice(link, to, arm, item);
        }
        if (result === null) {
            result = one;
        } else {
            let answer: ExpressionId;
            if (optional) {
                const none = link.tree.addExpression(absent);
                answer = binary(link.tree, empty ? operatorIs : operatorIsNot, value, none);
            } else {
                answer = testChoice(link, from, value, arm, view);
            }
            result = link.tree.addExpression(new Choice(answer, one, result));
        }
    }
    if (result === null) {
        throw new Error("Two unions without a common arm");
    }
    return result;
}

// The one conversion of a value to the type of its place. A lent source has the form of its loan.
export function typedInput(
    frame: mut<Frame>,
    source: TypeId,
    input: InputType,
    owned: boolean,
    value: ExpressionId,
): ExpressionId {
    const target = input.type;
    if (source.same(target)) {
        return value;
    }
    const kind = frame.link.program.types.kind(target);
    if (!kind.same(kindUnion)) {
        const given = frame.link.program.types.kind(source);
        if (dispatched(kind) && given.same(kind)) {
            return convertView(frame, source, target, value);
        }
        if (!given.same(kindUnion)) {
            return value;
        }
        if (owned) {
            return armOut(frame.link, source, target, value);
        }
        const once = followed(frame.link.tree, value) ? value : frame.temporary(value, false);
        return armPlace(frame.link, new UnionBase(source, once, true), target);
    }
    if (owned) {
        return widenValue(frame.link, source, target, value, input.declared);
    }
    const view = fieldChoice(frame.link, source);
    const into = fieldChoice(frame.link, target);
    if (
        (view && (into || nativeChoice(frame.link, target) || onlyArm(frame.link.program, target) !== null)) ||
        (into && (nativeChoice(frame.link, source) || onlyArm(frame.link.program, source) !== null))
    ) {
        return convertRead(frame, source, source, target, value);
    }
    let arm = value;
    const span = spanArm(frame.link, source);
    if (span) {
        arm = frame.link.tree.form(value).textSpan ? value : plainInvoke(frame.link, intrinsicStringSpan, value);
    } else if (!loanForm(frame.link.program, source, false).whole) {
        // A selection from a returned value may have no address of its own.
        const stored = frame.link.tree.form(value).place.projection !== null || hasStorage(frame.link, value);
        const place = stored ? value : frame.temporary(value, false);
        arm = holding(frame.link, place, heldRead);
    }
    // The types of these name the origin more than once.
    let named = loanRecord(frame.link, source);
    if (into && !named) {
        const inputs = unionInputs(frame.link, target, null);
        named = inputs.count() !== 0;
    }
    const whole = !span && loanForm(frame.link.program, source, false).whole;
    if (named && !whole && !is<Reference>(frame.link.tree.expressions.at(arm))) {
        const name = frame.link.tree.bindings.add(temporary(span ? "text" : "loan", 1));
        frame.statement(new Inferred(name, arm, false));
        if (span) {
            frame.link.tree.markText(name, true);
        }
        arm = reference(frame.link.tree, name);
    }
    return widenLoan(frame.link, source, target, arm);
}

// One function for every pair of unions in a module. It takes the view, so that nothing of it stays in the caller.
function reader(link: mut<Link>, from: TypeId, through: TypeId, to: TypeId): Id<Binding> {
    const next = link.narrowed.count();
    const pair = link.narrowed.insert(from.position, through.position, next) ?? next;
    const known = link.readers.lookup(pair, to.position);
    if (known !== null) {
        return new Id<Binding>(known);
    }
    // An optional and a text have no struct, and so no name of their own.
    const form = loanForm(link.program, to, false);
    const view = form.same(loanUnion) || form.same(loanWide) ? link.names.structs.at(to).readName : null;
    const binding = link.tree.bindings.add(new Binding(view === null ? "read" : link.names.spelling.value(view)));
    link.readers.insert(pair, to.position, binding.position);
    const input = link.tree.bindings.add(new Binding("value"));
    const value = reference(link.tree, input);
    let inputs = new IdList<Parameter>();
    const loan = loanType(link, from, false);
    const open = openInput(link, loan);
    inputs.append(link.tree.parameters.add(new Parameter(conventionOwn, input, open)));
    const parameters = link.tree.parameters.run(inputs);
    const output = destination(link, from, to, value);
    const result = eachArm(link, from, through, to, value);
    let statements = new IdList<Statement>();
    statements.append(link.tree.addStatement(new Return(result)));
    const body = link.tree.block(statements);
    link.item(new FunctionItem(binding, new Routine(parameters, new Outcome(output, null), body, false, null)));
    return binding;
}

export function convertRead(
    frame: mut<Frame>,
    source: TypeId,
    through: TypeId,
    target: TypeId,
    value: ExpressionId,
): ExpressionId {
    if (source.same(target)) {
        return value;
    }
    if (frame.link.variables === null && !frame.link.inDevice()) {
        const binding = reader(frame.link, source, through, target);
        const callee = reference(frame.link.tree, binding);
        return invoke1(frame.link.tree, callee, value);
    }
    let input = value;
    if (!is<Reference>(frame.link.tree.expressions.at(value))) {
        const name = frame.link.tree.bindings.add(temporary("loan", 1));
        frame.statement(new Inferred(name, value, false));
        input = reference(frame.link.tree, name);
    }
    return eachArm(frame.link, source, through, target, input);
}
