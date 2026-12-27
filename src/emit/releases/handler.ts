import { IdList } from "@base/identity/list";
import type { ScopeExit, StartId } from "@core/bodies/release";
import type { ScopeId } from "@core/storage/marks";
import type { Verified } from "@core/bodies/verified";
import { type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Region } from "@program/targets/control/regions";
import { operatorEqual } from "../../tree/operator.js";
import { Finalized, If, Protect, type Statement } from "../../tree/statement.js";
import { binary, integer, reference } from "../frame/expression.js";
import type { Open, Routes } from "./routes.js";
import type { Frame } from "../frame/frame.js";
import { crossed } from "./tails.js";

function interval(code: Verified, scope: ScopeId, start: StartId): ScopeExit | null {
    const exits = code.exits(start);
    let empty: ScopeExit | null = null;
    for (let i: uint32 = 0; i < exits.count; i += 1) {
        const exit = code.exit(code.at(exits, i));
        if (!exit.scope.same(scope)) continue;
        const first = exit.first;
        const after = exit.after;
        if (first !== null && (after === null || !after.same(first))) return exit;
        empty = exit;
    }
    return empty;
}

// A native transfer carries its own destination. The variable distinguishes
// complete route cases when their scope actions differ.
export function needsCase(code: Verified, scope: ScopeId, region: Region): boolean {
    let first: ScopeExit | null = null;
    for (let i: uint32 = 0; i < rowCount(region.cases); i += 1) {
        const exit = interval(code, scope, rowAt(region.cases, i).starts.at(0));
        if (exit === null) continue;
        if (first === null) first = exit;
        else {
            const a = first.first;
            const b = exit.first;
            if (a === null ? b !== null : b === null || !a.same(b)) return true;
            const x = first.after;
            const y = exit.after;
            if (x === null ? y !== null : y === null || !x.same(y)) return true;
        }
    }
    return false;
}

export function protect(frame: mut<Frame>, routes: Routes, open: Open, region: Region, body: IdList<Statement>): void {
    let end = new IdList<Statement>();
    // The shared handler has no single source exit. Do not inherit the enclosing block's mark.
    const mark = frame.link.tree.current;
    frame.link.tree.from(0);
    for (let i: uint32 = 0; i < rowCount(region.cases); i += 1) {
        const row = rowAt(region.cases, i);
        // A failed end in this finally selects only enclosing scopes.
        if (open.state !== null && frame.labels.lookup(open.state.position, row.answer.route.position) === null) continue;
        const work = crossed(frame, routes, row.starts.at(0), open.scope);
        if (work.count() === 0) continue;
        if (open.state === null) {
            for (let j: uint32 = 0; j < work.count(); j += 1) end.append(work.at(j));
            break;
        }
        const selector = reference(frame.link.tree, open.state);
        const number = integer(frame.link.tree, row.answer.route.position);
        const test = binary(frame.link.tree, operatorEqual, selector, number);
        const block = frame.link.tree.block(work);
        end.append(frame.link.tree.addStatement(new If(test, block, null)));
    }
    frame.link.tree.from(mark);
    if (end.count() === 0) {
        for (let i: uint32 = 0; i < body.count(); i += 1) frame.include(body.at(i));
        return;
    }
    const inside = frame.link.tree.block(body);
    const last = frame.link.tree.block(end);
    frame.statement(new Protect(inside, new Finalized(last)));
}
