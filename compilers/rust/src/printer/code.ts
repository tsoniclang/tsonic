import {
    Absurd,
    Chosen,
    Adapt,
    Address,
    AtomicMethod,
    Binary,
    Builtin,
    ByteStep,
    Callback,
    Captured,
    Cast,
    Cloned,
    Common,
    Converted,
    Dispatch,
    Element,
    Excluded,
    type Expression,
    Extract,
    Fallible,
    Field,
    Filled,
    Foreign,
    FunctionValue,
    Global,
    IfValue,
    Indirect,
    JobValue,
    Instruction,
    Invoke,
    Launch,
    Load,
    Matches,
    Method,
    Minus,
    NativeField,
    NativeResult,
    Negated,
    ObjectValue,
    Optional,
    Part,
    Payload,
    PendingPart,
    Receiver,
    Remap,
    RuntimeOperation,
    TailValue,
    Template,
    Grown,
    TextValue,
    Truth,
    Tuple,
    Variable,
    Vector,
} from "../tree/expression.js";
import { ArrowForm } from "../tree/type.js";
import { instructionCast, MachinePrinter } from "./machine.js";
import {
    beginTask,
    callResult,
    closeCall,
    functionItem,
    jobCall,
    jobEnd,
    jobStart,
    openCall,
    printType,
    taskResult,
} from "./types.js";
import { addressEnd, addressStart, runtimeExpression } from "./runtime.js";
import { acknowledgedCall, iteratorEnd, iteratorStart, iteratorStep, nativeError, nativePath } from "./foreign.js";
import type { Id } from "@base/identity/id";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { concat, decimal } from "../platform/format.js";
import { ArmPrinter, assembledPart, groupElements, groupedElement, presentSlot } from "./access.js";
import { Character, Literal } from "../tree/literal.js";
import type { Tree } from "../tree/tree.js";
import { binding, globalName, pattern, payloadVariant, routinePath } from "./names.js";
import { byteStep, character, textValue } from "./words.js";
import { numberText } from "./numbers.js";
import type { Writer } from "./writer.js";
import { rustTightest } from "../tree/operator.js";

export function expression(out: mut<Writer>, tree: Tree, id: Id<Expression>): void {
    printExpression(out, tree, id, true);
}
export function printExpression(out: mut<Writer>, tree: Tree, id: Id<Expression>, propagate: boolean): void {
    const row = tree.expressionAt(id);
    if (is<Chosen>(row)) {
        return out.text("value");
    }
    if (is<Absurd>(row)) {
        return absurd(out, tree, row);
    }
    if (is<Excluded>(row)) {
        out.text("unreachable!()");
        return;
    }
    if (is<Grown>(row)) {
        throw new Error("Only a store consumes a grown value");
    }
    if (is<Truth>(row)) {
        out.text(row.value ? "true" : "false");
        return;
    }
    if (is<TailValue>(row)) {
        out.text("{ ");
        const blocks = out.blocks;
        blocks.sequence(out, tree, row.before);
        printExpression(out, tree, row.value, propagate);
        out.text(" }");
        return;
    }
    if (is<Fallible>(row)) {
        return fallible(out, tree, row);
    }
    if (is<IfValue>(row)) {
        return ifValue(out, tree, row, propagate);
    }
    if (is<Instruction>(row)) {
        return new MachinePrinter(expression).instruction(out, tree, row, propagate);
    }
    if (is<NativeResult>(row)) {
        expression(out, tree, row.value);
        nativeError(out, row);
    } else if (is<RuntimeOperation>(row)) {
        runtimeExpression(out, tree, row, expression);
    } else if (is<Part>(row)) {
        construction(out, tree, row);
    } else if (is<Callback>(row)) {
        callback(out, tree, row);
    } else if (is<Converted | NativeField | Tuple>(row)) {
        conversion(out, tree, row);
    } else if (is<Global>(row)) {
        globalName(out, row);
    } else if (is<AtomicMethod>(row)) {
        new MachinePrinter(expression).atomic(out, tree, row);
    } else if (is<Adapt>(row)) {
        adapt(out, tree, row);
    } else if (is<JobValue>(row)) {
        jobValue(out, tree, row);
    } else if (is<ByteStep>(row)) {
        out.text("{ let byte = ");
        expression(out, tree, row.offset);
        byteStep(out, binding(tree, row.text), row);
    } else if (is<Launch>(row)) {
        launch(out, tree, row, propagate);
    } else if (is<Common>(row)) {
        new ArmPrinter(expression).place(out, tree, id);
    } else if (is<Character>(row)) {
        out.text(character(row.scalar));
    } else if (is<Dispatch>(row)) {
        dispatch(out, tree, row, propagate);
    } else if (is<Captured>(row)) {
        functionValue(out, tree, row.entry, row);
    } else if (is<FunctionValue>(row)) {
        functionValue(out, tree, row, null);
    } else if (is<Indirect>(row)) {
        indirect(out, tree, row, propagate);
    } else if (is<Remap>(row)) {
        remap(out, tree, row);
    } else if (is<Extract>(row) || is<Matches>(row)) {
        selection(out, tree, id, row);
    } else if (is<Optional | Payload>(row)) {
        shape(out, tree, id, row);
    } else if (is<Filled>(row)) {
        filled(out, tree, row);
    } else if (is<Receiver>(row)) {
        out.text("self");
    } else if (is<Literal>(row)) {
        out.text(numberText(row, false));
    } else if (is<Field>(row) || is<ObjectValue>(row)) {
        object(out, tree, id, row);
    } else if (is<Cast>(row) || is<Minus>(row) || is<Method>(row)) {
        numeric(out, tree, row);
    } else if (is<Address>(row) || is<Load>(row) || is<Element>(row) || is<Vector>(row)) {
        place(out, tree, row);
    } else if (is<Template>(row)) {
        template(out, tree, row);
    } else if (is<TextValue>(row)) {
        textValue(out, row);
    } else if (is<PendingPart>(row)) {
        return pendingPart(out, tree, row);
    } else if (is<Variable>(row)) {
        variable(out, tree, row);
    } else if (is<Cloned>(row)) {
        out.path("core::clone::Clone::clone");
        out.text("(&");
        expression(out, tree, row.value);
        out.text(")");
    } else if (is<Negated>(row)) {
        out.text("!(");
        expression(out, tree, row.value);
        out.text(")");
    } else if (is<Binary>(row)) {
        binary(out, tree, row);
    } else {
        invocation(out, tree, row, propagate);
    }
}

function variable(out: mut<Writer>, tree: Tree, row: Variable): void {
    const mixed = tree.mixed(row.name);
    if (mixed && !row.take) {
        return presentSlot(out, binding(tree, row.name), row.write);
    }
    out.text(binding(tree, row.name));
    if (mixed) {
        out.text(".take().unwrap()");
    }
}

// Rust itself sees that a direct call of a type without values has no
// successor, and warns about the match that says so.
function absurd(out: mut<Writer>, tree: Tree, row: Absurd): void {
    const value = tree.expressionAt(row.value);
    const direct = (is<Builtin>(value) && !value.propagate) || (is<Invoke>(value) && !value.fails);
    if (direct) {
        out.text("{");
        out.depth += 1;
        out.line();
        out.text("#[allow(unreachable_code)]");
        out.line();
    }
    out.text("match ");
    expression(out, tree, row.value);
    out.text(" {}");
    if (direct) {
        out.depth -= 1;
        out.line();
        out.text("}");
    }
}

// A call through a chosen function stands on every arm. Its result keeps the failure on every arm or on none.
function ifValue(out: mut<Writer>, tree: Tree, row: IfValue, propagate: boolean): void {
    const yes = row.yes;
    if (yes === null) {
        out.text("match ");
        expression(out, tree, row.test);
        out.text(row.keepOption ? " { value @ Some(_) => " : " { Some(value) => ");
        const present = row.present;
        if (present !== null) {
            out.text("{ ");
            const blocks = out.blocks;
            blocks.sequence(out, tree, present);
        }
        const applied = row.applied;
        if (applied === null) {
            out.text("value");
        } else {
            printExpression(out, tree, applied, propagate);
        }
        if (present !== null) {
            out.text(" }");
        }
        out.text(", None => ");
    } else {
        out.text("if ");
        expression(out, tree, row.test);
        out.text(" { ");
        printExpression(out, tree, yes, propagate);
        out.text(" } else { ");
    }
    printExpression(out, tree, row.no, propagate);
    out.text(" }");
    return;
}

function pendingPart(out: mut<Writer>, tree: Tree, row: PendingPart): void {
    const payload = row.payload;
    if (payload === null) {
        out.text(concat("_ts0_pending", decimal(row.label)));
        out.text(".0");
    } else {
        out.text(concat("match _ts0_pending", decimal(row.label)));
        out.text(".1 { Ok(Some(");
        const variant = payloadVariant(tree, row.label, payload);
        if (variant === null) {
            out.text("value");
        } else {
            out.text(concat(variant, "(value)"));
        }
        out.text(")) => value, _ => unreachable!() }");
    }
}

// The Result ends with the first statement, before the failure block releases what it had borrowed.
function attempt(out: mut<Writer>, tree: Tree, row: Fallible, label: string): void {
    out.text(concat(label, ": {"));
    out.depth += 1;
    out.line();
    out.text("let ts0_error = match ");
    printExpression(out, tree, row.value, false);
    out.text(concat(" { Ok(value) => break ", concat(label, " value, Err(ts0_error) => ts0_error };")));
    out.line();
    const blocks = out.blocks;
    blocks.block(out, tree, row.failed);
    out.depth -= 1;
    out.line();
    out.text("}");
}

function fallible(out: mut<Writer>, tree: Tree, row: Fallible): void {
    const label = row.label;
    if (label !== null) {
        return attempt(out, tree, row, concat("'attempt", decimal(label)));
    }
    out.text("match ");
    printExpression(out, tree, row.value, false);
    out.text(" {");
    out.depth += 1;
    out.line();
    out.text(row.unit ? "Ok(()) => ()," : "Ok(value) => value,");
    out.line();
    out.text("Err(ts0_error) => ");
    const blocks = out.blocks;
    blocks.block(out, tree, row.failed);
    out.depth -= 1;
    out.line();
    out.text("}");
}

// The operand of an operator. A nested operation needs a group unless it binds at least as strongly as `level`.
function operand(out: mut<Writer>, tree: Tree, id: Id<Expression>, level: uint32): void {
    const row = tree.expressionAt(id);
    if (is<Literal>(row)) {
        // Only method lookup needs an explicit floating type here.
        return out.text(numberText(row, row.type.name !== "f64" && row.type.name !== "f32"));
    }
    const grouped =
        (is<Instruction>(row) && instructionCast(row)) ||
        is<Cast | Minus | Remap | IfValue | Fallible | TailValue>(row) ||
        (is<Extract>(row) && row.consume) ||
        (is<Binary>(row) && !row.operator.method && row.operator.level() < level);
    if (grouped) {
        out.text("(");
    }
    expression(out, tree, id);
    if (grouped) {
        out.text(")");
    }
}
function binary(out: mut<Writer>, tree: Tree, row: Binary): void {
    if (row.operator.method) {
        postfix(out, tree, row.left);
        out.text(".");
        out.text(row.operator.text);
        out.text("(");
        expression(out, tree, row.right);
        out.text(")");
        return;
    }
    const level = row.operator.level();
    operand(out, tree, row.left, row.operator.compares() ? level + 1 : level);
    out.text(" ");
    out.text(row.operator.text);
    out.text(" ");
    operand(out, tree, row.right, level + 1);
}
function postfix(out: mut<Writer>, tree: Tree, id: Id<Expression>): void {
    const row = tree.expressionAt(id);
    if (is<Literal>(row)) {
        return out.text(numberText(row, true));
    }
    const grouped =
        is<Payload | Extract | Common | Address | Load | IfValue | Cast | Minus | Remap>(row) ||
        (is<Field>(row) && row.structure !== null && new ArmPrinter(expression).reaches(tree, id)) ||
        (is<Binary>(row) && !row.operator.method);
    if (grouped) {
        out.text("(");
    }
    expression(out, tree, id);
    if (grouped) {
        out.text(")");
    }
}
function place(out: mut<Writer>, tree: Tree, row: Address | Element | Load | Vector): void {
    if (is<Address>(row)) {
        if (new ArmPrinter(expression).reach(out, tree, row.place, row.mutable)) {
            return;
        }
        out.text(row.mutable ? "&mut " : "&");
        expression(out, tree, row.place);
    } else if (is<Load>(row)) {
        out.text("*");
        operand(out, tree, row.pointer, rustTightest);
    } else if (is<Element>(row)) {
        postfix(out, tree, row.list);
        out.text("[");
        operand(out, tree, row.index, rustTightest);
        out.text(" as usize]");
    } else {
        if (row.fixed && row.elements.count === 0) {
            out.path("tsonic_runtime::Empty::new");
            return out.text("()");
        }
        out.text(row.fixed ? "[" : "vec![");
        for (let i: uint32 = 0; i < row.elements.count; i += 1) {
            if (i !== 0) {
                out.text(", ");
            }
            expression(out, tree, tree.expressions.item(row.elements, i));
        }
        out.text("]");
    }
}
function numeric(out: mut<Writer>, tree: Tree, row: Cast | Minus | Method): void {
    if (is<Minus>(row)) {
        out.text("-");
    }
    if (is<Method>(row)) {
        postfix(out, tree, row.value);
        out.text(".");
        out.text(row.name);
        out.text("()");
        return;
    }
    operand(out, tree, is<Cast>(row) ? row.value : row.value, rustTightest);
    if (is<Cast>(row)) {
        out.text(concat(" as ", row.type));
    }
}
function object(out: mut<Writer>, tree: Tree, id: Id<Expression>, row: Field | ObjectValue): void {
    if (is<Field>(row)) {
        if (row.structure !== null && new ArmPrinter(expression).reach(out, tree, id, null)) {
            return;
        }
        const base = tree.expressionAt(row.object);
        postfix(out, tree, is<Load>(base) ? base.pointer : row.object);
        out.text(".");
        out.text(row.name);
        return;
    }
    out.path(row.name);
    if (row.fields.count === 0) {
        return out.text(row.identity ? " { empty: 0 }" : "");
    }
    out.text(" { ");
    if (row.identity) {
        out.text("ts0_stride: [");
        out.path("core::mem::MaybeUninit::uninit");
        out.text("(); _], ");
    }
    for (let i: uint32 = 0; i < row.fields.count; i += 1) {
        if (i !== 0) {
            out.text(", ");
        }
        const field = tree.initializers.at(tree.initializers.item(row.fields, i));
        out.text(field.name);
        const value = tree.expressionAt(field.value);
        if (is<Variable>(value) && !tree.mixed(value.name) && binding(tree, value.name) === field.name) {
            continue;
        }
        out.text(": ");
        expression(out, tree, field.value);
    }
    out.text(" }");
}
function filled(out: mut<Writer>, tree: Tree, row: Filled): void {
    if (row.changes.count !== 0) {
        out.text("{ let mut array = ");
    }
    out.text("[");
    const base = tree.expressionAt(row.value);
    if (is<Optional | Filled | ObjectValue>(base)) {
        out.text("const { ");
    }
    expression(out, tree, row.value);
    if (is<Optional | Filled | ObjectValue>(base)) {
        out.text(" }");
    }
    out.text("; ");
    out.text(decimal(row.count));
    out.text("]");
    for (let i: uint32 = 0; i < row.changes.count; i += 1) {
        const change = tree.initializers.at(tree.initializers.item(row.changes, i));
        // Each change displaces a zero exactly once. Rust cannot
        // evaluate even the drop of None::<Text> in a static.
        out.text("; let _ = ");
        out.path("core::mem::ManuallyDrop::new");
        out.text("(");
        out.path("core::mem::replace");
        out.text("(&mut array[");
        out.text(change.name);
        out.text("], ");
        expression(out, tree, change.value);
        out.text("))");
    }
    if (row.changes.count !== 0) {
        out.text("; array }");
    }
}
function nativeMember(out: mut<Writer>, tree: Tree, row: Foreign): void {
    const access = row.target.access;
    if (access === "constant") {
        out.text(row.target.path);
        return;
    }
    out.path("tsonic_runtime::native");
    out.text("(move || ");
    if (access === "borrow") {
        out.text("&");
    }
    out.text("(");
    expression(out, tree, tree.expressions.item(row.inputs, 0));
    out.text(").r#");
    out.text(row.target.path);
    if (access === "write") {
        out.text(" = ");
        expression(out, tree, tree.expressions.item(row.inputs, 1));
    }
    out.text(")");
}
function invokeJob(out: mut<Writer>, form: ArrowForm): void {
    if (form.consumes) {
        return out.text(form.plain ? "job.call(); Ok(())" : "job.call()");
    }
    out.text(form.plain ? "job.call(); let mut outcome = Ok(()); " : "let mut outcome = job.call(); ");
    out.path("tsonic_runtime::remember");
    out.text("(&mut outcome, ");
    out.path("tsonic_runtime::TryRelease::try_release");
    out.text("(job)); outcome ");
}

// The native closure and the rejecting caller compete for one transfer.
// Neither invocation nor release may run under the handoff lock.
function handoff(out: mut<Writer>, tree: Tree, row: Foreign, form: ArrowForm): void {
    out.text("{ let slot = ");
    out.path("std::sync::Arc::new");
    out.text("(");
    out.path("std::sync::Mutex::new");
    out.text("(Some(");
    expression(out, tree, tree.expressions.item(row.inputs, 0));
    if (form.mixed) {
        out.text(".into_independent()");
    }
    out.text("))); let worker = ");
    out.path("std::sync::Arc::clone");
    out.text("(&slot); ");
    out.text("match ");
    out.path("tsonic_runtime::native");
    out.text("(move || ");
    nativePath(out, tree, row);
    out.text(!form.mixed && !form.consumes && form.exclusive ? "(move || { let mut job = " : "(move || { let job = ");
    out.text("worker.lock().unwrap().take().unwrap(); ");
    if (form.mixed) {
        out.text("job(true)");
    } else {
        invokeJob(out, form);
    }
    out.text("})) { Ok(value) => Ok(value), Err(error) => { ");
    out.text("let job = slot.lock().unwrap().take().unwrap(); ");
    if (form.mixed) {
        out.text("job(false)?;");
    } else {
        out.path("tsonic_runtime::TryRelease::try_release");
        out.text("(job)?;");
    }
    out.text(" Err(error) } } }");
}

function invocation(out: mut<Writer>, tree: Tree, row: Builtin | Invoke | Foreign, propagate: boolean): void {
    const groups = is<Invoke>(row) ? groupElements(out, tree, row.inputs) : null;
    if (is<Foreign>(row)) {
        const worker = row.worker;
        if (worker !== null) {
            return handoff(out, tree, row, worker);
        }
        if (row.target.access !== "call") {
            return nativeMember(out, tree, row);
        }
        out.path("tsonic_runtime::native");
        out.text(row.inputs.count === 0 ? "(|| " : "(move || ");
        if (row.premise === null) {
            nativePath(out, tree, row);
        } else if (row.inputs.count === 0) {
            acknowledgedCall(out, tree, row);
            return out.text(")");
        } else {
            out.text("match ");
        }
    } else if (is<Builtin>(row)) {
        out.path(row.path);
    } else {
        routinePath(out, row.item);
    }
    out.text("(");
    const inputs = is<Foreign>(row) ? row.inputs : is<Builtin>(row) ? row.inputs : row.inputs;
    for (let i: uint32 = 0; i < inputs.count; i += 1) {
        if (i !== 0) {
            out.text(", ");
        }
        if (groups !== null && groups.at(i) !== 0) {
            groupedElement(out, tree, inputs, groups, i);
        } else {
            const id = tree.expressions.item(inputs, i);
            expression(out, tree, id);
        }
    }
    const tuple = is<Foreign>(row) && row.premise !== null && inputs.count === 1;
    out.text(tuple ? ",)" : ")");
    if (groups !== null) {
        out.text(" }");
    }
    if (is<Foreign>(row)) {
        acknowledgedCall(out, tree, row);
        out.text(")");
    } else if (propagate && (is<Builtin>(row) ? row.propagate : row.fails)) {
        out.text("?");
    }
}
function selection(out: mut<Writer>, tree: Tree, id: Id<Expression>, row: Matches | Extract): void {
    if (is<Matches>(row)) {
        const tags = row.tags;
        if (is<boolean>(tags)) {
            const operand = tree.expressionAt(row.value);
            if (is<Optional>(operand) && operand.value === null) {
                return out.text(tags ? "true" : "false");
            }
            out.text("{ let _ = &");
            expression(out, tree, row.value);
            out.text(tags ? "; true }" : "; false }");
            return;
        }
        out.text("matches!(");
        expression(out, tree, row.value);
        out.text(", ");
        for (let i: uint32 = 0; i < tags.count; i += 1) {
            if (i !== 0) {
                out.text(" | ");
            }
            pattern(out, tree.tags.at(tree.tags.item(tags, i)), false);
        }
        out.text(")");
        return;
    }
    if (!row.consume) {
        return new ArmPrinter(expression).place(out, tree, id);
    }
    out.text(row.boxed ? "(match " : "match ");
    expression(out, tree, row.value);
    out.text(" { ");
    pattern(out, row.tag, true);
    out.text(" => payload, _ => unreachable!() }");
    if (row.boxed) {
        out.text(").into_inner()");
    }
}
function remap(out: mut<Writer>, tree: Tree, row: Remap): void {
    const input = tree.expressionAt(row.value);
    if (row.reference && is<Load>(input) && input.safe) {
        out.text("match ");
        expression(out, tree, input.pointer);
    } else {
        out.text(row.reference ? "match &" : "match ");
        expression(out, tree, row.value);
    }
    out.text(" { ");
    for (let i: uint32 = 0; i < row.mappings.count; i += 1) {
        const mapping = tree.mappings.at(tree.mappings.item(row.mappings, i));
        pattern(out, mapping.source, true);
        out.text(" => ");
        const convert = mapping.action !== "same" && mapping.target.path !== "";
        if (convert) {
            out.text("{ let payload = ");
            const action = mapping.action;
            if (action === "clone" || action === "read") {
                out.text("(*payload).clone()");
            } else if (action === "rebox") {
                out.path("tsonic_runtime::Block::new");
                out.text("((*payload).clone())");
            } else if (action === "object" || action === "block") {
                out.text("&**payload");
            } else if (action === "address") {
                out.text("payload");
            } else if (action === "scalar") {
                out.text("*payload");
            } else {
                out.path(action);
                out.text("::Object(&**payload)");
            }
            out.text("; ");
        }
        if (mapping.source.path === "" && mapping.target.path !== "") {
            out.path(mapping.target.path);
        } else {
            pattern(out, mapping.target, true);
        }
        if (convert) {
            out.text(" }");
        }
        out.text(", ");
    }
    if (row.partial) {
        out.text('_ => unreachable!("excluded union arm"), ');
    }
    out.text("}");
}
// The environment moves exactly once, into the invocation or into its checked end.
function independent(out: mut<Writer>, tree: Tree, row: FunctionValue, capture: Captured | null): void {
    out.path(row.alias);
    out.text("::Independent({ ");
    if (capture !== null) {
        out.text("let environment = ");
        expression(out, tree, capture.object);
        out.text("; ");
    }
    out.text("Box::new(move |invoke| if invoke { ");
    openCall(out, row.effect);
    out.path(row.path);
    out.text(capture === null ? "()" : "(environment)");
    closeCall(out, row.effect, null);
    out.text(
        capture === null
            ? " } else { Ok(()) }) })"
            : " } else { tsonic_runtime::TryRelease::try_release(environment) }) })",
    );
}

function jobValue(out: mut<Writer>, tree: Tree, row: JobValue): void {
    jobStart(out, row.worker !== null, row.form.exclusive);
    expression(out, tree, row.value);
    jobCall(out, row);
}

function functionValue(out: mut<Writer>, tree: Tree, row: FunctionValue, capture: Captured | null): void {
    if (row.form.independent) {
        return independent(out, tree, row, capture);
    }
    if (row.form.pointer) {
        return functionItem(out, row);
    }
    if (row.form.job) {
        jobStart(out, false, row.form.exclusive);
        if (capture === null) {
            out.text("()");
        } else {
            expression(out, tree, capture.object);
        }
        return jobEnd(out, row, capture);
    }
    if (row.form.once) {
        if (capture !== null) {
            out.text("{ let environment = ");
            expression(out, tree, capture.object);
            out.text("; ");
        }
        out.text("move || ");
        out.path(row.path);
        return out.text(capture === null ? "()" : "(&environment) }");
    }
    out.path(row.alias);
    if (capture === null) {
        out.text("::Plain(");
        functionItem(out, row);
        return out.text(")");
    }
    out.text("::");
    out.text(capture.name);
    out.text(capture.local ? "(" : "(Box::new(");
    expression(out, tree, capture.object);
    out.text(capture.local ? ")" : "))");
}
function indirect(out: mut<Writer>, tree: Tree, row: Indirect, propagate: boolean): void {
    const form = row.form;
    const pointer = form !== null && form.pointer;
    const callee = tree.expressionAt(row.callee);
    // Rust reads `environment.field()` as a method, so a captured function pointer stands in parentheses.
    const captured = is<Variable>(callee) && tree.bindings.at(callee.name).capture !== null;
    const grouped = !is<Variable | Chosen>(callee) || (captured && pointer);
    if (grouped) {
        out.text("(");
    }
    expression(out, tree, row.callee);
    if (grouped) {
        out.text(")");
    }
    out.text(pointer ? "(" : row.reads ? ".call_ref(" : ".call(");
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        if (i !== 0) {
            out.text(", ");
        }
        expression(out, tree, tree.expressions.item(row.inputs, i));
    }
    out.text(")");
    callResult(out, row.fails, propagate);
}
function dispatch(out: mut<Writer>, tree: Tree, row: Dispatch, propagate: boolean): void {
    const first: uint32 = 1;
    out.text("(");
    expression(out, tree, tree.expressions.item(row.inputs, 0));
    out.text(").");
    out.text(row.method);
    out.text("(");
    for (let i: uint32 = first; i < row.inputs.count; i += 1) {
        if (i !== first) {
            out.text(", ");
        }
        expression(out, tree, tree.expressions.item(row.inputs, i));
    }
    out.text(")");
    callResult(out, row.fails, propagate);
}
function adapt(out: mut<Writer>, tree: Tree, row: Adapt): void {
    const name = row.form;
    if (is<ArrowForm>(name)) {
        if (name.mixed) {
            out.text("{ let job = ");
            expression(out, tree, row.value);
            out.text(".into_independent(); let owner = ");
            out.path("tsonic_runtime::Owned::new");
            out.text("(");
            out.path("core::cell::Cell::new");
            out.text("(Some(job)), ");
            out.text("|slot| match slot.into_inner() { Some(job) => job(false), None => Ok(()) }); ");
            return out.text("Box::new(move || owner.get().take().unwrap()(true)) }");
        }
        out.text("{ let owner = ");
        out.path("tsonic_runtime::Owned::new");
        out.text("(");
        out.path("core::cell::Cell::new");
        out.text("(Some(");
        expression(out, tree, row.value);
        out.text(")), |slot| ");
        out.path("tsonic_runtime::TryRelease::try_release");
        out.text("(slot.into_inner())); ");
        out.text(!name.consumes && name.exclusive ? "Box::new(move || { let mut " : "Box::new(move || { let ");
        out.text("job = owner.get().take().unwrap(); ");
        invokeJob(out, name);
        return out.text("}) }");
    }
    if (name === "executor-loan") {
        return out.executor();
    }
    if (name === "executor-owner") {
        out.executorName();
        return out.text(".clone()");
    }
    addressStart(out, name);
    if (name === "empty-array") {
        out.path("tsonic_runtime::Empty::from");
    }
    if (name === "ref-string") {
        out.text("&");
    }
    const copy = name === "copy-str" || name === "copy-string" || name === "from-string" || name === "cow-str";
    if (copy) {
        out.path("tsonic_runtime::Text::from");
        out.text("(");
    }
    if (name === "copy") {
        out.text("*");
    }
    if (name !== "copy-str") {
        out.text("(");
    }
    expression(out, tree, row.value);
    if (name !== "copy-str") {
        out.text(")");
    }
    addressEnd(out, name);
    if (name === "optional-copy") {
        out.text(".cloned()");
    } else if (name === "option-read") {
        out.text(".as_ref()");
    } else if (name === "option-block") {
        out.text(".map(");
        out.path("tsonic_runtime::Block::new");
        out.text(")");
    } else if (name === "option(copy)") {
        out.text(".copied()");
    } else if (name === "str") {
        out.text(".as_str()");
    } else if (name === "string" || name === "ref-string") {
        out.text(".as_str().to_owned()");
    } else if (copy) {
        if (name === "cow-str") {
            out.text(".as_ref()");
        } else if (name !== "copy-str") {
            out.text(".as_str()");
        }
        out.text(")");
    }
}
function launch(out: mut<Writer>, tree: Tree, row: Launch, propagate: boolean): void {
    if (row.action === "retain") {
        if (!propagate && row.fallibleProducer) {
            printExpression(out, tree, row.value, false);
            out.text(".map(|task| ");
            out.path("crate::tsonic_driver::retain");
            out.text("(task, ");
            out.executor();
            return out.text("))");
        }
        out.path("crate::tsonic_driver::retain");
        out.text("(");
        expression(out, tree, row.value);
        out.text(", ");
        out.executor();
        return out.text(")");
    }
    if (row.action === "detach") {
        out.path("crate::tsonic_driver::detach");
        out.text("(");
        expression(out, tree, row.value);
        out.text(", ");
        out.executor();
        return out.text(")");
    }
    const completion = row.completion;
    if (completion !== null) {
        const name = binding(tree, completion.slot);
        const close = completion.close;
        beginTask(out, true);
        out.text(name);
        if (close === null) {
            out.text(", |_| Ok(())");
        } else {
            out.text(", ");
            out.text(close);
        }
        out.text("), |");
        out.text(name);
        out.text("| ");
        out.path("tsonic_runtime::task::Delivery::from");
        out.text("((|| Ok(");
    } else if (row.action === "start") {
        beginTask(out, false);
    }
    expression(out, tree, row.value);
    if (completion !== null) {
        out.text("))())");
    }
    taskResult(out, row.release, null);
    out.text('.expect("fresh task cannot fail before admission")');
}
function shape(out: mut<Writer>, tree: Tree, id: Id<Expression>, row: Optional | Payload): void {
    if (is<Optional>(row)) {
        const value = row.value;
        if (value === null) {
            out.text("None");
        } else {
            const payload = row.payload;
            out.text("Some");
            if (payload !== null) {
                out.text("::<");
                printType(out, tree, tree.types.at(payload));
                out.text(">");
            }
            out.text("(");
            expression(out, tree, value);
            out.text(")");
        }
    } else if (is<Payload>(row)) {
        new ArmPrinter(expression).place(out, tree, id);
    }
}
function template(out: mut<Writer>, tree: Tree, row: Template): void {
    // A tuple fixes evaluation order before either sizing or formatting.
    out.text("{ let ts0_parts = (");
    for (let i: uint32 = 0; i < row.parts.count; i += 1) {
        const part = tree.templateParts.at(tree.templateParts.item(row.parts, i));
        expression(out, tree, part.value);
        out.text(",");
    }
    out.text("); let mut ts0_text = String::with_capacity(0usize");
    for (let i: uint32 = 0; i < row.parts.count; i += 1) {
        const part = tree.templateParts.at(tree.templateParts.item(row.parts, i));
        out.text(".checked_add(");
        if (part.bound === 0) {
            out.text("ts0_parts.");
            out.text(decimal(i));
            out.text(".as_str().len()");
        } else {
            out.text(decimal(part.bound));
        }
        out.text(").unwrap_or_else(|| ");
        out.path("std::process::abort");
        out.text("())");
    }
    out.text("); ");
    out.path("core::fmt::Write::write_fmt");
    out.text('(&mut ts0_text, format_args!("');
    for (let i: uint32 = 0; i < row.parts.count; i += 1) {
        out.text("{}");
    }
    out.text('"');
    for (let i: uint32 = 0; i < row.parts.count; i += 1) {
        out.text(", ts0_parts.");
        out.text(decimal(i));
    }
    out.text(")).unwrap(); ");
    out.path("tsonic_runtime::Text::from");
    out.text("(ts0_text) }");
}
function conversion(out: mut<Writer>, tree: Tree, row: Converted | NativeField | Tuple): void {
    if (is<Tuple>(row)) {
        out.text("(");
        for (let i: uint32 = 0; i < row.parts.count; i += 1) {
            expression(out, tree, tree.expressions.item(row.parts, i));
            out.text(", ");
        }
        out.text(")");
    } else if (is<NativeField>(row)) {
        expression(out, tree, row.source);
        out.text(".");
        out.text(row.range ? (row.position === 0 ? "start" : "end") : decimal(row.position));
    } else {
        const name = binding(tree, row.local);
        if (row.container === "product") {
            out.text("{ let ");
            out.text(name);
            out.text(" = ");
            expression(out, tree, row.source);
            out.text("; ");
            expression(out, tree, row.body);
            out.text(" }");
            return;
        }
        if (iteratorStart(out, row)) {
            expression(out, tree, row.source);
            iteratorStep(out, row, name);
            expression(out, tree, row.body);
            iteratorEnd(out);
            return;
        }
        out.text("(");
        expression(out, tree, row.source);
        out.text(row.container === "vec" ? ").into_iter().map(|" : ").map(|");
        out.text(name);
        out.text("| ");
        expression(out, tree, row.body);
        out.text(row.container === "vec" ? ").collect::<Vec<_>>()" : ")");
    }
}
function callback(out: mut<Writer>, tree: Tree, row: Callback): void {
    out.text("{ let ");
    out.text(binding(tree, row.local));
    out.text(" = ");
    if (row.held) {
        out.path(row.endExecutor ? "tsonic_runtime::OwnedWith::new" : "tsonic_runtime::function::Held::new");
        out.text("(");
    }
    expression(out, tree, row.source);
    if (row.endExecutor) {
        out.text(", ");
        out.executorName();
        out.text(".clone()");
    }
    if (row.held) {
        out.text(")");
    }
    if (row.retainExecutor) {
        const name = out.callerName;
        out.text(concat("; let ", concat(name, " = ")));
        out.executorName();
        out.text(".clone()");
    }
    out.text("; move |");
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        if (i !== 0) {
            out.text(", ");
        }
        out.text(binding(tree, tree.bindings.item(row.inputs, i)));
    }
    if (row.suppliedExecutor) {
        out.text(": &_");
    }
    out.text("| -> Result<_, ");
    out.path("tsonic_runtime::Failure");
    out.text("> { ");
    if (row.retainExecutor) {
        const name = out.callerName;
        out.text(concat("let ", concat(name, concat(" = &", concat(name, "; ")))));
    }
    out.text("Ok(");
    expression(out, tree, row.result);
    out.text(") } }");
}
function construction(out: mut<Writer>, tree: Tree, row: Part): void {
    if (!tree.mixed(row.owner)) {
        if (row.whole) {
            out.text(binding(tree, row.owner));
            out.text(".");
            out.text(row.name);
        } else {
            out.text(binding(tree, row.local));
        }
        return;
    }
    if (row.taken) {
        return assembledPart(out, tree, row);
    }
    out.text("(");
    assembledPart(out, tree, row);
    out.text(")");
}
