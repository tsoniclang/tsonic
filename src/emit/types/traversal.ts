import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Verified } from "@core/bodies/verified";
import type { ClosureId } from "@core/storage/key";
import { type borrow, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Layout } from "../../layout/layout.js";
import { runtimeFailure, runtimeLoop } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { intrinsicBool } from "../../tree/intrinsic.js";
import { FunctionItem } from "../../tree/item.js";
import { Routine } from "../../tree/routine.js";
import { conventionChange, conventionOwn, conventionRead, MethodType, Outcome, Parameter, SignatureInput, type Type } from "../../tree/type.js";
import { innerType } from "../control/suspend.js";
import { reference } from "../frame/expression.js";
import { Frame } from "../frame/frame.js";
import type { Link } from "../frame/link.js";
import { Source } from "../frame/source.js";
import { bindInputs, writeStatements } from "../routine.js";
import { Incoming } from "../slots/incoming.js";
import { Plan } from "../slots/plan.js";
import { captureCount, capturedInput, settleCaptures } from "./environment.js";
import { valueType } from "./typing.js";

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
    let extra = new IdList<Parameter>();
    if (arrow !== null && captureCount(program, arrow) !== 0) {
        const pointer = capturedInput(frame.link, arrow, extra);
        settleCaptures(frame, source, arrow, pointer);
    }
    const plan = new Plan(source);
    let incoming = new Incoming(frame.link, source, extra);
    bindInputs(frame, source, incoming);
    const result = frame.link.plain(intrinsicBool);
    const bound = visitor(frame.link, source, result);
    const generic = frame.link.tree.bindings.add(new Binding("Visit"));
    const action = frame.link.plain(generic);
    const callback = frame.link.tree.bindings.add(new Binding("visit"));
    incoming.parameters.append(frame.link.tree.parameters.add(new Parameter(conventionRead, callback, action)));
    frame.visitor = reference(frame.link.tree, callback);
    writeStatements(frame, source, plan);
    const block = frame.finish();
    const run = frame.link.tree.parameters.run(incoming.parameters);
    const failure = frame.link.runtimeType(runtimeFailure);
    let routine = new Routine(run, new Outcome(result, failure), block, false, null);
    routine.generic = new Parameter(conventionRead, generic, bound);
    const binding = frame.link.run(body);
    frame.link.item(new FunctionItem(binding, routine));
}
