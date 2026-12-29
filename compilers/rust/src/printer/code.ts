import { Instruction } from "../machine/instruction.js";
import { machineExpression } from "../machine/write.js";
import {
    beginInvocation,
    functionItem,
    jobEnd,
    adapterStart,
    adapterInputs,
    adapterArguments,
    adapterEnd,
    beginTask,
    openCall,
    closeCall,
    taskResult,
} from "./types.js";
import { atomicEnd, addressEnd, addressStart, runtimeExpression } from "./runtime.js";
import { iteratorStart, iteratorStep, iteratorEnd, acknowledgedCall, nativeError, nativePath } from "./foreign.js";
import type { Id } from "@base/identity/id";
import { is, type mut, type uint32 } from "@platform/core";
import { concat, decimal } from "../platform/format.js";
import { forwarded, rawPlace, scope, groupElements, groupedElement, readReference } from "./access.js";
import {
    ByteStep,
    RuntimeOperation,
    AtomicMethod,
    VerifiedAccess,
    Detached,
    Callback,
    Converted,
    Tuple,
    NativeField,
    Lent,
    Global,
    Adapt,
    Rewrite,
    PatternValue,
    Launch,
    Common,
    Dispatch,
    Captured,
    FunctionValue,
    Indirect,
    Remap,
    Extract,
    Matches,
    Optional,
    Payload,
    Filled,
    Foreign,
    NativeResult,
    Receiver,
    Field,
    ObjectValue,
    Cast,
    Minus,
    Method,
    Address,
    Element,
    Load,
    Vector,
    Binary,
    Builtin,
    Invoke,
    Cloned,
    type Expression,
    Negated,
    Template,
    TextValue,
    Variable,
} from "../tree/expression.js";
import { Character, Literal } from "../tree/literal.js";
import type { Tree } from "../tree/tree.js";
import { binding, globalName, pattern, patternValue, routinePath } from "./names.js";
import { byteStep, character, quote, textValue } from "./words.js";
import { numberText } from "./numbers.js";
import type { Writer } from "./writer.js";
export function expression(out: mut<Writer>, tree: Tree, id: Id<Expression>): void {
    printExpression(out, tree, id, true);
}
export function printExpression(out: mut<Writer>, tree: Tree, id: Id<Expression>, propagate: boolean): void {
    const source = forwarded(tree, id);
    if (source !== null) {
        return plain(out, tree, source, propagate);
    }
    const guard = !out.access && scope(tree, id);
    if (guard) {
        out.openGroup();
    }
    if (guard) {
        out.text("(unsafe { ");
    }
    if (!readReference(out, tree, id)) {
        plain(out, tree, id, propagate);
    }
    if (guard) {
        out.text(" })");
    }
    if (guard) {
        out.access = false;
    }
}
export function plain(out: mut<Writer>, tree: Tree, id: Id<Expression>, propagate: boolean): void {
    const row = tree.expressions.at(id);
    if (is<Instruction>(row)) {
        return machineExpression(out, tree, row, propagate);
    }
    if (is<VerifiedAccess>(row)) {
        if (out.access) {
            return plain(out, tree, row.value, propagate);
        }
        out.openGroup();
        out.text("(unsafe { ");
        plain(out, tree, row.value, propagate);
        out.text(" })");
        out.access = false;
    } else if (is<NativeResult>(row)) {
        expression(out, tree, row.value);
        nativeError(out, row);
    } else if (is<RuntimeOperation>(row)) {
        runtimeExpression(out, tree, row);
    } else if (is<Detached>(row)) {
        detached(out, tree, row);
    } else if (is<Callback>(row)) {
        callback(out, tree, row);
    } else if (is<Converted | NativeField | Tuple>(row)) {
        conversion(out, tree, row);
    } else if (is<Lent>(row)) {
        plain(out, tree, row.value, true);
    } else if (is<Global>(row)) {
        globalName(out, row);
    } else if (is<AtomicMethod>(row)) {
        atomic(out, tree, row);
    } else if (is<Adapt>(row)) {
        adapt(out, tree, row);
    } else if (is<ByteStep>(row)) {
        out.text("{ let byte = ");
        expression(out, tree, row.offset);
        byteStep(out, binding(tree, row.text), row);
    } else if (is<Rewrite>(row)) {
        rewrite(out, tree, row, propagate);
    } else if (is<PatternValue>(row)) {
        patternValue(out, row.index);
    } else if (is<Launch>(row)) {
        launch(out, tree, row, propagate);
    } else if (is<Common>(row)) {
        common(out, tree, row);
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
        selection(out, tree, row);
    } else if (is<Optional | Payload>(row)) {
        shape(out, tree, row);
    } else if (is<Filled>(row)) {
        filled(out, tree, row);
    } else if (is<Receiver>(row)) {
        out.text(row.step ? "(*at)" : "self");
    } else if (is<Literal>(row)) {
        out.text(numberText(row, false));
    } else if (is<Field>(row) || is<ObjectValue>(row)) {
        object(out, tree, row);
    } else if (is<Cast>(row) || is<Minus>(row) || is<Method>(row)) {
        numeric(out, tree, row);
    } else if (is<Address>(row) || is<Load>(row) || is<Element>(row) || is<Vector>(row)) {
        place(out, tree, row);
    } else if (is<Template>(row)) {
        template(out, tree, row);
    } else if (is<Character>(row)) {
        out.text(character(row.scalar));
    } else if (is<TextValue>(row)) {
        textValue(out, row);
    } else if (is<Variable>(row)) {
        out.text(binding(tree, row.name));
    } else if (is<Cloned | Negated>(row)) {
        out.text(is<Cloned>(row) ? "core::clone::Clone::clone(&" : "!(");
        if (is<Cloned>(row)) {
            plain(out, tree, row.value, true);
        } else {
            expression(out, tree, row.value);
        }
        out.text(")");
    } else if (is<Binary>(row)) {
        binary(out, tree, row);
    } else {
        invocation(out, tree, row, propagate);
    }
}
function operand(out: mut<Writer>, tree: Tree, id: Id<Expression>): void {
    const row = tree.expressions.at(id);
    if (is<Literal>(row)) {
        return out.text(numberText(row, true));
    }
    const grouped =
        is<Cast | Minus | Remap>(row) || (is<Extract>(row) && row.consume) || (is<Binary>(row) && !row.operator.method);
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
        out.text("(");
        expression(out, tree, row.left);
        out.text(").");
        out.text(row.operator.text);
        out.text("(");
        expression(out, tree, row.right);
        out.text(")");
        return;
    }
    operand(out, tree, row.left);
    out.text(" ");
    out.text(row.operator.text);
    out.text(" ");
    operand(out, tree, row.right);
}
function place(out: mut<Writer>, tree: Tree, row: Address | Element | Load | Vector): void {
    if (is<Address>(row)) {
        if (row.reference) {
            out.text(row.mutable ? "&mut " : "&");
        } else {
            out.text(row.mutable ? "&raw mut " : "&raw const ");
        }
        plain(out, tree, row.place, true);
    } else if (is<Load>(row)) {
        out.text("(*");
        plain(out, tree, row.pointer, true);
        out.text(")");
    } else if (is<Element>(row)) {
        const premise = row.premise;
        const indirect = !row.packed && premise === null && rawPlace(tree, row.list);
        if (premise !== null) {
            out.text(row.mutable ? "(*{ let xs = &mut " : "(*{ let xs = &");
        } else if (indirect) {
            out.text(row.mutable ? "(&mut " : "(&");
        }
        plain(out, tree, row.list, true);
        out.text(premise !== null ? "; let at = " : indirect ? ")[" : "[");
        expression(out, tree, row.index);
        if (premise === null) {
            return out.text(" as usize]");
        }
        out.text(" as usize; // SAFETY: source guarantees at < xs.len() at ");
        quote(out, premise);
        out.line();
        out.text(row.mutable ? "unsafe { xs.get_unchecked_mut(at) } })" : "unsafe { xs.get_unchecked(at) } })");
    } else {
        if (row.fixed && row.elements.count === 0) {
            return out.text("tsonic_runtime::Empty::new()");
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
        out.text("(");
        if (!is<Address | Method>(tree.expressions.at(row.value))) {
            plain(out, tree, row.value, true);
        } else {
            expression(out, tree, row.value);
        }
        out.text(").");
        out.text(row.name);
        out.text("()");
        return;
    }
    operand(out, tree, is<Cast>(row) ? row.value : row.value);
    if (is<Cast>(row)) {
        out.text(concat(" as ", row.type));
    }
}
function object(out: mut<Writer>, tree: Tree, row: Field | ObjectValue): void {
    if (is<Field>(row)) {
        plain(out, tree, row.object, true);
        out.text(".");
        out.text(row.name);
        return;
    }
    out.text(row.name);
    if (row.fields.count === 0) {
        return out.text(row.identity ? " { empty: 0 }" : "");
    }
    out.text(" { ");
    if (row.identity) {
        out.text("ts0_stride: [core::mem::MaybeUninit::uninit(); _], ");
    }
    for (let i: uint32 = 0; i < row.fields.count; i += 1) {
        if (i !== 0) {
            out.text(", ");
        }
        const field = tree.initializers.at(tree.initializers.item(row.fields, i));
        out.text(field.name);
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
    const base = tree.expressions.at(row.value);
    if (is<Optional>(base) || is<Filled>(base)) {
        out.text("const { ");
    }
    expression(out, tree, row.value);
    if (is<Optional>(base) || is<Filled>(base)) {
        out.text(" }");
    }
    out.text("; ");
    out.text(decimal(row.count));
    out.text("]");
    for (let i: uint32 = 0; i < row.changes.count; i += 1) {
        const change = tree.initializers.at(tree.initializers.item(row.changes, i));
        // Each change displaces a zero exactly once. Rust cannot
        // evaluate even the drop of None::<Text> in a static.
        out.text("; let _ = core::mem::ManuallyDrop::new(core::mem::replace(&mut array[");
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
    out.text("tsonic_runtime::native(move || ");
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
function invokeJob(out: mut<Writer>, infallible: boolean): void {
    out.text(infallible ? "job.call(); let mut outcome = Ok(()); " : "let mut outcome = job.call(); ");
    out.text("tsonic_runtime::remember(&mut outcome, tsonic_runtime::TryRelease::try_release(job)); outcome ");
}

// The native closure and the rejecting caller compete for one transfer.
// Neither invocation nor release may run under the handoff lock.
function handoff(out: mut<Writer>, tree: Tree, row: Foreign, infallible: boolean): void {
    out.text("{ let slot = std::sync::Arc::new(std::sync::Mutex::new(Some(");
    expression(out, tree, tree.expressions.item(row.inputs, 0));
    out.text("))); let worker = std::sync::Arc::clone(&slot); ");
    out.text("match tsonic_runtime::native(move || ");
    nativePath(out, tree, row);
    out.text("(move || { let mut job = worker.lock().unwrap().take().unwrap(); ");
    invokeJob(out, infallible);
    out.text("})) { Ok(value) => Ok(value), Err(error) => { ");
    out.text("let job = slot.lock().unwrap().take().unwrap(); ");
    out.text("tsonic_runtime::TryRelease::try_release(job)?; Err(error) } } }");
}

function invocation(out: mut<Writer>, tree: Tree, row: Builtin | Invoke | Foreign, propagate: boolean): void {
    const groups = is<Invoke>(row) ? groupElements(out, tree, row.inputs) : null;
    const contract = !out.access && is<Invoke>(row) && row.contract;
    if (contract) {
        out.text("unsafe { ");
    }
    if (contract) {
        out.access = true;
    }
    if (is<Foreign>(row)) {
        const worker = row.worker;
        if (worker !== null) {
            return handoff(out, tree, row, worker.plain);
        }
        if (row.target.access !== "call") {
            return nativeMember(out, tree, row);
        }
        out.text(row.inputs.count === 0 ? "tsonic_runtime::native(|| " : "tsonic_runtime::native(move || ");
        if (row.premise === null) {
            nativePath(out, tree, row);
        } else if (row.inputs.count === 0) {
            acknowledgedCall(out, tree, row);
            return out.text(")");
        } else {
            out.text("match ");
        }
    } else if (is<Builtin>(row)) {
        const path = out.direct ? (row.runningPath ?? row.path) : row.path;
        out.text(path);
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
            expression(out, tree, tree.expressions.item(inputs, i));
        }
    }
    const tuple = is<Foreign>(row) && row.premise !== null && inputs.count === 1;
    out.text(tuple ? ",)" : ")");
    if (contract) {
        out.access = false;
        out.text(" }");
    }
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
function selection(out: mut<Writer>, tree: Tree, row: Matches | Extract): void {
    if (is<Matches>(row)) {
        const tags = row.tags;
        if (is<boolean>(tags)) {
            out.text("{ let _ = &");
            plain(out, tree, row.value, true);
            out.text(tags ? "; true }" : "; false }");
            return;
        }
        const subject = tree.expressions.at(row.value);
        out.text(is<Load>(subject) ? "matches!(*" : "matches!(");
        plain(out, tree, is<Load>(subject) ? subject.pointer : row.value, true);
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
        return projected(out, tree, row);
    }
    out.text(row.boxed ? "(match " : "match ");
    plain(out, tree, row.value, true);
    out.text(" { ");
    pattern(out, row.tag, true);
    out.text(" => payload, _ => unreachable!() }");
    if (row.boxed) {
        out.text(").into_inner()");
    }
}
function openProjection(out: mut<Writer>, tree: Tree, owner: Id<Expression>, write: boolean): void {
    out.text(write ? "(*{ let base = &raw mut " : "(*{ let base = &raw const ");
    plain(out, tree, owner, true);
    out.text("; match &*base { ");
}
function projected(out: mut<Writer>, tree: Tree, row: Extract | Payload): void {
    if (is<Extract>(row)) {
        openProjection(out, tree, row.value, row.write);
        pattern(out, row.tag, true);
        finishProjection(out, row.boxed, row.write);
    } else {
        openProjection(out, tree, row.owner, row.write);
        out.text("Some(payload)");
        finishProjection(out, row.boxed, row.write);
    }
}
function finishProjection(out: mut<Writer>, boxed: boolean, write: boolean): void {
    out.text(boxed ? " => payload.payload()" : " => tsonic_runtime::place::project(base, payload)");
    if (write) {
        out.text(".cast_mut()");
    }
    out.text(", _ => unreachable!() } })");
}
function remap(out: mut<Writer>, tree: Tree, row: Remap): void {
    out.text(row.reference ? "match &" : "match ");
    plain(out, tree, row.value, true);
    out.text(" { ");
    for (let i: uint32 = 0; i < row.mappings.count; i += 1) {
        const mapping = tree.mappings.at(tree.mappings.item(row.mappings, i));
        pattern(out, mapping.source, true);
        out.text(" => ");
        const convert = mapping.action !== "same" && mapping.target.path !== "";
        if (convert) {
            out.text("{ let payload = ");
            const action = mapping.action;
            if (action === "clone") {
                out.text("(*payload).clone()");
            } else if (action === "read") {
                out.text("unsafe { payload.as_ref() }.clone()");
            } else if (action === "rebox") {
                out.text("tsonic_runtime::Block::new(unsafe { payload.as_ref() }.clone())");
            } else if (action === "object") {
                out.text("core::ptr::NonNull::from(&**payload)");
            } else if (action === "block") {
                out.text("unsafe { core::ptr::NonNull::new_unchecked(payload.payload().cast_mut()) }");
            } else if (action === "address") {
                out.text("core::ptr::NonNull::from(payload)");
            } else if (action === "scalar") {
                out.text("*payload");
            } else {
                out.text(action);
                out.text("::Object(&raw const **payload)");
            }
            out.text("; ");
        }
        if (mapping.source.path === "" && mapping.target.path !== "") {
            out.text(mapping.target.path);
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
function retirement(out: mut<Writer>, tree: Tree, row: FunctionValue, capture: Captured | null): void {
    out.text(row.alias);
    out.text("::Independent({ ");
    if (capture !== null) {
        out.text("let environment = ");
        expression(out, tree, capture.object);
        out.text("; ");
    }
    out.text("Box::new(move |invoke| if invoke { ");
    openCall(out, row.effect);
    out.text(row.path);
    out.text(capture === null ? "()" : "(environment)");
    closeCall(out, row.effect);
    out.text(
        capture === null
            ? " } else { Ok(()) }) })"
            : " } else { tsonic_runtime::TryRelease::try_release(environment) }) })",
    );
}

function functionValue(out: mut<Writer>, tree: Tree, row: FunctionValue, capture: Captured | null): void {
    if (row.form.independent) {
        return retirement(out, tree, row, capture);
    }
    if (row.form.pointer) {
        return functionItem(out, row);
    }
    if (row.form.job) {
        out.text(row.form.exclusive ? "tsonic_runtime::scope::Job::exclusive(" : "tsonic_runtime::scope::Job::new(");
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
        out.text(row.path);
        return out.text(capture === null ? "()" : "(&environment) }");
    }
    const typed = row.form.typed;
    adapterStart(out, tree, row, capture);
    if (capture !== null) {
        expression(out, tree, capture.object);
        if (!typed) {
            out.text(", ");
        }
    }
    adapterInputs(out, row, capture !== null);
    if (!row.form.plain) {
        openCall(out, row.effect);
    }
    out.text(row.path);
    out.text("(");
    if (capture !== null) {
        out.text(!typed ? "_env.cast()" : row.form.bound ? "environment" : "&environment");
    }
    adapterArguments(out, row, capture !== null);
    if (!row.form.plain) {
        closeCall(out, row.effect);
    }
    adapterEnd(out, row, capture);
}
function callResult(out: mut<Writer>, fails: boolean | null, propagate: boolean): void {
    if (fails === null) {
        return;
    }
    if (!fails) {
        out.text('.expect("verified infallible call")');
    } else if (propagate) {
        out.text("?");
    }
}
function indirect(out: mut<Writer>, tree: Tree, row: Indirect | Rewrite, propagate: boolean): void {
    const enclosing = out.access;
    const form = is<Rewrite>(row) ? row.form : row.form;
    const typed = form !== null && form.typed;
    if (is<Rewrite>(row)) {
        out.text("{ let function = by");
    } else {
        const raw = rawPlace(tree, row.callee);
        out.text(raw ? "{ let function = unsafe { &" : "{ let function = &");
        if (form !== null && form.consumes) {
            out.text("mut ");
        }
        plain(out, tree, row.callee, true);
        if (raw) {
            out.text(" }");
        }
    }
    out.text("; ");
    beginInvocation(out, form);
    if (!typed) {
        out.access = true;
    }
    if (is<Rewrite>(row)) {
        out.text(typed ? "found" : ", found");
    } else {
        for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
            if (!typed || i !== 0) {
                out.text(", ");
            }
            expression(out, tree, tree.expressions.item(row.inputs, i));
        }
    }
    out.text(typed ? ") }" : ") } }");
    out.access = enclosing;
    if (is<Indirect>(row)) {
        callResult(out, row.fails, propagate);
    }
}
function dispatch(out: mut<Writer>, tree: Tree, row: Dispatch, propagate: boolean): void {
    const owner = row.owner;
    const first: uint32 = owner === null ? 1 : 0;
    out.text(owner === null ? "(" : concat(owner, "::call_"));
    if (owner === null) {
        expression(out, tree, tree.expressions.item(row.inputs, 0));
    }
    if (owner === null) {
        out.text(").call_");
    }
    out.text(decimal(row.position));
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
function common(out: mut<Writer>, tree: Tree, row: Common): void {
    // A loan enum already holds pointers to the original payloads.
    const lent = is<Lent>(tree.expressions.at(row.owner));
    if (lent) {
        out.text("(*(match ");
        plain(out, tree, row.owner, true);
        out.text(" { ");
    } else {
        openProjection(out, tree, row.owner, row.write);
    }
    for (let i: uint32 = 0; i < row.fields.count; i += 1) {
        const field = tree.projections.at(tree.projections.item(row.fields, i));
        pattern(out, field.tag, true);
        if (lent) {
            out.text(" => &raw const (*payload.as_ptr()).");
        } else if (field.boxed) {
            out.text(
                row.write ? " => &raw mut (*payload.payload().cast_mut())." : " => &raw const (*payload.payload()).",
            );
        } else {
            out.text(" => tsonic_runtime::place::project(base, &payload.");
        }
        out.text(field.name);
        if (!lent && !field.boxed) {
            out.text(row.write ? ").cast_mut()" : ")");
        }
        out.text(", ");
    }
    if (!row.exhaustive) {
        out.text("_ => unreachable!()");
    }
    out.text(lent ? " }))" : " } })");
}
function rewrite(out: mut<Writer>, tree: Tree, row: Rewrite, propagate: boolean): void {
    out.text("{ let text = ");
    expression(out, tree, tree.expressions.item(row.inputs, 0));
    out.text("; let pattern = ");
    expression(out, tree, tree.expressions.item(row.inputs, 1));
    out.text("; let by = ");
    expression(out, tree, tree.expressions.item(row.inputs, 2));
    out.text("; tsonic_runtime::pattern::rewrite(text, pattern, ");
    out.text(row.all ? "true" : "false");
    out.text(row.form.plain ? ", |found| Ok(" : ", |found| ");
    indirect(out, tree, row, false);
    out.text(row.form.plain ? ")) }" : ") }");
    if (!row.fails) {
        out.text('.expect("verified infallible replacement")');
    } else if (propagate) {
        out.text("?");
    }
}
function adapt(out: mut<Writer>, tree: Tree, row: Adapt): void {
    const name = row.form;
    if (name === "executor-owner") {
        expression(out, tree, row.value);
        return out.text(".clone()");
    }
    if (name === "retirement") {
        out.text("{ let job = ");
        expression(out, tree, row.value);
        out.text(".into_retirement(); let owner = tsonic_runtime::Owned::new(core::cell::Cell::new(Some(job)), ");
        out.text("|slot| match slot.into_inner() { Some(job) => job(false), None => Ok(()) }); ");
        return out.text("Box::new(move || owner.get().take().unwrap()(true)) }");
    }
    if (name === "boxed-plain" || name === "boxed-once") {
        out.text("{ let owner = tsonic_runtime::Owned::new(core::cell::Cell::new(Some(");
        expression(out, tree, row.value);
        out.text(")), |slot| tsonic_runtime::TryRelease::try_release(slot.into_inner())); ");
        out.text("Box::new(move || { let mut job = owner.get().take().unwrap(); ");
        invokeJob(out, name === "boxed-plain");
        return out.text("}) }");
    }
    addressStart(out, name);
    if (name === "empty-array") {
        out.text("tsonic_runtime::Empty::from");
    }
    if (name === "borrow") {
        out.text("core::ptr::from_ref");
    }
    if (name === "mut") {
        out.text("core::ptr::from_mut");
    }
    if (name === "ref-string") {
        out.text("&");
    }
    const copy = name === "copy-str" || name === "copy-string" || name === "from-string" || name === "cow-str";
    if (copy) {
        out.text("tsonic_runtime::Text::from(");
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
        out.text(".map(|item| unsafe { core::clone::Clone::clone(item.as_ref()) })");
    } else if (name === "option-read") {
        out.text(".as_ref().map(core::ptr::NonNull::from)");
    } else if (name === "option(borrow)") {
        out.text(".map(core::ptr::NonNull::from)");
    } else if (name === "option-block") {
        out.text(".map(tsonic_runtime::Block::new)");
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
        if (!propagate) {
            printExpression(out, tree, row.value, false);
            return out.text(".and_then(|task| crate::tsonic_driver::retain(task, ts0_executor))");
        }
        out.text("crate::tsonic_driver::retain(");
        expression(out, tree, row.value);
        return out.text(", ts0_executor)?");
    }
    if (row.action === "detach" && tree.installed) {
        out.text("crate::tsonic_driver::detach(");
        expression(out, tree, row.value);
        return out.text(propagate ? ", ts0_executor)?" : ", ts0_executor)");
    }
    const completion = row.completion;
    if (completion !== null) {
        const name = binding(tree, completion.slot);
        const close = completion.close;
        beginTask(out, true, tree.installed);
        out.text(name);
        if (close === null) {
            out.text(", |_| Ok(())");
        } else {
            out.text(", ");
            out.text(close);
        }
        out.text("), |");
        out.text(name);
        out.text("| tsonic_runtime::task::Delivery::from((|| Ok(");
    } else if (row.action === "start") {
        beginTask(out, false, tree.installed);
    }
    expression(out, tree, row.value);
    if (completion !== null) {
        out.text("))())");
    }
    if (row.action === "detach") {
        out.text(".background(");
        quote(out, row.place);
        out.text(")");
    } else {
        taskResult(out, row.release, row.place, tree.installed);
    }
    out.text('.expect("application task loop")');
}
function shape(out: mut<Writer>, tree: Tree, row: Optional | Payload): void {
    if (is<Optional>(row)) {
        const value = row.value;
        if (value === null) {
            out.text("None");
        } else {
            out.text("Some(");
            expression(out, tree, value);
            out.text(")");
        }
    } else if (is<Payload>(row)) {
        projected(out, tree, row);
    }
}
function template(out: mut<Writer>, tree: Tree, row: Template): void {
    out.text('tsonic_runtime::template(format_args!("');
    for (let i: uint32 = 0; i < row.parts.count; i += 1) {
        out.text("{}");
    }
    out.text('"');
    for (let i: uint32 = 0; i < row.parts.count; i += 1) {
        out.text(", ");
        expression(out, tree, tree.expressions.item(row.parts, i));
    }
    out.text("))");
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
            iteratorEnd(out, row);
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
        out.text("tsonic_runtime::function::Held::new(");
    }
    expression(out, tree, row.source);
    if (row.held) {
        out.text(")");
    }
    out.text("; move |");
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        if (i !== 0) {
            out.text(", ");
        }
        out.text(binding(tree, tree.bindings.item(row.inputs, i)));
    }
    out.text("| -> Result<_, tsonic_runtime::Failure> { Ok(");
    expression(out, tree, row.result);
    out.text(") } }");
}
function detached(out: mut<Writer>, tree: Tree, row: Detached): void {
    out.text("{ fields");
    out.text(binding(tree, row.owner));
    const position = row.position;
    if (position === null) {
        out.text(".complete(); ");
    } else {
        out.text(".take(");
        out.text(decimal(position));
        out.text("); ");
    }
    expression(out, tree, row.value);
    out.text(" }");
}
export function atomic(out: mut<Writer>, tree: Tree, row: AtomicMethod): void {
    if (row.pointer && row.name !== "store") {
        out.text("core::ptr::NonNull::new(");
    }
    out.text("(");
    expression(out, tree, tree.expressions.item(row.inputs, 0));
    out.text(").");
    out.text(row.name);
    out.text("(");
    for (let i: uint32 = 1; i < row.inputs.count; i += 1) {
        if (row.pointer) {
            out.text("(");
        }
        expression(out, tree, tree.expressions.item(row.inputs, i));
        if (row.pointer) {
            out.text(").as_ptr()");
        }
        out.text(", ");
    }
    atomicEnd(out, row);
}
