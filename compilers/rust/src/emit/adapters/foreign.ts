import {
    StartTask,
    BorrowField,
    CopyField,
    ForeignCall,
    ReadConstant,
    StoreField,
    ArgumentHome,
    MutableHome,
    BorrowExecutor,
} from "../../tree/choices.js";
import { Temporary } from "../../tree/binding.js";
import { primaryWord } from "../frame/bindings.js";
import { callbackRole, groupRole, argumentRole } from "@program/targets/selection/suggestions";
import { spellings } from "../frame/bindings.js";
import { kindCallable, kindList, kindUnion } from "@types/domains/domains";
import type { RustOptions } from "../../selection/options.js";
import { satisfies } from "../../selection/arguments.js";
import { callerArgument, callerParameter, externalExecutor, valueExecutor } from "../../layout/driver.js";
import { addresses, runtimeBody } from "./runtime.js";
import { receiverJob } from "../operations/job.js";
import { optionalPayload } from "@program/types/type-contents";
import { boundFresh } from "@source/external";
import { concat } from "../../platform/format.js";
import { once } from "../../selection/once.js";
import { signatureLending } from "../../layout/origins.js";
import { internal } from "../../selection/diagnostic.js";
import type { Run } from "../../tree/run.js";
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { ExternalId } from "@core/storage/key";
import type { Types } from "@types/formation/formation";
import type { TypeId } from "@types/rows/type-rows";
import { rowAt, rowCount } from "@platform/list";
import { findUnits, lastUnits, sliceUnits, unitLength } from "@platform/strings";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf } from "@program/targets/refusal";
import { type Link, type Links, constantAccess } from "../../selection/links.js";
import { arrowPath, externalName } from "../../selection/names.js";
import { Binding } from "../../tree/binding.js";
import {
    Adapt,
    Callback,
    Completion,
    type Expression,
    Foreign,
    ForeignName,
    Indirect,
    Launch,
    NativeResult,
    Variable,
} from "../../tree/expression.js";
import { Convention, Effects, Routine } from "../../tree/routine.js";
import { Assign, Declare, Return, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import { type ArrowForm, Parameter, Type } from "../../tree/type.js";
import { bridgeType, structParameters } from "../types/generic.js";
import { Forms, contentType, lentType, nativeArgument, rustPath, wholeType } from "../types/typing.js";
import { Side, children, convert } from "./conversion.js";

// Each bridge is one call, so rustc may inline it into the module of its caller.
function nativeEffects(fails: boolean, isolated: boolean): Effects {
    return new Effects(fails, new Convention(false, false, false, isolated), null, true);
}

// Each wrapper represents one checked native operation. Callers retain the signature
// verified by the shared compiler even when the Rust function is infallible.
export function foreign(
    tree: mut<Tree>,
    forms: Forms,
    id: ExternalId,
    options: RustOptions,
    link: Link | null,
): Refusal | null {
    const program: borrow<Program> = forms.program;
    const links: borrow<Links> = options.links;
    const external = program.external(id);
    const signature = external.signature;
    const site = siteOf(program, external.origin);
    const first = tree.bindings.count();
    const args = argumentsOf(tree, forms, id, options, link);
    if (is<Refusal>(args)) {
        return args;
    }
    const inputs = args.inputs;
    if (link === null) {
        const failure = runtimeBody(
            tree,
            forms,
            id,
            inputs,
            nativeEffects(external.rules.effects.mayFail, addresses(external.rules.effects.runtime)),
        );
        spellings(tree, first, null, 0, null);
        return failure;
    }
    const boundResult = program.types.binding(signature.origins).count() !== 0;
    if (program.types.kind(signature.result).same(kindCallable)) {
        tree.usage.store(arrowPath(signature.result));
    }
    exposes(tree, program, signature.result, false);
    const bare = contentType(tree, forms, signature.result, signature.content, false);
    if (bare === null) {
        return internal("native result", site);
    }
    const lending = signatureLending(program, forms.layout, signature);
    const applied = bridgeType(tree, forms, id, signature.inputs.count, bare);
    const result = boundResult ? lentType(tree, applied, lending, lending.result()) : applied;

    const close = link.close === null ? null : rustPath(tree, link.close);
    const resultForm = links.conversion(link, signature.inputs.count);
    const target = foreignName(tree, forms, id, links, link);
    if (target === null) {
        return internal("native type argument", site);
    }
    let rows = new IdList<Statement>();
    const condition = external.rules.effects.condition;
    const premise = link.unsafe() ? (condition === null ? external.rules.id : condition) : null;
    const native = tree.expressions.add(new Foreign(target, args.values, premise, args.worker));
    let value = tree.expressions.add(new NativeResult(native, link.error));
    let adapter: Completion | null = null;
    if (link.waits) {
        const slot = tree.bindings.add(new Binding(null, null, false, null));
        adapter = new Completion(slot, close);
        const parameter = new Parameter(slot, new Type("_", null, null, null));
        rows.append(tree.addStatement(new Declare(parameter), 0));
        rows.append(tree.addStatement(new Assign(slot, value), 0));
        value = tree.expressions.add(new Variable(slot));
    }
    const completion = link.completion;
    const raw = completion === null ? value : tree.expressions.add(new NativeResult(value, completion));
    const inner = result.inner;
    const payload = link.waits && inner !== null ? tree.types.at(inner) : result;
    const idResult = link.waits ? program.types.argument(signature.result, 0) : signature.result;
    const conversion = resultConversion(resultForm);
    if (conversion === null) {
        return new Refusal("RUST_LINK", "Malformed native field conversion", site);
    }
    let output = new Side(idResult, payload, false, true, link.waits ? null : close);
    output.requiredAddress = condition !== null;
    const converted = convert(tree, forms, raw, conversion, output);
    if (converted === null) {
        const mismatch = concat(link.path, concat(": result conversion ", conversion));
        return new Refusal("RUST_LINK", concat(mismatch, " does not match the declared Rust return type"), site);
    }
    let call = converted;
    if (link.waits) {
        call = tree.expressions.add(
            new Launch(converted, forms.layout.releasePolicy(idResult), new StartTask(), adapter, false),
        );
    }
    const fails = external.rules.effects.mayFail;
    rows.append(tree.addStatement(new Return(call, fails, false), 0));
    const body = tree.block(rows);
    let routine = new Routine(externalName(id), inputs, result, body, nativeEffects(fails, premise !== null));
    const owner = external.application.owner;
    if (owner !== null && forms.layout.families.source.external(id) !== null) {
        routine.parameters = structParameters(tree, program.types.argumentCount(owner));
    }
    routine.scoped = scopedBridge(program, id);
    routine.hasExecutor = externalExecutor(program, forms.layout.selection, id);
    spellings(tree, first, null, 0, null);
    tree.items.add(routine);
    return null;
}

// Use the closed arguments even when none of the data inputs names T.
function foreignName(tree: mut<Tree>, forms: Forms, id: ExternalId, links: Links, link: Link): ForeignName | null {
    const path: borrow<string> = link.path;
    const result = links.conversion(link, link.count - 1);
    const address = link.count > 1 && links.conversion(link, link.count - 2) === "raw-variadic";
    const actuals = forms.program.external(id).application.actuals;
    let types = new IdList<Type>();
    // A variadic address closes the storage type of the argument alone.
    if (address && (!link.unsafe() || actuals.count !== 1)) {
        return null;
    }
    let infer = address;
    for (let i: uint32 = 0; i + 1 < link.count; i += 1) {
        if (links.conversion(link, i) === once || links.conversion(link, i) === "worker") {
            infer = true;
        }
    }
    for (let i: uint32 = 0; !infer && i < actuals.count; i += 1) {
        const actual = forms.program.at(actuals, i);
        const type = nativeArgument(tree, forms, actual);
        if (type === null) {
            return null;
        }
        types.append(tree.types.add(type));
    }
    const run = tree.types.run(types);
    if (constantAccess(result)) {
        return new ForeignName(rustPath(tree, path), run, new ReadConstant());
    }
    const field = result === "field-write" || result === "field-ref" || startsField(result);
    if (!field) {
        return new ForeignName(rustPath(tree, path), run, new ForeignCall());
    }
    const at = lastUnits(path, "::");
    const member = at === null ? path : sliceUnits(path, at + 2, unitLength(path));
    if (
        member === null ||
        member === "" ||
        member === "_" ||
        member === "self" ||
        member === "Self" ||
        member === "super" ||
        member === "crate"
    ) {
        return null;
    }
    const read = result === "field-ref" || result === "field-copy(copy-string)";
    return new ForeignName(
        member,
        run,
        result === "field-write" ? new StoreField() : read ? new BorrowField() : new CopyField(),
    );
}

function startsField(result: string): boolean {
    const at = findUnits(result, "field-copy(", 0);
    return at !== null && at === 0;
}

function resultConversion(result: string): string | null {
    if (result === "field-ref") {
        return "borrow";
    }
    if (result === "field-write" || result === "constant") {
        return "direct";
    }
    const constant = constantAccess(result);
    if (!constant && !startsField(result)) {
        return result;
    }
    const split = children(result, constant ? 9 : 11);
    if (rowCount(split) !== 1) {
        return null;
    }
    return rowAt(split, 0);
}

function scopedBridge(program: Program, id: ExternalId): boolean {
    const row = program.external(id);
    if (!row.signature.receiver || row.signature.inputs.count !== 2) {
        return false;
    }
    return receiverJob(program, id, 1);
}

function fresh(tree: mut<Tree>, variable: Id<Expression>, form: ArrowForm, needsCaller: boolean): Id<Expression> {
    const callback = tree.bindings.add(
        new Binding(null, new Temporary(new MutableHome(), primaryWord(callbackRole.names(null))), false, null),
    );
    const token = tree.bindings.add(
        new Binding(null, new Temporary(new MutableHome(), primaryWord(groupRole.names(null))), false, null),
    );
    let names = new IdList<Binding>();
    names.append(token);
    let args = new IdList<Expression>();
    args.append(tree.expressions.add(new Variable(token)));
    if (needsCaller) {
        callerArgument(tree, args, false);
    }
    const callee = tree.expressions.add(new Variable(callback));
    const values = tree.expressions.run(args);
    let invoke = new Indirect(callee, values, form.plain ? null : true);
    invoke.form = form;
    const result = tree.expressions.add(invoke);
    const bindings = tree.bindings.run(names);
    return tree.expressions.add(new Callback(variable, callback, bindings, result, false));
}

// The functions that native code calls through a value of this type. It calls a function that it is given and gives the
// inputs of that function. A function from native code reverses both.
function exposes(tree: mut<Tree>, program: Program, type: TypeId, given: boolean): void {
    const types: borrow<Types> = program.types;
    const kind = types.kind(type);
    if (kind.same(kindList)) {
        return exposes(tree, program, types.argument(type, 0), given);
    }
    if (kind.same(kindUnion)) {
        for (let i: uint32 = 0; i < types.memberCount(type); i += 1) {
            exposes(tree, program, types.member(type, i), given);
        }
        return;
    }
    if (!kind.same(kindCallable)) {
        return;
    }
    if (given) {
        tree.usage.invoke(arrowPath(type));
    }
    for (let i: uint32 = 0; i < types.parameterCount(type); i += 1) {
        exposes(tree, program, types.parameterType(type, i), !given);
    }
    exposes(tree, program, types.resultType(type), given);
}

class Arguments {
    readonly worker: ArrowForm | null;
    readonly inputs: Run<Parameter>;
    readonly values: Run<Expression>;

    constructor(inputs: Run<Parameter>, values: Run<Expression>, worker: ArrowForm | null) {
        this.worker = worker;
        this.inputs = inputs;
        this.values = values;
    }
}

function argumentsOf(
    tree: mut<Tree>,
    forms: Forms,
    id: ExternalId,
    options: RustOptions,
    link: Link | null,
): Arguments | Refusal {
    const program: borrow<Program> = forms.program;
    const links: borrow<Links> = options.links;
    const external = program.external(id);
    const signature = external.signature;
    const site = siteOf(program, external.origin);
    let parameters = new IdList<Parameter>();
    let argumentsList = new IdList<Expression>();
    let worker: ArrowForm | null = null;
    const lending = signatureLending(program, forms.layout, signature);
    for (let i: uint32 = 0; i < signature.inputs.count; i += 1) {
        const input = program.input(program.at(signature.inputs, i));
        if (link !== null && links.conversion(link, i) === once) {
            const result = nativeArgument(tree, forms, program.types.resultType(input.type));
            if (result === null) {
                return internal("native closure result", site);
            }
            const binding = tree.bindings.add(
                new Binding(
                    null,
                    new Temporary(new ArgumentHome(), primaryWord(argumentRole.names(null))),
                    false,
                    null,
                ),
            );
            const native = new Type("once", tree.types.add(result), null, null);
            parameters.append(tree.parameters.add(new Parameter(binding, native)));
            argumentsList.append(tree.expressions.add(new Variable(binding)));
            continue;
        }
        const scoped = scopedBridge(program, id);
        const bare =
            scoped && i === 0
                ? new Type(concat("&", concat(forms.layout.structs.path(input.type), "<'scope, '_>")), null, null, null)
                : scoped && i === 1
                  ? new Type("tsonic_runtime::scope::Job<'scope>", null, null, null)
                  : forms.layout.wholeString(id, i)
                    ? wholeType(tree, forms, input.type)
                    : contentType(tree, forms, input.type, input.content, false);
        if (bare === null) {
            return internal("native argument", site);
        }
        const open = bridgeType(tree, forms, id, i, bare);
        let type = lentType(tree, open, lending, lending.input(i));
        if (external.rules.input(i).retained) {
            const payload = optionalPayload(program, input.type) ?? input.type;
            type.permanent = program.types.kind(payload).same(kindCallable);
        }
        const name = tree.bindings.add(
            new Binding(null, new Temporary(new ArgumentHome(), primaryWord(argumentRole.names(null))), false, null),
        );
        parameters.append(tree.parameters.add(new Parameter(name, type)));
        if (link === null) {
            continue;
        }
        const variable = tree.expressions.add(new Variable(name));
        if (links.conversion(link, i) === "boxed-once") {
            const form = forms.layout.arrow(program, input.type);
            tree.usage.invoke(arrowPath(input.type));
            argumentsList.append(tree.expressions.add(new Adapt(variable, form)));
            continue;
        }
        if (links.conversion(link, i) === "worker") {
            const form = forms.layout.arrow(program, input.type);
            worker = form;
            if (!form.mixed) {
                tree.usage.invoke(arrowPath(input.type));
            }
            argumentsList.append(variable);
            continue;
        }
        const bound = external.rules.input(i).bound;
        if (bound !== null && bound.same(boundFresh)) {
            const form = forms.layout.arrow(program, input.type);
            tree.usage.invoke(arrowPath(input.type));
            const needsCaller = valueExecutor(forms.layout.selection, input.type);
            argumentsList.append(fresh(tree, variable, form, needsCaller));
            continue;
        }
        if (scoped && i === 1) {
            argumentsList.append(variable);
            continue;
        }
        exposes(tree, program, input.type, true);
        let side = new Side(input.type, type, true, !lending.input(i).bound(), null);
        side.executor = external.rules.input(i).executor;
        side.retained = external.rules.input(i).retained;
        // A by-value native parameter may receive a read loan of a Copy
        // handle. The source call retains its grant until this call ends.
        const conversion = links.conversion(link, i);
        const copy =
            conversion === "direct" &&
            type.name === "&" &&
            program.copies(input.type) &&
            satisfies(program, forms.layout, input.type, "core::marker::Copy", options.bounds);
        const value = convert(tree, forms, variable, copy ? "copy" : conversion, side);
        if (value === null) {
            return new Refusal("RUST_LINK", "Input conversion does not match the declared Rust parameter", site);
        }
        argumentsList.append(value);
    }
    if (externalExecutor(program, forms.layout.selection, id)) {
        const executor = callerParameter(tree, forms.layout, parameters, false);
        if (executor === null) {
            return internal("missing executor type", site);
        }
        if (external.rules.effects.needsExecutor) {
            const forwarded = tree.read(executor);
            argumentsList.append(tree.expressions.add(new Adapt(forwarded, new BorrowExecutor())));
        }
    }
    const inputs = tree.parameters.run(parameters);
    const values = tree.expressions.run(argumentsList);
    return new Arguments(inputs, values, worker);
}
