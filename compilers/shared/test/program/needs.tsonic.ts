import { Id } from "../../src/base/identity/id.js";
import { IdList } from "../../src/base/identity/list.js";
import { BindingRef, BodyStamp, ExpressionRef, Point, StatementRef } from "../../src/core/bodies/structure.js";
import type { BodyId, ExternalId, InstanceKey } from "../../src/core/storage/key.js";
import { WrappingOperator } from "../../src/names/declarations/core.js";
import type { Declaration } from "../../src/names/declarations/declaration.js";
import { domainFloat64, domainInt32, domainUInt32 } from "../../src/names/declarations/standard.js";
import { type borrow, is, move, type uint32 } from "../../src/platform/core.js";
import { type List, appendRow, createList, rowAt, rowCount } from "../../src/platform/list.js";
import { DispatchSlot, Result, type Target } from "../../src/program/targets/control/bodies.js";
import {
    Built,
    FromCaller,
    FromTerm,
    Part,
    Supply,
    type Supplier,
    Terms,
} from "../../src/program/targets/needs/answers.js";
import {
    Call,
    End,
    ExitSite,
    type Fact,
    FieldSite,
    HeadSite,
    Need,
    Operate,
    Parameter,
    Remapped,
    Requirement,
    Rules,
    Site,
    type Subject,
} from "../../src/program/targets/needs/need.js";
import {
    CallRange,
    DeclaredAnswer,
    Contract,
    Loans,
    MemberEffects,
    Range,
    effectAlways,
    effectDiffers,
    effectNever,
} from "../../src/program/targets/needs/range.js";
import { ByParameter } from "../../src/program/targets/needs/supply.js";
import {
    NumericOperator,
    opAdd,
    opDivide,
    opNegate,
    opShiftRight,
    opShiftRightUnsigned,
} from "../../src/syntax/tokens/operators.js";
import { OpenOperation } from "../../src/types/builtins/open-numbers.js";
import {
    arithmeticFault,
    modeWrapping,
    NumericOperation,
    relationEqual,
    relationNotEqual,
} from "../../src/types/domains/operators.js";
import type { ResultBinding } from "../../src/types/rows/origins.js";
import {
    type PassingMode,
    TypeRow,
    mutablePassing,
    ownedPassing,
    readPassing,
} from "../../src/types/rows/type-rows.js";

function pair(a: Subject, b: Subject): List<Subject> {
    let parts = createList<Subject>();
    appendRow(parts, a);
    appendRow(parts, b);
    return move(parts);
}

export function substitutions(): List<uint32> {
    let terms = new Terms();
    const a = new Id<TypeRow>(0);
    const b = new Id<TypeRow>(1);
    const term = new Id<TypeRow>(2);
    const ab = terms.intern(term, pair(a, b));
    const ba = terms.intern(term, pair(b, a));
    const aa = terms.intern(term, pair(a, a));
    const nested = terms.intern(term, pair(ab, b));
    const other = terms.intern(b, pair(a, b));
    let prefix = createList<Subject>();
    appendRow<Subject>(prefix, a);
    const shorter = terms.intern(term, move(prefix));
    let result = createList<uint32>();
    appendRow(result, ab.position);
    appendRow(result, ba.position);
    appendRow(result, aa.position);
    appendRow(result, nested.position);
    appendRow(result, other.position);
    appendRow(result, shorter.position);
    appendRow(result, terms.intern(term, pair(a, b)).position);
    appendRow(result, terms.intern(term, pair(ab, b)).position);
    const inside = rowAt(terms.at(nested).arguments, 0);
    if (is<Id<Remapped>>(inside)) {
        const original = terms.at(inside);
        appendRow(result, original.term.position);
        const second = rowAt(original.arguments, 1);
        if (is<Id<TypeRow>>(second)) {
            appendRow(result, second.position);
        }
    }
    return move(result);
}

export function dispatch(): boolean {
    let suppliers = createList<BodyId | ExternalId>();
    appendRow<BodyId | ExternalId>(suppliers, new Id<InstanceKey>(13));
    const type = new Id<TypeRow>(2);
    const output = new Result(type, readPassing, new Id<ResultBinding>(0), null);
    const slot = new DispatchSlot(3, move(suppliers), output);
    let sites = createList<Site>();
    appendRow(sites, new Site(1, new ExitSite(4, 0)));
    appendRow(sites, new Site(2, new ExitSite(4, 0)));
    const need = new Need(new Id<Declaration>(1), new Call(move(slot), null), type, move(sites));
    const fact: borrow<Fact> = need.fact;
    if (!is<Call>(fact)) {
        return false;
    }
    const target: borrow<Target> = fact.target;
    if (!is<DispatchSlot>(target)) {
        return false;
    }
    const supplier = rowAt(target.suppliers, 0);
    return (
        is<Id<InstanceKey>>(supplier) &&
        supplier.position === 13 &&
        target.position === 3 &&
        rowCount(need.sites) === 2 &&
        rowAt(need.sites, 0).path === 1 &&
        rowAt(need.sites, 1).path === 2
    );
}

export function declaredContract(uniform: boolean): boolean {
    let modes = createList<PassingMode>();
    appendRow(modes, ownedPassing);
    appendRow(modes, readPassing);
    const effects = new MemberEffects(effectDiffers, effectNever, effectAlways);
    const contract = new Contract(mutablePassing, move(modes), new Loans(true, false), effects);
    let types = new IdList<TypeRow>();
    types.append(new Id<TypeRow>(8));
    let bounds = new IdList<TypeRow>();
    bounds.append(new Id<TypeRow>(7));
    let answers = createList<DeclaredAnswer>();
    appendRow(answers, new DeclaredAnswer(new Id<TypeRow>(8), true));
    const range = new Range(
        move(bounds),
        move(answers),
        move(types),
        false,
        uniform,
        true,
        move(contract),
        new CallRange(true),
    );
    const view: borrow<Contract | null> = range.contract;
    if (view === null) {
        return false;
    }
    const receiver = view.receiver;
    return (
        receiver !== null &&
        receiver.mutable() &&
        rowCount(range.answers) === 1 &&
        rowAt(range.answers, 0).term.position === 8 &&
        rowAt(view.inputs, 0).owned() &&
        rowAt(view.inputs, 1).read() &&
        view.lendsReceiver &&
        !view.keepsReceiver &&
        view.fails === effectDiffers &&
        view.waits === effectNever &&
        view.executor === effectAlways &&
        range.expands &&
        !range.every &&
        range.uniform === uniform &&
        range.memberProved &&
        range.bounds.at(0).position === 7 &&
        range.types.at(0).position === 8
    );
}

export function ruleNames(next: string): boolean {
    let rules = new Rules();
    const first = rules.add("Bound");
    const second = rules.add(next);
    const parameter = new Parameter(first);
    return rules.at(first).heading === "Bound" && rules.at(second).heading === next && parameter.rule.same(first);
}

export function composedSupply(): boolean {
    const id = new Id<Requirement>(1);
    const type = new Id<TypeRow>(7);
    let needs = createList<Part>();
    appendRow(needs, new Part(new End(), 0, false));
    const supply = new Supply(5, move(needs));
    let parts = createList<Supplier>();
    appendRow<Supplier>(parts, new FromCaller(new ByParameter(id).requirement));
    appendRow<Supplier>(parts, new FromTerm(type, null));
    const built = new Built(type, null, supply.form, move(parts));
    const first = rowAt(built.parts, 0);
    const second = rowAt(built.parts, 1);
    const firstPart = rowAt(supply.parts, 0).at;
    return (
        is<Id<TypeRow>>(built.subject) &&
        built.subject.same(type) &&
        built.contract === null &&
        built.form === 5 &&
        is<FromCaller>(first) &&
        first.requirement.same(id) &&
        is<FromTerm>(second) &&
        second.term.same(type) &&
        second.contract === null &&
        firstPart !== null &&
        firstPart === 0 &&
        is<End>(rowAt(supply.parts, 0).fact)
    );
}

export function openShift(): boolean {
    const type = new Id<TypeRow>(0);
    const count = new Id<TypeRow>(1);
    const shift = new OpenOperation(opShiftRightUnsigned, type);
    const need = new Operate(shift.form, count, null);
    const unsigned = shift.close(domainUInt32, null);
    const signed = shift.close(domainInt32, null);
    const source = need.operation;
    const second = need.second;
    return (
        is<NumericOperator>(source) &&
        source.same(opShiftRightUnsigned) &&
        second !== null &&
        second.same(count) &&
        need.same(new Operate(opShiftRightUnsigned, new Id<TypeRow>(1), null)) &&
        !need.same(new Operate(opShiftRightUnsigned, type, null)) &&
        !need.same(new Operate(opShiftRight, count, null)) &&
        is<NumericOperation>(unsigned) &&
        unsigned.operator.same(opShiftRight) &&
        is<NumericOperation>(signed) &&
        signed.operator.same(opShiftRightUnsigned)
    );
}

export function openWrap(): boolean {
    const type = new Id<TypeRow>(0);
    const add = new OpenOperation(opAdd, type);
    const wrap = new OpenOperation(new WrappingOperator("wrappingAdd", opAdd), type);
    const plain = add.close(domainUInt32, null);
    const wrapped = wrap.close(domainUInt32, null);
    const need = new Operate(wrap.form, type, null);
    const other = new Operate(add.form, type, null);
    const negative = new Operate(new WrappingOperator("wrappingNegate", opNegate), null, null);
    return (
        !need.same(other) &&
        !other.same(need) &&
        need.same(new Operate(new WrappingOperator("wrappingAdd", opAdd), type, null)) &&
        negative.second === null &&
        !negative.same(new Operate(opNegate, null, null)) &&
        is<NumericOperation>(plain) &&
        is<NumericOperation>(wrapped) &&
        plain.operator.same(wrapped.operator) &&
        !plain.policy.same(modeWrapping) &&
        wrapped.policy.same(modeWrapping)
    );
}

export function openKinds(invalid: uint32): boolean {
    const type = new Id<TypeRow>(1);
    const destination = new Id<TypeRow>(2);
    const conversion = new Operate(destination, invalid === 1 ? type : null, null);
    const second = conversion.second;
    const lifted = new Operate(destination, null, type);
    const input = lifted.second;
    const compare = new Operate(relationEqual, invalid === 2 ? null : type, null);
    const negative = new Operate(opNegate, invalid === 3 ? type : null, null);
    const division = new Operate(opDivide, invalid === 4 ? null : type, null);
    const divide = division.operation;
    return (
        second !== null &&
        second.same(destination) &&
        !conversion.destinationFirst &&
        lifted.destinationFirst &&
        input !== null &&
        input.same(type) &&
        !lifted.same(conversion) &&
        !conversion.same(new Operate(destination, null, destination)) &&
        conversion.same(new Operate(destination, null, null)) &&
        !conversion.same(new Operate(type, null, null)) &&
        !compare.same(conversion) &&
        !conversion.same(compare) &&
        compare.same(new Operate(relationEqual, type, null)) &&
        !compare.same(new Operate(relationNotEqual, type, null)) &&
        negative.same(new Operate(opNegate, null, null)) &&
        !negative.same(division) &&
        !division.same(negative) &&
        is<NumericOperator>(divide) &&
        arithmeticFault(divide, domainInt32) !== null &&
        arithmeticFault(divide, domainFloat64) === null
    );
}

export function distinctSites(): boolean {
    const stamp = new BodyStamp(4);
    const other = new BodyStamp(5);
    const expression = new ExpressionRef(stamp, 3);
    const operation = new Site(1, new Point(expression, 7));
    const binding = new Site(1, new BindingRef(stamp, 3));
    const step = new Site(1, new ExitSite(3, 7));
    const result = new Site(0, new HeadSite(null, null));
    const field = new Site(0, new FieldSite(0));
    return (
        operation.same(new Site(1, new Point(new ExpressionRef(new BodyStamp(4), 3), 7))) &&
        !operation.same(new Site(0, new Point(expression, 7))) &&
        !operation.same(new Site(1, new Point(expression, 8))) &&
        !operation.same(new Site(1, new Point(new StatementRef(stamp, 3), 7))) &&
        !operation.same(new Site(1, new Point(new ExpressionRef(other, 3), 7))) &&
        !operation.same(binding) &&
        !binding.same(operation) &&
        binding.same(new Site(1, new BindingRef(stamp, 3))) &&
        !binding.same(new Site(1, new BindingRef(other, 3))) &&
        !binding.same(new Site(1, new BindingRef(stamp, 4))) &&
        step.same(new Site(1, new ExitSite(3, 7))) &&
        !step.same(new Site(1, new ExitSite(3, 8))) &&
        !step.same(new Site(1, new ExitSite(4, 7))) &&
        result.same(new Site(0, new HeadSite(null, null))) &&
        !result.same(new Site(0, new HeadSite(null, new Id<Declaration>(0)))) &&
        !new Site(0, new HeadSite(0, new Id<Declaration>(1))).same(
            new Site(0, new HeadSite(0, new Id<Declaration>(2))),
        ) &&
        !result.same(new Site(0, new HeadSite(0, null))) &&
        field.same(new Site(0, new FieldSite(0))) &&
        !field.same(new Site(0, new FieldSite(1))) &&
        !field.same(new Site(0, new HeadSite(0, null)))
    );
}
