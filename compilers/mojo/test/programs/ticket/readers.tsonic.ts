import type { Program } from "@program/rows/program";
import { Id } from "@base/identity/id";
import { OutputOrder, selectExports } from "../../../src/selection/exports.js";
import { FunctionLinks } from "../../../src/selection/links.js";
import { MojoOptions } from "../../../src/project/options.js";
import { Refusal } from "@program/targets/refusal";
import { late, nesting, Site } from "@program/reads/nesting";
import { project, type Retained } from "@program/targets/control/releases";
import { createList, rowAt, rowCount } from "@platform/list";
import { type Action, RunEnd, Possible, type Start, Suspend, frameValue, frameError } from "@core/bodies/release";
import type { OperationRow } from "@core/operations/operation";
import type { Verified } from "@core/bodies/verified";
import { type borrow, is, type uint32 } from "@platform/core";
import { following, pauses, readSlot } from "../../../src/emit/slots/access.js";
import { Handlers } from "../../../src/layout/raising.js";
function stores(code: Verified, expected: uint32): boolean {
    let ends: uint32 = 0;
    for (let i: uint32 = 0; i < code.actionCount(); i += 1) {
        const work = code.action(new Id<Action>(i)).work;
        if (is<RunEnd>(work)) {
            ends += 1;
        }
    }
    if (ends !== expected) {
        return false;
    }
    for (let i: uint32 = 0; i < code.startCount(); i += 1) {
        const id = new Id<Start>(i);
        if (!is<Suspend>(code.start(id).site) || !is<Possible>(code.answer(id))) {
            continue;
        }
        const frame = code.frame(id);
        const child = frame.outstanding;
        const deliveries = frame.deliveries;
        return (
            child !== null &&
            child.position === 4 &&
            is<Possible>(code.answer(frame.close)) &&
            deliveries.count === 2 &&
            code.delivery(code.at(deliveries, 0)).kind.same(frameValue) &&
            code.delivery(code.at(deliveries, 1)).kind.same(frameError)
        );
    }
    return false;
}

export function effects(program: Program, expected: uint32): boolean {
    let options = new MojoOptions();
    options.select(0);
    const selection = selectExports(program, options.entries);
    if (is<Refusal>(selection) || rowCount(selection.entries) !== 1) {
        return false;
    }
    const output = new OutputOrder(program, selection);
    if (output.bodies.count() !== expected - 1 || output.externals.count() !== expected + 2) {
        return false;
    }
    const body = selection.bodies.instance(rowAt(selection.entries, 0).instance);
    const code: borrow<Verified> = selection.bodies.code(program, body);
    const kept = createList<Retained>();
    const projection = project(program, selection.bodies, body, kept);
    if (!projection.work(new Id<Action>(0))) {
        return false;
    }
    const handlers = new Handlers(program, new FunctionLinks(program, options.links).calls(), selection, body);
    const tick = new Id<OperationRow>(10);
    const wait = new Id<OperationRow>(11);
    const next = following(code, tick);
    if (next === null || !next.same(wait) || pauses(code, tick) || !pauses(code, wait)) {
        return false;
    }
    const uses = code.uses(wait);
    const placements = nesting(code, late);
    if (placements.spares(tick) || placements.spares(wait)) {
        return false;
    }
    const input = placements.at(new Site(wait, 0));
    if (input !== null && !input.producer.same(tick)) {
        return false;
    }
    const operand = readSlot(code, code.use(code.at(uses, 0)));
    if (operand === null || operand.position !== 4) {
        return false;
    }
    return (
        stores(code, expected) &&
        selection.failures.body(body) &&
        code.fails(new Id<OperationRow>(8)) &&
        !code.fails(new Id<OperationRow>(10)) &&
        code.fails(new Id<OperationRow>(11)) &&
        !handlers.enters(new Id<OperationRow>(0))
    );
}
