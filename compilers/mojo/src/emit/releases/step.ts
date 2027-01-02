import { Host } from "@program/targets/control/bodies";
import { concat, decimal } from "../../platform/format.js";
import { Specialize } from "../../tree/expression.js";
import {
    Intrinsic,
    intrinsicOrigin,
    intrinsicChangeOrigin,
    intrinsicAnyType,
    intrinsicNoneType,
} from "../../tree/intrinsic.js";
import type { Run } from "../../tree/run.js";
import { argumentLoans } from "../frame/origins.js";
import { Cleanup, type Field } from "@core/storage/layout";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Error, is, move, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import { carrierUnsafeCell } from "@types/rows/carrier";
import { kindArray, kindList, produces } from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { fieldAt, fieldRun } from "../../layout/class.js";
import { plainType } from "../../layout/shape.js";
import { insideOf } from "../../layout/step.js";
import { dispatched, onlyArm, tagged } from "../../layout/union.js";
import {
    runtimeAddressof,
    runtimeReleaseAction,
    runtimeHookOrigin,
    runtimeReleasePayload,
    runtimePayloadtype,
    runtimeEndvalue,
    runtimeFailure,
    runtimeForget,
    runtimeReleases,
    runtimeSteparray,
    runtimeStepbox,
    runtimeSteplist,
    runtimeStepmaybe,
    runtimeStepmaybebox,
    runtimeTakefrom,
} from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import type { Block } from "../../tree/block.js";
import { FunctionItem } from "../../tree/item.js";
import { absent } from "../../tree/literal.js";
import { operatorEqual, operatorIs } from "../../tree/operator.js";
import { Routine } from "../../tree/routine.js";
import { Evaluate, Handler, If, Inferred, Protect, Return, type Statement, Variable } from "../../tree/statement.js";
import {
    Associated,
    Parameter,
    TypeParameter,
    type Type,
    conventionRead,
    conventionChange,
    conventionOwn,
    Outcome,
} from "../../tree/type.js";
import { runtimeCall } from "../adapters/apply.js";
import {
    binary,
    type ExpressionId,
    integer,
    invoke0,
    invoke2,
    member,
    method0,
    method1,
    reference,
    take,
    typeValue,
    shown,
} from "../frame/expression.js";
import { containerRelease, ending, hooked, released, releaseProducer } from "./ending.js";
import { stepRelease } from "./input.js";
import { hidden } from "../adapters/hidden.js";
import type { Link } from "../frame/link.js";
import { still } from "../slots/moved.js";
import { add, call, Step, binderName, stepName } from "./stepped.js";
import { loopParameter, loopInput } from "../frame/arguments.js";
import { openInput, valueType, runtime1 } from "../types/typing.js";
import { itemName } from "../values/fields.js";
import { owningRelease } from "./pending.js";
import { armBranch } from "../types/variant.js";

// Whether the output releases values of the type by steps.
// A type in a signature can have layout alone, with no consuming site. The adapter
// of a native function ends the function value that it got.
function used(link: Link, type: TypeId): boolean {
    return (link.layout.demand.release(type) || link.layout.handed(type)) && link.names.structs.uses(type);
}

// The fields that Mojo would release by itself end before the last planned one.
function drops(step: mut<Step>, statements: mut<IdList<Statement>>): void {
    const count = fieldRun(step.link.program, step.type).count;
    for (let position: uint32 = 0; position < count; position += 1) {
        const field: Field = fieldAt(step.link.program, step.type, position);
        if (
            !field.content.owned() ||
            plainType(step.link.program, field.type) ||
            step.link.layout.releasing.has(field.type)
        ) {
            continue;
        }
        const place = step.place();
        const inside = member(step.link.tree, place, step.link.names.structs.field(step.type, field.name));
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
        if (!field.content.owned() || !step.link.layout.releasing.has(type)) {
            continue;
        }
        if (last.count() !== 0 && !first) {
            appendRow(blocks, step.link.tree.block(last));
            last.clear();
        }
        first = false;
        const place = step.place();
        const inside = member(step.link.tree, place, step.link.names.structs.field(step.type, field.name));
        step.end(last, type, inside);
    }
    if (last.count() !== 0) {
        appendRow(blocks, step.link.tree.block(last));
    }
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
        if (step.link.layout.bitsOnly(arm)) {
            continue;
        }
        const union = step.place();
        let one = new IdList<Statement>();
        const armField = itemName(step.link, step.type, arm);
        const field = member(step.link.tree, union, armField);
        if (step.link.layout.steps.at(arm) !== null) {
            const place = shown(step.link.tree, field, "value");
            if (step.link.layout.boxes.has(arm)) {
                step.each(one, runtimeStepbox, place, arm);
            } else {
                step.end(one, arm, place);
            }
        } else {
            let value = method0(step.link.tree, field, "take");
            if (step.link.layout.boxes.has(arm)) {
                value = method0(step.link.tree, value, "take");
            }
            const end = ending(step.link, arm, value, step.loop);
            add(step.link, one, end);
        }
        const tag = member(step.link.tree, union, "tag");
        const yes = step.link.tree.block(one);
        const code = step.link.names.families.tag(step.link.program, step.type, arm);
        chain = armBranch(step.link, code, tag, yes, chain);
    }
    if (chain !== null) {
        add(step.link, result, chain);
    }
    return move(result);
}

// Take the single inline payload for an interior cell.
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
    const end = releaseProducer(step.link, step.type, value, step.loop);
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
    if (step.link.layout.releasing.whole(step.type)) {
        return whole(step);
    }
    const carrier = step.link.program.types.carrier(step.type);
    if (carrier !== null) {
        return carrier.kind.same(carrierUnsafeCell) ? inlinePayload(step) : whole(step);
    }
    if (dispatched(step.link.program.types.kind(step.type))) {
        return hidden(step);
    }
    if (produces(step.link.program.types.kind(step.type))) {
        return produced(step);
    }
    if (tagged(step.link.program, step.type)) {
        return arms(step);
    }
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
    } else if (kind.same(kindList)) {
        step.each(result, runtimeSteplist, place, inside);
    } else if (kind.same(kindArray)) {
        step.each(result, runtimeSteparray, place, inside);
    } else {
        throw new Error("Expected an array, list or optional release");
    }
    return move(result);
}

function routine(
    link: mut<Link>,
    name: string,
    inputs: IdList<Parameter>,
    outcome: Outcome,
    statements: IdList<Statement>,
): FunctionItem {
    const binding = link.common(name);
    const parameters = link.tree.parameters.run(inputs);
    const body = link.tree.block(statements);
    return new FunctionItem(binding, new Routine(parameters, outcome, body, false, null));
}

function writesReceiver(link: Link, type: TypeId): boolean {
    const cleanup = link.program.cleanup(type);
    const hook = is<Cleanup>(cleanup) ? cleanup.hook : null;
    if (hook === null || !link.names.reached(hook)) {
        return false;
    }
    const body = link.layout.selected.body(hook.position, new Host());
    const receiver = body.signature.receiver;
    return receiver !== null && link.names.records.order(body).writesThrough.at(receiver.position) !== 0;
}

// Infer every origin from the actual payload and return a thin function with those arguments.
function writeBinder(step: mut<Step>, number: uint32, variables: Run<TypeParameter>): Run<TypeParameter> {
    const writable = writesReceiver(step.link, step.type);
    const payload = step.payload;
    const executor = step.executor;
    let statements = new IdList<Statement>();
    let args = new IdList<Type>();
    let bounds = new IdList<TypeParameter>();
    for (let i: uint32 = 0; i < variables.count; i += 1) {
        const id = step.link.tree.typeParameters.item(variables, i);
        const parameter = step.link.tree.typeParameters.at(id);
        const key = parameter.binding;
        const constraint = step.link.tree.types.at(parameter.constraint).name;
        const argument = step.link.plain(key);
        if (writable && is<Intrinsic>(constraint) && constraint.name === intrinsicOrigin.name) {
            // The named construction checks mutability. A type-only expression would skip it.
            const proof = step.link.tree.bindings.add(new Binding(concat("checked_", decimal(i))));
            const witness = runtime1(step.link, runtimeHookOrigin, argument);
            const make = typeValue(step.link.tree, witness);
            const checked = invoke0(step.link.tree, make);
            add(step.link, statements, new Inferred(proof, checked, false));
            step.link.tree.markUsed(proof);
            const owner = step.link.plain(proof);
            args.append(step.link.plain(new Associated(owner, "value")));
            const bound = step.link.plain(intrinsicChangeOrigin);
            bounds.append(step.link.tree.typeParameters.add(new TypeParameter(key, bound, null)));
        } else {
            args.append(argument);
            if (writable) {
                bounds.append(id);
            }
        }
    }
    const actual = step.link.tree.types.run(args);
    const binding = step.link.common(stepName(number));
    const callee = step.link.tree.addExpression(new Specialize(binding, actual));
    add(step.link, statements, new Return(callee));
    let inputs = new IdList<Parameter>();
    const token = step.link.tree.bindings.add(new Binding("payload"));
    const witness = runtime1(step.link, runtimeReleasePayload, payload);
    inputs.append(step.link.tree.parameters.add(new Parameter(conventionRead, token, witness)));
    const output = runtime1(step.link, runtimeReleaseAction, executor);
    let item = routine(step.link, binderName(number), inputs, new Outcome(output, null), statements);
    item.variables = variables;
    step.link.item(item);
    return writable ? step.link.tree.typeParameters.run(bounds) : variables;
}

// Steps that need no executor may run on either kind of traversal.
function writeStep(link: mut<Link>, type: TypeId, number: uint32): void {
    const looped = link.layout.releaseLooped(type);
    let vars = new IdList<TypeParameter>();
    let executor = link.plain(intrinsicNoneType);
    if (looped) {
        executor = loopInput(link).type;
    } else {
        const key = link.tree.bindings.add(new Binding("Executor"));
        const bound = link.plain(intrinsicAnyType);
        vars.append(link.tree.typeParameters.add(new TypeParameter(key, bound, null)));
        executor = link.plain(key);
    }
    const stored = valueType(link, type);
    const payload = argumentLoans(link, stored);
    const generics = vars.count() === 0 ? null : link.tree.typeParameters.run(vars);
    let variables = link.signature(generics);
    let step = new Step(link, type, executor, payload);
    if (!payload.same(stored) && variables !== null) {
        variables = writeBinder(step, number, variables);
    }
    let inputs = new IdList<Parameter>();
    const stack = runtime1(step.link, runtimeReleases, executor);
    inputs.append(step.link.tree.parameters.add(new Parameter(conventionChange, step.releases, stack)));
    if (looped) {
        step.loop = loopParameter(step.link, inputs);
    } else {
        const unused = step.link.tree.bindings.add(new Binding("executor"));
        inputs.append(step.link.tree.parameters.add(new Parameter(conventionRead, unused, executor)));
    }
    const statements = content(step);
    const error = step.link.runtimeType(runtimeFailure);
    let item = routine(step.link, stepName(number), inputs, new Outcome(null, error), statements);
    item.variables = variables;
    step.link.item(item);
}

// Only a throwing type can leave an error. Forget the shell of a stack value even on failure.
function run(step: mut<Step>, work: ExpressionId, forget: ExpressionId | null): Statement {
    const loop = step.loop ?? step.link.tree.addExpression(absent);
    const started = method1(step.link.tree, work, "run", loop);
    const throws = step.link.layout.releasing.throws(step.type);
    if (throws && forget === null) {
        return new Evaluate(started, true);
    }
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

function whenEmpty(
    step: mut<Step>,
    statements: mut<IdList<Statement>>,
    value: ExpressionId,
    end: ExpressionId | null,
): void {
    const none = step.link.tree.addExpression(absent);
    const empty = binary(step.link.tree, operatorIs, value, none);
    let done = new IdList<Statement>();
    if (end !== null) {
        call(step.link, done, end);
    }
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

// A type can need a step inside a larger traversal even when its own release is a direct call.
function entry(step: mut<Step>, held: ExpressionId, number: uint32): IdList<Statement> {
    let statements = new IdList<Statement>();
    const owner = still(step.link.program, step.type) ? held : take(step.link.tree, held);
    const inside = insideOf(step.link.program, step.type);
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
        if (onlyArm(step.link.program, step.type) !== null && !step.link.layout.boxes.has(inside)) {
            return optionalEntry(step, held, inside);
        }
    }
    const at = runtimeCall(step.link, runtimeAddressof, held);
    const type = step.type;
    const first = step.callback(type, number, held, runtimePayloadtype);
    const list = runtime1(step.link, runtimeReleases, step.executor);
    const callee = typeValue(step.link.tree, list);
    const initial = invoke2(step.link.tree, callee, at, first);
    add(step.link, statements, new Variable(step.releases, list, initial));
    const work = step.list();
    const forget = runtimeCall(step.link, runtimeForget, owner);
    const statement = run(step, work, forget);
    add(step.link, statements, statement);
    if (!step.link.layout.releasing.throws(step.type)) {
        call(step.link, statements, forget);
    }
    return move(statements);
}

// def release_1(var value: Node) raises Failure
function writeRelease(link: mut<Link>, type: TypeId, number: uint32): void {
    const value = link.tree.bindings.add(new Binding("value"));
    const stored = valueType(link, type);
    const form = openInput(link, stored);
    let inputs = new IdList<Parameter>();
    inputs.append(link.tree.parameters.add(new Parameter(conventionOwn, value, form)));
    const loop = link.layout.releaseLooped(type) ? loopParameter(link, inputs) : null;
    const held = reference(link.tree, value);
    const throws = link.layout.releasing.throws(type);
    const executor = loop === null ? link.plain(intrinsicNoneType) : loopInput(link).type;
    let step = new Step(link, type, executor, stored);
    step.loop = loop;
    const statements = entry(step, held, number);
    const error = throws ? step.link.runtimeType(runtimeFailure) : null;
    const item = routine(step.link, stepRelease(number), inputs, new Outcome(null, error), statements);
    step.link.item(item);
}

// Only the types that actually require traversal get steps.
export function writeSteps(link: mut<Link>): void {
    for (let position: uint32 = 0; position < link.program.types.count(); position += 1) {
        const type = new Id<TypeRow>(position);
        const number = link.layout.steps.at(type);
        if (number === null || !used(link, type)) {
            continue;
        }
        if (link.names.structs.pending.has(type)) {
            owningRelease(link, type, number);
            continue;
        }
        writeStep(link, type, number);
        writeRelease(link, type, number);
    }
}
