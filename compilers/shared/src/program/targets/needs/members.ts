import { Id } from "../../../base/identity/id.js";
import { IdList } from "../../../base/identity/list.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import { type Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import { OverloadKey, RequirementKey } from "../../../core/storage/key.js";
import { WrappingOperator } from "../../../names/declarations/core.js";
import type { DeclarationId } from "../../../names/declarations/declaration.js";
import { Error, type borrow, is, move, type mut, type owned, type uint32 } from "../../../platform/core.js";
import { type List, appendRow, createList, editRow, rowAt, rowCount } from "../../../platform/list.js";
import { appendText, createText, finishText } from "../../../platform/unicode.js";
import { sameOpenForm, ScalarSet } from "../../../types/builtins/open-numbers.js";
import { labelOf } from "../../../types/domains/domains.js";
import {
    Relation,
    relationEqual,
    relationNotEqual,
    relationLess,
    relationLessEqual,
    relationGreater,
    relationGreaterEqual,
} from "../../../types/domains/operators.js";
import { ClassType, InterfaceType, type TypeId, type TypeRow, UnionType } from "../../../types/rows/type-rows.js";
import type { Program } from "../../rows/program.js";
import type { Requirements } from "./carry.js";
import { Call, Choice, Constant, type Fact, type Need, type NeedId, Operate } from "./need.js";
import { interfaceOf, memberPosition, type Provider, type Range } from "./range.js";
import type { Needs } from "./sites.js";

export interface MemberForms {
    asks(need: Need, range: Range): boolean;
    bounded(need: Need, range: Range): boolean;
}

export class Member {
    readonly need: NeedId;
    readonly contract: DeclarationId | null;
    readonly declaration: DeclarationId | null;
    readonly word: string;

    constructor(need: NeedId, contract: DeclarationId | null, declaration: DeclarationId | null, word: owned<string>) {
        this.need = need;
        this.contract = contract;
        this.declaration = declaration;
        this.word = move(word);
    }
}

function equality(op: Relation): boolean {
    return op.same(relationEqual) || op.same(relationNotEqual);
}

// Distinguish conversion direction, a fixed second type, a repeated binder and
// an independent binder. No identifiers or target type names enter this test.
function sameOperation(program: Program, left: Need, right: Need): boolean {
    const a: borrow<Fact> = left.fact;
    const b: borrow<Fact> = right.fact;
    if (!is<Operate>(a) || !is<Operate>(b) || a.destinationFirst !== b.destinationFirst) {
        return false;
    }
    const x = a.second;
    const y = b.second;
    if (x === null || y === null) {
        return x === null && y === null && sameOpenForm(a.operation, b.operation);
    }
    if (a.destinationFirst) {
        return x.same(y);
    }
    const fixed = !program.types.open(x);
    if (fixed !== !program.types.open(y) || (fixed && !x.same(y)) || x.same(left.subject) !== y.same(right.subject)) {
        return false;
    }
    const first = a.operation;
    const second = b.operation;
    if (is<Id<TypeRow>>(first)) {
        return is<Id<TypeRow>>(second);
    }
    if (is<Relation>(first) && equality(first)) {
        return is<Relation>(second) && equality(second);
    }
    return sameOpenForm(first, second);
}

class Questions {
    private keys: PairIndex;
    private overloads: PairIndex;
    private operators: IdList<Need>;

    constructor() {
        this.keys = new PairIndex();
        this.overloads = new PairIndex();
        this.operators = new IdList<Need>();
    }

    include(this: mut<Questions>, program: Program, needs: Needs, id: NeedId, next: uint32): uint32 {
        const need = needs.at(id);
        const fact: borrow<Fact> = need.fact;
        if (is<Call>(fact)) {
            const key = fact.open;
            if (is<RequirementKey>(key)) {
                return this.keys.insert(0, key.member.position, next) ?? next;
            }
            if (is<OverloadKey>(key)) {
                return this.overloads.insert(key.site.position, key.signature.position, next) ?? next;
            }
        } else if (is<Choice>(fact)) {
            if (fact.disposal) {
                return this.keys.insert(1, 0, next) ?? next;
            }
            const form: uint32 = is<UnionType>(program.types.at(need.subject).shape) ? 4 : 2;
            return this.keys.insert(form, fact.test, next) ?? next;
        } else if (is<Constant>(fact) && fact.identity) {
            return this.keys.insert(3, 0, next) ?? next;
        } else if (is<Operate>(fact)) {
            // Only the finite set of distinct operator forms is searched.
            let i: uint32 = 0;
            while (i < this.operators.count() && !sameOperation(program, need, needs.at(this.operators.at(i)))) {
                i += 1;
            }
            if (i === this.operators.count()) {
                this.operators.append(id);
            }
            return this.keys.insert(4, i, next) ?? next;
        }
        throw new Error("A target requested a member for a need without a question");
    }
}

function word(prefix: string, name: string): string {
    let text = createText();
    appendText(text, prefix);
    appendText(text, name);
    return finishText(text);
}

function scalar(program: Program, type: TypeId, fallback: string): string {
    const kind = program.types.kind(type);
    return ScalarSet.member(kind) === null ? word("", fallback) : word("", labelOf(kind));
}

function comparison(form: Relation): string {
    if (equality(form)) {
        return "Same";
    }
    if (form.same(relationLess)) {
        return "Less";
    }
    if (form.same(relationLessEqual)) {
        return "LessOrSame";
    }
    if (form.same(relationGreater)) {
        return "Greater";
    }
    if (form.same(relationGreaterEqual)) {
        return "GreaterOrSame";
    }
    throw new Error("Missing comparison word");
}

function operation(program: Program, fact: Operate): string {
    const form = fact.operation;
    const fixed = fact.second;
    if (fact.destinationFirst && fixed !== null) {
        return word("From", scalar(program, fixed, "Number"));
    }
    if (is<Relation>(form)) {
        return comparison(form);
    }
    if (is<Id<TypeRow>>(form)) {
        return word("To", scalar(program, form, "Number"));
    }
    if (is<WrappingOperator>(form)) {
        return word("Wrapping", form.operator.label);
    }
    return word("", form.label);
}

function testWord(program: Program, needs: Needs, fact: Choice): string {
    if (fact.disposal) {
        return "Discard";
    }
    const test = needs.test(fact.test);
    const type = test.predicate ?? (test.alternatives.count() === 0 ? null : test.alternatives.at(0));
    if (type === null) {
        return "IsChosen";
    }
    const shape = program.types.at(type).shape;
    if (is<ClassType>(shape)) {
        return word("Is", program.name(shape.declaration));
    }
    if (is<InterfaceType>(shape)) {
        return word("Is", program.name(shape.declaration));
    }
    return word("Is", scalar(program, type, "Chosen"));
}

class Entry {
    readonly member: Member;
    readonly providers: List<Provider>;
    answers: List<uint32>;
    bound: boolean;
    asked: boolean;
    constructor(member: owned<Member>, providers: owned<List<Provider>>) {
        this.member = move(member);
        this.providers = move(providers);
        this.answers = createList<uint32>();
        this.bound = false;
        this.asked = false;
    }
}

function entry(program: Program, requirements: Requirements, id: NeedId): Entry {
    const needs = requirements.declared();
    const fact: borrow<Fact> = needs.at(id).fact;
    let name = "TypeNumber";
    if (is<Call>(fact)) {
        const key = fact.open;
        if (is<RequirementKey>(key)) {
            const role = interfaceOf(program, key.contract);
            if (role === null) {
                throw new Error("Missing interface for a bound member");
            }
            const providers = requirements.providers(role.declaration, memberPosition(program, key));
            const member = new Member(id, role.declaration, key.member, word("", program.name(key.member)));
            return new Entry(move(member), move(providers));
        }
        if (is<OverloadKey>(key)) {
            name = word("", program.name(key.member));
        }
    } else if (is<Choice>(fact)) {
        name = testWord(program, needs, fact);
    } else if (is<Operate>(fact)) {
        name = operation(program, fact);
    }
    return new Entry(new Member(id, null, null, move(name)), createList<Provider>());
}

function numberOf(index: Uint32Vector, id: NeedId): uint32 | null {
    // Derived field ends and copies have no member.
    const value: uint32 = id.position < index.count() ? index.at(id.position) : 0;
    return value === 0 ? null : value - 1;
}

function collectAnswers(
    program: Program,
    requirements: Requirements,
    index: Uint32Vector,
    entries: mut<List<Entry>>,
): void {
    let terms = new PairIndex();
    let direct = new PairIndex();
    let mapped = new PairIndex();
    const supplied = requirements.supplied();
    for (let i: uint32 = 0; i < rowCount(supplied); i += 1) {
        const row = rowAt(supplied, i);
        const number = numberOf(index, row.need);
        if (number === null || row.excluded !== null || program.types.open(row.term)) {
            continue;
        }
        const next = terms.count();
        const term = terms.insert(number, row.term.position, next) ?? next;
        const contract = row.contract;
        const previous =
            contract === null
                ? direct.insert(term, 0, i)
                : is<Id<TypeRow>>(contract)
                  ? direct.insert(term, contract.position + 1, i)
                  : mapped.insert(term, contract.position, i);
        if (previous === null) {
            let item = editRow(entries, number);
            appendRow(item.answers, i);
        }
    }
}

export class Members {
    private readonly entries: List<Entry>;
    private readonly index: Uint32Vector;

    constructor(program: Program, requirements: Requirements, forms: MemberForms) {
        const needs = requirements.declared();
        let questions = new Questions();
        let entries = createList<Entry>();
        let index = zeros(needs.count());
        for (let i: uint32 = 0; i < needs.count(); i += 1) {
            const id = new Id<Need>(i);
            const need = needs.at(id);
            const range = requirements.range(id);
            if (!forms.asks(need, range)) {
                continue;
            }
            const next = rowCount(entries);
            const number = questions.include(program, needs, id, next);
            if (number === next) {
                appendRow(entries, entry(program, requirements, id));
            }
            index.replace(i, number + 1);
            let item = editRow(entries, number);
            if (forms.bounded(need, range)) {
                item.bound = true;
            } else {
                item.asked = true;
            }
        }
        collectAnswers(program, requirements, index, entries);
        this.entries = move(entries);
        this.index = move(index);
    }

    count(): uint32 {
        return rowCount(this.entries);
    }
    number(need: NeedId): uint32 | null {
        return numberOf(this.index, need);
    }
    at(number: uint32): borrow<Member, this> {
        return rowAt(this.entries, number).member;
    }
    asked(number: uint32): boolean {
        return rowAt(this.entries, number).asked;
    }
    bound(number: uint32): boolean {
        return rowAt(this.entries, number).bound;
    }
    answers(number: uint32): borrow<List<uint32>, this> {
        return rowAt(this.entries, number).answers;
    }
    providers(number: uint32): borrow<List<Provider>, this> {
        return rowAt(this.entries, number).providers;
    }
}
