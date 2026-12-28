import type { Layout } from "../layout/layout.js";
import type { Selection } from "@program/targets/selection/selection";
import { bodyExecutor } from "./driver.js";
import type { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import { Call } from "@core/operations/call";
import { Append, cloneOf, ListAction, MachineTarget, Pop, Resize } from "@core/operations/machine";
import type { OperationId } from "@core/operations/operation";
import { is, type borrow, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Carrier } from "@types/rows/carrier";
import { placeText } from "../emit/frame/link.js";
import type { Ending } from "../emit/releases/ending.js";
import { Forms } from "../emit/types/typing.js";
import { lift } from "../emit/values/union.js";
import { pointerClass } from "../layout/class.js";
import { Address, type Expression } from "../tree/expression.js";
import type { Run } from "../tree/run.js";
import { Assign, Evaluate, type Statement } from "../tree/statement.js";
import type { Tree } from "../tree/tree.js";
import { Element, Growth, instruction, type Instruction } from "./instruction.js";

export class Site {
    readonly target: MachineTarget;
    readonly carrier: Carrier | null;
    readonly operation: OperationId;
    readonly inputs: Run<Expression>;

    constructor(target: MachineTarget, carrier: Carrier | null, operation: OperationId, inputs: Run<Expression>) {
        this.target = target;
        this.carrier = carrier;
        this.operation = operation;
        this.inputs = inputs;
    }
}

export function lower(program: Program, ending: Ending, site: Site): Instruction | null {
    const target = site.target;
    const layout: borrow<Layout> = ending.frame.layout;
    const selection: borrow<Selection> = layout.selection;
    const op = target.operation;
    const clone = cloneOf(op);
    let growth: Growth | null = null;
    if (clone !== null) {
        const body = selection.bodies.instance(clone);
        growth = new Growth(layout.routines.at(clone), selection.failures.body(body), bodyExecutor(selection, body));
    }
    const carrier = site.carrier;
    const type = carrier === null ? (is<ListAction>(op) ? program.types.argument(target.type, 0) : target.type) : carrier.element;
    const policy: uint32 = layout.ends(type) && !layout.drops(program, type) ? (layout.releasing.throws(type) ? 2 : 1) : 0;
    const element = new Element(carrier, program.types.kind(type), pointerClass(program, type), policy);
    const place = placeText(program, ending.code.body.row(site.operation).origin);
    return instruction(target, site.inputs, element, place, growth);
}

// Append reads the source. A representation copy for Resize reads a fill
// value even when a scalar or a literal arrived without a backing loan.
export function machineValue(tree: mut<Tree>, target: MachineTarget, index: uint32, value: Id<Expression>): Id<Expression> {
    const op = target.operation;
    if (index !== 2 || !is<ListAction>(op)) return value;
    if (is<Append>(op.action) || (is<Resize>(op.action) && op.clone === null)) {
        return tree.expressions.add(new Address(value, false, true));
    }
    return value;
}

export function machineCall(tree: mut<Tree>, ending: Ending, program: Program, id: OperationId,
    inputs: IdList<Expression>): Statement | null {
    const row = ending.code.body.row(id).operation;
    if (!is<Call>(row)) return null;
    const target = row.target;
    if (!is<MachineTarget>(target)) return null;
    // SA has no closed type query. A carrier action must fail validation here
    // until S7 supplies program.types.carrier(target.type). Fixtures call instruction directly.
    const site = new Site(target, null, id, tree.expressions.run(inputs));
    const value = lower(program, ending, site);
    if (value === null) return null;
    const result = tree.expressions.add(value);
    const slot = row.result;
    if (slot === null) return new Evaluate(result);
    const op = target.operation;
    if (is<ListAction>(op) && is<Pop>(op.action)) {
        const element = program.types.argument(target.type, 0);
        const output = ending.code.body.slot(slot).type;
        const forms = new Forms(program, ending.frame.layout);
        return new Assign(ending.frame.name(slot), lift(tree, forms, element, output, result));
    }
    return new Assign(ending.frame.name(slot), result);
}
