import type { PublishedExpression } from "@program/targets/control/bodies";
import { Projection } from "@core/bodies/expressions";
import { joinedRead } from "../types/joins.js";
import { DirectField } from "../../tree/choices.js";
import { kindInterface } from "@types/domains/domains";
import { primaryWord } from "../frame/bindings.js";
import { armNames } from "@program/targets/selection/suggestions";
import { referenceHome } from "../frame/bindings.js";
import { ExpressionRef, type Point } from "@core/bodies/structure";
import { MoveValue, type Use } from "@program/targets/control/events";
import { ArmSource, armPath, armWord, selectArm } from "../values/arm.js";
import { Forms } from "../types/typing.js";
import { optionalPayload } from "@program/types/type-contents";
import { nullable, absence } from "../../layout/union.js";
import { readPassing, type TypeId } from "@types/rows/type-rows";
import { CheckedPayload, ConditionChain, ConditionTerm } from "../../tree/statement.js";
import { Field, Load, VariantPath, IfValue, Truth } from "../../tree/expression.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { PairIndex } from "@base/identity/pair-index";
import { BindingRef } from "@core/bodies/structure";
import { is, type borrow, type mut, type uint32 } from "@platform/core";
import { type List, appendRow, createList, rowAt, rowCount } from "@platform/list";
import type { Fault } from "@types/domains/operators";
import { BoundCheck, Proven, TestOnly } from "@program/targets/control/events";
import type { Frame, ExpressionId } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Binding } from "../../tree/binding.js";
import type { Run } from "../../tree/run.js";
import type { Tree } from "../../tree/tree.js";
import {
    Binary,
    type Expression,
    Matches,
    Method,
    Presence,
    Negated,
    Payload,
    Variable,
} from "../../tree/expression.js";

function collect(frame: Frame, page: Source, test: ExpressionId, names: mut<IdList<Binding>>): boolean {
    const row = frame.tree.expressionAt(test);
    if (is<Binary>(row) && row.operator.text === "&&") {
        return collect(frame, page, row.left, names) && collect(frame, page, row.right, names);
    }
    if (!is<Negated>(row)) {
        return false;
    }
    const match = frame.tree.expressionAt(row.value);
    if (!is<Matches>(match)) {
        return false;
    }
    const tags = match.tags;
    if (is<boolean>(tags) || tags.count !== 1 || frame.tree.tags.at(frame.tree.tags.item(tags, 0)).path !== "") {
        return false;
    }
    const input = frame.tree.expressionAt(match.value);
    if (!is<Variable>(input) || input.write || input.take || !local(frame, page, input.name)) {
        return false;
    }
    names.append(input.name);
    return true;
}

function local(frame: Frame, page: Source, name: Id<Binding>): boolean {
    if (name.position < frame.first || name.position - frame.first >= rowCount(page.body.bindings)) {
        return false;
    }
    const row = page.body.binding(new BindingRef(page.body.owner, name.position - frame.first));
    const home = frame.tree.bindings.at(name);
    return (
        row.mode.owned() &&
        !row.mutable &&
        !row.storage.captured &&
        !row.storage.sharedCell &&
        home.capture === null &&
        !home.manual &&
        !frame.tree.reference(name) &&
        !frame.tree.mixed(name) &&
        !frame.tree.inlined(name)
    );
}

// Each read of a shadowed local must project the payload exactly once.
// A whole option or a second non-read use needs its original binding.
function loans(tree: mut<Tree>, selected: PairIndex, count: uint32, first: uint32): boolean {
    let projected = new PairIndex();
    let seen = new PairIndex();
    let used: uint32 = 0;
    let places = new IdList<Expression>();
    const limit = tree.expressions.count();
    for (let i = limit; i > first; i -= 1) {
        const id = new Id<Expression>(i - 1);
        const row = tree.expressionAt(id);
        const subject = is<Method>(row) ? row.value : is<Presence>(row) ? row.value : null;
        if (subject !== null) {
            const receiver = tree.expressionAt(subject);
            if (is<Variable>(receiver) && selected.lookup(receiver.name.position, 0) !== null) {
                return false;
            }
        }
        if (is<Payload>(row) && !row.write && !row.boxed && row.owner.position >= first) {
            const owner = tree.expressionAt(row.owner);
            if (is<Variable>(owner) && selected.lookup(owner.name.position, 0) !== null) {
                if (projected.lookup(row.owner.position, 0) !== null) {
                    return false;
                }
                projected.insert(row.owner.position, 0, 1);
                places.append(id);
            }
        }
        if (is<Variable>(row) && selected.lookup(row.name.position, 0) !== null) {
            if (row.take || row.write || projected.lookup(i - 1, 0) === null) {
                return false;
            }
            if (seen.lookup(row.name.position, 0) === null) {
                seen.insert(row.name.position, 0, 1);
                used += 1;
            }
        }
    }
    if (used !== count) {
        return false;
    }
    for (let i: uint32 = 0; i < places.count(); i += 1) {
        const id = places.at(i);
        const row = tree.expressionAt(id);
        if (is<Payload>(row)) {
            tree.reachThrough(id, row.owner);
        }
    }
    return true;
}

export function presentHomes(frame: mut<Frame>, page: Source, test: ExpressionId, first: uint32): Run<Binding> | null {
    let names = new IdList<Binding>();
    if (!collect(frame, page, test, names)) {
        return null;
    }
    let selected = new PairIndex();
    for (let i: uint32 = 0; i < names.count(); i += 1) {
        const name = names.at(i);
        if (selected.lookup(name.position, 0) !== null) {
            return null;
        }
        selected.insert(name.position, 0, 1);
    }
    if (!loans(frame.tree, selected, names.count(), first)) {
        return null;
    }
    return frame.tree.bindings.run(names);
}

export function boundProven(page: Source, check: Fault | BoundCheck | null): boolean {
    return is<BoundCheck>(check) && (is<Proven>(check.policy) || (is<TestOnly>(check.policy) && !page.layout.test));
}

// A point is local to this routine. Statement and expression positions have
// distinct domains, and two phases at the same occurrence are distinct.
function occurrence(point: Point): uint32 {
    const node = point.node;
    return is<ExpressionRef>(node) ? node.position * 2 : node.position * 2 + 1;
}

export function enterDecision(
    frame: mut<Frame>,
    point: Point | null,
    test: ExpressionId,
    statement: Source | null,
): void {
    if (statement !== null && is<Binary>(frame.tree.expressionAt(test))) {
        let names = new IdList<Binding>();
        if (collect(frame, statement, test, names)) {
            return;
        }
    }
    if (point !== null) {
        frame.decisions.insert(occurrence(point), point.phase, test.position);
    }
}

function testPlace(tree: Tree, test: ExpressionId): ExpressionId | null {
    const row = tree.expressionAt(test);
    if (is<Negated>(row)) {
        return testPlace(tree, row.value);
    }
    // Shared proves the outcome. Replacing the condition also requires
    // that every leaf merely inspects this one stable Rust place.
    if (is<Binary>(row) && (row.operator.text === "||" || row.operator.text === "&&")) {
        const left = testPlace(tree, row.left);
        const right = testPlace(tree, row.right);
        return left !== null && right !== null && samePlace(tree, left, right) ? left : null;
    }
    if (is<Matches>(row) && !is<boolean>(row.tags) && row.tags.count !== 0) {
        return row.value;
    }
    if (is<Presence>(row)) {
        return row.value;
    }
    return null;
}

// The shared decision proves the arm. The Rust subject must still have the
// same storage after conversions and temporaries have been introduced.
function samePlace(tree: Tree, a: ExpressionId, b: ExpressionId): boolean {
    const x = tree.expressionAt(a);
    const y = tree.expressionAt(b);
    if (is<Field>(x) && is<Field>(y)) {
        return (
            is<DirectField>(x.storage) &&
            is<DirectField>(y.storage) &&
            x.name === y.name &&
            samePlace(tree, x.object, y.object)
        );
    }
    if (is<Load>(x) && is<Load>(y) && x.safe && y.safe) {
        return samePlace(tree, x.pointer, y.pointer);
    }
    if (!is<Variable>(x) || !is<Variable>(y) || !x.name.same(y.name) || x.write || x.take || y.write || y.take) {
        return false;
    }
    const binding = tree.bindings.at(x.name);
    return !binding.manual && binding.capture === null && !tree.mixed(x.name) && !tree.inlined(x.name);
}

class RequiredPattern {
    readonly value: ExpressionId;
    readonly tag: VariantPath | null;
    readonly byReference: boolean;
    readonly taken: boolean;

    constructor(value: ExpressionId, tag: VariantPath | null, byReference: boolean, taken: boolean) {
        this.value = value;
        this.tag = tag;
        this.byReference = byReference;
        this.taken = taken;
    }
}

// Only the non-decisive outcome of a lazy operator needs both tests.
// A nested choice with work on the skipped path stays one operand.
function conditions(tree: Tree, test: ExpressionId, taken: boolean, terms: mut<List<ConditionTerm>>): void {
    const bound = tree.checkedPayload(test);
    const chain = tree.chain(test);
    if (chain !== null && chain.taken === taken) {
        for (let i: uint32 = 0; i < chain.terms.count; i += 1) {
            const step = tree.terms.at(tree.terms.item(chain.terms, i));
            appendRow(terms, new ConditionTerm(step.test, step.taken, step.payload));
        }
        return;
    }
    const row = tree.expressionAt(test);
    if (bound === null && chain === null) {
        if (is<Negated>(row)) {
            return conditions(tree, row.value, !taken, terms);
        }
        if (is<Binary>(row) && row.operator.text === (taken ? "&&" : "||")) {
            conditions(tree, row.left, taken, terms);
            return conditions(tree, row.right, taken, terms);
        }
        if (is<IfValue>(row) && row.yes !== null && row.present === null && row.applied === null) {
            const skipped = tree.expressionAt(taken ? row.no : row.yes);
            if (is<Truth>(skipped) && skipped.value !== taken) {
                conditions(tree, row.test, taken, terms);
                return conditions(tree, taken ? row.yes : row.no, taken, terms);
            }
        }
    }
    const payload = bound !== null && bound.taken === taken && tree.otherPayload(test) === null ? bound : null;
    appendRow(terms, new ConditionTerm(test, taken, payload));
}

function sameTag(left: VariantPath | null, right: VariantPath | null): boolean {
    if (left === null || right === null) {
        return left === null && right === null;
    }
    return left.path === right.path && left.optional === right.optional;
}

// A proof for the whole outcome never authorizes discarding a sibling
// expression. Check the exact native tag at the point of substitution.
function equivalent(tree: Tree, term: ConditionTerm, pattern: RequiredPattern, pair: boolean): boolean {
    const previous = term.payload;
    if (previous !== null) {
        return (
            previous.byReference === pattern.byReference &&
            tree.reference(previous.name) &&
            sameTag(previous.tag, pattern.tag) &&
            samePlace(tree, previous.value, pattern.value)
        );
    }
    const test = term.test;
    if (tree.checkedPayload(test) !== null || tree.chain(test) !== null) {
        return false;
    }
    const row = tree.expressionAt(test);
    const tag = pattern.tag;
    if (is<Presence>(row)) {
        return tag === null && row.present === term.taken && samePlace(tree, row.value, pattern.value);
    }
    if (
        !is<Matches>(row) ||
        is<boolean>(row.tags) ||
        row.tags.count !== 1 ||
        !samePlace(tree, row.value, pattern.value)
    ) {
        return false;
    }
    const found = tree.tags.at(tree.tags.item(row.tags, 0));
    if (tag === null) {
        return found.path === (term.taken ? "Some" : "");
    }
    return term.taken ? sameTag(tag, found) : pair && !tag.optional && !found.optional && found.path !== tag.path;
}

// A later projection can use an earlier pattern's binding to identify the
// same place. That particular read disappears when we reuse the child.
function consumeParent(tree: mut<Tree>, test: ExpressionId, place: ExpressionId): void {
    const row = tree.expressionAt(place);
    if (is<Field>(row) && is<DirectField>(row.storage)) {
        consumeParent(tree, test, row.object);
        return;
    }
    if (is<Load>(row) && row.safe) {
        consumeParent(tree, test, row.pointer);
        return;
    }
    const chain = tree.chain(test);
    if (!is<Variable>(row) || chain === null) {
        return;
    }
    for (let i: uint32 = 0; i < chain.terms.count; i += 1) {
        const id = tree.terms.item(chain.terms, i);
        let term = tree.terms.at(id);
        const bound = term.payload;
        if (bound !== null && bound.name.same(row.name) && term.uses !== 0) {
            term.uses -= 1;
            tree.terms.replace(id, term);
            return;
        }
    }
}

function chainTerm(
    tree: mut<Tree>,
    test: ExpressionId,
    pattern: RequiredPattern,
    pair: boolean,
): Id<ConditionTerm> | null {
    const prior = tree.chain(test);
    if (prior !== null) {
        if (prior.taken === pattern.taken) {
            for (let i: uint32 = 0; i < prior.terms.count; i += 1) {
                const id = tree.terms.item(prior.terms, i);
                if (equivalent(tree, tree.terms.at(id), pattern, pair)) {
                    return id;
                }
            }
        }
        return null;
    }
    let terms = createList<ConditionTerm>();
    conditions(tree, test, pattern.taken, terms);
    if (rowCount(terms) < 2) {
        return null;
    }
    let position: uint32 | null = null;
    for (let i: uint32 = 0; i < rowCount(terms); i += 1) {
        if (equivalent(tree, rowAt(terms, i), pattern, pair)) {
            position = i;
            break;
        }
    }
    const found = position;
    if (found === null) {
        return null;
    }
    let ids = new IdList<ConditionTerm>();
    for (let i: uint32 = 0; i < rowCount(terms); i += 1) {
        ids.append(tree.terms.add(rowAt(terms, i)));
    }
    const run = tree.terms.run(ids);
    const next = tree.chains.add(new ConditionChain(run, pattern.taken));
    tree.chainIndex.insert(test.position, 0, next.position);
    return ids.at(found);
}

// A lent enum already contains a loan of its interface payload. Keep
// the same pointer form as selectArm when reusing a proved binding.
function armPlace(frame: mut<Frame>, page: Source, owner: ArmSource, arm: TypeId, read: ExpressionId): ExpressionId {
    if (owner.loan && page.program.types.kind(arm).same(kindInterface) && !page.layout.sliced(arm)) {
        return frame.tree.dereference(read);
    }
    return frame.tree.loanPlace(read);
}

// The projection may be emitted after a sibling arm has already read the optional.
function projectedCount(tree: Tree, tested: ExpressionId): uint32 {
    const value = testPlace(tree, tested);
    if (value === null) {
        return 0;
    }
    const read = tree.expressionAt(value);
    return is<Variable>(read) && read.ordinal !== 0 ? read.ordinal + 1 : 0;
}

function checked(frame: mut<Frame>, page: Source, use: Use, owner: ArmSource, arm: TypeId): ExpressionId | null {
    const proof = page.body.expression(use.expression).narrowing;
    if (
        proof === null ||
        owner.write ||
        use.mode.mutable() ||
        absence(page.program, arm) ||
        page.layout.boxes.has(arm)
    ) {
        return null;
    }
    const pos = frame.decisions.lookup(occurrence(proof.decision), proof.decision.phase);
    if (pos === null || frame.closedPatterns.lookup(pos, 0) !== null) {
        return null;
    }
    const test = new Id<Expression>(pos);
    const value = testPlace(frame.tree, test);
    const moving = is<MoveValue>(use.access);
    if (value === null && moving) {
        return null;
    }
    if (value !== null && !samePlace(frame.tree, value, owner.value)) {
        return null;
    }
    const first = frame.tree.checkedPayload(test);
    const opposite = first !== null && first.taken !== proof.taken;
    const selected = opposite ? frame.tree.otherPayload(test) : first;
    if (selected !== null) {
        if (moving || !frame.tree.reference(selected.name)) {
            return null;
        }
        const read = frame.tree.read(selected.name);
        return armPlace(frame, page, owner, arm, read);
    }
    if (moving) {
        const place = frame.tree.expressionAt(owner.value);
        if (
            owner.loan ||
            !use.mode.owned() ||
            !is<Variable>(place) ||
            !local(frame, page, place.name) ||
            !frame.immediateArm(test, proof.taken, owner.value)
        ) {
            return null;
        }
    }
    const single = optionalPayload(page.program, owner.type);
    if (single !== null && !single.same(arm)) {
        return null;
    }
    const forms = new Forms(page.program, page.layout);
    const tag =
        single !== null
            ? null
            : new VariantPath(
                  armPath(frame.tree, forms, owner.type, arm, owner.loan),
                  nullable(page.program, owner.type),
                  armWord(forms, owner.type, arm),
              );
    const address = !moving && (!owner.loan || !page.layout.pointer(arm, readPassing));
    if (first !== null) {
        const previous = first.tag;
        if (
            moving === frame.tree.reference(first.name) ||
            address !== first.byReference ||
            page.program.types.memberCount(owner.type) !== 2 ||
            previous === null ||
            previous.optional ||
            tag === null ||
            tag.optional ||
            tag.path === previous.path
        ) {
            return null;
        }
    }
    const subject = frame.tree.expressionAt(owner.value);
    const choices = armNames(
        page.program,
        page.layout.selection.facts.names,
        owner.type,
        arm,
        page.body.expression(use.expression).names,
    );
    const hint = primaryWord(choices);
    if (value === null) {
        // Find the test before allocating a new name. The right operand may
        // already be borrowing precisely this payload.
        const pattern = new RequiredPattern(owner.value, tag, address, proof.taken);
        const pair = page.program.types.memberCount(owner.type) === 2;
        const id = chainTerm(frame.tree, test, pattern, pair);
        if (id === null) {
            return null;
        }
        let term = frame.tree.terms.at(id);
        const previous = term.payload;
        const binding = previous === null ? referenceHome(frame.tree, hint) : previous.name;
        if (previous === null) {
            frame.origins.suggest(binding, choices);
            if (single !== null && is<Variable>(subject)) {
                frame.origins.narrow(binding, subject.name, projectedCount(frame.tree, term.test));
            }
        }
        term.payload = new CheckedPayload(owner.value, tag, binding, address, term.taken);
        consumeParent(frame.tree, test, owner.value);
        term.uses += 1;
        frame.tree.terms.replace(id, term);
        const result = frame.tree.read(binding);
        return armPlace(frame, page, owner, arm, result);
    }
    const name = moving ? frame.fresh() : referenceHome(frame.tree, hint);
    frame.origins.suggest(name, choices);
    if (single !== null && is<Variable>(subject)) {
        frame.origins.narrow(name, subject.name, projectedCount(frame.tree, test));
    }
    const pattern = new CheckedPayload(value, tag, name, address, proof.taken);
    const key = frame.tree.payloads.add(pattern);
    frame.tree.payloadIndex.insert(pos, opposite ? 1 : 0, key.position);
    const read = frame.tree.read(name);
    return moving ? read : armPlace(frame, page, owner, arm, read);
}

export function projectedArm(
    frame: mut<Frame>,
    page: Source,
    use: Use,
    owner: ArmSource,
    arm: TypeId,
): ExpressionId | null {
    if (page.program.types.open(owner.type)) {
        const projection = joinedRead(frame, page, owner, arm, is<MoveValue>(use.access));
        if (projection !== null) {
            return projection;
        }
    }
    const node: borrow<PublishedExpression> = page.body.expression(use.expression).kind;
    if (
        is<Projection<Use>>(node) &&
        page.program.types.open(owner.type) &&
        optionalPayload(page.program, owner.type) === null
    ) {
        const storage = page.unionStorage(node.base.expression, owner.type);
        const image = page.armImage(storage, owner.type, arm);
        const actual = new ArmSource(storage, owner.value, owner.loan, owner.write);
        return readArm(frame, page, use, actual, image);
    }
    return readArm(frame, page, use, owner, arm);
}

function readArm(frame: mut<Frame>, page: Source, use: Use, owner: ArmSource, arm: TypeId): ExpressionId | null {
    const selected = checked(frame, page, use, owner, arm);
    if (selected !== null) {
        return selected;
    }
    return selectArm(frame.tree, new Forms(page.program, page.layout), owner, arm);
}
