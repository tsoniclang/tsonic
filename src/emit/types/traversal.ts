import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Verified } from "@core/bodies/verified";
import type { ClosureId } from "@core/storage/key";
import { type borrow, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Layout } from "../../layout/layout.js";
import { concat, decimal } from "../../platform/format.js";
import { runtimeFailure, runtimeLoop, runtimeFrameRef, runtimeTakeinputs } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { intrinsicBool } from "../../tree/intrinsic.js";
import { FunctionItem } from "../../tree/item.js";
import { Variable } from "../../tree/statement.js";
import { Routine } from "../../tree/routine.js";
import { conventionChange, conventionOwn, conventionRead, MethodType, Outcome, Parameter, SignatureInput, type Type } from "../../tree/type.js";
import { innerType } from "../control/suspend.js";
import { applied } from "../adapters/apply.js";
import { type ExpressionId, member, reference } from "../frame/expression.js";
import { Frame, heldAs } from "../frame/frame.js";
import type { Link } from "../frame/link.js";
import { Source } from "../frame/source.js";
import { writeStatements } from "../routine.js";
import { inputName, inputSlot } from "../slots/incoming.js";
import { movedOut } from "../slots/moved.js";
import { Plan } from "../slots/plan.js";
import { captureCount, settleCaptures } from "./environment.js";
import { contentType, inputsType, loopParameter, valueType } from "./typing.js";

export function inputField(position: uint32): string { return concat("input_", decimal(position)); }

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
        const value = row.content.owned() ? movedOut(frame.link, row.type, field) : field;
        const type = contentType(frame.link, row.type, row.content);
        const local = frame.link.tree.bindings.add(new Binding(inputName(source.wanted(id))));
        frame.statement(new Variable(local, type, value));
        const held = heldAs(frame.link, row.type, row.content);
        frame.bind(id, local, held);
    }
    return saved;
}

// A typed callback receives an owned item and shares the caller's loop when
// the producer needs it. The callback itself never raises into the producer.
function visitor(link: mut<Link>, source: Source, result: Id<Type>): Id<Type> {
    const item = valueType(link, innerType(source));
    let first = new SignatureInput(conventionOwn, item);
    let tail = new IdList<Parameter>();
    if (source.looped) {
        first = new SignatureInput(conventionChange, link.runtimeType(runtimeLoop));
        const name = link.tree.bindings.add(new Binding("item"));
        tail.append(link.tree.parameters.add(new Parameter(conventionOwn, name, item)));
    }
    const params = link.tree.parameters.run(tail);
    return link.plain(new MethodType(first, params, new Outcome(result, null), false));
}

// The caller transfers the unopened inputs once. In this form a Yield
// is a callback, not a suspension. Ordinary scopes, flags and exits apply.
export function traversal(link: mut<Link>, program: Program, layout: Layout, body: uint32, arrow: ClosureId | null): void {
    const code: borrow<Verified> = layout.bodies.code(program, body);
    let source = new Source(program, layout, code, body);
    source.running = true;
    let frame = new Frame(link, code.body.slotCount());
    let parameters = new IdList<Parameter>();
    const saved = open(frame, source, parameters);
    if (arrow !== null && captureCount(program, arrow) !== 0) {
        const pointer = member(frame.link.tree, saved, "captured");
        settleCaptures(frame, source, arrow, pointer);
    }
    const plan = new Plan(source);
    frame.loop = source.looped ? loopParameter(frame.link, parameters) : null;
    const result = frame.link.plain(intrinsicBool);
    const bound = visitor(frame.link, source, result);
    const generic = frame.link.tree.bindings.add(new Binding("Visit"));
    const action = frame.link.plain(generic);
    const callback = frame.link.tree.bindings.add(new Binding("visit"));
    parameters.append(frame.link.tree.parameters.add(new Parameter(conventionRead, callback, action)));
    frame.visitor = reference(frame.link.tree, callback);
    writeStatements(frame, source, plan);
    const block = frame.finish();
    const run = frame.link.tree.parameters.run(parameters);
    const failure = frame.link.runtimeType(runtimeFailure);
    let routine = new Routine(run, new Outcome(result, failure), block, false, null);
    routine.generic = new Parameter(conventionRead, generic, bound);
    const binding = frame.link.run(body);
    frame.link.item(new FunctionItem(binding, routine));
}
