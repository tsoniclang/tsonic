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
import { type Expression, IfValue, Matches, Method, Negated, Payload, Truth, Variable } from "../../tree/expression.js";

function collect(tree: Tree, test: ExpressionId, names: mut<IdList<Binding>>): boolean {
    const row = tree.expressionAt(test);
    if (is<IfValue>(row)) {
        const yes = row.yes;
        const no = tree.expressionAt(row.no);
        if (yes === null || row.present !== null || row.applied !== null || !is<Truth>(no) || no.value) {
            return false;
        }
        return collect(tree, row.test, names) && collect(tree, yes, names);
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
