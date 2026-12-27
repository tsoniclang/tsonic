import { Error, is, type mut, type uint32 } from "@platform/core";
import { decimal } from "../platform/format.js";
import { Invoke } from "../tree/expression.js";
import { type PinnedFrame, pinAsyncSequence, pinSequence, readyTask } from "../tree/statement.js";
import type { Tree } from "../tree/tree.js";
import { expression, taskResult } from "./code.js";
import { binding } from "./names.js";
import type { Writer } from "./writer.js";

export function pinned(out: mut<Writer>, tree: Tree, row: PinnedFrame): void {
    const future = row.future;
    const index = decimal(row.target.position);
    const yields = row.mode === pinSequence || row.mode === pinAsyncSequence;
    if (future === null) {
        if (yields) {
            out.text("let ready");
            out.text(index);
            out.text(" = core::cell::Cell::new(None);");
            out.line();
        }
        out.text("let mut pin");
        out.text(index);
        out.text(" = core::pin::pin!(None);");
        return;
    }
    const manual = tree.bindings.at(row.target).manual;
    if (manual) out.text("unsafe { ");
    out.text(binding(tree, row.target));
    out.text(manual ? ".write(" : " = ");
    if (yields) {
        const call = tree.expressions.at(future);
        if (!is<Invoke>(call)) throw new Error("Missing local producer call");
        out.text("unsafe { tsonic_runtime::sequence::local::<_, _, ");
        out.text(row.mode === pinAsyncSequence ? "true" : "false");
        out.text(">(&mut pin");
        out.text(index);
        out.text(", &ready");
        out.text(index);
        out.text(", |items| crate::");
        out.text(call.module);
        out.text("::produce_");
        out.text(call.name);
        out.text("(items");
        for (let i: uint32 = 0; i < call.inputs.count; i += 1) {
            out.text(", ");
            expression(out, tree, tree.expressions.item(call.inputs, i));
        }
        out.text(")) }");
    } else {
        if (row.mode === readyTask) out.text("tsonic_runtime::task::ready(");
        else {
            out.text("tsonic_runtime::task::local(&mut pin");
            out.text(index);
            out.text(", ");
        }
        expression(out, tree, future);
        taskResult(out, row.release, null, row.mode === readyTask);
    }
    if (manual) out.text(") }");
    out.text(";");
}
