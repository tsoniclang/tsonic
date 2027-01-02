import type { ClassLayout } from "../../src/core/storage/layout.js";
import { appendNumber } from "../../src/base/text/digits.js";
import { Cursor, Destructure, PatternCheck, Declare, Traversal } from "../../src/core/bodies/statements.js";
import { Id } from "../../src/base/identity/id.js";
import { PairIndex } from "../../src/base/identity/pair-index.js";
import {
    AppendRange,
    Call,
    Conditional,
    Construct,
    Element,
    FunctionValue,
    Literal,
    Prefix,
    Projection,
    Read,
    TypeTest,
} from "../../src/core/bodies/expressions.js";
import type { ClosureKey } from "../../src/core/storage/key.js";
import { TextConstant } from "../../src/core/storage/constant.js";
import type { Invocation } from "../../src/program/targets/control/bodies.js";
import type { Use } from "../../src/program/targets/control/events.js";
import type { Child, Pause } from "../../src/core/bodies/links.js";
import { BindingRef, type BodyStamp, ExpressionRef, type Point } from "../../src/core/bodies/structure.js";
import type { Target } from "../../src/core/operations/call.js";
import { Await, Leave, ReturnExit, Yield } from "../../src/core/operations/control.js";
import type { OperationRow } from "../../src/core/operations/operation.js";
import type { Body } from "../../src/core/bodies/body.js";
import { type borrow, Error, is, move, type mut, type uint32 } from "../../src/platform/core.js";
import { appendRow, createList, rowAt, rowCount } from "../../src/platform/list.js";
import { appendText, createText, finishText } from "../../src/platform/unicode.js";
import type { Entry } from "../../src/program/rows/boundary.js";
import type { Assembly, Program } from "../../src/program/rows/program.js";
import { Host, Device, Forward, Submissions, type TaskLoss } from "../../src/program/targets/control/bodies.js";
import { invocation } from "../../src/program/targets/publication/invocations.js";
import { Deliveries, taskLoss } from "../../src/program/targets/publication/delivery.js";
import { Observations } from "../../src/program/targets/publication/observations.js";
import { useOf } from "../../src/program/targets/publication/operands.js";
import { select as publish, ById, type Choice, SelectionIssue } from "../../src/program/targets/publication/select.js";
import type { Slot } from "../../src/core/storage/slot.js";
import { Facts } from "../../src/program/targets/selection/facts.js";
import { Suppliers } from "../../src/program/targets/selection/suppliers.js";
import { TaskFields } from "../../src/program/targets/selection/task-fields.js";

export function nextStamp(assembly: mut<Assembly>): BodyStamp {
    return assembly.stamps.next();
}

function select(program: Program): Facts {
    let entries = createList<Entry>();
    appendRow(entries, program.entry(0));
    return new Facts(program, move(entries), false);
}

export function callbackTrace(program: Program, owner: BodyStamp): string {
    const facts = select(program);
    const view = new Observations(program, facts, facts.bodies.instance(program.entry(0).instance), new Host(), owner);
    const suppliers = new Suppliers(program, facts);
    const tree = view.code.body.structure();
    let trace = createText();
    for (let i: uint32 = 0; i < rowCount(tree.expressions); i += 1) {
        const row = rowAt(tree.expressions, i);
        if (is<Call<Child, Target>>(row.kind)) {
            const call = invocation(view, new ExpressionRef(tree.owner, i), suppliers, facts.storage);
            if (call === null || is<SelectionIssue>(call)) {
                throw new Error("Missing selected invocation");
            }
            appendText(trace, call.retainsTask ? "root(" : "(");
            for (let j: uint32 = 0; j < rowCount(call.suppliers); j += 1) {
                const set = rowAt(call.suppliers, j);
                if (set === null) {
                    appendText(trace, "?");
                } else {
                    appendText(trace, rowCount(set) === 0 ? "-" : "+");
                }
            }
            appendText(trace, ")");
        }
    }
    return finishText(trace);
}

export function loss(program: Program, owner: BodyStamp): TaskLoss | null {
    const facts = select(program);
    const view = new Observations(program, facts, facts.bodies.instance(program.entry(0).instance), new Host(), owner);
    const fields = new TaskFields(program, facts);
    return taskLoss(view, fields);
}

export function deliveryTrace(program: Program, owner: BodyStamp): string {
    const facts = select(program);
    const view = new Observations(program, facts, facts.bodies.instance(program.entry(0).instance), new Host(), owner);
    const events = new Deliveries(view);
    let trace = createText();
    for (let i: uint32 = 0; i < view.code.body.operationCount(); i += 1) {
        const id = new Id<OperationRow>(i);
        const op = view.code.body.row(id).operation;
        const point = view.code.body.structure().link(id).point;
        const starts = view.code.starts(id);
        let given = false;
        for (let j: uint32 = 0; j < starts.count; j += 1) {
            if (events.at(view, point, view.code.at(starts, j)) !== null) {
                given = true;
            }
        }
        if (is<Leave>(op) && is<ReturnExit>(op.exit) && op.exit.value !== null) {
            appendText(trace, given ? "return " : "displaced ");
        } else if (given) {
            appendText(trace, is<Await>(op) ? "wait " : is<Yield>(op) ? "offer " : "provider ");
        }
    }
    return finishText(trace);
}

export function requirements(program: Program, name: string): string {
    const facts = select(program);
    for (let i: uint32 = 0; i < facts.bodies.count; i += 1) {
        if (!facts.index.body(i)) {
            continue;
        }
        const body: borrow<Body> = facts.bodies.code(program, i).body;
        for (let j: uint32 = 0; j < body.slotCount(); j += 1) {
            const slot = new Id<Slot>(j);
            const row = body.slot(slot);
            const written = row.name;
            const text = written === null ? null : written.text;
            if (text === null || text !== name) {
                continue;
            }
            const node = facts.loans.nodes.slot(i, slot);
            const needs = facts.storage.needs(i, node);
            let trace = createText();
            if (facts.storage.requiresBacking(node)) {
                appendText(trace, "backing ");
            }
            if (facts.contents.hasRestrictedField(row.type)) {
                appendText(trace, "private ");
            }
            if (facts.contents.hasExplicitHook(row.type)) {
                appendText(trace, "hook ");
            }
            if (needs !== null) {
                if (needs.readInput) {
                    appendText(trace, "input ");
                }
                if (needs.capacity) {
                    appendText(trace, "capacity ");
                }
                if (needs.lengthChange) {
                    appendText(trace, "length ");
                }
                if (needs.readProjection) {
                    appendText(trace, "read ");
                }
            }
            return finishText(trace);
        }
    }
    return "missing";
}

export function environmentWidth(assembly: mut<Assembly>, index: uint32): uint32 {
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ById(new Id<Entry>(0)));
    const selected = publish(assembly, choices);
    if (is<SelectionIssue>(selected)) {
        throw new Error(selected.reason);
    }
    const id = new Id<ClosureKey>(index);
    const code: borrow<Body> = assembly.program.closure(id).code.body;
    const fields = selected.environment(id);
    if (rowCount(fields) !== code.captures.count || rowCount(selected.environment(id)) !== rowCount(fields)) {
        throw new Error("Inconsistent closure environment width");
    }
    for (let j: uint32 = 0; j < code.captures.count; j += 1) {
        const slot = code.slot(code.at(code.captures, j));
        const input = rowAt(fields, j);
        if (!input.type.same(slot.type) || !input.content.same(slot.content)) {
            throw new Error("Incorrect closure input type or mode");
        }
    }
    return rowCount(fields);
}

export function kernels(assembly: mut<Assembly>): string {
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ById(new Id<Entry>(0)));
    const selected = publish(assembly, choices);
    if (is<SelectionIssue>(selected)) {
        return selected.reason;
    }
    let trace = createText();
    const facts: borrow<Facts> = selected.facts;
    for (let i: uint32 = 0; i < facts.kernels.hosts.count(); i += 1) {
        const host = facts.kernels.hosts.at(i).position;
        const body = selected.body(facts.kernels.hostNumber(host), new Host());
        const number = rowAt(assembly.program.kernels.hosts, host).body;
        const tree = facts.bodies.code(assembly.program, number).body.structure();
        for (let j: uint32 = 0; j < rowCount(tree.expressions); j += 1) {
            const key = new ExpressionRef(body.owner, j);
            const answer: borrow<Forward | Submissions | null> = body.expression(key).kernel;
            if (is<Forward>(answer)) {
                const helper = selected.body(answer.number, new Host());
                if (helper.owner.serial === body.owner.serial) {
                    return "wrong helper";
                }
                appendText(trace, "forward ");
            } else if (is<Submissions>(answer)) {
                for (let k: uint32 = 0; k < rowCount(answer.launches); k += 1) {
                    const launch = rowAt(answer.launches, k);
                    if (launch === null) {
                        appendText(trace, "ordinary ");
                    } else {
                        const row = rowAt(
                            assembly.program.kernels.launches,
                            facts.kernels.launches.at(launch).position,
                        );
                        if (row.host !== host || row.input !== k) {
                            return "wrong launch";
                        }
                        appendText(trace, "launch ");
                    }
                }
            }
        }
    }
    for (let i: uint32 = 0; i < facts.kernels.devices.count(); i += 1) {
        const body = selected.body(i, new Device());
        for (let j: uint32 = 0; j < rowCount(body.signature.captures); j += 1) {
            const supplier = body.binding(rowAt(body.signature.captures, j)).supplier;
            if (supplier !== null) {
                const environment = rowAt(facts.kernels.environments, supplier.layout);
                const closure = environment.closure;
                if (closure === null) {
                    return "missing closure";
                }
                const signature = selected.environment(closure);
                if (rowCount(signature) !== rowCount(environment.fields)) {
                    return "wrong field count";
                }
                const invocation = supplier.invocation;
                if (invocation === null) {
                    appendText(trace, "layout ");
                } else {
                    const target = selected.body(invocation, new Device());
                    if (target.owner.serial === body.owner.serial) {
                        return "wrong capture";
                    }
                    appendText(trace, "capture ");
                }
                for (let k: uint32 = 0; k < rowCount(environment.fields); k += 1) {
                    const part = rowAt(environment.fields, k);
                    const input = rowAt(signature, k);
                    if (!part.type.same(input.type) || !part.mode.same(input.content)) {
                        return "mismatched field";
                    }
                    const nested = part.layout;
                    if (nested === null) {
                        appendText(trace, "field ");
                    } else {
                        const inner = rowAt(facts.kernels.environments, nested);
                        const child = inner.closure;
                        if (child !== null && rowCount(selected.environment(child)) !== rowCount(inner.fields)) {
                            return "wrong nested environment";
                        }
                        appendText(trace, rowCount(inner.fields) === 0 ? "empty " : "nested ");
                    }
                }
            }
        }
    }
    return finishText(trace);
}

export function uncalled(assembly: Assembly): boolean {
    const program: borrow<Program> = assembly.program;
    const facts = select(program);
    for (let i: uint32 = 0; i < facts.kernels.devices.count(); i += 1) {
        const instance = rowAt(program.kernels.devices, facts.kernels.devices.at(i).position);
        const body: borrow<Body> = facts.bodies.code(program, instance.body).body;
        for (let j: uint32 = 0; j < body.captures.count; j += 1) {
            const slot = body.at(body.captures, j);
            const fixed = program.kernels.fixed(instance.bindings, slot);
            if (fixed === null) {
                continue;
            }
            const fn = rowAt(program.kernels.functions, fixed);
            let found = false;
            for (let k: uint32 = 0; k < facts.kernels.devices.count(); k += 1) {
                const target = rowAt(program.kernels.devices, facts.kernels.devices.at(k).position);
                if (target.body === fn.body && target.bindings === fn.bindings) {
                    found = true;
                }
            }
            if (!found) {
                const layout = facts.kernels.layoutNumber(fixed);
                if (layout === null) {
                    return false;
                }
                const closure = rowAt(facts.kernels.environments, layout).closure;
                return closure !== null && facts.bodies.closure(closure) === fn.body;
            }
        }
    }
    return false;
}

// These programs pass one capturing function into a helper. Its input and
// the construction or outer capture must all name the same selected layout.
export function deviceLayouts(assembly: mut<Assembly>): string {
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ById(new Id<Entry>(0)));
    const selected = publish(assembly, choices);
    if (is<SelectionIssue>(selected)) {
        return selected.reason;
    }
    const facts: borrow<Facts> = selected.facts;
    for (let i: uint32 = 0; i < facts.kernels.hosts.count(); i += 1) {
        const host = facts.kernels.hosts.at(i).position;
        const body = selected.body(facts.kernels.hostNumber(host), new Host());
        const number = rowAt(assembly.program.kernels.hosts, host).body;
        const tree = facts.bodies.code(assembly.program, number).body.structure();
        for (let j: uint32 = 0; j < rowCount(tree.expressions); j += 1) {
            if (body.expression(new ExpressionRef(body.owner, j)).deviceLayout !== null) {
                return "layout on host";
            }
        }
        for (let j: uint32 = 0; j < rowCount(body.bindings); j += 1) {
            if (rowAt(body.bindings, j).supplier !== null) {
                return "supplier on host";
            }
        }
    }
    let builds: uint32 = 0;
    let inputs: uint32 = 0;
    let captures: uint32 = 0;
    let locals: uint32 = 0;
    if (rowCount(facts.kernels.environments) !== 1 || rowCount(rowAt(facts.kernels.environments, 0).fields) !== 1) {
        return "wrong environment";
    }
    for (let i: uint32 = 0; i < facts.kernels.devices.count(); i += 1) {
        const instance = rowAt(assembly.program.kernels.devices, facts.kernels.devices.at(i).position);
        const tree = facts.bodies.code(assembly.program, instance.body).body.structure();
        const body = selected.body(i, new Device());
        for (let j: uint32 = 0; j < rowCount(tree.expressions); j += 1) {
            const row = body.expression(new ExpressionRef(body.owner, j));
            const layout = row.deviceLayout;
            if (is<FunctionValue<Use>>(row.kind) && row.reachable) {
                if (layout === null || layout !== 0) {
                    return "missing construction";
                }
                builds += 1;
            } else if (layout !== null) {
                return "layout outside a build";
            }
        }
        for (let j: uint32 = 0; j < rowCount(body.bindings); j += 1) {
            const binding = rowAt(body.bindings, j);
            const supplier = binding.supplier;
            if (supplier !== null) {
                if (supplier.layout !== 0) {
                    return "wrong supplier layout";
                }
                if (binding.declaration !== null) {
                    locals += 1;
                }
            }
        }
        for (let j: uint32 = 0; j < rowCount(body.signature.parameters); j += 1) {
            if (body.binding(rowAt(body.signature.parameters, j)).supplier !== null) {
                inputs += 1;
            }
        }
        for (let j: uint32 = 0; j < rowCount(body.signature.captures); j += 1) {
            const binding = body.binding(rowAt(body.signature.captures, j));
            if (binding.supplier !== null) {
                captures += 1;
            }
        }
    }
    let trace = createText();
    appendNumber(trace, builds);
    appendText(trace, " ");
    appendNumber(trace, inputs);
    appendText(trace, " ");
    appendNumber(trace, captures);
    appendText(trace, " ");
    appendNumber(trace, locals);
    return finishText(trace);
}

export function deviceText(assembly: mut<Assembly>): string {
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ById(new Id<Entry>(0)));
    const selected = publish(assembly, choices);
    if (is<SelectionIssue>(selected)) {
        return selected.reason;
    }
    const facts: borrow<Facts> = selected.facts;
    let trace = createText();
    for (let i: uint32 = 0; i < facts.kernels.devices.count(); i += 1) {
        const instance = rowAt(assembly.program.kernels.devices, facts.kernels.devices.at(i).position);
        const tree = facts.bodies.code(assembly.program, instance.body).body.structure();
        const body = selected.body(i, new Device());
        for (let j: uint32 = 0; j < rowCount(tree.expressions); j += 1) {
            const row = body.expression(new ExpressionRef(body.owner, j));
            if (is<Call<Use, Invocation>>(row.kind)) {
                const count = rowCount(row.kind.inputs);
                if (count === 0) {
                    continue;
                }
                const input = rowAt(row.kind.inputs, count - 1);
                const value = body.expression(input.expression);
                if (!is<Literal>(value.kind)) {
                    return "missing literal";
                }
                const constant = assembly.program.value(value.kind.constant);
                if (!is<TextConstant>(constant)) {
                    return "wrong literal";
                }
                appendText(trace, constant.value);
                appendText(trace, " ");
            }
        }
    }
    return finishText(trace);
}

export function projectedChoice(program: Program, owner: BodyStamp): boolean {
    const facts = select(program);
    const view = new Observations(program, facts, facts.bodies.instance(program.entry(0).instance), new Host(), owner);
    const tree = view.code.body.structure();
    for (let i: uint32 = 0; i < rowCount(tree.expressions); i += 1) {
        const row = rowAt(tree.expressions, i);
        if (is<Conditional<Child>>(row.kind)) {
            const yes = rowAt(tree.expressions, row.kind.yes.expression.position);
            const no = rowAt(tree.expressions, row.kind.no.expression.position);
            return (
                yes.type.same(row.type) &&
                no.type.same(row.type) &&
                is<Projection<Child>>(yes.kind) &&
                is<Projection<Child>>(no.kind) &&
                is<Element<Child>>(yes.kind.part) &&
                is<Element<Child>>(no.kind.part) &&
                yes.kind.part.selector.expression.position !== no.kind.part.selector.expression.position
            );
        }
    }
    return false;
}

export function interruptedInputs(program: Program, owner: BodyStamp): string {
    const facts = select(program);
    const view = new Observations(program, facts, facts.bodies.instance(program.entry(0).instance), new Host(), owner);
    const tree = view.code.body.structure();
    let trace = createText();
    for (let i: uint32 = 0; i < rowCount(tree.expressions); i += 1) {
        const row = rowAt(tree.expressions, i);
        if (is<Call<Child, Target>>(row.kind)) {
            appendText(trace, "call ");
        } else if (is<Prefix<Child>>(row.kind)) {
            for (let j: uint32 = 0; j < rowCount(row.kind.effects); j += 1) {
                const value = rowAt(tree.expressions, rowAt(row.kind.effects, j).expression.position);
                if (!is<Call<Child, Target>>(value.kind)) {
                    return "wrong effect";
                }
                appendText(trace, "effect ");
            }
            const last = rowAt(tree.expressions, row.kind.result.expression.position);
            if (!is<Call<Child, Target>>(last.kind)) {
                return "wrong result";
            }
            appendText(trace, "stop ");
        }
    }
    return finishText(trace);
}

export function interruptedList(program: Program, owner: BodyStamp): string {
    const facts = select(program);
    const view = new Observations(program, facts, facts.bodies.instance(program.entry(0).instance), new Host(), owner);
    const tree = view.code.body.structure();
    let trace = createText();
    for (let i: uint32 = 0; i < rowCount(tree.expressions); i += 1) {
        const row = rowAt(tree.expressions, i);
        if (is<Prefix<Child>>(row.kind)) {
            for (let j: uint32 = 0; j < rowCount(row.kind.effects); j += 1) {
                const input = rowAt(row.kind.effects, j);
                const value = rowAt(tree.expressions, input.expression.position);
                if (is<Construct<Child>>(value.kind)) {
                    for (let k: uint32 = 0; k < rowCount(value.kind.parts); k += 1) {
                        const part = rowAt(value.kind.parts, k);
                        appendText(trace, is<AppendRange<Child>>(part) ? "spread " : "element ");
                    }
                } else {
                    appendText(trace, "input ");
                }
            }
            const terminal = rowAt(tree.expressions, row.kind.result.expression.position);
            if (is<Call<Child, Target>>(terminal.kind)) {
                appendText(trace, "stop");
            }
        }
    }
    return finishText(trace);
}

export function projectedPresence(program: Program, owner: BodyStamp): boolean {
    const facts = select(program);
    const view = new Observations(program, facts, facts.bodies.instance(program.entry(0).instance), new Host(), owner);
    const tree = view.code.body.structure();
    for (let i: uint32 = 0; i < rowCount(tree.expressions); i += 1) {
        const row = rowAt(tree.expressions, i);
        if (!is<Conditional<Child>>(row.kind)) {
            continue;
        }
        const test = rowAt(tree.expressions, row.kind.test.expression.position);
        if (!is<TypeTest<Child>>(test.kind)) {
            continue;
        }
        const input = useOf(view, test.kind.value);
        const saved = input.save;
        const yes = rowAt(tree.expressions, row.kind.yes.expression.position);
        const no = rowAt(tree.expressions, row.kind.no.expression.position);
        if (saved === null || !is<Projection<Child>>(yes.kind) || !is<Projection<Child>>(no.kind)) {
            return false;
        }
        const payload = rowAt(tree.expressions, yes.kind.base.expression.position);
        if (!is<Projection<Child>>(payload.kind)) {
            return false;
        }
        const base = rowAt(tree.expressions, payload.kind.base.expression.position);
        if (!is<Read>(base.kind) || !is<BindingRef>(base.kind.root)) {
            return false;
        }
        const root = view.binding(rowAt(tree.bindings, base.kind.root.position).slot);
        return root.position === saved.position && root.owner.serial === saved.owner.serial;
    }
    return false;
}

function localName(body: Body, position: uint32): string | null {
    const name = body.slot(rowAt(body.structure().bindings, position).slot).name;
    return name === null ? null : name.text;
}

export function patternNames(program: Program, owner: BodyStamp): string {
    const facts = select(program);
    const view = new Observations(program, facts, facts.bodies.instance(program.entry(0).instance), new Host(), owner);
    const tree = view.code.body.structure();
    // Report names in pattern order, following the successful delivery of each stage.
    let destinations = new PairIndex();
    for (let i: uint32 = 0; i < rowCount(tree.statements); i += 1) {
        const row = rowAt(tree.statements, i);
        if (is<PatternCheck<Child>>(row.kind) && row.kind.delivery !== null) {
            const delivery = row.kind.delivery;
            if (destinations.insert(delivery.staged.position, 0, delivery.binding.position) !== null) {
                return "repeated delivery";
            }
        }
    }
    let trace = createText();
    for (let i: uint32 = 0; i < rowCount(tree.statements); i += 1) {
        const row = rowAt(tree.statements, i);
        if (is<Declare<Child>>(row.kind)) {
            const name = localName(view.code.body, row.kind.binding.position);
            appendText(trace, name ?? "_");
            appendText(trace, " ");
        } else if (is<Destructure<Child>>(row.kind)) {
            for (let j: uint32 = 0; j < rowCount(row.kind.parts); j += 1) {
                const binding = rowAt(row.kind.parts, j).binding;
                if (binding === null) {
                    appendText(trace, "hole ");
                    continue;
                }
                const target = destinations.lookup(binding.position, 0);
                const local = target ?? binding.position;
                const at = rowAt(tree.bindings, local).declaration;
                const name = localName(view.code.body, local);
                if (name !== null && (at === null || at.position !== i)) {
                    return "wrong declaration";
                }
                appendText(trace, name ?? "_");
                appendText(trace, " ");
            }
        } else if (is<PatternCheck<Child>>(row.kind)) {
            const delivery = row.kind.delivery;
            if (delivery !== null) {
                const source = rowAt(tree.bindings, delivery.staged.position);
                const target = rowAt(tree.bindings, delivery.binding.position);
                if (
                    localName(view.code.body, delivery.staged.position) !== null ||
                    source.scope.position === target.scope.position
                ) {
                    return "wrong scope";
                }
                appendText(trace, "checked ");
                appendText(trace, localName(view.code.body, delivery.binding.position) ?? "_");
                appendText(trace, " ");
            }
        }
    }
    return finishText(trace);
}

export function cursorStorage(program: Program, owner: BodyStamp): boolean {
    const facts = select(program);
    const view = new Observations(program, facts, facts.bodies.instance(program.entry(0).instance), new Host(), owner);
    const tree = view.code.body.structure();
    for (let i: uint32 = 0; i < rowCount(tree.statements); i += 1) {
        const row = rowAt(tree.statements, i);
        if (!is<Traversal<Child, Pause, Point>>(row.kind) || !is<Cursor<Child>>(row.kind.protocol)) {
            continue;
        }
        const source = useOf(view, row.kind.source);
        const saved = source.save;
        const step = rowAt(tree.expressions, row.kind.protocol.advance.expression.position);
        if (saved === null || !source.mode.owned() || !is<Call<Child, Target>>(step.kind)) {
            return false;
        }
        const receiver = step.kind.receiver;
        if (receiver === null) {
            return false;
        }
        const request = useOf(view, receiver);
        const place = view.place(receiver.expression);
        if (!request.mode.mutable() || place === null || !is<BindingRef>(place.root) || rowCount(place.path) !== 0) {
            return false;
        }
        const item = view.binding(rowAt(tree.bindings, row.kind.item.position).slot);
        return (
            saved.position !== item.position &&
            saved.position === place.root.position &&
            saved.owner.serial === place.root.owner.serial &&
            saved.owner.serial === owner.serial
        );
    }
    return false;
}

export function outsideTrace(program: Program): string {
    const facts = select(program);
    const suppliers = new Suppliers(program, facts);
    const independent = suppliers.independent(program, facts);
    for (let i: uint32 = 0; i < program.rows.classes.count(); i += 1) {
        const layout = program.rows.classes.at(new Id<ClassLayout>(i));
        if (layout.name !== "Reader") {
            continue;
        }
        const field = program.at(layout.fields, 0);
        let trace = createText();
        if (facts.outside.crosses(layout.type)) {
            appendText(trace, "crosses ");
        }
        if (facts.outside.gives(layout.type)) {
            appendText(trace, "incoming ");
        }
        if (facts.outside.retained(layout.type)) {
            appendText(trace, "retained ");
        }
        if (facts.outside.supplies(layout.type)) {
            appendText(trace, "supplied ");
        }
        if (independent.lookup(0, field.position) !== null) {
            appendText(trace, "independent ");
        }
        return finishText(trace);
    }
    throw new Error("Missing Reader layout");
}
