import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { is, move, type mut, type uint32 } from "@platform/core";
import { runtimeUnreached } from "../../runtime/catalog.js";
import { Assign, Evaluate, Handler, Protect, type Statement, Variable } from "../../tree/statement.js";
import { invoke0, reference } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";

export function hoisted(frame: mut<Frame>, inside: IdList<Statement>): IdList<Statement> {
    let result = new IdList<Statement>();
    for (let position: uint32 = 0; position < inside.count(); position += 1) {
        const id: Id<Statement> = inside.at(position);
        const row = frame.link.tree.statementAt(id);
        if (!is<Variable>(row)) {
            result.append(id);
            continue;
        }
        frame.statement(new Variable(row.binding, row.type, null));
        const value = row.value;
        if (value === null) continue;
        const target = reference(frame.link.tree, row.binding);
        result.append(frame.link.tree.addStatement(new Assign(target, value)));
    }
    return move(result);
}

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
