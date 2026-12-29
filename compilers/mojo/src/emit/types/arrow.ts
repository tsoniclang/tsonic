import type { Parameter } from "../../tree/type.js";
import { IdList } from "@base/identity/list";
import type { Closure } from "@core/bodies/function";
import type { ClosureId } from "@core/storage/key";
import type { Verified } from "@core/bodies/verified";
import type { borrow, mut, uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Layout } from "../../layout/layout.js";
import { FunctionItem } from "../../tree/item.js";
import { activation } from "./activation.js";
import { captureCount, capturedInput, settleCaptures, writeEnvironment } from "./environment.js";
import { Frame } from "../frame/frame.js";
import type { Link } from "../frame/link.js";
import { writeBody } from "../routine.js";
import { Source } from "../frame/source.js";

// def add_closure(env: Pointer[add_captures[…], MutUnsafeAnyOrigin], n: Int32) raises Failure -> Int32
function writeCode(link: mut<Link>, program: Program, layout: Layout, id: ClosureId): void {
    const closure: borrow<Closure> = program.closure(id);
    const code: borrow<Verified> = closure.code;
    const host = link.gpu.host;
    const callee = host === null ? link.closure(id) : link.host(host);
    const body = layout.bodies.closure(id);
    if (link.names.frames.has(body)) {
        const waiting = activation(link, program, layout, body);
        return link.item(new FunctionItem(callee, waiting));
    }
    let source = new Source(program, layout, code, body);
    let frame = new Frame(link, code.body.slotCount());
    let extra = new IdList<Parameter>();
    if (captureCount(program, id) !== 0) {
        const pointer = capturedInput(frame.link, id, extra);
        settleCaptures(frame, source, id, pointer);
    }
    const routine = writeBody(frame, source, closure.signature.result, extra);
    link.item(new FunctionItem(callee, routine));
}

// An arrow of the program: what it captures, and its code.
export function writeClosure(link: mut<Link>, program: Program, layout: Layout, id: ClosureId): void {
    if (captureCount(program, id) !== 0) {
        writeEnvironment(link, id);
    }
    const body = layout.bodies.closure(id);
    if (program.kernels.deviceOnly(body)) {
        return;
    }
    for (let i: uint32 = 0; ; i += 1) {
        const host = link.names.variants.at(body, i);
        if (host === null && i !== 0) {
            break;
        }
        link.gpu.host = host;
        writeCode(link, program, layout, id);
        if (host === null) {
            break;
        }
    }
    link.gpu.host = null;
}
