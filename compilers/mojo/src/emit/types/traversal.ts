import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Verified } from "@core/bodies/verified";
import type { ClosureId } from "@core/storage/key";
import { type borrow, move, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Layout } from "../../layout/layout.js";
import { concat, decimal } from "../../platform/format.js";
import {
    runtimeForget,
    runtimeTakefrom,
    runtimeFailure,
    runtimeFrameRef,
    runtimeTakeinputs,
} from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { intrinsicBool } from "../../tree/intrinsic.js";
import { FunctionItem } from "../../tree/item.js";
import type { Block } from "../../tree/block.js";
import { Evaluate, Variable } from "../../tree/statement.js";
import { Routine } from "../../tree/routine.js";
import {
    conventionChange,
    conventionOwn,
    conventionRead,
    MethodType,
    Outcome,
    Parameter,
    type Type,
} from "../../tree/type.js";
import { innerType } from "../control/suspend.js";
import { applied, runtimeCall } from "../adapters/apply.js";
import type { Expression } from "../../tree/expression.js";
import { type ExpressionId, member, reference, take } from "../frame/expression.js";
import { Frame, heldAs } from "../frame/frame.js";
import type { Link } from "../frame/link.js";
import { Source } from "../frame/source.js";
import { writeStatements } from "../routine.js";
import { inputName, inputSlot } from "../slots/incoming.js";
import { planBody } from "../slots/plan.js";
import { captureCount, environmentPointer, settleCaptures } from "./environment.js";
import { contentType, inputsType, frameInput, frameParameter, valueType } from "./typing.js";

export function inputField(position: uint32): string {
    return concat("input_", decimal(position));
}

// Take the address once. Unpack only after a consumer has taken ownership.
// The caller's cell is empty before the first callback or producer effect.
function open(frame: mut<Frame>, source: Source, parameters: mut<IdList<Parameter>>): ExpressionId {
    const index = frame.link.names.frames.number(source.body, frame.link.gpu.host) - 1;
    const record = inputsType(frame.link, index);
    const home = frame.link.runtimeType(runtimeFrameRef);
    const name = frame.link.tree.bindings.add(new Binding("at"));
    parameters.append(frame.link.tree.parameters.add(new Parameter(conventionRead, name, home)));
    const address = reference(frame.link.tree, name);
    const take = applied(frame.link, runtimeTakeinputs, record, address);
    const saved = frame.keep(take, record);
    for (let i: uint32 = 0; i < source.code.body.inputs.count; i += 1) {
        const id = inputSlot(source, i);
        const row = source.slot(id);
        const field = member(frame.link.tree, saved, inputField(i));
        const value = row.content.owned() ? runtimeCall(frame.link, runtimeTakefrom, field) : field;
        const type = contentType(frame.link, row.type, row.content);
        const local = frame.link.tree.bindings.add(new Binding(inputName(source.wanted(id))));
        frame.statement(new Variable(local, type, value));
        const held = heldAs(frame.link, row.type, row.content);
        frame.bind(id, local, held);
    }
    return saved;
}

// A relay passes through the same typed callback and loop, even if this
// particular producer would not otherwise need the loop.
function visitor(link: mut<Link>, item: Id<Type>, result: Id<Type>, loan: boolean): Id<Type> {
    const first = frameInput(link, loan);
    let tail = new IdList<Parameter>();
    const name = link.tree.bindings.add(new Binding("item"));
    tail.append(link.tree.parameters.add(new Parameter(conventionOwn, name, item)));
    const params = link.tree.parameters.run(tail);
    return link.plain(new MethodType(first, params, new Outcome(result, null), false));
}

// The call and the dispatch method share the complete visitor signature.
export class Consumer {
    readonly generic: Parameter;
    readonly loop: ExpressionId;
    readonly binding: Id<Binding>;
    readonly visit: ExpressionId;
    readonly stopped: ExpressionId;

    constructor(link: mut<Link>, parameters: mut<IdList<Parameter>>, item: Id<Type>, loan: boolean) {
        this.loop = frameParameter(link, parameters, loan);
        const result = link.plain(intrinsicBool);
        const bound = visitor(link, item, result, loan);
        const generic = link.tree.bindings.add(new Binding("Visit"));
        this.generic = new Parameter(conventionRead, generic, bound);
        const action = link.plain(generic);
        this.binding = link.tree.bindings.add(new Binding("visit"));
        parameters.append(link.tree.parameters.add(new Parameter(conventionRead, this.binding, action)));
        this.visit = reference(link.tree, this.binding);
        const stop = link.tree.bindings.add(new Binding("stopped"));
        parameters.append(link.tree.parameters.add(new Parameter(conventionChange, stop, result)));
        this.stopped = reference(link.tree, stop);
    }

    arguments(first: ExpressionId): IdList<Expression> {
        let args = new IdList<Expression>();
        args.append(first);
        args.append(this.loop);
        args.append(this.visit);
        args.append(this.stopped);
        return move(args);
    }

    routine(link: mut<Link>, inputs: IdList<Parameter>, block: Block): Routine {
        const run = link.tree.parameters.run(inputs);
        const failure = link.runtimeType(runtimeFailure);
        let routine = new Routine(run, new Outcome(null, failure), block, false, null);
        routine.generic = this.generic;
        return routine;
    }
}

// The caller transfers the unopened inputs once. In this form a Yield
// is a callback, not a suspension. Ordinary scopes, flags and exits apply.
export function traversal(
    link: mut<Link>,
    program: Program,
    layout: Layout,
    body: uint32,
    arrow: ClosureId | null,
): void {
    const code: borrow<Verified> = layout.bodies.code(program, body);
    let source = new Source(program, layout, code, body);
    source.running = true;
    let frame = new Frame(link, code.body.slotCount());
    let parameters = new IdList<Parameter>();
    const saved = open(frame, source, parameters);
    if (arrow !== null && captureCount(program, arrow) !== 0) {
        const field = member(frame.link.tree, saved, "captured");
        const type = environmentPointer(frame.link, arrow);
        const pointer = frame.keep(field, type);
        settleCaptures(frame, source, arrow, pointer);
    }
    // All owned fields have left. A local partial move cannot end the
    // record in Mojo. Disarm only the now empty shell.
    const shell = take(frame.link.tree, saved);
    const forget = runtimeCall(frame.link, runtimeForget, shell);
    frame.statement(new Evaluate(forget, true));
    const plan = planBody(source, frame.link);
    const item = valueType(frame.link, innerType(source));
    const result = layout.result(program, body);
    const consumer = new Consumer(frame.link, parameters, item, layout.releaseLooped(result));
    frame.loop = consumer.loop;
    frame.visitor = consumer.visit;
    frame.reads.append(consumer.binding);
    frame.stop = consumer.stopped;
    writeStatements(frame, source, plan);
    const block = frame.finish();
    const routine = consumer.routine(frame.link, parameters, block);
    const binding = frame.link.run(body);
    frame.link.item(new FunctionItem(binding, routine));
}
