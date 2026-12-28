import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { Fillers } from "@core/bodies/fillers";
import type { Body } from "@core/bodies/body";
import type { Verified } from "@core/bodies/verified";
import { ClosureBuild } from "@core/operations/build";
import { Call } from "@core/operations/call";
import { boundReceiver, boundExclusiveGuard, boundFresh } from "@source/external";
import { argument, buildAt, functionSource } from "@program/rows/function-source";
import type { OperationRow } from "@core/operations/operation";
import type { ExternalKey, InstanceKey } from "@core/storage/key";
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
            const conversion = links.conversion(link, j);
            const bound = row.rules.input(j).bound;
            const input = program.input(program.at(row.signature.inputs, j));
            const fresh = bound !== null && bound.same(boundFresh);
            if (fresh !== (conversion === "fresh")) {
                return new Refusal("RUST_LINK", "A fresh region needs a matching native callback", siteOf(program, row.origin));
            }
            if (fresh) layout.environments.token(program.types.parameterType(input.type, 0));
            if (bound !== null && bound.same(boundExclusiveGuard) && conversion !== "&mut") {
                return new Refusal("RUST_LINK", "An exclusive guard needs a mutable native reference", siteOf(program, row.origin));
            }
            const job = bound !== null && bound.same(boundReceiver);
            if (job !== (conversion === "job")) {
                return new Refusal("RUST_LINK", "A bounded job needs the matching native input and receiver region", siteOf(program, row.origin));
            }
            if (job) {
                const token = program.input(program.at(row.signature.inputs, 0));
                layout.environments.token(token.type);
                inputs.insert(key.position, j, 2);
                continue;
            }
            if (conversion !== once) continue;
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
            const mode = inputs.lookup(target.position, i);
            if (mode === null) continue;
            const value = argument(code.body.rows, op, i);
            if (mode === 2) {
                const fillers = new Fillers(code.body);
                const source = functionSource(program.rows, code.body.rows, fillers, value);
                if (is<Id<OperationRow>>(source)) {
                    markJob(program, layout, body, source, fillers);
                    continue;
                }
                if (is<Id<InstanceKey>>(source)) {
                    if (is<Id<Slot>>(value)) layout.environments.namedJobs.insert(body, value.position, source.position);
                    continue;
                }
                return new Refusal("RUST_LINK", "A forwarded bounded job needs its checked supplier at the invocation", siteOf(program, row.origin));
            }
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

// Every whole-value transfer of this supplier has the same carrier.
// Do not reconstruct a producer from the preceding instruction.
function markJob(program: Program, layout: mut<Layout>, body: uint32, source: Id<OperationRow>, fillers: Fillers): void {
    const code: borrow<Verified> = layout.selection.bodies.code(program, body);
    const build = buildAt(code.body.rows, source);
    const closure = layout.selection.bodies.closure(build.body);
    for (let i: uint32 = 0; i < code.body.slotCount(); i += 1) {
        const slot = new Id<Slot>(i);
        if (!program.types.kind(code.body.slot(slot).type).same(kindCallable)) continue;
        const supplier = functionSource(program.rows, code.body.rows, fillers, slot);
        if (is<Id<OperationRow>>(supplier) && supplier.position === source.position) {
            layout.environments.scoped(body, i, closure);
        }
    }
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
