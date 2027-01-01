import type { Selection } from "@program/targets/publication/select";
import type { External } from "@program/rows/boundary";
import { valueExecutor } from "../layout/driver.js";
import { boundReceiver, boundFresh } from "@source/external";
import { PairIndex } from "@base/identity/pair-index";
import { Id } from "@base/identity/id";
import type { ClosureId, ClosureKey, ExternalKey } from "@core/storage/key";
import { Call, type ExpressionKind, FunctionValue } from "@core/bodies/expressions";
import type { Suspension, Use } from "@program/targets/control/events";
import {
    Host,
    Ordinary,
    type Invocation,
    type SelectedBody,
    type Signature,
    type Target,
} from "@program/targets/control/bodies";
import { type borrow, is, move, type mut, type uint32 } from "@platform/core";
import { type List, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf } from "@program/targets/refusal";
import { kindBoolean, kindChar, kindCallable, kindString, kindVoid } from "@types/domains/domains";
import type { Link, Links, Providers } from "./links.js";
import type { Layout } from "../layout/layout.js";

export const once = "once(direct)";

// Send and a static lifetime describe a representation. Only this
// particular input's contract can authorize a worker invocation.
export function workerContract(row: External, index: uint32): boolean {
    if (index >= row.signature.inputs.count) {
        return false;
    }
    const rule = row.rules.input(index);
    const executor = rule.executor;
    return (
        executor !== null &&
        executor.fresh &&
        rule.retained &&
        rule.calls.later &&
        rule.calls.foreign &&
        !rule.calls.overlapping
    );
}

// Only this selected call consumes the temporary. The function type
// itself may also have other inhabitants that need a stored handle.
export function callbacks(
    program: Program,
    layout: mut<Layout>,
    providers: Providers,
    rows: List<Link | null>,
    links: Links,
): Refusal | null {
    let inputs = new PairIndex();
    for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
        const link = rowAt(rows, i);
        if (link === null) {
            continue;
        }
        const key = providers.externals.at(i);
        const row = program.external(key);
        for (let j: uint32 = 0; j + 1 < link.count; j += 1) {
            const conversion = links.conversion(link, j);
            const bound = row.rules.input(j).bound;
            const input = program.input(program.at(row.signature.inputs, j));
            if (conversion === "&" && program.types.kind(input.type).same(kindString)) {
                layout.requireString(key, j);
            }
            const fresh = bound !== null && bound.same(boundFresh);
            if (fresh !== (conversion === "fresh")) {
                return new Refusal(
                    "RUST_LINK",
                    "A fresh region needs a matching native callback",
                    siteOf(program, row.origin),
                );
            }
            if (fresh) {
                layout.environments.token(program.types.parameterType(input.type, 0));
            }
            const job = bound !== null && bound.same(boundReceiver);
            if (job !== (conversion === "job")) {
                return new Refusal(
                    "RUST_LINK",
                    "A bounded job needs the matching native input and receiver region",
                    siteOf(program, row.origin),
                );
            }
            if (job) {
                const token = program.input(program.at(row.signature.inputs, 0));
                layout.environments.token(token.type);

                continue;
            }
            if (conversion !== once && conversion !== "worker" && conversion !== "boxed-once") {
                continue;
            }
            const calls = row.rules.input(j).calls;
            if (
                !input.content.owned() ||
                !program.types.kind(input.type).same(kindCallable) ||
                calls.foreign !== (conversion !== "boxed-once") ||
                calls.overlapping ||
                program.types.parameterCount(input.type) !== 0
            ) {
                return new Refusal(
                    "RUST_LINK",
                    "Expected one owned call with matching thread evidence",
                    siteOf(program, row.origin),
                );
            }
            if (conversion === once) {
                inputs.insert(key.position, j, 0);
                continue;
            }
            const form = layout.arrow(program, input.type);
            if (!form.consumes || !program.types.kind(program.types.resultType(input.type)).same(kindVoid)) {
                return new Refusal(
                    "RUST_LINK",
                    "Expected a consuming action returning void",
                    siteOf(program, row.origin),
                );
            }
            // The fresh entry and a local retirement both transfer the
            // actual supplier. An unrelated inhabitant of the same type
            // can need a caller at invocation or at release.
            if (form.executor !== null || valueExecutor(layout.selection, input.type)) {
                layout.environments.retainIndependent(input.type);
            }
            if (conversion === "boxed-once") {
                continue;
            }
            if (
                !form.sent ||
                !workerContract(row, j) ||
                link.count !== 2 ||
                link.unsafe() ||
                link.error !== "failure" ||
                link.waits ||
                row.rules.effects.needsExecutor
            ) {
                return new Refusal(
                    "RUST_LINK",
                    "Expected a single consuming Send job with its own execution and failure result",
                    siteOf(program, row.origin),
                );
            }
        }
    }
    if (inputs.count() === 0) {
        return null;
    }
    let found = new PairIndex();
    const issue = transfers(layout, inputs, found);
    layout.environments.transfers = move(found);
    return issue;
}

function direct(layout: Layout, id: ClosureId): boolean {
    const number = layout.selection.facts.bodies.closure(id);
    if (!layout.selection.facts.index.body(number) || layout.environments.mutates(id)) {
        return false;
    }
    const body = layout.selection.body(number, new Host());
    const signature: borrow<Signature> = body.signature;
    if (
        !is<Ordinary>(body.form) ||
        signature.fails ||
        !signature.result.mode.owned() ||
        layout.selection.facts.needsExecutor(number)
    ) {
        return false;
    }
    const result = layout.program.types.kind(signature.result.type);
    if (!result.numeric() && !result.same(kindChar) && !result.same(kindBoolean) && !result.same(kindVoid)) {
        return false;
    }
    const captures = layout.selection.environment(id);
    for (let i: uint32 = 0; i < rowCount(captures); i += 1) {
        const capture = rowAt(captures, i);
        const kind = layout.program.types.kind(capture.type);
        if (
            !capture.content.owned() ||
            layout.releasing.has(capture.type) ||
            (!kind.numeric() && !kind.same(kindChar) && !kind.same(kindBoolean))
        ) {
            return false;
        }
    }
    return true;
}

function transfer(
    layout: Layout,
    body: SelectedBody,
    call: Call<Use, Invocation>,
    input: uint32,
    found: mut<PairIndex>,
): boolean {
    const use = rowAt(call.inputs, input);
    const written: borrow<ExpressionKind<Use, Invocation, Suspension>> = body.expression(use.expression).kind;
    const suppliers = rowAt(call.target.suppliers, input);
    if (
        !is<FunctionValue<Use>>(written) ||
        !is<Id<ClosureKey>>(written.functionId) ||
        suppliers === null ||
        rowCount(suppliers) !== 1
    ) {
        return false;
    }
    const id = written.functionId;
    const supplier = rowAt(suppliers, 0);
    if (
        supplier.invocation !== layout.selection.facts.bodies.closure(id) ||
        supplier.callExecutor ||
        supplier.endExecutor ||
        !direct(layout, id)
    ) {
        return false;
    }
    found.insert(id.position, 0, 0);
    return true;
}

function checkInputs(
    layout: Layout,
    body: SelectedBody,
    inputs: PairIndex,
    call: Call<Use, Invocation>,
    found: mut<PairIndex>,
): boolean {
    const target: borrow<Target> = call.target.target;
    if (!is<Id<ExternalKey>>(target)) {
        return true;
    }
    const first: uint32 = call.receiver === null ? 0 : 1;
    for (let i: uint32 = 0; i < rowCount(call.inputs); i += 1) {
        if (inputs.lookup(target.position, first + i) !== null && !transfer(layout, body, call, i, found)) {
            return false;
        }
    }
    return true;
}

function transfers(layout: Layout, inputs: PairIndex, found: mut<PairIndex>): Refusal | null {
    const selection: borrow<Selection> = layout.selection;
    const host = new Host();
    for (let i: uint32 = 0; i < selection.facts.bodies.count; i += 1) {
        if (!selection.facts.index.body(i)) {
            continue;
        }
        const body = selection.body(i, host);
        for (let j: uint32 = 0; j < body.expressionCount(); j += 1) {
            const row = body.expression(body.expressionRef(j));
            const call: borrow<ExpressionKind<Use, Invocation, Suspension>> = row.kind;
            if (!is<Call<Use, Invocation>>(call)) {
                continue;
            }
            if (!checkInputs(layout, body, inputs, call, found)) {
                return new Refusal(
                    "RUST_LINK",
                    "A native one-shot callback needs a direct nonfailing closure with independent scalar captures",
                    row.site,
                );
            }
        }
    }
    return null;
}
