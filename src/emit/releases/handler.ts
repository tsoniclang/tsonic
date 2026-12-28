import { IdList } from "@base/identity/list";
import type { mut } from "@platform/core";
import { runtimeUnreached } from "../../runtime/catalog.js";
import { Evaluate, Handler, Protect, type Statement } from "../../tree/statement.js";
import { invoke0, reference } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";

// An erased native signature may allow a failure that the checked edge excludes.
export function infallible(frame: mut<Frame>, body: IdList<Statement>): void {
    const abort = frame.link.runtime(runtimeUnreached);
    const callee = reference(frame.link.tree, abort);
    const stop = invoke0(frame.link.tree, callee);
    let impossible = new IdList<Statement>();
    impossible.append(frame.link.tree.addStatement(new Evaluate(stop, true)));
    const handler = new Handler(null, frame.link.tree.block(impossible));
    const block = frame.link.tree.block(body);
    frame.statement(new Protect(block, handler, null));
}
