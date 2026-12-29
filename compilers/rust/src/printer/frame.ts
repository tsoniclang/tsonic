import { Error, is, type mut, type uint32 } from "@platform/core";
import { decimal } from "../platform/format.js";
import { Invoke } from "../tree/expression.js";
import {
    type PinnedFrame,
    directSequence,
    immediateTask,
    pinAsyncSequence,
    pinSequence,
    runningLocal,
    runningIndependent,
} from "../tree/statement.js";
import type { Tree } from "../tree/tree.js";
import { expression } from "./code.js";
import { taskResult } from "./types.js";
import { binding } from "./names.js";

import type { Writer } from "./writer.js";

export function pinned(out: mut<Writer>, tree: Tree, row: PinnedFrame): void {
    const future = row.future;
    const index = decimal(row.target.position);
    const mode =
        row.mode === runningLocal
            ? out.direct
                ? directSequence
                : pinSequence
            : row.mode === runningIndependent && out.direct
              ? directSequence
              : row.mode;
    const yields = mode === pinSequence || mode === pinAsyncSequence;
    if (future === null) {
        if (mode === directSequence || mode === runningIndependent) {
            return;
        }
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
    if (mode === immediateTask && !manual) {
        out.text("let ");
    }
    if (manual) {
        out.text("unsafe { ");
    }
    out.text(binding(tree, row.target));
    out.text(manual ? ".write(" : " = ");
    if (mode === directSequence) {
        walkerInputs(out, tree, row);
    } else if (mode === immediateTask || mode === runningIndependent) {
        expression(out, tree, future);
        if (mode === immediateTask) {
            out.text(".await");
        }
    } else if (yields) {
        const call = tree.expressions.at(future);
        if (!is<Invoke>(call)) {
            throw new Error("Missing local producer call");
        }
        if (call.contract) {
            out.text("unsafe { tsonic_runtime::sequence::local::<_, _, ");
        } else {
            out.text("tsonic_runtime::sequence::local::<_, _, ");
        }
        out.text(mode === pinAsyncSequence ? "true" : "false");
        out.text(">(&mut pin");
        out.text(index);
        out.text(", &ready");
        out.text(index);
        out.text(", |items| crate::");
        out.text(call.item.module);
        out.text("::produce_");
        out.text(call.item.worker);
        out.text("(items");
        for (let i: uint32 = 0; i < call.inputs.count; i += 1) {
            out.text(", ");
            expression(out, tree, tree.expressions.item(call.inputs, i));
        }
        out.text(call.contract ? ")) }" : "))");
    } else {
        out.text("tsonic_runtime::task::local(&mut pin");
        out.text(index);
        out.text(", ");
        expression(out, tree, future);
        taskResult(out, row.release, true);
    }
    if (manual) {
        out.text(") }");
    }
    out.text(";");
}

function walkerInputs(out: mut<Writer>, tree: Tree, row: PinnedFrame): void {
    const future = row.future;
    if (future === null) {
        throw new Error("Expected a direct synchronous maker");
    }
    const call = tree.expressions.at(future);
    if (!is<Invoke>(call)) {
        throw new Error("Missing synchronous producer inputs");
    }
    out.text("tsonic_runtime::sequence::Direct::Live(crate::");
    out.text(call.item.module);
    out.text("::Walk_");
    out.text(call.item.worker);
    out.text("(");
    for (let i: uint32 = 0; i < call.inputs.count; i += 1) {
        if (i !== 0) {
            out.text(", ");
        }
        expression(out, tree, tree.expressions.item(call.inputs, i));
    }
    out.text("))");
}
