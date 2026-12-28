import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { Fillers } from "@core/bodies/fillers";
import type { Body } from "@core/bodies/body";
import type { Verified } from "@core/bodies/verified";
import { ClosureBuild } from "@core/operations/build";
import { Call } from "@core/operations/call";
import type { ExternalKey } from "@core/storage/key";
import { isTemporary, type Slot } from "@core/storage/slot";
import { is, type borrow, type mut, type uint32 } from "@platform/core";
import { type List, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf } from "@program/targets/refusal";
import { kindChar, kindBoolean, kindCallable, kindVoid } from "@types/domains/domains";
import type { Link, Links, Providers } from "./links.js";
import type { Layout } from "../layout/layout.js";

export const once = "once(direct)";

// Only this selected call consumes the temporary. The function type
// itself may also have other inhabitants that need a stored handle.
export function callbacks(program: Program, layout: mut<Layout>, providers: Providers,
    rows: List<Link | string>, links: Links): Refusal | null {
    let inputs = new PairIndex();
    for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
        const link = rowAt(rows, i);
        if (is<string>(link)) continue;
        const key = providers.externals.at(i);
        const row = program.external(key);
        for (let j: uint32 = 0; j + 1 < link.count; j += 1) {
            if (links.conversion(link, j) !== once) continue;
            const input = program.input(program.at(row.signature.inputs, j));
            const calls = row.rules.input(j).calls;
            if (!input.content.owned() || !program.types.kind(input.type).same(kindCallable) ||
                !calls.foreign || calls.overlapping || program.types.parameterCount(input.type) !== 0) {
                return new Refusal("RUST_LINK", "Expected one owned foreign call", siteOf(program, row.origin));
            }
            inputs.insert(key.position, j, 1);
        }
    }
    if (inputs.count() === 0) return null;
    for (let body: uint32 = 0; body < layout.selection.bodies.count; body += 1) {
        if (!layout.selection.index.body(body)) continue;
        const issue = inspect(program, layout, body, inputs);
        if (issue !== null) return issue;
    }
    return null;
}

function inspect(program: Program, layout: mut<Layout>, body: uint32, inputs: PairIndex): Refusal | null {
    const code: borrow<Verified> = layout.selection.bodies.code(program, body);
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const row = code.body.row(id);
        const op = row.operation;
        if (!is<Call>(op)) continue;
        const target = op.target;
        if (!is<Id<ExternalKey>>(target)) continue;
        for (let i: uint32 = 0; i < op.inputs.count; i += 1) {
            if (inputs.lookup(target.position, i) === null) continue;
            const value = code.body.taken(code.body.at(op.inputs, i));
            if (is<Id<Slot>>(value) && isTemporary(code.body.slot(value))) {
                const fillers = new Fillers(code.body);
                const build = fillers.only(value);
                if (is<ClosureBuild>(build) && direct(program, layout, build)) {
                    layout.environments.transfer(body, value.position, layout.selection.bodies.closure(build.body));
                    continue;
                }
            }
            return new Refusal("RUST_LINK", "A native one-shot callback needs a direct nonfailing closure with independent scalar captures",
                siteOf(program, row.origin));
        }
    }
    return null;
}

function direct(program: Program, layout: Layout, build: ClosureBuild): boolean {
    const closure = program.closure(build.body);
    const body = layout.selection.bodies.closure(build.body);
    if (!layout.selection.index.body(body) || layout.selection.failures.body(body)) return false;
    if (closure.form.waits || closure.form.yields || !closure.signature.content.owned()) return false;
    const result = program.types.kind(closure.signature.result);
    if (!result.numeric() && !result.same(kindChar) && !result.same(kindBoolean) && !result.same(kindVoid)) return false;
    const code: borrow<Body> = closure.code.body;
    for (let i: uint32 = 0; i < code.captures.count; i += 1) {
        const slot = code.slot(code.at(code.captures, i));
        const kind = program.types.kind(slot.type);
        if (!slot.content.owned() || (!kind.numeric() && !kind.same(kindChar) && !kind.same(kindBoolean)) || layout.releasing.has(slot.type)) return false;
    }
    return true;
}
