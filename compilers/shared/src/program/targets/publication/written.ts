import type { BodyList } from "../../rows/body-list.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import { zeros, Uint32Vector } from "../../../base/identity/uint32-vector.js";
import type { Body, TemplateTypes } from "../../../core/bodies/body.js";
import type { Verified } from "../../../core/bodies/verified.js";
import type { Frame } from "../../../core/bodies/release.js";
import { Id } from "../../../base/identity/id.js";
import type { BodyId, InstanceKey } from "../../../core/storage/key.js";
import { type Occurrence, ExpressionRef, StatementRef, BindingRef } from "../../../core/bodies/structure.js";
import { type borrow, Error, is, move, type mut, type uint32 } from "../../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../../platform/list.js";
import type { Program } from "../../rows/program.js";
import { homePositions } from "../control/homes.js";
import { Host, type SelectedBody } from "../control/bodies.js";
import { SelectionIssue } from "../selection/facts.js";
import { ReadyTasks } from "../selection/ready.js";
import { Suppliers } from "../selection/suppliers.js";
import { TaskFields } from "../selection/task-fields.js";
import { Members } from "./members.js";
import { Observations } from "./observations.js";
import { publishBody } from "./publish.js";
import type { Selection } from "./select.js";

// A constant offered by a generator first acquires a slot in verification.
// Its source yield survives renumbering even if earlier yields disappeared.
function offers(code: Verified, positions: Uint32Vector): PairIndex {
    let result = new PairIndex();
    for (let i: uint32 = 0; i < code.frameRowCount(); i += 1) {
        const frame = code.frameRow(new Id<Frame>(i));
        const ready = frame.ready;
        if (ready === null) {
            continue;
        }
        const original = code.body.sourcePhase(code.body.structure().link(frame.point).point);
        const node = original.point.node;
        if (original.conversion || !is<StatementRef>(node)) {
            throw new Error("An offer needs a source yield");
        }
        const local = positions.at(ready.position) - 1;
        const previous = result.insert(node.position, original.point.phase, local);
        if (previous !== null && previous !== local) {
            throw new Error("One source yield has two different homes");
        }
    }
    return move(result);
}

function verifiedHomes(
    homes: mut<PairIndex>,
    member: uint32,
    joined: Verified,
    actual: Verified,
    prefix: uint32,
    local: Uint32Vector,
): void {
    const positions = homePositions(joined);
    const error = joined.body.error;
    const target = actual.body.error;
    if (error !== null && target !== null && positions.at(error.position) > prefix) {
        homes.insert(member, positions.at(error.position) - 1, local.at(target.position) - 1);
    }
    if (joined.frameRowCount() === 0) {
        return;
    }
    const selected = offers(actual, local);
    for (let i: uint32 = 0; i < joined.frameRowCount(); i += 1) {
        const frame = joined.frameRow(new Id<Frame>(i));
        const ready = frame.ready;
        if (ready === null || positions.at(ready.position) <= prefix) {
            continue;
        }
        const original = joined.body.sourcePhase(joined.body.structure().link(frame.point).point);
        const node = original.point.node;
        if (!original.conversion && is<StatementRef>(node)) {
            const paired = selected.lookup(node.position, original.point.phase);
            if (paired !== null) {
                homes.insert(member, positions.at(ready.position) - 1, paired);
            }
        }
    }
}

// Use the identity of the verified tree, including its path. It is shared only by
// members of one proof. A target may group several proofs in one definition later.
export class Written {
    private readonly program: borrow<Program, program>;
    private readonly selected: borrow<Selection, selected>;
    private readonly next: Uint32Vector;
    private readonly forms: Uint32Vector;
    private readonly positions: PairIndex;
    private readonly homes: PairIndex;
    private readonly rows: List<SelectedBody>;

    constructor(program: Program, selected: Selection) {
        const bodies: borrow<BodyList> = selected.facts.bodies;
        let forms = zeros(bodies.count);
        let next = zeros(bodies.count);
        let tails = zeros(bodies.count);
        let owners = new PairIndex();
        let shared = new Uint32Vector(bodies.count);
        for (let i: uint32 = 0; i < bodies.count; i += 1) {
            if (!selected.facts.index.body(i)) {
                continue;
            }
            const proof: borrow<Body> = bodies.written(program, i).body;
            const prior = owners.insert(proof.rows.owner.serial, 0, i);
            const form = prior ?? i;
            forms.replace(i, form + 1);
            if (prior !== null) {
                next.replace(tails.at(form), i + 1);
            }
            tails.replace(form, i);
            if (prior === null && proof.rows.template !== null) {
                shared.append(i);
            }
        }
        let positions = new PairIndex();
        let homes = new PairIndex();
        let rows = createList<SelectedBody>();
        if (shared.count() !== 0) {
            const ready = new ReadyTasks(program, bodies);
            const suppliers = new Suppliers(program, selected.facts);
            const fields = new TaskFields(program, selected.facts);
            for (let i: uint32 = 0; i < shared.count(); i += 1) {
                const number = shared.at(i);
                const members = new Members(program, selected, number, next);
                const view = new Observations(program, selected.facts, number, new Host(), members);
                const template: borrow<TemplateTypes | null> = view.code.body.rows.template;
                if (template === null) {
                    throw new Error("No template for a written form");
                }
                const slots: borrow<Uint32Vector> = view.homes.slots;
                if (template.bindingCount < slots.count()) {
                    for (let at = number + 1; at !== 0; at = next.at(at - 1)) {
                        const member = at - 1;
                        const code = bodies.code(program, member);
                        const mapping: borrow<TemplateTypes | null> = code.body.rows.template;
                        if (mapping === null || mapping.path !== template.path) {
                            throw new Error("Generated home crosses a template path");
                        }
                        const local = homePositions(code);
                        verifiedHomes(homes, member, view.code, code, template.bindingCount, local);
                        for (let j = template.bindingCount; j < slots.count(); j += 1) {
                            const slot = slots.at(j);
                            if (slot >= template.slots.count()) {
                                continue;
                            }
                            const paired = mapping.localSlot(template.sourceSlot(slot));
                            if (paired !== null) {
                                homes.insert(member, j, local.at(paired) - 1);
                            }
                        }
                    }
                }
                const body = publishBody(view, ready, suppliers, fields, selected.facts.storage);
                if (is<SelectionIssue>(body)) {
                    throw new Error(body.reason);
                }
                positions.insert(number, 0, rowCount(rows));
                appendRow(rows, move(body));
            }
        }
        this.program = program;
        this.selected = selected;
        this.next = move(next);
        this.forms = move(forms);
        this.positions = move(positions);
        this.homes = move(homes);
        this.rows = move(rows);
    }

    private number(id: BodyId): uint32 {
        const list: borrow<BodyList> = this.selected.facts.bodies;
        return is<Id<InstanceKey>>(id) ? list.instance(id) : list.closure(id);
    }

    after(number: uint32): uint32 {
        return this.next.at(number);
    }

    form(id: BodyId): uint32 {
        const number = this.number(id);
        if (number >= this.forms.count() || this.forms.at(number) === 0) {
            throw new Error("Application is outside this selection");
        }
        return this.forms.at(number) - 1;
    }

    body(selection: Selection, form: uint32): borrow<SelectedBody, this | selection> {
        if (form >= this.forms.count() || this.forms.at(form) !== form + 1) {
            throw new Error("Unknown written form");
        }
        const position = this.positions.lookup(form, 0);
        return position === null ? selection.body(form, new Host()) : rowAt(this.rows, position);
    }

    binding(id: BodyId, at: BindingRef): BindingRef | null {
        const form = this.form(id);
        const joined = this.body(this.selected, form);
        joined.binding(at);
        const number = this.number(id);
        const target = this.selected.body(number, new Host());
        const bodies: borrow<BodyList> = this.selected.facts.bodies;
        const source: borrow<TemplateTypes | null> = bodies.written(this.program, form).body.rows.template;
        const member: borrow<TemplateTypes | null> = bodies.code(this.program, number).body.rows.template;
        if (source === null && member === null) {
            target.binding(at);
            return at;
        }
        if (source === null || member === null || source.path !== member.path) {
            throw new Error("Binding crosses a template path");
        }
        const position =
            at.position >= source.bindingCount
                ? this.homes.lookup(number, at.position)
                : member.localBinding(source.sourceBinding(at.position));
        if (position === null) {
            return null;
        }
        const result = new BindingRef(target.owner, position);
        target.binding(result);
        return result;
    }

    here(id: BodyId, at: Occurrence): Occurrence | null {
        const form = this.form(id);
        const joined = this.body(this.selected, form);
        if (is<ExpressionRef>(at)) {
            joined.expression(at);
        } else {
            joined.statement(at);
        }
        const number = this.number(id);
        const target = this.selected.body(number, new Host());
        const bodies: borrow<BodyList> = this.selected.facts.bodies;
        const source: borrow<TemplateTypes | null> = bodies.written(this.program, form).body.rows.template;
        const member: borrow<TemplateTypes | null> = bodies.code(this.program, number).body.rows.template;
        if (source === null && member === null) {
            return at;
        }
        if (source === null || member === null || source.path !== member.path) {
            throw new Error("Occurrence crosses a template path");
        }
        if (is<ExpressionRef>(at)) {
            if (at.position >= source.expressions.count()) {
                return null;
            }
            const position = member.localExpression(source.sourceExpression(at.position));
            return position === null ? null : target.expressionRef(position);
        }
        if (at.position >= source.statementCount) {
            return null;
        }
        const position = member.localStatement(source.sourceStatement(at.position));
        if (position === null) {
            return null;
        }
        const result = new StatementRef(target.owner, position);
        target.statement(result);
        return result;
    }
}
