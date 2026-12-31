import { Id } from "../../src/base/identity/id.js";
import { IdList } from "../../src/base/identity/list.js";
import { is, move, type uint32 } from "../../src/platform/core.js";
import { rowAt, rowCount } from "../../src/platform/list.js";
import type { Declaration } from "../../src/names/declarations/declaration.js";
import { CoreDeclaration } from "../../src/names/declarations/core.js";
import { domainUInt8, domainUInt32, sendable, shareable, plainStorage } from "../../src/names/declarations/standard.js";
import type { Node } from "../../src/syntax/nodes/node.js";
import { ModuleKey } from "../../src/source/project.js";
import { Span } from "../../src/source/span.js";
import { ProjectLimits, AnalysisLimits, EvaluationLimits, SourceLimits } from "../../src/source/limits.js";
import { Counter } from "../../src/diagnostics/counter.js";
import { budgetWork } from "../../src/diagnostics/dimensions.js";
import { Reports } from "../../src/diagnostics/reports.js";
import { Assumption, Scope, subjectOf, ConstructorInput, ValueInput } from "../../src/types/formation/bounds.js";
import { Types } from "../../src/types/formation/formation.js";
import { scalarChoices } from "../../src/types/formation/scalar-choices.js";
import {
    kindAbsence,
    kindInt32,
    kindInterface,
    kindNominal,
    kindNever,
    kindString,
    kindUInt8,
} from "../../src/types/domains/domains.js";
import { oneCharacter, Scalar } from "../../src/types/domains/value.js";
import { modeExact, convertingTo, NumericConversion } from "../../src/types/domains/operators.js";
import { Request } from "../../src/types/rows/environments.js";
import {
    Equal,
    Capability,
    Together,
    Claim,
    Either,
    noArguments,
    StaticCalculation,
    TypeRange,
    type TypeId,
    type TypeRow,
} from "../../src/types/rows/type-rows.js";
import { Apart, Blocked, match, Pattern, consistent, Mapping } from "../../src/types/relations/matching.js";
import { Substitutions } from "../../src/types/relations/substitution.js";
import { assumes, implicitCopy, offersCopy } from "../../src/types/relations/relations.js";

import type { Region } from "../../src/flow/regions.js";
import { Union } from "../../src/typing/context/narrowing.js";

const owner = new Id<Declaration>(0);
const other = new Id<Declaration>(1);
const node = new Id<Node>(2);
const site = new Span(new ModuleKey("app", "entry", 0), 4, 5);

function reports(): Reports {
    const most: uint32 = 100000;
    const limits = new ProjectLimits(
        new SourceLimits(1, 0xffff_ffff, most, 100),
        new AnalysisLimits(512, most, 100),
        new EvaluationLimits(0, 0, 0),
    );
    return new Reports(limits, new Counter(budgetWork, most));
}

function one(item: TypeId): IdList<TypeRow> {
    let items = new IdList<TypeRow>();
    items.append(item);
    return move(items);
}

function pair(left: TypeId, right: TypeId): IdList<TypeRow> {
    let items = one(left);
    items.append(right);
    return move(items);
}

export function unsealed(global: boolean): void {
    let types = new Types();
    if (!global) {
        types.bounds.seal(null);
    }
    const parent = types.bounds.enter(new Scope(owner, null));
    types.bounds.enter(new Scope(other, parent));
}

export function loopAlternatives(): boolean {
    let types = new Types();
    let log = reports();
    const x = types.parameter(owner, 0);
    const integer = types.primitive(kindInt32);
    const text = types.primitive(kindString);
    const a = types.predicate(new Equal(integer));
    const b = types.predicate(new Equal(text));
    const absence = types.primitive(kindAbsence);
    const c = types.predicate(new Equal(absence));
    let broad = pair(a, b);
    broad.append(c);
    const all = types.list(broad);
    const common = types.predicate(new Either(all));
    types.bounds.seal(null);
    const root = types.bounds.enter(new Scope(owner, null));
    types.bounds.assume(subjectOf(root, x), new Assumption(common, node));
    types.bounds.seal(root);
    const entry = types.bounds.enter(new Scope(owner, root));
    types.bounds.assume(subjectOf(entry, x), new Assumption(a, node));
    types.bounds.seal(entry);
    let head = types.bounds.identify(subjectOf(entry, x));
    const place = new Id<Region>(0);
    for (let i: uint32 = 0; i < 3; i += 1) {
        const round = types.bounds.enter(new Scope(owner, root));
        types.bounds.assume(subjectOf(round, x), new Assumption(b, node));
        types.bounds.seal(round);
        const incoming = types.bounds.identify(subjectOf(round, x));
        let merge = new Union(types, log, site);
        const result = merge.merge(place, head, incoming);
        if (result === null || (i > 0 && !head.same(result))) {
            return false;
        }
        head = result;
        const facts = types.bounds.conditions(types.bounds.subject(head));
        if (rowCount(facts) !== 2 || !rowAt(facts, 0).predicate.same(common)) {
            return false;
        }
        const choice = types.at(rowAt(facts, 1).predicate).shape;
        if (!is<Either>(choice) || choice.terms.count !== 2) {
            return false;
        }
    }
    return !log.stopped();
}

export function scopes(): boolean {
    let types = new Types();
    const x = types.parameter(owner, 0);
    const integer = types.primitive(kindInt32);
    const text = types.primitive(kindString);
    const a = types.predicate(new Equal(integer));
    const b = types.predicate(new Equal(text));
    const arms = types.list(pair(a, b));
    const either = types.predicate(new Either(arms));
    types.bounds.seal(null);
    const parent = types.bounds.enter(new Scope(owner, null));
    const root = subjectOf(parent, x);
    types.bounds.assume(root, new Assumption(either, node));
    types.bounds.seal(parent);
    const child = types.bounds.enter(new Scope(other, parent));
    const local = subjectOf(child, x);
    const sibling = subjectOf(types.bounds.enter(new Scope(other, parent)), x);
    const first = types.bounds.identify(local);
    types.bounds.assume(local, new Assumption(a, node));
    types.bounds.assume(local, new Assumption(a, new Id<Node>(3)));
    types.bounds.seal(child);
    const id = types.bounds.identify(local);
    const set = scalarChoices(types, local);
    const inherited = scalarChoices(types, sibling);
    return (
        first.same(id) &&
        rowCount(types.bounds.conditions(local)) === 2 &&
        rowCount(types.bounds.conditions(sibling)) === 1 &&
        rowCount(types.bounds.conditions(x)) === 0 &&
        set !== null &&
        set.numeric() &&
        inherited !== null &&
        inherited.several() &&
        offersCopy(types, sibling, implicitCopy) &&
        !offersCopy(types, x, implicitCopy)
    );
}

export function joinedEvidence(): boolean {
    let types = new Types();
    const x = types.parameter(owner, 0);
    const send = types.predicate(
        new Capability(new CoreDeclaration(new Id<CoreDeclaration>(0), "Send", sendable, "lang:capabilities")),
    );
    const sync = types.predicate(
        new Capability(new CoreDeclaration(new Id<CoreDeclaration>(1), "Sync", shareable, "lang:capabilities")),
    );
    types.bounds.seal(null);
    const root = types.bounds.identify(x);
    const a = types.bounds.enter(new Scope(other, null));
    const left = subjectOf(a, x);
    types.bounds.assume(left, new Assumption(send, node));
    types.bounds.assume(left, new Assumption(sync, node));
    types.bounds.seal(a);
    const b = types.bounds.enter(new Scope(other, null));
    const right = subjectOf(b, x);
    types.bounds.assume(right, new Assumption(send, new Id<Node>(6)));
    types.bounds.seal(b);
    const l = types.bounds.identify(left);
    const r = types.bounds.identify(right);
    const either = types.bounds.join(l, r, x, false, null);
    const both = types.bounds.join(r, l, x, true, null);
    const lost = types.bounds.join(either, root, x, false, null);
    const common = types.bounds.subject(either);
    const all = types.bounds.subject(both);
    return (
        assumes(types, common, sendable) &&
        !assumes(types, common, shareable) &&
        assumes(types, all, sendable) &&
        assumes(types, all, shareable) &&
        !assumes(types, types.bounds.subject(lost), sendable) &&
        !assumes(types, x, sendable)
    );
}

export function triedRequests(): boolean {
    let types = new Types();
    const a = types.constant("first");
    const b = types.constant("second");
    const env = types.environment(owner, one(a), null);
    types.calculations.request(new Request(a, env, node, site, false));
    const mark = types.calculations.mark();
    types.calculations.request(new Request(b, env, node, site, false));
    const trial = types.calculations.input(node);
    types.calculations.rewind(mark);
    const retained = types.calculations.input(node);
    const taken = types.calculations.next();
    return (
        trial !== null &&
        trial.same(b) &&
        retained !== null &&
        retained.same(a) &&
        taken !== null &&
        taken.term.same(a) &&
        types.calculations.input(node) === null &&
        !types.calculations.waiting()
    );
}

export function scopedRights(): boolean {
    let types = new Types();
    const x = types.parameter(owner, 0);
    const send = types.predicate(
        new Capability(new CoreDeclaration(new Id<CoreDeclaration>(0), "Send", sendable, "lang:capabilities")),
    );
    const sync = types.predicate(
        new Capability(new CoreDeclaration(new Id<CoreDeclaration>(1), "Sync", shareable, "lang:capabilities")),
    );
    const plain = types.predicate(
        new Capability(new CoreDeclaration(new Id<CoreDeclaration>(2), "Plain", plainStorage, "lang:capabilities")),
    );
    const bothTerms = types.list(pair(send, sync));
    const both = types.predicate(new Together(bothTerms));
    const otherArmTerms = types.list(pair(plain, send));
    const otherArm = types.predicate(new Together(otherArmTerms));
    const choiceTerms = types.list(pair(both, otherArm));
    const choice = types.predicate(new Either(choiceTerms));
    types.bounds.seal(null);
    const local = subjectOf(types.bounds.enter(new Scope(other, null)), x);
    types.bounds.assume(local, new Assumption(choice, node));
    return (
        assumes(types, local, sendable) &&
        !assumes(types, x, sendable) &&
        !assumes(types, local, shareable) &&
        !assumes(types, local, plainStorage)
    );
}

export function equality(): boolean {
    let types = new Types();
    const x = types.parameter(owner, 0);
    const term = types.predicate(new Equal(x));
    const contract = types.nominal(other, new IdList<TypeRow>(), kindInterface);
    const equality = types.predicate(new Equal(contract));
    const claim = types.predicate(new Claim(contract));
    const env = types.environment(owner, one(contract), null);
    let work = new Substitutions(null);
    let errors = reports();
    const result = work.project(types, env, term, errors, site);
    return result !== null && result.same(equality) && !result.same(claim);
}

export function partial(): boolean {
    let types = new Types();
    const fn = types.parameter(owner, 0);
    const x = types.parameter(other, 1);
    const first = types.primitive(kindInt32);
    const last = types.primitive(kindString);
    const entries = types.list(one(x));
    types.bounds.declareDomain(owner, 0, new ConstructorInput(entries, new ValueInput(), null));
    const hole = types.boundEntry(0, 0);
    const template = types.nominal(other, pair(first, hole), kindNominal);
    const constructor = types.constructorType(other, entries, template);
    const free = types.parameter(owner, 1);
    const openTemplate = types.nominal(other, pair(free, hole), kindNominal);
    const open = types.constructorType(other, entries, openTemplate);
    if (types.open(constructor) || !types.open(open) || open.same(constructor)) {
        return false;
    }
    const app = types.application(fn, one(last));
    const env = types.environment(owner, one(constructor), null);
    let work = new Substitutions(null);
    let errors = reports();
    const result = work.project(types, env, app, errors, site);
    const expected = types.nominal(other, pair(first, last), kindNominal);
    return result !== null && result.same(expected);
}

export function nested(): boolean {
    let types = new Types();
    const a = types.parameter(owner, 0);
    const b = types.parameter(other, 1);
    const integer = types.primitive(kindInt32);
    const text = types.primitive(kindString);
    const hole = types.boundEntry(0, 0);
    const across = types.boundEntry(1, 0);
    const pairType = types.nominal(other, pair(across, hole), kindNominal);
    const innerEntries = types.list(one(b));
    const inner = types.constructorType(other, innerEntries, pairType);
    const store = new Id<Declaration>(2);
    const template = types.nominal(store, pair(hole, inner), kindNominal);
    const outerEntries = types.list(one(a));
    const outer = types.constructorType(owner, outerEntries, template);
    const routine = new Id<Declaration>(3);
    const f = types.parameter(routine, 0);
    const own = types.parameter(routine, 1);
    types.bounds.declareDomain(routine, 0, new ConstructorInput(outerEntries, new ValueInput(), null));
    const call = types.application(f, one(own));
    const left = types.environment(routine, pair(outer, integer), null);
    const right = types.environment(routine, pair(outer, text), null);
    let work = new Substitutions(null);
    let errors = reports();
    const x = work.project(types, left, call, errors, site);
    const y = work.project(types, right, call, errors, site);
    if (x === null || y === null || x.same(y) || types.open(x) || types.open(y)) {
        return false;
    }
    const first = types.constructorInfo(types.argument(x, 1));
    const last = types.constructorInfo(types.argument(y, 1));
    return (
        !types.open(inner) &&
        !types.open(outer) &&
        types.argument(first.template, 0).same(integer) &&
        types.argument(last.template, 0).same(text) &&
        types.argument(first.template, 1).same(hole) &&
        types.argument(last.template, 1).same(hole)
    );
}

// The same declaration supplies the lexical variable and the domain of the hole.
export function sameOwner(fixedFirst: boolean): boolean {
    let types = new Types();
    const a = types.parameter(owner, 0);
    const b = types.parameter(owner, 1);
    const hole = types.boundEntry(0, 0);
    const entries = types.list(one(a));
    const template = types.nominal(owner, pair(hole, fixedFirst ? a : b), kindNominal);
    const head = types.constructorType(owner, entries, template);
    const integer = types.primitive(kindInt32);
    const text = types.primitive(kindString);
    const left = types.environment(owner, pair(integer, text), null);
    const right = types.environment(owner, pair(text, integer), null);
    let work = new Substitutions(null);
    let errors = reports();
    const x = work.project(types, left, head, errors, site);
    const y = work.project(types, right, head, errors, site);
    if (!types.open(head) || x === null || y === null || types.open(x) || types.open(y) || x.same(y)) {
        return false;
    }
    const first = types.application(x, one(text));
    const second = types.application(y, one(integer));
    const expectedFirst = types.nominal(owner, pair(text, fixedFirst ? integer : text), kindNominal);
    const expectedSecond = types.nominal(owner, pair(integer, fixedFirst ? text : integer), kindNominal);
    const u = work.project(types, left, first, errors, site);
    const v = work.project(types, right, second, errors, site);
    const direct = work.apply(types, x, one(text), errors, site);
    return (
        u !== null && v !== null && direct !== null && direct.same(u) && u.same(expectedFirst) && v.same(expectedSecond)
    );
}

export function shifted(): boolean {
    let types = new Types();
    const outer = types.parameter(owner, 0);
    const entry = types.parameter(other, 1);
    const hole = types.boundEntry(0, 0);
    const enclosing = types.boundEntry(1, 0);
    const beyond = types.boundEntry(2, 0);
    const shape = types.nominal(other, pair(outer, hole), kindNominal);
    const entries = types.list(one(entry));
    const inner = types.constructorType(other, entries, shape);
    const image = types.nominal(other, pair(hole, enclosing), kindNominal);
    const env = types.environment(owner, one(image), null);
    let work = new Substitutions(null);
    let errors = reports();
    const lifted = work.project(types, env, inner, errors, site);
    if (lifted === null) {
        return false;
    }
    const nested = types.nominal(other, pair(enclosing, beyond), kindNominal);
    const expected = types.nominal(other, pair(nested, hole), kindNominal);
    if (!types.constructorInfo(lifted).template.same(expected)) {
        return false;
    }
    const text = types.primitive(kindString);
    const application = types.application(lifted, one(text));
    const result = work.project(types, env, application, errors, site);
    const opened = types.nominal(other, pair(image, text), kindNominal);
    return result !== null && result.same(opened);
}

// The same free term is visited at two depths in one projection. Then open
// the resulting pair with an argument that still refers to an enclosing entry.
export function twoDepths(): boolean {
    let types = new Types();
    const variable = types.parameter(owner, 0);
    const domain = types.parameter(other, 0);
    const hole = types.boundEntry(0, 0);
    const enclosing = types.boundEntry(1, 0);
    const entries = types.list(one(domain));
    const innerShape = types.nominal(other, pair(variable, hole), kindNominal);
    const inner = types.constructorType(other, entries, innerShape);
    const body = types.nominal(owner, pair(variable, inner), kindNominal);
    const env = types.environment(owner, one(hole), null);
    let work = new Substitutions(null);
    let errors = reports();
    const result = work.project(types, env, body, errors, site);
    if (result === null || !types.argument(result, 0).same(hole)) {
        return false;
    }
    const child = types.constructorInfo(types.argument(result, 1));
    const expected = types.nominal(other, pair(enclosing, hole), kindNominal);
    if (!child.template.same(expected)) {
        return false;
    }
    const outer = types.constructorType(owner, entries, result);
    const open = types.nominal(owner, one(hole), kindNominal);
    const applied = types.application(outer, one(open));
    const opened = work.project(types, env, applied, errors, site);
    if (opened === null || !types.argument(opened, 0).same(open)) {
        return false;
    }
    const remaining = types.constructorInfo(types.argument(opened, 1));
    const raised = types.nominal(owner, one(enclosing), kindNominal);
    const nestedExpected = types.nominal(other, pair(raised, hole), kindNominal);
    return remaining.template.same(nestedExpected);
}

export function closedTemplate(): boolean {
    let types = new Types();
    const formal = types.parameter(owner, 0);
    const entry = types.boundEntry(0, 0);
    const integer = types.primitive(kindInt32);
    const text = types.primitive(kindString);
    const body = types.nominal(owner, pair(entry, integer), kindNominal);
    const entries = types.list(one(formal));
    const head = types.constructorType(owner, entries, body);
    let work = new Substitutions(null);
    let errors = reports();
    const opened = work.apply(types, head, one(text), errors, site);
    const expected = types.nominal(owner, pair(text, integer), kindNominal);
    return !types.open(body) && !types.open(head) && opened !== null && opened.same(expected);
}

export function characters(): boolean {
    const scalar = oneCharacter("🌊");
    return (
        scalar !== null &&
        scalar.bits.word3 === 0x1f30a &&
        oneCharacter("") === null &&
        oneCharacter("e\u0301") === null &&
        oneCharacter("🌊a") === null
    );
}

export function terms(): boolean {
    let types = new Types();
    const letter = types.constant(Scalar.character(97));
    const text = types.constant("a");
    const first = types.constant("a\u0000b");
    const second = types.constant("a\u0000b");
    const input = types.constant(Scalar.typeKey(256));
    const operands = types.list(one(input));
    const domain = types.primitive(kindUInt8);
    const fit = new NumericConversion(domainUInt32, domainUInt8, modeExact);
    const cast = convertingTo(domainUInt32, domainUInt8);
    const exact = types.computation(new StaticCalculation(fit, operands, domain));
    const explicit = types.computation(new StaticCalculation(cast, operands, domain));
    const again = types.computation(new StaticCalculation(cast, operands, domain));
    const env = types.environment(owner, one(text), null);
    types.calculations.request(new Request(explicit, env, node, site, false));
    const mark = types.calculations.mark();
    types.calculations.request(new Request(exact, env, new Id<Node>(5), site, false));
    types.calculations.rewind(mark);
    types.calculations.request(new Request(again, env, new Id<Node>(7), site, false));
    const a = types.calculations.next();
    const b = types.calculations.next();
    const zero = types.constant(Scalar.number(domainUInt8, Scalar.typeKey(0).bits));
    types.calculations.supply(explicit, zero);
    const value = types.calculations.answer(again);
    return (
        !letter.same(text) &&
        first.same(second) &&
        !first.same(text) &&
        !exact.same(explicit) &&
        again.same(explicit) &&
        a !== null &&
        b !== null &&
        a.node.same(node) &&
        b.node.position === 7 &&
        !types.calculations.waiting() &&
        value !== null &&
        value.same(zero) &&
        types.calculations.answer(exact) === null
    );
}

export function matches(): boolean {
    let types = new Types();
    let errors = reports();
    const x = types.parameter(owner, 0);
    const y = types.parameter(owner, 1);
    const integer = types.primitive(kindInt32);
    const text = types.primitive(kindString);
    const captures = types.list(one(x));
    const pattern = types.nominal(other, pair(x, x), kindNominal);
    const same = types.nominal(other, pair(integer, integer), kindNominal);
    const distinct = types.nominal(other, pair(integer, text), kindNominal);
    const open = types.nominal(other, pair(y, integer), kindNominal);
    const found = match(types, new Pattern(same, pattern, captures), site, errors);
    const apart = match(types, new Pattern(distinct, pattern, captures), site, errors);
    const blocked = match(types, new Pattern(open, pattern, captures), site, errors);
    const recursive = match(types, new Pattern(y, open, noArguments), site, errors);
    const contradictory = match(types, new Pattern(pattern, distinct, noArguments), site, errors);
    return (
        is<TypeRange>(found) &&
        types.argument(found, 0).same(integer) &&
        is<Apart>(apart) &&
        is<Blocked>(blocked) &&
        is<Apart>(recursive) &&
        is<Apart>(contradictory)
    );
}

export function residual(): boolean {
    let types = new Types();
    let errors = reports();
    const x = types.parameter(owner, 0);
    const absent = types.primitive(kindAbsence);
    const integer = types.primitive(kindInt32);
    const text = types.primitive(kindString);
    const captures = types.list(one(x));
    const pattern = types.union(pair(x, absent), errors, site);
    const rest = types.union(pair(integer, text), errors, site);
    if (pattern === null || rest === null) {
        return false;
    }
    const all = types.union(pair(rest, absent), errors, site);
    if (all === null) {
        return false;
    }
    const found = match(types, new Pattern(all, pattern, captures), site, errors);
    const empty = match(types, new Pattern(absent, pattern, captures), site, errors);
    const missing = match(types, new Pattern(integer, pattern, captures), site, errors);
    return (
        is<TypeRange>(found) &&
        types.argument(found, 0).same(rest) &&
        is<TypeRange>(empty) &&
        types.kind(types.argument(empty, 0)).same(kindNever) &&
        is<Apart>(missing)
    );
}

export function overlap(mode: uint32): boolean {
    let types = new Types();
    let log = reports();
    const a = types.parameter(owner, 0);
    const b = types.parameter(owner, 1);
    const c = types.parameter(owner, 2);
    const text = types.primitive(kindString);
    const integer = types.primitive(kindInt32);
    const left = types.nominal(other, one(a), kindNominal);
    const right = types.nominal(other, one(mode === 1 ? c : b), kindNominal);
    const firstKey = types.list(pair(a, a));
    const secondKey = types.list(mode === 2 ? pair(integer, text) : pair(b, b));
    const firstAnswer = types.list(one(left));
    const secondAnswer = types.list(one(mode === 2 ? integer : right));
    const result = consistent(
        types,
        new Mapping(firstKey, firstAnswer),
        new Mapping(secondKey, secondAnswer),
        site,
        log,
    );
    return (
        result !== null && result === (mode !== 1) && !log.hasErrors() && !a.same(b) && types.variable(a).position === 0
    );
}
