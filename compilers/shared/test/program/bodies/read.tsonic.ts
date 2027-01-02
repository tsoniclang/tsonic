import { ValueUses } from "../../../src/program/targets/parameters/uses.js";
import { Definitions } from "../../../src/program/targets/definitions.js";
import { Groups } from "../../../src/program/targets/needs/groups.js";
import type { TemplateTypes } from "../../../src/core/bodies/body.js";
import { uncovered } from "../../../src/program/targets/needs/coverage.js";
import { Needs } from "../../../src/program/targets/needs/sites.js";
import { Members, type MemberForms } from "../../../src/program/targets/needs/members.js";
import { ExcludedValue } from "../../../src/program/targets/needs/evaluations.js";
import { Requirements } from "../../../src/program/targets/needs/carry.js";
import {
    type TestAnswer,
    FromTerm,
    type Language,
    Part,
    Built,
    FromCaller,
    Supply,
} from "../../../src/program/targets/needs/answers.js";
import {
    FieldSite,
    HeadSite,
    Copy as CopyNeed,
    type Fact,
    type Answer,
    Call as CallNeed,
    overloadSelector,
    overloadSubject,
    End as EndNeed,
    Operate as OperationNeed,
    Shape as ShapeNeed,
    Lend as LendNeed,
    Parameter as Extra,
    type Requirement,
    type Rule,
    Constant as ConstantNeed,
    Choice as ChoiceNeed,
    Native,
    type Need,
    type NeedId,
    Rules,
} from "../../../src/program/targets/needs/need.js";
import { type Contract, effectNever, effectDiffers, type Range } from "../../../src/program/targets/needs/range.js";
import { AsWritten, ByParameter, Fixed, WrittenDefinitions } from "../../../src/program/targets/needs/supply.js";
import { Call, Literal, Start } from "../../../src/core/bodies/expressions.js";
import type { Fault } from "../../../src/types/domains/operators.js";
import { ScalarConstant, StaticConstant, TextConstant } from "../../../src/core/storage/constant.js";
import { NumericOperation, StringJoin } from "../../../src/types/domains/operators.js";
import { OverloadKey, RequirementKey } from "../../../src/core/storage/key.js";
import { ExternalForms } from "../../../src/program/targets/external-forms.js";
import { PairIndex } from "../../../src/base/identity/pair-index.js";
import { mutablePassing, type PassingMode } from "../../../src/types/rows/type-rows.js";
import type { External } from "../../../src/program/rows/boundary.js";
import { zeros } from "../../../src/base/identity/uint32-vector.js";
import type { CallableLink, Dispatch } from "../../../src/program/targets/selection/dispatch.js";
import { Id } from "../../../src/base/identity/id.js";
import type {
    ClosureKey,
    ExternalKey,
    InstanceId,
    InstanceKey,
    ModuleConstantId,
} from "../../../src/core/storage/key.js";
import { BindingRef, ExpressionRef, StatementRef, Point, samePoint } from "../../../src/core/bodies/structure.js";
import { type borrow, Error, is, move, type mut, type origins, type uint32 } from "../../../src/platform/core.js";
import { type List, appendRow, createList, rowAt, rowCount } from "../../../src/platform/list.js";
import { FieldPart, type TypeContents } from "../../../src/program/types/type-contents.js";
import {
    kindWord,
    kindList,
    kindUnion,
    kindUInt32,
    kindInt32,
    kindRecord,
} from "../../../src/types/domains/domains.js";
import type { Types } from "../../../src/types/formation/formation.js";
import { Application, ClassType, InterfaceType, type TypeId, type TypeRow } from "../../../src/types/rows/type-rows.js";
import { OverloadProof, type Assembly, type Program, type StaticContract } from "../../../src/program/rows/program.js";
import {
    Calculation,
    type PublishedExpression,
    type Target,
    type Binding,
    type Emission,
    type Signal,
    type Disposition,
    signalCompleted,
    signalFailed,
    signalLeft,
    signalYes,
    signalNo,
    signalExhausted,
    signalClosed,
    signalReplacement,
    writtenSignal,
    nativeSignal,
    impossibleSignal,
    type Expression,
    Host,
    type Invocation,
    type SelectedBody,
    type Statement,
} from "../../../src/program/targets/control/bodies.js";
import {
    type Use,
    type Context,
    type Event,
    type Outcome,
    type Outcomes,
    BoundCheck,
    Computed,
    SymbolicLiteral,
    type FrameOccupancy,
    FrameOccupied,
    FrameVacant,
} from "../../../src/program/targets/control/events.js";
import type { Cleanup, NativeGroup } from "../../../src/program/targets/control/cleanup.js";
import {
    ById,
    type Choice,
    type Entry,
    select,
    selectWithFrameStorage,
    type Selection,
    type UnionSupply,
    SelectionIssue,
} from "../../../src/program/targets/publication/select.js";
import { allBindings } from "./projection.tsonic.js";

export function operationCounts(assembly: Assembly, selected: Selection, number: uint32): List<uint32> {
    const definitions = new Definitions(assembly.program, selected);
    const sites = definitions.operations(new Id<InstanceKey>(number));
    let result = createList<uint32>();
    appendRow(result, rowCount(sites.ends));
    appendRow(result, rowCount(sites.copies));
    appendRow(result, rowCount(sites.comparisons));
    appendRow(result, rowCount(sites.calls));
    return move(result);
}

// Compare binder identity, including equal actuals supplied at distinct positions.
export function originalTypes(assembly: Assembly, selected: Selection, number: uint32): List<uint32> {
    const program: borrow<Program> = assembly.program;
    const definitions = new Definitions(program, selected);
    const id = new Id<InstanceKey>(number);
    const body = selected.body(number, new Host());
    let result = createList<uint32>();
    const owner = body.definition.owner;
    if (owner !== null) {
        const layout = program.classLayout(owner);
        if (layout !== null) {
            for (let i: uint32 = 0; i < layout.fields.count; i += 1) {
                const field = program.field(program.at(layout.fields, i));
                const declared = field.declared;
                if (declared !== null) {
                    appendRow(result, declared.position);
                    const closed = program.types.kind(field.type).same(kindList)
                        ? program.types.argument(field.type, 0)
                        : field.type;
                    if (program.types.kind(closed).same(kindUnion)) {
                        for (let n: uint32 = 0; n < program.types.memberCount(closed); n += 1) {
                            const item = program.types.member(closed, n);
                            const self = definitions.arm(closed, closed, item);
                            if (self === null || !self.same(item)) {
                                throw new Error("Exact arm identity lost");
                            }
                        }
                    }
                    const family = definitions.union(closed);
                    if (family !== null) {
                        const open = family.source;
                        appendRow(result, closed.position);
                        appendRow(result, open.position);
                        for (let n: uint32 = 0; n < program.types.memberCount(closed); n += 1) {
                            const member = program.types.member(closed, n);
                            const source = definitions.arm(open, closed, member);
                            const back = source === null ? null : definitions.arm(closed, open, source);
                            if (back === null || !back.same(member)) {
                                throw new Error("Union correspondence did not preserve the arm");
                            }
                        }
                    }
                }
            }
        }
    }
    for (let i: uint32 = 0; i < rowCount(body.signature.parameters); i += 1) {
        const type = definitions.binding(id, rowAt(body.signature.parameters, i));
        if (type !== null) {
            appendRow(result, type.position);
        }
    }
    const returned = definitions.result(id);
    if (returned !== null) {
        appendRow(result, returned.position);
    }
    for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
        const ref = body.expressionRef(i);
        const call = definitions.call(id, ref);
        const requirement = definitions.requirement(id, ref);
        if (requirement !== null) {
            if (
                call !== null ||
                program.name(requirement.member) === "" ||
                program.name(program.types.nominalOwner(requirement.contract)) === ""
            ) {
                throw new Error("Invalid retained static requirement");
            }
            appendRow(result, requirement.owner.position);
            appendRow(result, requirement.contract.position);
            appendRow(result, requirement.member.position);
            appendRow(result, requirement.signature.position);
            appendRow(result, requirement.actuals.count);
        }
        if (call !== null && call.made()) {
            const copied = call.owner;
            if (copied === null || !program.types.open(copied) || call.actuals.count !== 0) {
                throw new Error("Expected the open owner of a copy");
            }
            appendRow(result, copied.position);
        }
        if (call !== null && call.actuals.count !== 0) {
            const type = definitions.expression(id, ref);
            if (type !== null) {
                appendRow(result, type.position);
            }
            appendRow(result, program.types.argument(call.actuals, 0).position);
        }
    }
    return move(result);
}

function representatives(program: Program, selected: Selection, groups: Groups): List<uint32> {
    let result = createList<uint32>();
    appendRow(result, program.instances());
    for (let i: uint32 = 0; i < program.instances(); i += 1) {
        if (!selected.facts.index.body(i)) {
            appendRow(result, i);
            continue;
        }
        const form = groups.body(new Id<InstanceKey>(i));
        if (!is<Id<InstanceKey>>(form)) {
            throw new Error("Routine grouped with an arrow");
        }
        appendRow(result, form.position);
    }
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        appendRow(result, groups.type(new Id<TypeRow>(i)).position);
    }
    return move(result);
}

function namedParameter(actual: string | null, expected: string): boolean {
    return actual !== null && actual === expected;
}

export function ruleDeclaration(assembly: Assembly, selected: Selection, number: uint32): boolean {
    const definitions = new Definitions(assembly.program, selected);
    const formals = definitions.formals(new Id<InstanceKey>(number));
    if (rowCount(formals) === 0) {
        return false;
    }
    const rule = rowAt(formals, rowCount(formals) - 1);
    if (!namedParameter(rule.name, "R") || !rule.complete || rule.contracts.count() !== 1) {
        return false;
    }
    const application = rule.contracts.at(0);
    const contract: borrow<StaticContract | null> = definitions.contract(application);
    if (contract === null || contract.name !== "Rule" || rowCount(contract.members) !== 1) {
        return false;
    }
    const member = rowAt(contract.members, 0);
    const self: borrow<StaticContract | null> = definitions.contract(contract.type);
    if (self === null || !self.type.same(contract.type)) {
        return false;
    }
    const inputs = definitions.formals(contract.type);
    if (
        member.name !== "score" ||
        member.receiver === null ||
        rowCount(definitions.formals(member.declaration)) !== 0
    ) {
        return false;
    }
    if (rowCount(formals) === 1) {
        return rowCount(inputs) === 0;
    }
    if (rowCount(inputs) !== 2 || rowCount(formals) !== 3) {
        return false;
    }
    const types: borrow<Types> = assembly.program.types;
    return (
        namedParameter(rowAt(inputs, 0).name, "K") &&
        namedParameter(rowAt(inputs, 1).name, "V") &&
        namedParameter(rowAt(formals, 0).name, "V") &&
        namedParameter(rowAt(formals, 1).name, "K") &&
        types.argument(application, 0).same(rowAt(formals, 1).type) &&
        types.argument(application, 1).same(rowAt(formals, 0).type) &&
        !rowAt(inputs, 0).type.same(rowAt(formals, 1).type) &&
        !rowAt(inputs, 1).type.same(rowAt(formals, 0).type) &&
        types.parameterType(member.signature, 0).same(rowAt(inputs, 0).type) &&
        types.resultType(member.signature).same(rowAt(inputs, 1).type)
    );
}

export function inputNames(assembly: Assembly, selected: Selection, body: SelectedBody): List<string> {
    const definitions = new Definitions(assembly.program, selected);
    let result = createList<string>();
    for (let i: uint32 = 0; i < rowCount(body.signature.parameters); i += 1) {
        const input = body.binding(rowAt(body.signature.parameters, i));
        appendRow(result, definitions.unionName(input.type));
    }
    return move(result);
}

export function applicationArms(assembly: Assembly, selected: Selection, number: uint32, wrapped: boolean): uint32 {
    const program: borrow<Program> = assembly.program;
    const definitions = new Definitions(program, selected);
    const body = selected.body(number, new Host());
    const id = new Id<InstanceKey>(number);
    const union = definitions.binding(id, rowAt(body.signature.parameters, 0));
    if (union === null || definitions.armImage(id, union, union) !== null) {
        throw new Error("Expected an open union and no image of a non-member");
    }
    let mapped: uint32 = 0;
    for (let i: uint32 = 0; i < program.types.memberCount(union); i += 1) {
        const arm = program.types.member(union, i);
        const image = definitions.armImage(id, union, arm);
        if (image === null) {
            throw new Error("Missing projected alternative");
        }
        if (!program.types.open(arm)) {
            if (!image.same(arm)) {
                throw new Error("A fixed alternative changed");
            }
            continue;
        }
        const parameter = wrapped ? program.types.argument(arm, 0) : arm;
        const result = wrapped ? program.types.argument(image, 0) : image;
        const expected = definitions.argument(id, parameter);
        if (expected === null || !expected.same(result)) {
            throw new Error("Alternative did not follow its own binder");
        }
        mapped += 1;
    }
    return mapped;
}

export function coveredForm(assembly: Assembly, selected: Selection, number: uint32): uint32 {
    const program: borrow<Program> = assembly.program;
    const needs = new Needs(program, selected);
    const language = new TestLanguage();
    const requirements = new Requirements(program, selected, needs, null, language);
    const forms = new WrittenDefinitions(program, selected, requirements);
    return forms.at(new Id<InstanceKey>(number)).body.number;
}

export function checkedArms(assembly: Assembly, selected: Selection, number: uint32): boolean {
    const program: borrow<Program> = assembly.program;
    const definitions = new Definitions(program, selected);
    const body = selected.body(number, new Host());
    const input = body.binding(rowAt(body.signature.parameters, 0));
    const closed = input.type;
    const family = definitions.union(closed);
    const declared = definitions.binding(new Id<InstanceKey>(number), rowAt(body.signature.parameters, 0));
    if (family === null || declared === null || rowCount(family.parameters) !== 1) {
        return false;
    }
    const original = definitions.union(declared);
    if (original === null || !original.pattern.same(family.pattern)) {
        return false;
    }
    const application = program.instance(new Id<InstanceKey>(number)).application;
    const actual = family.argument(closed, 0);
    if (actual === null || !actual.same(program.at(application.actuals, 0))) {
        return false;
    }
    for (let i: uint32 = 0; i < program.types.memberCount(closed); i += 1) {
        const member = program.types.member(closed, i);
        const open = definitions.arm(family.pattern, closed, member);
        if (open === null || (!program.types.open(open) && !open.same(member))) {
            return false;
        }
        const back = definitions.arm(closed, family.pattern, open);
        if (back === null || !back.same(member)) {
            return false;
        }
    }
    return definitions.arm(family.pattern, closed, closed) === null;
}

export function frameArguments(assembly: Assembly, selected: Selection, number: uint32): List<uint32> {
    const definitions = new Definitions(assembly.program, selected);
    const body = selected.body(number, new Host());
    const ref = rowAt(body.signature.parameters, 0);
    const closed = body.binding(ref).type;
    const family = definitions.union(closed);
    if (
        family === null ||
        !namedParameter(family.name, "Frame") ||
        definitions.unionName(closed) !== "Frame" ||
        rowCount(family.parameters) !== 2 ||
        !namedParameter(rowAt(family.parameters, 0).name, "K") ||
        !namedParameter(rowAt(family.parameters, 1).name, "V")
    ) {
        throw new Error("Missing declared Frame parameters");
    }
    const source = definitions.binding(new Id<InstanceKey>(number), ref);
    if (source === null || rowAt(family.parameters, 0).type.same(rowAt(family.parameters, 1).type)) {
        throw new Error("Lost independent Frame variables");
    }
    const written = definitions.union(source);
    if (written === null || !written.pattern.same(family.pattern)) {
        throw new Error("Different families for the open and closed union");
    }
    const needs = new Needs(assembly.program, selected);
    const owner = assembly.program.types.variable(rowAt(family.parameters, 0).type).declaration;
    const fields = needs.of(owner);
    let copies: uint32 = 0;
    let ends: uint32 = 0;
    let shapes: uint32 = 0;
    for (let i: uint32 = 0; i < fields.count(); i += 1) {
        const need = needs.at(fields.at(i));
        if (!is<FieldSite>(rowAt(need.sites, 0).at)) {
            throw new Error("Alias field without a field site");
        }
        const fact: borrow<Fact> = need.fact;
        if (is<CopyNeed>(fact)) {
            copies += 1;
        } else if (is<EndNeed>(fact)) {
            ends += 1;
        } else if (is<ShapeNeed>(fact)) {
            shapes += 1;
        }
    }
    if (copies !== 2 || ends !== 2 || shapes !== 2) {
        throw new Error("Missing operations on the two varying alternatives of Frame");
    }
    let result = createList<uint32>();
    for (let i: uint32 = 0; i < 2; i += 1) {
        const actual = family.argument(closed, i);
        const open = family.argument(source, i);
        if (actual === null || open === null || !assembly.program.types.open(open)) {
            throw new Error("Missing Frame substitution");
        }
        appendRow(result, actual.position);
    }
    return move(result);
}

// The target decides whether it owns the outer operation of a list.
class EndLanguage implements Language {
    private readonly names: Rules;
    private readonly policy: Id<Rule>;
    private readonly whole: boolean;

    constructor(whole: boolean) {
        let rules = new Rules();
        this.policy = rules.add("Explicit consuming operation");
        this.names = move(rules);
        this.whole = whole;
    }

    rules(): borrow<Rules, this> {
        return this.names;
    }
    answer(need: Need, _range: Range): Answer {
        return is<EndNeed>(need.fact) ? new Extra(this.policy) : new Native();
    }
    onClass(_need: Need): boolean {
        return false;
    }
    supply(id: NeedId, need: Need, _subject: TypeId, _grows: boolean): Supply {
        let parts = createList<Part>();
        if (is<EndNeed>(need.fact)) {
            appendRow(parts, new Part(id, this.whole ? null : 0, false));
        }
        return new Supply(17, move(parts));
    }
}

// Force an operation on the whole argument to a call with no value inputs.
class ShapeLanguage implements Language {
    private readonly names: Rules;
    private readonly policy: Id<Rule>;
    constructor() {
        let rules = new Rules();
        this.policy = rules.add("A complete type argument");
        this.names = move(rules);
    }
    rules(): borrow<Rules, this> {
        return this.names;
    }
    answer(need: Need, _range: Range): Answer {
        return is<ShapeNeed>(need.fact) ? new Extra(this.policy) : new Native();
    }
    onClass(_need: Need): boolean {
        return false;
    }
    supply(id: NeedId, _need: Need, _subject: TypeId, _grows: boolean): Supply {
        let parts = createList<Part>();
        appendRow(parts, new Part(id, null, false));
        return new Supply(19, move(parts));
    }
}

function payload(program: Program, type: TypeId): TypeId {
    if (program.types.kind(type).same(kindUnion)) {
        for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
            const item = program.types.member(type, i);
            if (program.types.kind(item).same(kindRecord)) {
                return item;
            }
        }
        throw new Error("Expected an optional record");
    }
    return type;
}

// The first two entries identify the layout and its arity. The rest
// describe each field by its one-based binder, or zero when fixed.
export function recordColumns(assembly: Assembly, selected: Selection, number: uint32, nested: boolean): List<uint32> {
    const program: borrow<Program> = assembly.program;
    const definitions = new Definitions(program, selected);
    const body = selected.body(number, new Host());
    const ref = rowAt(body.signature.parameters, 0);
    const declared = definitions.binding(new Id<InstanceKey>(number), ref);
    if (declared === null) {
        throw new Error("Expected the declared input");
    }
    let closed = body.binding(ref).type;
    let source: TypeId = declared;
    if (nested) {
        closed = payload(program, program.types.argument(closed, 0));
        source = payload(program, program.types.argument(source, 0));
    }
    const family = definitions.record(closed);
    const written = definitions.record(source);
    if (family === null || written === null || !written.pattern.same(family.pattern)) {
        throw new Error("No common layout for the source and application");
    }
    let result = createList<uint32>();
    appendRow(result, family.pattern.position);
    const count = rowCount(family.parameters);
    appendRow(result, count);
    for (let i: uint32 = 0; i < program.types.argumentCount(source); i += 1) {
        const field = program.types.argument(family.pattern, i);
        const term = program.types.argument(source, i);
        const value = program.types.argument(closed, i);
        let slot: uint32 = 0;
        for (let j: uint32 = 0; j < count; j += 1) {
            if (rowAt(family.parameters, j).type.same(field)) {
                const projected = written.argument(source, j);
                const actual = family.argument(closed, j);
                if (projected === null || actual === null || !projected.same(term) || !actual.same(value)) {
                    throw new Error("The binder lost its written or closed field term");
                }
                slot = j + 1;
            }
        }
        if (slot === 0 && (!term.same(field) || !value.same(field))) {
            throw new Error("A fixed field must be the same everywhere");
        }
        appendRow(result, slot);
    }
    return move(result);
}

export function familyProjection(assembly: Assembly, selected: Selection, number: uint32): List<uint32> {
    const program: borrow<Program> = assembly.program;
    const definitions = new Definitions(program, selected);
    const id = new Id<InstanceKey>(number);
    const body = selected.body(number, new Host());
    const ref = rowAt(body.signature.parameters, 0);
    const closed = body.binding(ref).type;
    const source = definitions.binding(id, ref);
    const family = definitions.record(closed);
    if (source === null || family === null || rowCount(family.parameters) !== 2) {
        throw new Error("Missing independent parameters of the record");
    }
    const written = definitions.record(source);
    if (written === null || !written.pattern.same(family.pattern)) {
        throw new Error("The open record belongs to another family");
    }
    let result = createList<uint32>();
    appendRow(result, family.pattern.position);
    for (let i: uint32 = 0; i < 2; i += 1) {
        const actual = written.argument(source, i);
        if (actual === null || !program.types.open(actual)) {
            throw new Error("Expected an open argument in the declaration");
        }
        appendRow(result, actual.position);
    }
    return move(result);
}

class TestMembers implements MemberForms {
    private readonly owner: uint32 | null;
    constructor(owner: uint32 | null) {
        this.owner = owner;
    }
    asks(need: Need, _range: Range): boolean {
        const fact: borrow<Fact> = need.fact;
        return (
            (is<CallNeed>(fact) && is<RequirementKey>(fact.open)) ||
            (is<ChoiceNeed>(fact) && !fact.disposal) ||
            is<OperationNeed>(fact) ||
            (is<ConstantNeed>(fact) && fact.identity)
        );
    }
    bounded(need: Need, _range: Range): boolean {
        const owner = this.owner;
        return owner !== null && need.own.position === owner;
    }
}

export function memberTable(assembly: Assembly, selected: Selection, bound: uint32 | null): List<uint32> {
    const program: borrow<Program> = assembly.program;
    const needs = new Needs(program, selected);
    const requirements = new Requirements(program, selected, needs, null, new TestLanguage());
    let owner: uint32 | null = null;
    if (bound !== null) {
        const declaration = program.sourceOwner(new Id<InstanceKey>(bound));
        if (declaration === null) {
            throw new Error("The bound needs a declaration");
        }
        owner = declaration.position;
    }
    const members = new Members(program, requirements, new TestMembers(owner));
    const supplied = requirements.supplied();
    let result = createList<uint32>();
    let next: uint32 = 0;
    for (let i: uint32 = 0; i < needs.count(); i += 1) {
        const number = members.number(new Id<Need>(i));
        if (number === null || number < next) {
            continue;
        }
        const member = members.at(number);
        if (number !== next || member.need.position !== i || member.word === "") {
            throw new Error("Member order differs from first occurrence");
        }
        next += 1;
        const answers = members.answers(number);
        let before: uint32 = 0;
        for (let j: uint32 = 0; j < rowCount(answers); j += 1) {
            const index = rowAt(answers, j);
            const row = rowAt(supplied, index);
            const actual = members.number(row.need);
            if (
                index < before ||
                row.excluded !== null ||
                program.types.open(row.term) ||
                actual === null ||
                actual !== number
            ) {
                throw new Error("Member answers must retain the original ordered proofs");
            }
            before = index + 1;
        }
        appendRow(result, rowCount(answers));
        appendRow(result, rowCount(members.providers(number)));
        const asked: uint32 = members.asked(number) ? 1 : 0;
        const bound: uint32 = members.bound(number) ? 1 : 0;
        appendRow(result, asked);
        appendRow(result, bound);
    }
    if (next !== members.count()) {
        throw new Error("Unnumbered member");
    }
    return move(result);
}

export function memberProviders(assembly: Assembly, selected: Selection): uint32 {
    const program: borrow<Program> = assembly.program;
    const needs = new Needs(program, selected);
    const requirements = new Requirements(program, selected, needs, null, new TestLanguage());
    for (let i: uint32 = 0; i < needs.count(); i += 1) {
        const fact: borrow<Fact> = needs.at(new Id<Need>(i)).fact;
        if (!is<CallNeed>(fact) || !is<RequirementKey>(fact.open)) {
            continue;
        }
        const contract = program.types.nominalOwner(fact.open.contract);
        const declaration = program.contract(contract);
        if (declaration === null || declaration.name !== "Rule") {
            continue;
        }
        const rows = requirements.providers(contract, 0);
        let varying = false;
        for (let j: uint32 = 0; j < rowCount(rows); j += 1) {
            const answer = rowAt(rows, j);
            const type = answer.contract;
            if (type === null || answer.method === null || !program.types.nominalOwner(type).same(contract)) {
                throw new Error("Incomplete implementation");
            }
            if (program.types.open(answer.receiver)) {
                varying = program.types.argument(type, 0).same(program.types.argument(answer.receiver, 0));
            }
        }
        return varying ? rowCount(rows) : 0;
    }
    return 0;
}

export function contractShapes(assembly: Assembly, selected: Selection, name: string): uint32 {
    const program: borrow<Program> = assembly.program;
    const needs = new Needs(program, selected);
    let count: uint32 = 0;
    for (let i: uint32 = 0; i < needs.count(); i += 1) {
        const need = needs.at(new Id<Need>(i));
        const contract = program.rows.contract(need.own);
        if (contract === null || contract.name !== name || !is<ShapeNeed>(need.fact)) {
            continue;
        }
        const at = rowAt(need.sites, 0).at;
        if (is<HeadSite>(at) && at.member !== null && program.types.kind(need.subject).same(kindList)) {
            count += 1;
        }
    }
    return count;
}

// A forwarded member uses the caller's parameters. Its generic implementation
// must be printable once using just the declaration of the implementing class.
export function contractScopes(assembly: Assembly, selected: Selection, number: uint32): boolean {
    const program: borrow<Program> = assembly.program;
    const needs = new Needs(program, selected);
    const requirements = new Requirements(program, selected, needs, null, new TestLanguage());
    const caller = program.rows.sourceOwner(new Id<InstanceKey>(number));
    if (caller === null) {
        throw new Error("Expected an enclosing function");
    }
    let forwarded = false;
    for (let i: uint32 = 0; i < requirements.count(); i += 1) {
        const row = requirements.at(new Id<Requirement>(i));
        const contract = row.contract;
        if (contract !== null) {
            requirements.type(row.place, contract);
            if (row.place.same(caller) && is<CallNeed>(requirements.need(row.need).fact)) {
                forwarded = true;
            }
        }
    }
    let declared = false;
    const supplied = requirements.supplied();
    for (let i: uint32 = 0; i < rowCount(supplied); i += 1) {
        const row = rowAt(supplied, i);
        if (row.form === null || !is<CallNeed>(requirements.need(row.need).fact)) {
            continue;
        }
        const receiver = program.types.at(row.term).shape;
        if (!is<ClassType>(receiver)) {
            continue;
        }
        const contract = row.contract;
        const key = program.types.parameterAt(receiver.declaration, 0);
        if (key === null || !is<Id<TypeRow>>(contract) || !is<InterfaceType>(program.types.at(contract).shape)) {
            return false;
        }
        requirements.type(receiver.declaration, contract);
        requirements.type(receiver.declaration, row.term);
        if (!program.types.argument(row.term, 0).same(key) || !program.types.argument(contract, 0).same(key)) {
            return false;
        }
        declared = true;
    }
    return forwarded && declared;
}

export function applicationInputs(assembly: Assembly, selected: Selection, number: uint32): uint32 {
    const program: borrow<Program> = assembly.program;
    const needs = new Needs(program, selected);
    const requirements = new Requirements(program, selected, needs, null, new ShapeLanguage());
    const own = program.rows.sourceOwner(new Id<InstanceKey>(number));
    if (own === null) {
        throw new Error("Expected a generic definition");
    }
    let count: uint32 = 0;
    const head = requirements.of(own);
    for (let i: uint32 = 0; i < head.count(); i += 1) {
        const row = requirements.at(head.at(i));
        const subject = row.subject;
        if (
            is<ShapeNeed>(requirements.need(row.need).fact) &&
            is<Application>(program.types.at(requirements.terms().term(subject)).shape)
        ) {
            if (!is<Id<TypeRow>>(subject)) {
                throw new Error("An existing application was remapped again");
            }
            count += 1;
        }
    }
    return count;
}

export function constructorImage(assembly: Assembly, selected: Selection, number: uint32): boolean {
    const program: borrow<Program> = assembly.program;
    const id = new Id<InstanceKey>(number);
    const owner = program.sourceOwner(id);
    if (owner === null) {
        return false;
    }
    const needs = new Needs(program, selected);
    const requirements = new Requirements(program, selected, needs, null, new ShapeLanguage());
    const head = requirements.of(owner);
    const supplied = requirements.instance(id);
    const input = program.input(program.at(program.instance(id).signature.inputs, 0));
    const fields = program.fieldsOf(input.type);
    if (fields === null) {
        return false;
    }
    const field = program.field(program.at(fields, 0));
    for (let i: uint32 = 0; i < head.count(); i += 1) {
        const row = requirements.at(head.at(i));
        const term = requirements.terms().term(row.subject);
        if (is<Application>(program.types.at(term).shape)) {
            const value = rowAt(supplied, i);
            return is<FromTerm>(value) && value.term.same(field.type);
        }
    }
    return false;
}

export function nestedImage(assembly: Assembly, selected: Selection, number: uint32): boolean {
    const program: borrow<Program> = assembly.program;
    const id = new Id<InstanceKey>(number);
    const needs = new Needs(program, selected);
    const language = new ShapeLanguage();
    const requirements = new Requirements(program, selected, needs, null, language);
    const supplied = requirements.instance(id);
    const actual = program.at(program.instance(id).application.actuals, 0);
    for (let i: uint32 = 0; i < rowCount(supplied); i += 1) {
        const value = rowAt(supplied, i);
        if (is<FromTerm>(value) && program.types.kind(value.term).same(kindList)) {
            const inner = program.types.argument(value.term, 0);
            if (program.types.kind(inner).same(kindList) && program.types.argument(inner, 0).same(actual)) {
                return true;
            }
        }
    }
    return false;
}

export function phantomImage(assembly: Assembly, selected: Selection, number: uint32): boolean {
    const program: borrow<Program> = assembly.program;
    const id = new Id<InstanceKey>(number);
    const owner = program.rows.sourceOwner(id);
    if (owner === null) {
        return false;
    }
    const needs = new Needs(program, selected);
    const language = new ShapeLanguage();
    const requirements = new Requirements(program, selected, needs, null, language);
    const head = requirements.of(owner);
    const supplied = requirements.instance(id);
    const argument = program.at(program.instance(id).application.actuals, 0);
    for (let i: uint32 = 0; i < head.count(); i += 1) {
        const row = requirements.at(head.at(i));
        if (is<ShapeNeed>(requirements.need(row.need).fact)) {
            const value = rowAt(supplied, i);
            return (
                is<FromTerm>(value) &&
                program.types.kind(value.term).same(kindList) &&
                program.types.argument(value.term, 0).same(argument)
            );
        }
    }
    return false;
}

// caller<X, Y> passes <Y, X>. The source and the destination must both
// be in caller coordinates, including the application supplied at the entry.
export function appliedConversion(assembly: Assembly, selected: Selection, number: uint32): boolean {
    const program: borrow<Program> = assembly.program;
    const id = new Id<InstanceKey>(number);
    const own = program.rows.sourceOwner(id);
    if (own === null) {
        return false;
    }
    const needs = new Needs(program, selected);
    const language = new TestLanguage();
    const requirements = new Requirements(program, selected, needs, null, language);
    const head = requirements.of(own);
    const supplied = requirements.instance(id);
    const application = program.instance(id).application;
    const first = program.types.parameterAt(own, 0);
    const second = program.types.parameterAt(own, 1);
    for (let i: uint32 = 0; i < head.count(); i += 1) {
        const row = requirements.at(head.at(i));
        if (!is<OperationNeed>(requirements.need(row.need).fact)) {
            continue;
        }
        const source = row.subject;
        const target = row.contract;
        const value = rowAt(supplied, i);
        if (
            first === null ||
            second === null ||
            !is<Id<TypeRow>>(source) ||
            !source.same(second) ||
            !is<Id<TypeRow>>(target) ||
            !target.same(first) ||
            !is<FromTerm>(value)
        ) {
            return false;
        }
        const result = value.contract;
        return (
            is<Id<TypeRow>>(result) &&
            result.same(program.at(application.actuals, 0)) &&
            value.term.same(program.at(application.actuals, 1))
        );
    }
    return false;
}

export function nativeConstruction(assembly: Assembly, selected: Selection, number: uint32): boolean {
    const program: borrow<Program> = assembly.program;
    const id = new Id<InstanceKey>(number);
    const needs = new Needs(program, selected);
    const language = new TestLanguage();
    const requirements = new Requirements(program, selected, needs, null, language);
    const definitions = new WrittenDefinitions(program, selected, requirements);
    const definition = definitions.at(id);
    const own = definition.own;
    if (own === null) {
        return false;
    }
    const declared = needs.of(own);
    let found = false;
    for (let i: uint32 = 0; i < declared.count(); i += 1) {
        const key = declared.at(i);
        const need = needs.at(key);
        if (!is<LendNeed>(need.fact) || !is<ClassType>(program.types.at(need.subject).shape)) {
            continue;
        }
        const site = rowAt(need.sites, 0);
        const values = definition.supply(key, site, requirements);
        if (
            requirements.direct(key) !== null ||
            !is<AsWritten>(definition.form(key, site, requirements)) ||
            rowCount(values) !== 1 ||
            !is<Built>(rowAt(values, 0))
        ) {
            return false;
        }
        found = true;
    }
    return found;
}

export function endConstruction(assembly: Assembly, selected: Selection, number: uint32, whole: boolean): boolean {
    const program: borrow<Program> = assembly.program;
    const id = new Id<InstanceKey>(number);
    const needs = new Needs(program, selected);
    const language = new EndLanguage(whole);
    const requirements = new Requirements(program, selected, needs, null, language);
    const definitions = new WrittenDefinitions(program, selected, requirements);
    const definition = definitions.at(id);
    const own = definition.own;
    if (own === null) {
        return false;
    }
    const declared = needs.of(own);
    for (let i: uint32 = 0; i < declared.count(); i += 1) {
        const key = declared.at(i);
        const need = needs.at(key);
        if (!is<EndNeed>(need.fact) || !program.types.kind(need.subject).same(kindList)) {
            continue;
        }
        const site = rowAt(need.sites, 0);
        const form = definition.form(key, site, requirements);
        const direct = requirements.direct(key);
        if (whole) {
            if (direct === null || !is<ByParameter>(form) || !form.requirement.same(direct)) {
                return false;
            }
            const head = requirements.of(own);
            const supplied = requirements.instance(id);
            for (let j: uint32 = 0; j < head.count(); j += 1) {
                if (head.at(j).same(direct)) {
                    const value = rowAt(supplied, j);
                    if (!is<FromTerm>(value) || !program.types.kind(value.term).same(kindList)) {
                        return false;
                    }
                    const actual = program.at(program.instance(id).application.actuals, 0);
                    return program.types.argument(value.term, 0).same(actual);
                }
            }
            return false;
        }
        const values = definition.supply(key, site, requirements);
        if (direct !== null || !is<AsWritten>(form) || rowCount(values) !== 1) {
            return false;
        }
        const outer = rowAt(values, 0);
        if (!is<Built>(outer) || outer.form !== 17 || rowCount(outer.parts) !== 1) {
            return false;
        }
        const part = rowAt(outer.parts, 0);
        if (!is<FromCaller>(part)) {
            return false;
        }
        const inner = requirements.at(part.requirement);
        return requirements.terms().term(inner.subject).same(program.types.argument(need.subject, 0));
    }
    return false;
}

export function fieldObligations(assembly: Assembly, selected: Selection, number: uint32): List<uint32> {
    const program: borrow<Program> = assembly.program;
    const needs = new Needs(program, selected);
    const requirements = new Requirements(program, selected, needs, null, new TestLanguage());
    const own = program.rows.sourceOwner(new Id<InstanceKey>(number));
    if (own === null) {
        throw new Error("Expected a source declaration");
    }
    const head = requirements.of(own);
    let result = createList<uint32>();
    for (let i: uint32 = 0; i < head.count(); i += 1) {
        const row = requirements.at(head.at(i));
        const need = requirements.need(row.need);
        const fact: borrow<Fact> = need.fact;
        if (is<CopyNeed>(fact)) {
            const kind: uint32 = fact.explicit ? 2 : 0;
            appendRow<uint32>(result, row.fieldOnly ? kind : kind + 1);
        } else if (is<EndNeed>(fact)) {
            const kind: uint32 = row.fieldOnly ? 4 : 5;
            appendRow(result, kind);
        } else if (row.fieldOnly) {
            throw new Error("Only an operation on a stored part can be conditional");
        }
    }
    return move(result);
}

export function elementContract(assembly: Assembly, selected: Selection, number: uint32): List<boolean> {
    const program: borrow<Program> = assembly.program;
    const needs = new Needs(program, selected);
    const requirements = new Requirements(program, selected, needs, null, new TestLanguage());
    const own = program.rows.sourceOwner(new Id<InstanceKey>(number));
    if (own === null) {
        throw new Error("Expected a definition with a borrowed container");
    }
    const head = requirements.of(own);
    let end = false;
    for (let i: uint32 = 0; i < head.count(); i += 1) {
        const row = requirements.at(head.at(i));
        if (is<EndNeed>(requirements.need(row.need).fact)) {
            if (end || !program.types.open(requirements.terms().term(row.subject))) {
                throw new Error("Expected one open end obligation");
            }
            end = true;
        }
    }
    let result = createList<boolean>();
    appendRow(result, end);
    appendRow(result, selected.body(number, new Host()).signature.fails);
    appendRow(result, selected.facts.needsExecutor(number));
    return move(result);
}

class CellLanguage implements Language {
    private readonly names: Rules;
    private readonly program: borrow<Program, program>;

    constructor(program: Program) {
        this.names = new Rules();
        this.program = program;
    }

    rules(): borrow<Rules, this> {
        return this.names;
    }
    answer(_need: Need, _range: Range): Answer {
        return new Native();
    }
    onClass(need: Need): boolean {
        return is<FieldSite>(rowAt(need.sites, 0).at);
    }
    supply(id: NeedId, need: Need, subject: TypeId, _grows: boolean): Supply {
        let parts = createList<Part>();
        if (is<ShapeNeed>(need.fact) && this.program.types.kind(subject).same(kindWord)) {
            appendRow(parts, new Part(id, null, this.onClass(need)));
        }
        return new Supply(0, move(parts));
    }
}

// Count only head requirements. An empty native answer leaves no such rows.
function cellHeads(program: Program, selected: Selection, needs: Needs, language: Language, number: uint32): uint32 {
    const requirements = new Requirements(program, selected, needs, null, language);
    const own = program.rows.sourceOwner(new Id<InstanceKey>(number));
    if (own === null) {
        throw new Error("Expected a generic holder");
    }
    let seen = new PairIndex();
    let heads: uint32 = 0;
    for (let i: uint32 = 0; i < needs.count(); i += 1) {
        const need = needs.at(new Id<Need>(i));
        if (!is<FieldSite>(rowAt(need.sites, 0).at) && !need.own.same(own)) {
            continue;
        }
        if (seen.insert(need.own.position, 0, 1) !== null) {
            continue;
        }
        const head = requirements.of(need.own);
        let found = false;
        for (let j: uint32 = 0; j < head.count(); j += 1) {
            const row = requirements.at(head.at(j));
            if (is<ShapeNeed>(requirements.need(row.need).fact)) {
                if (
                    found ||
                    !is<Native>(row.answer) ||
                    !program.types.kind(requirements.terms().term(row.subject)).same(kindWord)
                ) {
                    throw new Error("Expected one native word bound on each holder");
                }
                found = true;
                heads += 1;
            }
        }
    }
    return heads;
}

export function wordHeads(assembly: Assembly, selected: Selection, number: uint32): uint32 {
    const program: borrow<Program> = assembly.program;
    const needs = new Needs(program, selected);
    if (cellHeads(program, selected, needs, new TestLanguage(), number) !== 0) {
        throw new Error("A target with no cell predicate gained a requirement");
    }
    return cellHeads(program, selected, needs, new CellLanguage(program), number);
}

export function declaredEndEffects(assembly: Assembly, selected: Selection, number: uint32): List<uint32> {
    const program: borrow<Program> = assembly.program;
    const needs = new Needs(program, selected);
    const requirements = new Requirements(program, selected, needs, null, new TestLanguage());
    const owner = program.rows.sourceOwner(new Id<InstanceKey>(number));
    if (owner === null) {
        throw new Error("Missing generic owner");
    }
    const ids = needs.of(owner);
    let values = createList<uint32>();
    for (let i: uint32 = 0; i < ids.count(); i += 1) {
        const key = ids.at(i);
        const fact: borrow<Fact> = needs.at(key).fact;
        if (!is<EndNeed>(fact)) {
            continue;
        }
        const contract: borrow<Contract | null> = requirements.range(key).contract;
        if (
            contract === null ||
            contract.waits !== effectNever ||
            contract.receiver !== null ||
            contract.lendsReceiver ||
            contract.keepsReceiver ||
            rowCount(contract.inputs) !== 1 ||
            !rowAt(contract.inputs, 0).owned()
        ) {
            throw new Error("An end consumes one input without lending or waiting");
        }
        appendRow(values, contract.fails);
        appendRow(values, contract.executor);
    }
    return move(values);
}

class TestLanguage implements Language {
    private readonly names: Rules;
    constructor() {
        this.names = new Rules();
    }
    rules(): borrow<Rules, this> {
        return this.names;
    }
    answer(_need: Need, _range: Range): Answer {
        return new Native();
    }
    onClass(_need: Need): boolean {
        return false;
    }
    supply(_id: NeedId, _need: Need, _subject: TypeId, _grows: boolean): Supply {
        return new Supply(0, createList<Part>());
    }
}

// This reads the head directly, without looking for a call to the function.
export function instanceHead(assembly: Assembly, selected: Selection, number: uint32): List<uint32> {
    const program: borrow<Program> = assembly.program;
    const needs = new Needs(program, selected);
    const language = new TestLanguage();
    const requirements = new Requirements(program, selected, needs, null, language);
    const id = new Id<InstanceKey>(number);
    const supplied = requirements.instance(id);
    const owner = program.rows.sourceOwner(id);
    if (owner === null) {
        throw new Error("No written declaration for this function");
    }
    const head = requirements.of(owner);
    if (head.count() !== rowCount(supplied)) {
        throw new Error("A closed function has lost a supplier");
    }
    const definitions = new Definitions(program, selected);
    let result = createList<uint32>();
    for (let i: uint32 = 0; i < head.count(); i += 1) {
        const subject = requirements.at(head.at(i)).subject;
        const supplier = rowAt(supplied, i);
        if (!is<Id<TypeRow>>(subject) || !is<FromTerm>(supplier)) {
            throw new Error("Expected a closed input of this application");
        }
        const actual = definitions.argument(id, subject);
        if (actual === null || !actual.same(supplier.term)) {
            throw new Error("A supplier does not match its position in the declaration");
        }
        appendRow(result, supplier.term.position);
    }
    return move(result);
}

// Observe the source paths retained in a definition, including the arrows.
// 0 and 1 are type identity and a value parameter. 2 is a choice, 3 a call.
export function factPaths(assembly: Assembly, selected: Selection, number: uint32, kind: uint32): List<uint32> {
    const program: borrow<Program> = assembly.program;
    const needs = new Needs(program, selected);
    const owner = program.rows.sourceOwner(new Id<InstanceKey>(number));
    if (owner === null) {
        throw new Error("Missing declaration of a written routine");
    }
    const ids = needs.of(owner);
    let result = createList<uint32>();
    for (let i: uint32 = 0; i < ids.count(); i += 1) {
        const need = needs.at(ids.at(i));
        const fact: borrow<Fact> = need.fact;
        if (
            is<ConstantNeed>(fact)
                ? fact.identity
                    ? kind !== 0
                    : kind !== 1
                : is<ChoiceNeed>(fact)
                  ? kind !== 2
                  : !is<CallNeed>(fact) || kind !== 3
        ) {
            continue;
        }
        if (!program.types.open(need.subject)) {
            throw new Error("A fixed operation became a parameter");
        }
        for (let j: uint32 = 0; j < rowCount(need.sites); j += 1) {
            const site = rowAt(need.sites, j);
            if (needs.here(owner, site).count() === 0) {
                throw new Error("Need lost its source site");
            }
            appendRow(result, site.path);
        }
    }
    return move(result);
}

export function disposalPlan(assembly: Assembly, selected: Selection, number: uint32): List<uint32> {
    const program: borrow<Program> = assembly.program;
    const needs = new Needs(program, selected);
    const language = new TestLanguage();
    const requirements = new Requirements(program, selected, needs, null, language);
    const id = new Id<InstanceKey>(number);
    const owner = program.rows.sourceOwner(id);
    if (owner === null) {
        throw new Error("A discarded call needs a source owner");
    }
    const joined = needs.written.body(selected, needs.written.form(id));
    let starts: uint32 = 0;
    for (let i: uint32 = 0; i < joined.expressionCount(); i += 1) {
        const kind: borrow<PublishedExpression> = joined.expression(joined.expressionRef(i)).kind;
        if (is<Start<Use>>(kind) && kind.background) {
            starts += 1;
        }
    }
    const ids = needs.of(owner);
    let choices: uint32 = 0;
    let absence: uint32 = 0;
    for (let i: uint32 = 0; i < ids.count(); i += 1) {
        const key = ids.at(i);
        const fact: borrow<Fact> = needs.at(key).fact;
        if (is<ChoiceNeed>(fact) && fact.absence) {
            absence += 1;
        }
        if (is<ChoiceNeed>(fact) && fact.disposal) {
            const contract: borrow<Contract | null> = requirements.range(key).contract;
            if (
                contract === null ||
                contract.executor !== effectDiffers ||
                contract.waits !== effectNever ||
                rowCount(contract.inputs) !== 1 ||
                !rowAt(contract.inputs, 0).owned()
            ) {
                throw new Error("Missing whole disposal contract");
            }
            choices += 1;
        }
    }
    let values = createList<uint32>();
    appendRow(values, starts);
    appendRow(values, choices);
    appendRow(values, absence);
    const gap = uncovered(program, selected, requirements, joined, id);
    const property: uint32 = gap === null ? 0 : gap.property;
    appendRow(values, property);
    return move(values);
}

// Each reached answer contributes one code. Zero and one are constant,
// two or more carry the size of the selected set, plus one.
export function testStorageWidths(assembly: Assembly, selected: Selection, number: uint32): List<uint32> {
    const program: borrow<Program> = assembly.program;
    const needs = new Needs(program, selected);
    const owner = program.rows.sourceOwner(new Id<InstanceKey>(number));
    if (owner === null) {
        throw new Error("Missing owner for a test of alternatives");
    }
    let widths = createList<uint32>();
    const ids = needs.of(owner);
    for (let i: uint32 = 0; i < ids.count(); i += 1) {
        const need = needs.at(ids.at(i));
        if (is<ChoiceNeed>(need.fact)) {
            appendRow(widths, program.types.memberCount(need.subject));
        }
    }
    return move(widths);
}

export function supplierTests(assembly: Assembly, selected: Selection, number: uint32): List<uint32> {
    const program: borrow<Program> = assembly.program;
    const needs = new Needs(program, selected);
    const language = new TestLanguage();
    const requirements = new Requirements(program, selected, needs, null, language);
    const id = new Id<InstanceKey>(number);
    const owner = program.rows.sourceOwner(id);
    if (owner === null) {
        throw new Error("Expected a declared test");
    }
    const records = requirements.supplied();
    let results = createList<uint32>();
    for (let i: uint32 = 0; i < rowCount(records); i += 1) {
        const record = rowAt(records, i);
        const need = requirements.need(record.need);
        const answer: borrow<TestAnswer | null> = record.test;
        if (record.excluded !== null || !is<ChoiceNeed>(need.fact)) {
            if (answer !== null) {
                throw new Error("Only a reached question has a test");
            }
            continue;
        }
        if (program.types.open(record.term)) {
            if (answer !== null) {
                throw new Error("An open test acquired a closed answer");
            }
            continue;
        }
        if (!need.own.same(owner)) {
            continue;
        }
        if (answer === null || (answer.constant === null) !== (answer.yes.count() !== 0)) {
            throw new Error("Incomplete closed test");
        }
        const pattern = record.contract;
        if (
            is<Id<TypeRow>>(pattern) &&
            is<ClassType>(program.types.at(pattern).shape) &&
            answer.constant === null &&
            (answer.yes.count() !== 1 || !answer.yes.at(0).same(pattern))
        ) {
            throw new Error("A nominal partition used a different application's tested type");
        }
        const fixed = answer.constant;
        let result: uint32 = fixed !== null && fixed ? 1 : 0;
        if (answer.constant === null) {
            result = answer.yes.count() + 1;
            for (let j: uint32 = 0; j < answer.yes.count(); j += 1) {
                let found = false;
                for (let k: uint32 = 0; k < program.types.memberCount(record.term); k += 1) {
                    if (program.types.member(record.term, k).same(answer.yes.at(j))) {
                        found = true;
                    }
                }
                if (!found) {
                    throw new Error("Tag test names a member outside its term");
                }
            }
        }
        appendRow(results, result);
    }
    return move(results);
}

export function writtenCallbacks(assembly: Assembly, selected: Selection, number: uint32): List<uint32> {
    const program: borrow<Program> = assembly.program;
    const needs = new Needs(program, selected);
    const form = needs.written.form(new Id<InstanceKey>(number));
    const written = needs.written.body(selected, form);
    let result = createList<uint32>();
    for (let i: uint32 = 0; i < written.expressionCount(); i += 1) {
        const kind: borrow<PublishedExpression> = written.expression(written.expressionRef(i)).kind;
        if (is<Call<Use, Invocation>>(kind)) {
            for (let j: uint32 = 0; j < rowCount(kind.target.suppliers); j += 1) {
                const suppliers = rowAt(kind.target.suppliers, j);
                if (suppliers !== null) {
                    appendRow(result, rowCount(suppliers));
                }
            }
        }
    }
    return move(result);
}

export function writtenArithmetic(assembly: Assembly, selected: Selection, number: uint32): List<uint32> {
    const program: borrow<Program> = assembly.program;
    const needs = new Needs(program, selected);
    const id = new Id<InstanceKey>(number);
    const form = needs.written.form(id);
    const body = needs.written.body(selected, form);
    let values = createList<uint32>();
    appendRow(values, form);
    for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
        const kind: borrow<PublishedExpression> = body.expression(body.expressionRef(i)).kind;
        if (is<Calculation>(kind)) {
            const node = kind.compute.node;
            if (!is<ExpressionRef>(node) || node.position !== i || !program.types.open(kind.operation.type)) {
                throw new Error("Lost the open calculation or its computation phase");
            }
            body.expression(node);
            appendRow(values, kind.operation.type.position);
            appendRow(values, kind.compute.phase);
        }
    }
    return move(values);
}

export function callbackField(assembly: Assembly, selected: Selection, number: uint32): List<uint32> {
    const program: borrow<Program> = assembly.program;
    const owner = selected.body(number, new Host()).definition.owner;
    if (owner === null) {
        throw new Error("Expected a class constructor");
    }
    const shape = program.types.at(owner).shape;
    if (!is<ClassType>(shape)) {
        throw new Error("Missing callback owner");
    }
    const definitions = new Definitions(program, selected);
    const fields = definitions.fields(shape.declaration);
    const parameter = program.types.parameterAt(shape.declaration, 0);
    if (parameter === null || rowCount(fields) !== 1 || rowAt(fields, 0).name !== "run") {
        throw new Error("Missing callback field");
    }
    const result = program.types.resultType(rowAt(fields, 0).type);
    if (!result.same(parameter) || !program.types.open(result)) {
        throw new Error("Callback result was replaced by an application");
    }
    let values = createList<uint32>();
    appendRow(values, result.position);
    appendRow(values, program.types.argument(shape.actuals, 0).position);
    return move(values);
}

export function directApplications(
    assembly: Assembly,
    selected: Selection,
    number: uint32,
    other: uint32 | null,
): List<uint32> {
    const program: borrow<Program> = assembly.program;
    const needs = new Needs(program, selected);
    const language = new TestLanguage();
    const requirements = new Requirements(program, selected, needs, null, language);
    const forms = new WrittenDefinitions(program, selected, requirements);
    const id = new Id<InstanceKey>(number);
    const members = requirements.groups().members(id);
    const written = forms.body(id);
    let result = createList<uint32>();
    for (let i: uint32 = 0; i < written.expressionCount(); i += 1) {
        const ref = written.expressionRef(i);
        if (!is<Call<Use, Invocation>>(written.expression(ref).kind)) {
            continue;
        }
        const input = other === null ? ref : new ExpressionRef(selected.body(other, new Host()).owner, i);
        for (let j: uint32 = 0; j < rowCount(members); j += 1) {
            const member = rowAt(members, j);
            if (!is<Id<InstanceKey>>(member)) {
                throw new Error("Unexpected arrow in a routine group");
            }
            const local = forms.expression(member, input);
            if (local === null) {
                continue;
            }
            const kind: borrow<PublishedExpression> = selected.body(member.position, new Host()).expression(local).kind;
            if (is<Call<Use, Invocation>>(kind)) {
                const target: borrow<Target> = kind.target.target;
                if (is<Id<InstanceKey>>(target)) {
                    appendRow(result, target.position);
                }
            }
        }
    }
    return move(result);
}

export function branchEnds(assembly: Assembly, selected: Selection, number: uint32): List<uint32> {
    const needs = new Needs(assembly.program, selected);
    const id = new Id<InstanceKey>(number);
    const written = needs.written.body(selected, needs.written.form(id));
    let result = createList<uint32>();
    appendRow(result, written.number);
    appendRow(result, rowCount(written.endingUses()));
    return move(result);
}

// The JS harness damages one entry of the written plan without changing
// the verified member or making a writable view available to a target.
export function coverageNeeds(assembly: Assembly, selected: Selection): origins<Needs, assembly | selected> {
    return new Needs(assembly.program, selected);
}

export function captureCopy(assembly: Assembly, needs: Needs, number: uint32): boolean {
    const program: borrow<Program> = assembly.program;
    const routine = program.rows.sourceOwner(new Id<InstanceKey>(number));
    if (routine === null) {
        throw new Error("Expected a generic capture owner");
    }
    const uses = needs.of(routine);
    for (let i: uint32 = 0; i < uses.count(); i += 1) {
        const need = needs.at(uses.at(i));
        const type = need.subject;
        if (
            is<CopyNeed>(need.fact) &&
            program.types.open(type) &&
            is<ClassType>(program.types.at(type).shape) &&
            program.implicit(type)
        ) {
            return true;
        }
    }
    return false;
}

export function coveragePrefix(assembly: Assembly, selected: Selection, needs: Needs, number: uint32): uint32 {
    const form = needs.written.form(new Id<InstanceKey>(number));
    const template: borrow<TemplateTypes | null> = selected.facts.bodies.written(assembly.program, form).body.rows
        .template;
    return template === null ? 0 : template.bindingCount;
}

// Count the declaration alternatives independently of the witnesses
// selected by the calls in this particular program.
export function boundProof(assembly: Assembly, selected: Selection, number: uint32): List<boolean> {
    const program: borrow<Program> = assembly.program;
    const own = program.rows.sourceOwner(new Id<InstanceKey>(number));
    if (own === null) {
        throw new Error("Missing owner of a bound member");
    }
    const needs = new Needs(program, selected);
    const language = new TestLanguage();
    const requirements = new Requirements(program, selected, needs, null, language);
    const rows = needs.of(own);
    let result = createList<boolean>();
    for (let i: uint32 = 0; i < rows.count(); i += 1) {
        const key = rows.at(i);
        const fact: borrow<Fact> = needs.at(key).fact;
        if (is<CallNeed>(fact) && is<RequirementKey>(fact.open)) {
            appendRow(result, requirements.range(key).memberProved);
            appendRow(result, requirements.range(key).uniform);
        }
    }
    return move(result);
}

export function declaredChoices(assembly: Assembly, selected: Selection, number: uint32): List<uint32> {
    const program: borrow<Program> = assembly.program;
    const own = program.rows.sourceOwner(new Id<InstanceKey>(number));
    if (own === null) {
        throw new Error("Missing open owner");
    }
    const needs = new Needs(program, selected);
    const language = new TestLanguage();
    const requirements = new Requirements(program, selected, needs, null, language);
    const rows = needs.of(own);
    let winners: uint32 = 0;
    let calls: uint32 = 0;
    let positive: uint32 = 0;
    let negative: uint32 = 0;
    for (let i: uint32 = 0; i < rows.count(); i += 1) {
        const key = rows.at(i);
        const fact: borrow<Fact> = needs.at(key).fact;
        const answers = requirements.answers(key);
        if (is<CallNeed>(fact) && is<OverloadKey>(fact.open)) {
            for (let j: uint32 = 0; j < rowCount(answers); j += 1) {
                const row = rowAt(answers, j);
                const result = row.result;
                if (is<OverloadProof>(result)) {
                    program.name(result.proof.method);
                    if (
                        result.members.count !== 1 ||
                        !program.types.argument(result.members, 0).same(row.term) ||
                        !program.types.parameterType(result.signature, 0).same(row.term)
                    ) {
                        throw new Error("Lexical proof lost its checked substitution");
                    }
                    winners += 1;
                }
            }
            const uses = requirements.supplied();
            for (let j: uint32 = 0; j < rowCount(uses); j += 1) {
                const use = rowAt(uses, j);
                if (use.need.same(key) && use.answer !== null) {
                    calls += 1;
                }
            }
        } else if (is<ChoiceNeed>(fact)) {
            for (let j: uint32 = 0; j < rowCount(answers); j += 1) {
                const result = rowAt(answers, j).result;
                if (is<boolean>(result)) {
                    if (result) {
                        positive += 1;
                    } else {
                        negative += 1;
                    }
                }
            }
        }
    }
    let values = createList<uint32>();
    appendRow(values, winners);
    appendRow(values, calls);
    appendRow(values, positive);
    appendRow(values, negative);
    return move(values);
}

export function selectorPositions(assembly: Assembly, selected: Selection, number: uint32): List<uint32> {
    const program: borrow<Program> = assembly.program;
    const own = program.rows.sourceOwner(new Id<InstanceKey>(number));
    if (own === null) {
        throw new Error("Missing overload caller");
    }
    const needs = new Needs(program, selected);
    const rows = needs.of(own);
    let result = createList<uint32>();
    for (let i: uint32 = 0; i < rows.count(); i += 1) {
        const fact: borrow<Fact> = needs.at(rows.at(i)).fact;
        if (!is<CallNeed>(fact) || !is<OverloadKey>(fact.open)) {
            continue;
        }
        const key = fact.open;
        appendRow(result, key.actuals.count);
        if (!overloadSubject(program, key, key.signature, 0).same(key.owner)) {
            throw new Error("Wrong scalar subject");
        }
        for (let j: uint32 = 0; j < program.types.parameterCount(key.signature); j += 1) {
            const axis = overloadSelector(program, key, j);
            const position: uint32 = axis === null ? 0 : axis + 1;
            appendRow(result, position);
        }
    }
    return move(result);
}

export function callChoices(assembly: Assembly, selected: Selection, number: uint32): List<uint32> {
    const program: borrow<Program> = assembly.program;
    const id = new Id<InstanceKey>(number);
    const own = program.rows.sourceOwner(id);
    if (own === null) {
        throw new Error("Missing owner of a written call");
    }
    const needs = new Needs(program, selected);
    const language = new TestLanguage();
    const requirements = new Requirements(program, selected, needs, null, language);
    const joined = needs.written.body(selected, needs.written.form(id));
    const gap = uncovered(program, selected, requirements, joined, id);
    let values = createList<uint32>();
    const property: uint32 = gap === null ? 0 : gap.property;
    appendRow(values, property);
    const rows = needs.of(own);
    const supplied = requirements.supplied();
    for (let i: uint32 = 0; i < rows.count(); i += 1) {
        const key = rows.at(i);
        const fact: borrow<Fact> = needs.at(key).fact;
        if (!is<CallNeed>(fact)) {
            continue;
        }
        if (is<OverloadKey>(fact.open)) {
            program.name(fact.open.member);
        }
        if (is<OverloadKey>(fact.open) && requirements.range(key).contract === null) {
            throw new Error("A lexical overload needs the effects of all winners");
        }
        const tag: uint32 = is<OverloadKey>(fact.open) ? 2 : is<RequirementKey>(fact.open) ? 1 : 0;
        appendRow(values, tag);
        appendRow(values, requirements.range(key).types.count());
        let numbers: uint32 = 0;
        let strings: uint32 = 0;
        let functions: uint32 = 0;
        for (let j: uint32 = 0; j < rowCount(supplied); j += 1) {
            const row = rowAt(supplied, j);
            if (row.need.same(key)) {
                if (is<NumericOperation>(row.primitive)) {
                    numbers += 1;
                } else if (is<StringJoin>(row.primitive)) {
                    strings += 1;
                } else if (row.answer !== null) {
                    functions += 1;
                }
            }
        }
        appendRow(values, numbers);
        appendRow(values, strings);
        appendRow(values, functions);
    }
    return move(values);
}

export function hasOpenResult(assembly: Assembly, selected: Selection, number: uint32): boolean {
    const program: borrow<Program> = assembly.program;
    const id = new Id<InstanceKey>(number);
    const needs = new Needs(program, selected);
    const body = needs.written.body(selected, needs.written.form(id));
    return program.types.open(body.signature.result.type);
}

export function destinationOperations(assembly: Assembly, selected: Selection, number: uint32): uint32 {
    const program: borrow<Program> = assembly.program;
    const id = new Id<InstanceKey>(number);
    const own = program.rows.sourceOwner(id);
    if (own === null) {
        throw new Error("Missing owner of a conversion");
    }
    const needs = new Needs(program, selected);
    let count: uint32 = 0;
    for (let i: uint32 = 0; i < needs.count(); i += 1) {
        const need = needs.at(new Id<Need>(i));
        const fact: borrow<Fact> = need.fact;
        if (need.own.same(own) && is<OperationNeed>(fact) && fact.destinationFirst) {
            const input = fact.second;
            if (input === null || !program.types.kind(input).same(kindUInt32) || !program.types.open(need.subject)) {
                throw new Error("Reversed a conversion from a fixed type");
            }
            count += 1;
        }
    }
    return count;
}

export function fieldOperations(assembly: Assembly, selected: Selection): List<uint32> {
    const program: borrow<Program> = assembly.program;
    const needs = new Needs(program, selected);
    let ends: uint32 = 0;
    let copies: uint32 = 0;
    for (let i: uint32 = 0; i < needs.count(); i += 1) {
        const need = needs.at(new Id<Need>(i));
        const fact: borrow<Fact> = need.fact;
        for (let j: uint32 = 0; j < rowCount(need.sites); j += 1) {
            const site = rowAt(need.sites, j);
            if (is<FieldSite>(site.at)) {
                if (is<EndNeed>(fact)) {
                    ends += 1;
                } else if (is<CopyNeed>(fact)) {
                    copies += 1;
                }
            }
        }
    }
    let result = createList<uint32>();
    appendRow(result, ends);
    appendRow(result, copies);
    return move(result);
}

export function boundLiterals(assembly: Assembly, selected: Selection, number: uint32): boolean {
    const program: borrow<Program> = assembly.program;
    const id = new Id<InstanceKey>(number);
    const owner = program.rows.sourceOwner(id);
    if (owner === null) {
        return false;
    }
    const needs = new Needs(program, selected);
    const body = needs.written.body(selected, needs.written.form(id));
    for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
        const events: borrow<List<Event>> = body.expression(body.expressionRef(i)).events;
        for (let j: uint32 = 0; j < rowCount(events); j += 1) {
            const event = rowAt(events, j);
            const check: borrow<Fault | BoundCheck | null> = event.check;
            if (!is<BoundCheck>(check)) {
                continue;
            }
            if (is<SymbolicLiteral>(check.length)) {
                const ref = needs.literal(owner, check.length);
                if (ref === null) {
                    return false;
                }
                const need = needs.at(ref);
                for (let k: uint32 = 0; k < rowCount(need.sites); k += 1) {
                    const at = rowAt(need.sites, k).at;
                    if (is<Point>(at) && samePoint(at, event.point)) {
                        return true;
                    }
                }
            }
        }
    }
    return false;
}

export function forwardedEvaluations(assembly: Assembly, selected: Selection, number: uint32): List<uint32> {
    const program: borrow<Program> = assembly.program;
    const needs = new Needs(program, selected);
    const requirements = new Requirements(program, selected, needs, null, new TestLanguage());
    const own = program.rows.sourceOwner(new Id<InstanceKey>(number));
    if (own === null || requirements.evaluations.count() !== 1) {
        throw new Error("Expected one computed occurrence and a source definition");
    }
    const first = program.types.parameterAt(own, 0);
    const second = program.types.parameterAt(own, 1);
    let values = createList<uint32>();
    for (let i: uint32 = 0; i < requirements.evaluationCount(own); i += 1) {
        const entry = requirements.evaluationAt(own, i);
        if (entry.site !== 0 || rowCount(entry.arguments) !== 2) {
            throw new Error("Wrong evaluation or a lost argument");
        }
        for (let j: uint32 = 0; j < rowCount(entry.arguments); j += 1) {
            const input = rowAt(entry.arguments, j);
            if (!is<Id<TypeRow>>(input)) {
                throw new Error("Unexpected remapping of a simple input");
            }
            if (first !== null && input.same(first)) {
                appendRow<uint32>(values, 1);
            } else if (second !== null && input.same(second)) {
                appendRow<uint32>(values, 2);
            } else if (!program.types.open(input)) {
                appendRow<uint32>(values, 3);
            } else {
                throw new Error("Tuple carried in the wrong binders");
            }
        }
    }
    return move(values);
}

export function evaluatedBooleans(assembly: Assembly, selected: Selection, number: uint32): List<uint32> {
    const program: borrow<Program> = assembly.program;
    const needs = new Needs(program, selected);
    const requirements = new Requirements(program, selected, needs, null, new TestLanguage());
    const body = coverageBody(needs, selected, number);
    let values = createList<uint32>();
    for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
        const ref = body.expressionRef(i);
        const item = body.expression(ref);
        const kind: borrow<PublishedExpression> = item.kind;
        if (!is<SymbolicLiteral>(kind) || !is<Computed>(kind.value)) {
            continue;
        }
        const evaluation = requirements.evaluations.at(kind.value);
        const inputs = needs.inputs(kind.value);
        const install = kind.install;
        if (install === null || inputs.count() !== evaluation.parameters.count()) {
            throw new Error("Missing requirements for an evaluated operand");
        }
        for (let j: uint32 = 0; j < inputs.count(); j += 1) {
            const input = inputs.at(j);
            const need = needs.at(input);
            const fact: borrow<Fact> = need.fact;
            const identity = program.types.staticDomain(need.subject) === null;
            if (
                !is<ConstantNeed>(fact) ||
                fact.identity !== identity ||
                !need.subject.same(evaluation.parameters.at(j))
            ) {
                throw new Error("Wrong parameter for an evaluated operand");
            }
            let installed = false;
            for (let k: uint32 = 0; k < rowCount(need.sites); k += 1) {
                const point = rowAt(need.sites, k).at;
                if (is<Point>(point) && samePoint(install, point)) {
                    installed = true;
                }
            }
            if (!installed || requirements.direct(input) === null) {
                throw new Error("Missing parameter requirement at an evaluation site");
            }
        }
        if (!evaluation.value.type.same(item.type) || evaluation.value.at.position !== i) {
            throw new Error("Wrong evaluation identity");
        }
        appendRow(values, evaluation.parameters.count());
        for (let j: uint32 = 0; j < rowCount(evaluation.rows); j += 1) {
            const row = rowAt(evaluation.rows, j);
            if (row.actuals.count() !== evaluation.parameters.count()) {
                throw new Error("Wrong evaluation arity");
            }
            const answer = row.result;
            if (is<ExcludedValue>(answer)) {
                appendRow<uint32>(values, 2);
                continue;
            }
            const literal = program.value(answer);
            const flag = is<ScalarConstant>(literal) ? literal.value.booleanValue() : null;
            if (flag === null) {
                throw new Error("Missing evaluated boolean");
            }
            const bit: uint32 = flag ? 1 : 0;
            appendRow(values, bit);
        }
    }
    return move(values);
}

export function publishedLiterals(assembly: Assembly, selected: Selection, number: uint32): List<uint32> {
    const program: borrow<Program> = assembly.program;
    const id = new Id<InstanceKey>(number);
    const needs = new Needs(program, selected);
    const body = needs.written.body(selected, needs.written.form(id));
    let values = createList<uint32>();
    for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
        const item = body.expression(body.expressionRef(i));
        const kind: borrow<PublishedExpression> = item.kind;
        if (is<SymbolicLiteral>(kind)) {
            const marker: uint32 = is<StaticConstant>(kind.value) ? 71 : 72;
            appendRow(values, marker);
        } else if (is<Literal>(kind)) {
            const value = program.value(kind.constant);
            if (is<ScalarConstant>(value)) {
                const domain = program.types.kind(value.type);
                if (!value.type.same(item.type) || !value.value.kind.same(domain)) {
                    throw new Error("Published literal domain changed");
                }
                const marker: uint32 = domain.same(kindUInt32) ? 100 : domain.same(kindInt32) ? 200 : 300;
                appendRow(values, marker + value.value.bits.word3);
            } else if (is<TextConstant>(value) && value.value === "chosen") {
                const text: uint32 = 73;
                appendRow(values, text);
            } else {
                throw new Error("Wrong value in a written literal");
            }
        }
    }
    return move(values);
}

export function coverageClosedPlan(selected: Selection, number: uint32): borrow<Cleanup, selected> {
    return selected.body(number, new Host()).plan();
}

export function coverageBody(
    needs: Needs,
    selected: Selection,
    number: uint32,
): borrow<SelectedBody, needs | selected> {
    const id = new Id<InstanceKey>(number);
    return needs.written.body(selected, needs.written.form(id));
}

export function coveragePlan(needs: Needs, selected: Selection, number: uint32): borrow<Cleanup, needs | selected> {
    return coverageBody(needs, selected, number).plan();
}

// Enforce the distinction between a direct read, a generated structural
// clone and a selected operator, including when both call forms are present.
export function explicitCopies(assembly: Assembly, selected: Selection, needs: Needs, number: uint32): uint32 {
    const program: borrow<Program> = assembly.program;
    const own = program.rows.sourceOwner(new Id<InstanceKey>(number));
    if (own === null) {
        throw new Error("Expected a declared generic clone");
    }
    const requirements = new Requirements(program, selected, needs, null, new TestLanguage());
    const rows = requirements.supplied();
    const questions = needs.of(own);
    let bits: uint32 = 0;
    for (let i: uint32 = 0; i < questions.count(); i += 1) {
        const id = questions.at(i);
        const fact: borrow<Fact> = needs.at(id).fact;
        if (!is<CopyNeed>(fact) || !fact.explicit) {
            continue;
        }
        const contract: borrow<Contract | null> = requirements.range(id).contract;
        if (
            contract === null ||
            contract.receiver !== null ||
            rowCount(contract.inputs) !== 1 ||
            contract.fails !== effectDiffers ||
            contract.executor !== effectDiffers ||
            contract.waits !== effectNever
        ) {
            throw new Error("Explicit clone lost its declared effects");
        }
        for (let j: uint32 = 0; j < rowCount(rows); j += 1) {
            const row = rowAt(rows, j);
            if (row.need.same(id) && row.excluded === null && !program.types.open(row.term)) {
                if (row.answer !== null && row.cloneBody !== null) {
                    throw new Error("Two clone actions for one subject");
                }
                const head = program.types.at(row.term).shape;
                const method = is<ClassType>(head) ? program.cloneMethod(head.declaration) : null;
                const answer = row.answer;
                if (answer !== null) {
                    const selectedMethod = is<Id<InstanceKey>>(answer) ? program.rows.sourceOwner(answer) : null;
                    if (method === null || selectedMethod === null || !selectedMethod.same(method)) {
                        throw new Error("The published class clone differs from its checked copy answer");
                    }
                    bits = bits | 4;
                } else if (method !== null) {
                    throw new Error("A class clone was bypassed");
                } else if (row.cloneBody !== null) {
                    bits = bits | 2;
                } else if (program.implicit(row.term)) {
                    bits = bits | 1;
                } else {
                    throw new Error("Lost explicit clone operator or structural body");
                }
            }
        }
    }
    return bits;
}

export function coverageProperty(assembly: Assembly, selected: Selection, needs: Needs, number: uint32): uint32 {
    const program: borrow<Program> = assembly.program;
    const id = new Id<InstanceKey>(number);
    const language = new TestLanguage();
    const requirements = new Requirements(program, selected, needs, null, language);
    const joined = needs.written.body(selected, needs.written.form(id));
    const gap = uncovered(program, selected, requirements, joined, id);
    return gap === null ? 0 : gap.property;
}

export function writtenEndAt(assembly: Assembly, selected: Selection, number: uint32, name: string): List<boolean> {
    const program: borrow<Program> = assembly.program;
    const needs = new Needs(program, selected);
    const language = new TestLanguage();
    const requirements = new Requirements(program, selected, needs, null, language);
    const forms = new WrittenDefinitions(program, selected, requirements);
    const definition = forms.at(new Id<InstanceKey>(number));
    const body: borrow<SelectedBody> = definition.body;
    let result = createList<boolean>();
    for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
        const binding = rowAt(body.bindings, i);
        const actual = binding.name;
        if (actual !== null && actual === name) {
            const end = definition.end(new BindingRef(body.owner, i));
            appendRow(result, end.needed);
            appendRow(result, end.fails);
        }
    }
    return move(result);
}

export function writtenRequirements(assembly: Assembly, selected: Selection, number: uint32): List<uint32> {
    const definitions = new Definitions(assembly.program, selected);
    const id = new Id<InstanceKey>(number);
    const program: borrow<Program> = assembly.program;
    const needs = new Needs(program, selected);
    const language = new TestLanguage();
    const requirements = new Requirements(program, selected, needs, null, language);
    const forms = new WrittenDefinitions(program, selected, requirements);
    const definition = forms.at(id);
    const written: borrow<SelectedBody> = definition.body;
    const formals = definitions.formals(id);
    let result = createList<uint32>();
    appendRow(result, written.number);
    appendRow(result, rowCount(written.endingUses()));
    for (let i: uint32 = 0; i < rowCount(formals); i += 1) {
        const parameter = rowAt(formals, i).type;
        const actual = definitions.argument(id, parameter);
        if (actual === null) {
            throw new Error("Missing argument");
        }
        const closed = definitions.end(id, parameter);
        const joined = definition.end(rowAt(written.signature.parameters, i));
        appendRow(result, parameter.position);
        appendRow(result, actual.position);
        const closedDuty: uint32 = closed.needed ? 1 : 0;
        appendRow(result, closedDuty);
        const joinedDuty: uint32 = joined.needed ? 1 : 0;
        appendRow(result, joinedDuty);
        const raises: uint32 = joined.fails ? 1 : 0;
        appendRow(result, raises);
        appendRow(result, written.binding(rowAt(written.signature.parameters, i)).type.position);
    }
    return move(result);
}

export function growingCall(assembly: Assembly, selected: Selection, number: uint32): boolean {
    const program: borrow<Program> = assembly.program;
    const own = program.rows.sourceOwner(new Id<InstanceKey>(number));
    if (own === null) {
        throw new Error("Missing source owner");
    }
    const needs = new Needs(program, selected);
    const language = new TestLanguage();
    const requirements = new Requirements(program, selected, needs, null, language);
    const declared = needs.of(own);
    for (let i: uint32 = 0; i < declared.count(); i += 1) {
        const key = declared.at(i);
        const need = needs.at(key);
        if (is<CallNeed>(need.fact) && requirements.range(key).expands) {
            const written = new WrittenDefinitions(program, selected, requirements);
            const definition = written.at(new Id<InstanceKey>(number));
            const owner = definition.own;
            if (owner === null || !own.same(owner) || definition.path !== 0) {
                return false;
            }
            const site = rowAt(need.sites, 0);
            const form = definition.form(key, site, requirements);
            if (!is<Fixed>(form)) {
                return false;
            }
            const name = form.term;
            return is<Id<InstanceKey>>(name) && requirements.groups().instance(name).same(name);
        }
    }
    return false;
}

export function requirementEffects(assembly: Assembly, selected: Selection, number: uint32): List<boolean> {
    const program: borrow<Program> = assembly.program;
    const definitions = new Definitions(program, selected);
    const id = new Id<InstanceKey>(number);
    const needs = new Needs(program, selected);
    const language = new TestLanguage();
    const requirements = new Requirements(program, selected, needs, null, language);
    const forms = new WrittenDefinitions(program, selected, requirements);
    const definition = forms.at(id);
    const own = program.rows.sourceOwner(id);
    if (own === null) {
        throw new Error("Missing source owner");
    }
    for (let i: uint32 = 0; i < definition.requirements.count(); i += 1) {
        const row = definition.requirements.at(i);
        if (row.position >= requirements.count() || !requirements.at(row).place.same(own)) {
            throw new Error("Requirement outside the published head");
        }
    }
    let result = createList<boolean>();
    const declared = needs.of(own);
    for (let i: uint32 = 0; i < declared.count(); i += 1) {
        const key = declared.at(i);
        const fact: borrow<Fact> = needs.at(key).fact;
        if (!is<CallNeed>(fact) || !is<RequirementKey>(fact.open)) {
            continue;
        }
        const contract: borrow<Contract | null> = requirements.range(key).contract;
        if (contract === null) {
            throw new Error("Missing declared contract");
        }
        appendRow<boolean>(result, contract.fails !== effectNever);
    }
    const written: borrow<SelectedBody> = definition.body;
    for (let i: uint32 = 0; i < written.expressionCount(); i += 1) {
        const ref = written.expressionRef(i);
        const kind: borrow<PublishedExpression> = written.expression(ref).kind;
        if (!is<Call<Use, Invocation>>(kind)) {
            continue;
        }
        const local = forms.expression(id, ref);
        if (local === null || definitions.requirement(id, local) === null) {
            continue;
        }
        const closed: borrow<PublishedExpression> = selected.body(number, new Host()).expression(local).kind;
        if (!is<Call<Use, Invocation>>(closed)) {
            throw new Error("Lost closed requirement invocation");
        }
        appendRow<boolean>(result, kind.target.fails);
        appendRow<boolean>(result, closed.target.fails);
    }
    return move(result);
}

export function familyRequirements(assembly: Assembly, selected: Selection, number: uint32): List<boolean> {
    const program: borrow<Program> = assembly.program;
    const id = new Id<InstanceKey>(number);
    const needs = new Needs(program, selected);
    const language = new TestLanguage();
    const requirements = new Requirements(program, selected, needs, null, language);
    const forms = new WrittenDefinitions(program, selected, requirements);
    const definition = forms.at(id);
    const body = selected.body(number, new Host());
    let result = createList<boolean>();
    const returned = body.signature.result;
    appendRow<boolean>(result, definition.storedLoan(returned));
    appendRow<boolean>(result, definition.interfaceLoan(returned));
    for (let i: uint32 = 0; i < rowCount(body.signature.parameters); i += 1) {
        const slot = body.binding(rowAt(body.signature.parameters, i));
        appendRow<boolean>(result, definition.storedLoan(slot.storage));
        appendRow<boolean>(result, definition.interfaceLoan(slot.storage));
    }
    return move(result);
}

export function selectedExternal(assembly: Assembly, index: uint32): borrow<External, assembly> {
    return assembly.program.external(new Id<ExternalKey>(index));
}

export function changeMode(): PassingMode {
    return mutablePassing;
}

export function externalHeads(assembly: Assembly, selected: Selection): List<uint32> {
    let pairs = new PairIndex();
    for (let i: uint32 = 0; i < assembly.program.externals(); i += 1) {
        pairs.insert(i, 0, 0);
    }
    const needs = new Needs(assembly.program, selected);
    const groups = new Groups(assembly.program, selected, needs, new ExternalForms(assembly.program, pairs));
    let heads = createList<uint32>();
    for (let i: uint32 = 0; i < assembly.program.externals(); i += 1) {
        const head = groups.external(new Id<ExternalKey>(i));
        if (head !== null) {
            appendRow(heads, head.position);
        }
    }
    return move(heads);
}

export function externalExecutor(selected: Selection, index: uint32): boolean {
    return selected.facts.needsExecutorExternal(new Id<ExternalKey>(index));
}

export function sharedExternal(assembly: Assembly): boolean {
    let pairs = new PairIndex();
    pairs.insert(0, 0, 0);
    pairs.insert(1, 0, 0);
    const evidence = new ExternalForms(assembly.program, pairs);
    const first = evidence.representative(new Id<ExternalKey>(1));
    return first !== null && first.position === 0;
}

export function writtenDefinitions(assembly: Assembly, selected: Selection): List<uint32> {
    const program: borrow<Program> = assembly.program;
    const needs = new Needs(program, selected);
    const groups = new Groups(program, selected, needs, null);
    return representatives(program, selected, groups);
}

// Zero without an open result, 1 if it has the form of the closed result, 2 if the two differ.
export function writtenResult(assembly: Assembly, selected: Selection, number: uint32): uint32 {
    const program: borrow<Program> = assembly.program;
    const definitions = new Definitions(program, selected);
    const open = definitions.result(new Id<InstanceKey>(number));
    if (open === null) {
        return 0;
    }
    const closed = selected.body(number, new Host()).signature.result.type;
    return program.types.kind(open).same(program.types.kind(closed)) ? 1 : 2;
}

// Choose the actual library root, which can differ from the function under test.
export function textSelection(assembly: mut<Assembly>, root: string | null): Selection {
    return readSelection(assembly, root, false);
}

export function frameSelection(assembly: mut<Assembly>, root: string): Selection {
    return readSelection(assembly, root, true);
}

export function frameState(answer: FrameOccupancy | null): string {
    if (answer === null) {
        return "none";
    }
    if (is<FrameVacant>(answer)) {
        return "vacant";
    }
    return is<FrameOccupied>(answer) ? "occupied" : "guard";
}

function readSelection(assembly: mut<Assembly>, root: string | null, explicit: boolean): Selection {
    let choices = createList<Choice>();
    if (root !== null) {
        let found = false;
        for (let i: uint32 = 0; i < assembly.program.entries(); i += 1) {
            if (assembly.program.entry(i).name === root) {
                if (found) {
                    throw new Error("Ambiguous text fixture root");
                }
                appendRow<Choice>(choices, new ById(new Id<Entry>(i)));
                found = true;
            }
        }
        if (!found) {
            throw new Error("Missing text fixture root");
        }
    }
    const selection = explicit ? selectWithFrameStorage(assembly, choices) : select(assembly, choices);
    if (is<SelectionIssue>(selection)) {
        throw new Error(selection.reason);
    }
    return move(selection);
}

export function independentFormal(selection: Selection, name: string, position: uint32): boolean {
    return selection.independentInput(textBody(selection, name, null).number, position);
}

export function independentMember(assembly: Assembly, selection: Selection, owner: string, position: uint32): boolean {
    const program: borrow<Program> = assembly.program;
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        const layout = program.classLayout(type);
        const fields = program.fieldsOf(type);
        if (fields !== null && position < fields.count) {
            const id = program.at(fields, position);
            const name = layout === null ? program.field(id).name : layout.name;
            if (name === owner) {
                return selection.independentField(id);
            }
        }
    }
    throw new Error("Missing callable field");
}

export function selectedCircle(selection: Selection, body: uint32): uint32 | null {
    return selection.frameCircle(body);
}

// Follow a selected support edge without consulting source syntax or a target layout.
export function mutablePart(assembly: Assembly, selection: Selection, owner: string, position: uint32): string | null {
    const contents: borrow<TypeContents> = selection.facts.contents;
    const program: borrow<Program> = assembly.program;
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        const layout = program.classLayout(type);
        if (layout === null || layout.name !== owner) {
            continue;
        }
        for (let cursor = contents.first(type); cursor !== 0; cursor = contents.next(cursor)) {
            const edge = contents.edge(cursor);
            const path = edge.path;
            const access = edge.access;
            if (
                is<FieldPart>(path) &&
                path.position === position &&
                edge.support &&
                access !== null &&
                access.mutable()
            ) {
                const inner = program.classLayout(edge.type);
                return inner === null ? null : inner.name;
            }
        }
    }
    return null;
}

export function bindingSupply(selection: Selection, body: SelectedBody, position: uint32): UnionSupply | null {
    return selection.unions.binding(body.number, position);
}

export function capturedSupply(selection: Selection, position: uint32): UnionSupply | null {
    for (let i: uint32 = 0; i < selection.facts.bodies.count; i += 1) {
        if (selection.facts.index.body(i)) {
            const body = selection.body(i, new Host());
            const id = body.id;
            if (is<Id<ClosureKey>>(id)) {
                return selection.unions.capture(id, position);
            }
        }
    }
    throw new Error("Expected a selected closure");
}

export function fieldSupply(
    assembly: Assembly,
    selection: Selection,
    owner: string,
    position: uint32,
): UnionSupply | null {
    const program: borrow<Program> = assembly.program;
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        const layout = program.classLayout(type);
        if (layout !== null && layout.name === owner && position < layout.fields.count) {
            return selection.unions.field(program.at(layout.fields, position));
        }
    }
    throw new Error("Expected a selected field");
}

export function constantLoanEscapes(selection: Selection, id: ModuleConstantId): boolean {
    return selection.constantLoanEscapes(id);
}

export function textBody(selection: Selection, name: string, module: string | null): borrow<SelectedBody, selection> {
    return namedBody(selection, name, module, false);
}

export function textMethod(selection: Selection, name: string, module: string | null): borrow<SelectedBody, selection> {
    return namedBody(selection, name, module, true);
}

function namedBody(
    selection: Selection,
    name: string,
    module: string | null,
    method: boolean,
): borrow<SelectedBody, selection> {
    let found: uint32 | null = null;
    for (let i: uint32 = 0; i < selection.facts.bodies.count; i += 1) {
        if (!selection.facts.index.body(i)) {
            continue;
        }
        const selected = selection.body(i, new Host());
        // The broker reaches both retire and Broker.retire in one module.
        if ((selected.definition.owner !== null) !== method) {
            continue;
        }
        if (module !== null && selected.definition.site.source !== module) {
            continue;
        }
        const candidate = selected.definition.name;
        if (candidate !== null && candidate === name) {
            if (found !== null) {
                throw new Error("Ambiguous selected text fixture");
            }
            found = i;
        }
    }
    if (found === null) {
        throw new Error("Text fixture was not reached");
    }
    return selection.body(found, new Host());
}

export function textStatement(body: SelectedBody, id: StatementRef): borrow<Statement, body> {
    return body.statement(id);
}

export function textExpression(body: SelectedBody, id: ExpressionRef): borrow<Expression, body> {
    return body.expression(id);
}

export function textBinding(body: SelectedBody, position: uint32): borrow<Binding, body> {
    return body.binding(new BindingRef(body.owner, position));
}

export function eventAt(event: Event, index: uint32): borrow<Outcomes, event> {
    return event.at(index);
}

export function eventIndex(event: Event, active: Context): uint32 {
    return event.index(active);
}

export function nativeGroups(cleanup: Cleanup, event: Event): List<NativeGroup> {
    return cleanup.nativeGroups(event);
}

export function openEmission(body: SelectedBody, cleanup: Cleanup): Emission {
    return body.emission(cleanup);
}

function emissionSignal(name: string): Signal {
    if (name === "completed") {
        return signalCompleted;
    }
    if (name === "failed") {
        return signalFailed;
    }
    if (name === "left") {
        return signalLeft;
    }
    if (name === "yes") {
        return signalYes;
    }
    if (name === "no") {
        return signalNo;
    }
    if (name === "exhausted") {
        return signalExhausted;
    }
    if (name === "closed") {
        return signalClosed;
    }
    if (name === "replacement") {
        return signalReplacement;
    }
    throw new Error("Unknown test signal");
}

export function emissionOutcome(row: Outcomes, name: string): borrow<Outcome | null, row> {
    return emissionSignal(name).outcome(row);
}

export function emissionReplacing(name: string): boolean {
    return emissionSignal(name).replacing();
}

function emissionDisposition(how: string): Disposition {
    return how === "written" ? writtenSignal : how === "native" ? nativeSignal : impossibleSignal;
}

export function emissionHandle(record: mut<Emission>, event: Event, index: uint32, name: string, how: string): void {
    record.handle(event, index, emissionSignal(name), emissionDisposition(how));
}

export function emissionGroup(
    record: mut<Emission>,
    event: Event,
    group: NativeGroup,
    name: string,
    how: string,
): void {
    record.handle(event, group, emissionSignal(name), emissionDisposition(how));
}

export function emissionLabels(
    record: mut<Emission>,
    body: SelectedBody,
    cleanup: Cleanup,
    id: StatementRef,
    index: uint32,
): void {
    record.labels(body, cleanup, id, index);
}

export function checkEmission(record: Emission): void {
    record.check();
}

export function textCleanup(body: SelectedBody): Cleanup {
    return body.cleanup(createList<BindingRef>(), null);
}

export function textLoanCleanup(body: SelectedBody, size: uint32, type: uint32 | null): Cleanup {
    let through = zeros(size);
    if (type !== null) {
        through.replace(type, 1);
    }
    return body.cleanup(createList<BindingRef>(), through);
}

export function textRetainedCleanup(body: SelectedBody, retained: List<BindingRef>): Cleanup {
    return body.cleanup(retained, null);
}

export function textFullCleanup(body: SelectedBody): Cleanup {
    return body.cleanup(allBindings(body), null);
}

export function textInstance(selection: Selection, instance: InstanceId): borrow<SelectedBody, selection> {
    return selection.body(selection.facts.bodies.instance(instance), new Host());
}

export function callableLinks(selection: Selection): List<CallableLink | null> {
    const dispatch: borrow<Dispatch> = selection.facts.dispatch;
    let links = createList<CallableLink | null>();
    for (let i: uint32 = 0; i < dispatch.count(); i += 1) {
        appendRow<CallableLink | null>(links, dispatch.callable(i));
    }
    return move(links);
}

export function pastCallable(selection: Selection): CallableLink | null {
    const dispatch: borrow<Dispatch> = selection.facts.dispatch;
    return dispatch.callable(dispatch.count());
}

export function supplierName(assembly: Assembly, selection: Selection, link: CallableLink): string | null {
    const supplier = link.supplier;
    if (is<Id<ExternalKey>>(supplier)) {
        return assembly.program.external(supplier).name;
    }
    const body = selection.body(supplier, new Host());
    return is<Id<ClosureKey>>(body.id) ? "closure" : body.definition.name;
}

export function callablePairs(selection: Selection): List<uint32> {
    const dispatch: borrow<Dispatch> = selection.facts.dispatch;
    let pairs = createList<uint32>();
    for (let i: uint32 = 0; i < dispatch.callableCount(); i += 1) {
        appendRow(pairs, dispatch.supplierType(i).position);
        appendRow(pairs, dispatch.seenType(i).position);
    }
    return move(pairs);
}

export function deliveryLinks(selection: Selection): List<uint32> {
    const dispatch: borrow<Dispatch> = selection.facts.dispatch;
    let links = createList<uint32>();
    for (let i: uint32 = 0; i < dispatch.deliveryCount(); i += 1) {
        appendRow(links, dispatch.deliveryId(i).position);
        appendRow(links, dispatch.deliveryType(i).position);
    }
    return move(links);
}

export function interfacePairs(selection: Selection): List<uint32> {
    const dispatch: borrow<Dispatch> = selection.facts.dispatch;
    let pairs = createList<uint32>();
    for (let i: uint32 = 0; i < dispatch.interfaceCount(); i += 1) {
        appendRow(pairs, dispatch.interfaceSupplier(i).position);
        appendRow(pairs, dispatch.interfaceSeen(i).position);
    }
    return move(pairs);
}

export function captureMutability(selection: Selection): List<boolean> {
    let values = createList<boolean>();
    for (let i: uint32 = 0; i < selection.facts.bodies.count; i += 1) {
        if (selection.facts.index.body(i)) {
            const body = selection.body(i, new Host());
            const captures: borrow<List<BindingRef>> = body.signature.captures;
            for (let j: uint32 = 0; j < rowCount(captures); j += 1) {
                const binding = body.binding(rowAt(captures, j));
                if (binding.mode.owned()) {
                    appendRow(values, binding.mutable);
                }
            }
        }
    }
    return move(values);
}

export function returnedSites(selection: Selection, number: uint32): List<uint32> {
    const body = selection.body(number, new Host());
    let uses = new ValueUses();
    uses.collect(body);
    let sites = createList<uint32>();
    for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
        if (uses.returned.lookup(body.number, i) !== null) {
            const site = body.expression(body.expressionRef(i)).site;
            appendRow(sites, site.start);
            appendRow(sites, site.end);
        }
    }
    return move(sites);
}
