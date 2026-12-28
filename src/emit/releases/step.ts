import { Cleanup, type Field } from "@core/storage/layout";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { is, move, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import { UnsafeCell } from "@types/rows/carrier";
import { kindArray, kindList, kindMutex, kindShared, produces } from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { fieldAt, fieldRun, fieldName } from "../../layout/class.js";
import { plainType } from "../../layout/shape.js";
import { insideOf } from "../../layout/step.js";
import { dispatched, onlyArm, tagged } from "../../layout/union.js";
import { concat, decimal } from "../../platform/format.js";
import { runtimeAddressof, runtimeDeferarm, runtimeDroparm, runtimeEndvalue, runtimeFailure, runtimeForget, runtimeReleases, runtimeStartshared, runtimeSteparray, runtimeStepbox, runtimeSteplist,
    runtimeStepmap, runtimeStepmaybe, runtimeStepmaybebox, runtimeStepshared, runtimeTakefrom, runtimeUnionarm } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import type { Block } from "../../tree/block.js";
import { FunctionItem } from "../../tree/item.js";
import { absent } from "../../tree/literal.js";
import { operatorEqual, operatorIs } from "../../tree/operator.js";
import { Routine } from "../../tree/routine.js";
import { Evaluate, Handler, If, Inferred, jumpBreak, Protect, Return, type Statement, Variable, While } from "../../tree/statement.js";
import { Parameter, conventionChange, conventionOwn, Outcome } from "../../tree/type.js";
import { applied, applied2, runtimeCall, runtimeCall2 } from "../adapters/apply.js";
import { negated } from "../control/control.js";
import { containerRelease, endCell, ending, hooked, released, releaseProducer, stepRelease, usesCell } from "./ending.js";
import { binary, type ExpressionId, integer, invoke1, invoke2, member, method0, method1, reference, take, typeValue } from "../frame/expression.js";
import { hidden } from "../adapters/hidden.js";
import type { Link } from "../frame/link.js";
import { still } from "../slots/moved.js";
import { add, call, Step } from "./stepped.js";
import { armType, loopParameter, valueType } from "../types/typing.js";
import { fieldChoice, itemName } from "../values/fields.js";
import { owningRelease } from "./pending.js";
import { armBranch } from "../types/variant.js";

const runner = "runsteps";
// The same for types whose release needs the loop.
const loopedRunner = "runlooped";

function stepName(number: uint32): string { return concat("step_", decimal(number)); }

// Whether the output releases values of the type by steps.
// A type in a signature can have layout alone, with no consuming site.
function used(link: Link, type: TypeId): boolean { return link.layout.demand.release(type) && link.names.structs.uses(type); }

// The fields that Mojo would release by itself end before the last planned one.
function drops(step: mut<Step>, statements: mut<IdList<Statement>>): void {
    const count = fieldRun(step.link.program, step.type).count;
    for (let position: uint32 = 0; position < count; position += 1) {
        const field: Field = fieldAt(step.link.program, step.type, position);
        if (!field.content.owned() || plainType(step.link.program, field.type) || step.link.layout.releasing.has(field.type)) continue;
        const place = step.place();
        const inside = member(step.link.tree, place, fieldName(step.link.program, step.type, field.name));
        step.end(statements, field.type, inside);
    }
}

// The parts of a class or a record: the hook, then each planned field, the last one first.
function parts(step: mut<Step>): List<Block> {
    let blocks = createList<Block>();
    const cleanup = step.link.program.cleanup(step.type);
    const hook = is<Cleanup>(cleanup) ? cleanup.hook : null;
    if (hook !== null && step.link.names.reached(hook)) {
        let statements = new IdList<Statement>();
        const place = step.place();
        const value = hooked(step.link, hook, place, step.loop);
        call(step.link, statements, value);
        appendRow(blocks, step.link.tree.block(statements));
    }
    let last = new IdList<Statement>();
    drops(step, last);
    let first = true;
    for (let position = fieldRun(step.link.program, step.type).count; position > 0; position -= 1) {
        const field: Field = fieldAt(step.link.program, step.type, position - 1);
        const type = field.type;
        if (!field.content.owned() || !step.link.layout.releasing.has(type)) continue;
        if (last.count() !== 0 && !first) {
            appendRow(blocks, step.link.tree.block(last));
            last.clear();
        }
        first = false;
        const place = step.place();
        const inside = member(step.link.tree, place, fieldName(step.link.program, step.type, field.name));
        step.end(last, type, inside);
    }
    if (last.count() !== 0) appendRow(blocks, step.link.tree.block(last));
    return move(blocks);
}

// if releases.part == 0: releases.again(1); … else: …
function branches(step: mut<Step>, blocks: List<Block>): IdList<Statement> {
    let rest: Block | null = null;
    for (let position = rowCount(blocks); position > 0; position -= 1) {
        const block = rowAt(blocks, position - 1);
        if (position === rowCount(blocks)) {
            rest = block;
            continue;
        }
        let statements = new IdList<Statement>();
        const list = step.list();
        const next = integer(step.link.tree, position);
        const again = method1(step.link.tree, list, "again", next);
        call(step.link, statements, again);
        for (let row: uint32 = 0; row < block.count; row += 1) {
            const statement = step.link.tree.statement(block, row);
            add(step.link, statements, statement);
        }
        const yes = step.link.tree.block(statements);
        const other = step.list();
        const part = member(step.link.tree, other, "part");
        const number = integer(step.link.tree, position - 1);
        const test = binary(step.link.tree, operatorEqual, part, number);
        let outer = new IdList<Statement>();
        add(step.link, outer, new If(test, yes, rest));
        rest = step.link.tree.block(outer);
    }
    let result = new IdList<Statement>();
    for (let row: uint32 = 0; rest !== null && row < rest.count; row += 1) {
        const statement = step.link.tree.statement(rest, row);
        add(step.link, result, statement);
    }
    return move(result);
}

// The arm that is there.
function arms(step: mut<Step>): IdList<Statement> {
    let result = new IdList<Statement>();
    let chain: If | null = null;
    for (let position = step.link.program.types.memberCount(step.type); position > 0; position -= 1) {
        const arm = step.link.program.types.member(step.type, position - 1);
        if (step.link.layout.bitsOnly(arm)) continue;
        const union = step.place();
        let one = new IdList<Statement>();
        if (fieldChoice(step.link, step.type)) {
            const field = member(step.link.tree, union, itemName(arm));
            if (step.link.layout.steps.at(arm) !== null) {
                const place = method0(step.link.tree, field, "value");
                if (step.link.layout.boxes.has(arm)) step.each(one, runtimeStepbox, place, arm);
                else step.end(one, arm, place);
            } else {
                let value = method0(step.link.tree, field, "take");
                if (step.link.layout.boxes.has(arm)) value = method0(step.link.tree, value, "take");
                const end = ending(step.link, arm, value, step.loop);
                add(step.link, one, end);
            }
        } else {
            const words = member(step.link.tree, union, "words");
            const inside = armType(step.link, arm);
            if (step.link.layout.releasing.has(arm)) {
                const list = step.list();
                const deferred = applied2(step.link, runtimeDeferarm, inside, words, list);
                call(step.link, one, deferred);
                const place = applied(step.link, runtimeUnionarm, inside, words);
                if (step.link.layout.boxes.has(arm)) step.each(one, runtimeStepbox, place, arm);
                else step.end(one, arm, place);
            } else {
                const drop = applied(step.link, runtimeDroparm, inside, words);
                call(step.link, one, drop);
            }
        }
        const tag = member(step.link.tree, union, "tag");
        const yes = step.link.tree.block(one);
        chain = armBranch(step.link, arm, tag, yes, chain);
    }
    if (chain !== null) add(step.link, result, chain);
    return move(result);
}

// Take the single inline payload for a mutex or interior cell.
function inlinePayload(step: mut<Step>): IdList<Statement> {
    let result = new IdList<Statement>();
    const place = step.place();
    const inside = member(step.link.tree, place, "value");
    const type = step.link.program.types.argument(step.type, 0);
    step.end(result, type, inside);
    return move(result);
}

// takefrom(place).release(loop)
function produced(step: mut<Step>): IdList<Statement> {
    let result = new IdList<Statement>();
    const place = step.place();
    const value = runtimeCall(step.link, runtimeTakefrom, place);
    const end = releaseProducer(step.link, value, step.loop);
    step.call(result, end);
    return move(result);
}

// endvalue(takefrom(place)): what ends by its own destructor.
function whole(step: mut<Step>): IdList<Statement> {
    let result = new IdList<Statement>();
    const place = step.place();
    const value = runtimeCall(step.link, runtimeTakefrom, place);
    const end = runtimeCall(step.link, runtimeEndvalue, value);
    step.call(result, end);
    return move(result);
}

// What the step of this type does.
function content(step: mut<Step>): IdList<Statement> {
    if (usesCell(step.link, step.type)) {
        let result = new IdList<Statement>();
        const place = step.place();
        const value = runtimeCall(step.link, runtimeTakefrom, place);
        const end = endCell(step.link, step.type, value, step.loop);
        step.call(result, end);
        return move(result);
    }
    if (step.link.layout.releasing.whole(step.type)) return whole(step);
    const carrier = step.link.program.types.carrier(step.type);
    if (carrier !== null) return is<UnsafeCell>(carrier.kind) ? inlinePayload(step) : whole(step);
    if (step.link.program.types.kind(step.type).same(kindMutex)) return inlinePayload(step);
    if (dispatched(step.link.program.types.kind(step.type))) return hidden(step);
    if (produces(step.link.program.types.kind(step.type))) return produced(step);
    if (tagged(step.link.program, step.type)) return arms(step);
    const inside = insideOf(step.link.program, step.type);
    if (inside === null) {
        const blocks = parts(step);
        return branches(step, blocks);
    }
    let result = new IdList<Statement>();
    const place = step.place();
    if (step.link.layout.steps.at(inside) === null) {
        const value = runtimeCall(step.link, runtimeTakefrom, place);
        const end = containerRelease(step.link, step.type, inside, value);
        call(step.link, result, end);
        return move(result);
    }
    const kind = step.link.program.types.kind(step.type);
    if (onlyArm(step.link.program, step.type) !== null) {
        const boxed = step.link.layout.boxes.has(inside);
        step.each(result, boxed ? runtimeStepmaybebox : runtimeStepmaybe, place, inside);
    } else if (kind.same(kindList)) step.each(result, runtimeSteplist, place, inside);
    else if (kind.same(kindArray)) step.each(result, runtimeSteparray, place, inside);
    else if (kind.same(kindShared)) step.each(result, runtimeStepshared, place, inside);
    else step.each(result, runtimeStepmap, place, inside);
    return move(result);
}

function releasesInput(link: mut<Link>, binding: Id<Binding>): IdList<Parameter> {
    let inputs = new IdList<Parameter>();
    const type = link.runtimeType(runtimeReleases);
    inputs.append(link.tree.parameters.add(new Parameter(conventionChange, binding, type)));
    return move(inputs);
}

function write(link: mut<Link>, name: string, inputs: IdList<Parameter>, throws: boolean, statements: IdList<Statement>): void {
    const binding = link.common(name);
    const error = throws ? link.runtimeType(runtimeFailure) : null;
    const parameters = link.tree.parameters.run(inputs);
    const body = link.tree.block(statements);
    link.item(new FunctionItem(binding, new Routine(parameters, new Outcome(null, error), body, false, null)));
}

// def step_1(mut releases: Releases) raises Failure
function writeStep(link: mut<Link>, type: TypeId, number: uint32): void {
    const releases = link.tree.bindings.add(new Binding("releases"));
    let inputs = releasesInput(link, releases);
    const loop = link.layout.releaseLooped(type) ? loopParameter(link, inputs) : null;
    let step = new Step(link, releases, type, loop);
    const statements = content(step);
    write(step.link, stepName(number), inputs, true, statements);
}

// Only a throwing type can leave an error. Forget the shell of a stack value even on failure.
function run(step: mut<Step>, work: ExpressionId, forget: ExpressionId | null): Statement {
    const name = step.link.common(step.loop === null ? runner : loopedRunner);
    const callee = reference(step.link.tree, name);
    const loop = step.loop;
    const started = loop === null ? invoke1(step.link.tree, callee, work) : invoke2(step.link.tree, callee, work, loop);
    const throws = step.link.layout.releasing.throws(step.type);
    if (throws && forget === null) return new Evaluate(started, true);
    let running = new IdList<Statement>();
    call(step.link, running, started);
    const body = step.link.tree.block(running);
    if (throws && forget !== null) {
        let end = new IdList<Statement>();
        call(step.link, end, forget);
        return new Protect(body, null, step.link.tree.block(end));
    }
    const nothing = new IdList<Statement>();
    return new Protect(body, new Handler(null, step.link.tree.block(nothing)), null);
}

function whenEmpty(step: mut<Step>, statements: mut<IdList<Statement>>, value: ExpressionId, end: ExpressionId | null): void {
    const none = step.link.tree.expressions.add(absent);
    const empty = binary(step.link.tree, operatorIs, value, none);
    let done = new IdList<Statement>();
    if (end !== null) call(step.link, done, end);
    add(step.link, done, new Return(null));
    const stop = step.link.tree.block(done);
    add(step.link, statements, new If(empty, stop, null));
}

// A root optional can transfer its payload directly. No step or block is pending for the empty shell.
function optionalEntry(step: mut<Step>, value: ExpressionId, inside: TypeId): IdList<Statement> {
    let statements = new IdList<Statement>();
    const owner = take(step.link.tree, value);
    const end = method0(step.link.tree, owner, "deinit_assert_empty");
    whenEmpty(step, statements, value, end);
    const inner = step.link.tree.bindings.add(new Binding("inner"));
    // The empty case exits before the payload moves out.
    const taken = method0(step.link.tree, value, "take");
    add(step.link, statements, new Inferred(inner, taken, false));
    call(step.link, statements, end);
    const item = reference(step.link.tree, inner);
    const given = still(step.link.program, inside) ? item : take(step.link.tree, item);
    const release = released(step.link, inside, given, step.loop);
    call(step.link, statements, release);
    return move(statements);
}

// The weak count of the strong owners stays with the work until the payload has ended.
function sharedEntry(step: mut<Step>, owner: ExpressionId, payload: uint32): IdList<Statement> {
    let statements = new IdList<Statement>();
    const number = integer(step.link.tree, payload);
    const started = runtimeCall2(step.link, runtimeStartshared, owner, number);
    add(step.link, statements, new Inferred(step.releases, started, false));
    const work = step.list();
    whenEmpty(step, statements, work, null);
    // The empty case exits before accessing the work list.
    const list = method0(step.link.tree, work, "value");
    const statement = run(step, list, null);
    add(step.link, statements, statement);
    return move(statements);
}

// A type can need a step inside a larger traversal even when its own release is a direct call.
function entry(step: mut<Step>, held: ExpressionId, number: uint32): IdList<Statement> {
    let statements = new IdList<Statement>();
    const owner = still(step.link.program, step.type) ? held : take(step.link.tree, held);
    const inside = insideOf(step.link.program, step.type);
    if (usesCell(step.link, step.type)) {
        const end = endCell(step.link, step.type, owner, step.loop);
        call(step.link, statements, end);
        return move(statements);
    }
    if (step.link.layout.releasing.whole(step.type)) {
        const end = runtimeCall(step.link, runtimeEndvalue, owner);
        call(step.link, statements, end);
        return move(statements);
    }
    if (inside !== null) {
        const payload = step.link.layout.steps.at(inside);
        if (payload === null) {
            const end = containerRelease(step.link, step.type, inside, owner);
            call(step.link, statements, end);
            return move(statements);
        }
        if (step.link.program.types.kind(step.type).same(kindShared)) return sharedEntry(step, owner, payload);
        if (onlyArm(step.link.program, step.type) !== null && !step.link.layout.boxes.has(inside)) return optionalEntry(step, held, inside);
    }
    const at = runtimeCall(step.link, runtimeAddressof, held);
    const first = integer(step.link.tree, number);
    const list = step.link.runtimeType(runtimeReleases);
    const callee = typeValue(step.link.tree, list);
    const initial = invoke2(step.link.tree, callee, at, first);
    add(step.link, statements, new Variable(step.releases, list, initial));
    const work = step.list();
    const forget = runtimeCall(step.link, runtimeForget, owner);
    const statement = run(step, work, forget);
    add(step.link, statements, statement);
    if (!step.link.layout.releasing.throws(step.type)) call(step.link, statements, forget);
    return move(statements);
}

// def release_1(var value: Node) raises Failure
function writeRelease(link: mut<Link>, type: TypeId, number: uint32): void {
    const value = link.tree.bindings.add(new Binding("value"));
    const releases = link.tree.bindings.add(new Binding("releases"));
    const form = valueType(link, type);
    let inputs = new IdList<Parameter>();
    inputs.append(link.tree.parameters.add(new Parameter(conventionOwn, value, form)));
    const loop = link.layout.releaseLooped(type) ? loopParameter(link, inputs) : null;
    const held = reference(link.tree, value);
    const throws = link.layout.releasing.throws(type);
    let step = new Step(link, releases, type, loop);
    const statements = entry(step, held, number);
    write(step.link, stepRelease(number), inputs, throws, statements);
}

// def runsteps(mut releases: Releases) raises Failure: calls the step of each entry until nothing is left. With the loop it
// can call every step, and without it those that do not need it.
function writeRunner(link: mut<Link>, looped: boolean): void {
    const releases = link.tree.bindings.add(new Binding("releases"));
    let inputs = releasesInput(link, releases);
    const loop = looped ? loopParameter(link, inputs) : null;
    let rest: Block | null = null;
    for (let position = link.program.types.count(); position > 0; position -= 1) {
        const type = new Id<TypeRow>(position - 1);
        const number = link.layout.steps.at(type);
        const needs = link.layout.releaseLooped(type);
        if (number === null || !used(link, type) || link.names.structs.pending.has(type) || needs && !looped) continue;
        const list = reference(link.tree, releases);
        const name = link.common(stepName(number));
        const callee = reference(link.tree, name);
        let one = new IdList<Statement>();
        const stepped = loop !== null && needs ? invoke2(link.tree, callee, list, loop) : invoke1(link.tree, callee, list);
        call(link, one, stepped);
        const yes = link.tree.block(one);
        if (rest === null) {
            rest = yes;
            continue;
        }
        const step = member(link.tree, list, "step");
        const wanted = integer(link.tree, number);
        const test = binary(link.tree, operatorEqual, step, wanted);
        let outer = new IdList<Statement>();
        add(link, outer, new If(test, yes, rest));
        rest = link.tree.block(outer);
    }
    if (rest === null) return;
    const list = reference(link.tree, releases);
    const failure = link.tree.bindings.add(new Binding("failure"));
    const error = reference(link.tree, failure);
    const caught = take(link.tree, error);
    const failed = method1(link.tree, list, "fail", caught);
    let store = new IdList<Statement>();
    call(link, store, failed);
    let inside = new IdList<Statement>();
    const handler = new Handler(failure, link.tree.block(store));
    add(link, inside, new Protect(rest, handler, null));
    let statements = new IdList<Statement>();
    const advance = method0(link.tree, list, "advance");
    const done = negated(link.tree, advance);
    let stop = new IdList<Statement>();
    add(link, stop, jumpBreak);
    const end = link.tree.block(stop);
    add(link, inside, new If(done, end, null));
    const body = link.tree.block(inside);
    add(link, statements, new While(null, body));
    const finished = method0(link.tree, list, "finish");
    call(link, statements, finished);
    write(link, looped ? loopedRunner : runner, inputs, true, statements);
}

// The steps of all types of the output that have one, the function that calls them, and the release of a value from outside.
export function writeSteps(link: mut<Link>): void {
    let looped = false;
    let direct = false;
    for (let position: uint32 = 0; position < link.program.types.count(); position += 1) {
        const type = new Id<TypeRow>(position);
        const number = link.layout.steps.at(type);
        if (number === null || !used(link, type)) continue;
        if (link.names.structs.pending.has(type)) {
            owningRelease(link, type, number);
            continue;
        }
        if (link.layout.releaseLooped(type)) looped = true;
        else direct = true;
        writeStep(link, type, number);
        writeRelease(link, type, number);
    }
    if (direct) writeRunner(link, false);
    if (looped) writeRunner(link, true);
}
