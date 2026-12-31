import { valueWord } from "../../selection/names.js";
import { referenceHome } from "../frame/bindings.js";
import { ExpressionRef, type Point } from "@core/bodies/structure";
import { MoveValue, type Use } from "@program/targets/control/events";
import { type ArmSource, armPath, selectArm } from "../values/arm.js";
import { Forms } from "../types/typing.js";
import { optionalPayload } from "@program/types/type-contents";
import { nullable, absence } from "../../layout/union.js";
import { readPassing, type TypeId } from "@types/rows/type-rows";
import { CheckedPayload } from "../../tree/statement.js";
import { Field, Load, VariantPath } from "../../tree/expression.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { PairIndex } from "@base/identity/pair-index";
import { BindingRef } from "@core/bodies/structure";
import { is, type mut, type uint32 } from "@platform/core";
import { rowCount } from "@platform/list";
import type { Fault } from "@types/domains/operators";
import { BoundCheck, Proven, TestOnly } from "@program/targets/control/events";
import type { Frame, ExpressionId } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Binding } from "../../tree/binding.js";
import type { Run } from "../../tree/run.js";
import type { Tree } from "../../tree/tree.js";
import { Binary, type Expression, Matches, Method, Negated, Payload, Variable } from "../../tree/expression.js";

function collect(tree: Tree, test: ExpressionId, names: mut<IdList<Binding>>): boolean {
    const row = tree.expressionAt(test);
    if (is<Binary>(row) && row.operator.text === "&&") {
        return collect(tree, row.left, names) && collect(tree, row.right, names);
    }
    if (!is<Negated>(row)) {
        return false;
    }
    const match = tree.expressionAt(row.value);
    if (!is<Matches>(match)) {
        return false;
    }
    const tags = match.tags;
    if (is<boolean>(tags) || tags.count !== 1 || tree.tags.at(tree.tags.item(tags, 0)).path !== "") {
        return false;
    }
    const input = tree.expressionAt(match.value);
    if (!is<Variable>(input) || input.write || input.take) {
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
        if (is<Method>(row)) {
            const receiver = tree.expressionAt(row.value);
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
    if (!collect(frame.tree, test, names)) {
        return null;
    }
    let selected = new PairIndex();
    for (let i: uint32 = 0; i < names.count(); i += 1) {
        const name = names.at(i);
        if (selected.lookup(name.position, 0) !== null || !local(frame, page, name)) {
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

export function enterDecision(frame: mut<Frame>, point: Point | null, test: ExpressionId): void {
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
    if (is<Method>(row) && (row.name === "is_some" || row.name === "is_none")) {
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
            x.storage === "direct" && y.storage === "direct" && x.name === y.name && samePlace(tree, x.object, y.object)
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
    if (value === null || !samePlace(frame.tree, value, owner.value)) {
        return null;
    }
    const moving = is<MoveValue>(use.access);
    const first = frame.tree.checkedPayload(test);
    const opposite = first !== null && first.taken !== proof.taken;
    const selected = opposite ? frame.tree.otherPayload(test) : first;
    if (selected !== null) {
        if (moving || !frame.tree.reference(selected.name)) {
            return null;
        }
        const read = frame.tree.read(selected.name);
        return frame.tree.loanPlace(read);
    }
    if (moving) {
        const place = frame.tree.expressionAt(owner.value);
        if (
            owner.loan ||
            !use.mode.owned() ||
            !is<Variable>(place) ||
            !local(frame, page, place.name) ||
            !frame.followsGuard(test, proof.taken, owner.value)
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
              );
    const address = !moving && (!owner.loan || !page.layout.pointer(arm, readPassing));
    if (first !== null) {
        const previous = first.tag;
        if (
            moving ||
            !frame.tree.reference(first.name) ||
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
    const hint =
        single === null
            ? valueWord(page.layout.structs.unions.variant(page.program, owner.type, arm), page.layout.styleNames)
            : "payload";
    const name = moving ? frame.fresh() : referenceHome(frame.tree, hint);
    const pattern = new CheckedPayload(value, tag, name, address, proof.taken);
    const key = frame.tree.payloads.add(pattern);
    frame.tree.payloadIndex.insert(pos, opposite ? 1 : 0, key.position);
    const read = frame.tree.read(name);
    return moving ? read : frame.tree.loanPlace(read);
}

export function projectedArm(
    frame: mut<Frame>,
    page: Source,
    use: Use,
    owner: ArmSource,
    arm: TypeId,
): ExpressionId | null {
    const selected = checked(frame, page, use, owner, arm);
    if (selected !== null) {
        return selected;
    }
    return selectArm(frame.tree, new Forms(page.program, page.layout), owner, arm);
}
