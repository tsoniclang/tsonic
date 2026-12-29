import { withCaller } from "./runtime/executor.js";
import { retainedPlace } from "./loan.js";
import type { Routine } from "../tree/routine.js";
import { Aggregate, DefaultValue, MachineUnit } from "../tree/expression.js";
import { type Symbols, typeName } from "./types.js";
import { Invoke, Cast, type Operand, type Expression, Reference } from "../tree/expression.js";
import {
    Extend,
    BeginScan,
    Scan,
    Round,
    RequestItem,
    IfEnded,
    ReceiveItem,
    Park,
    Wait,
    Background,
    Propagate,
    BindWaiting,
    SetFlag,
    IfFlag,
    SelectCase,
    RememberFailure,
    IfReleaseFailed,
    ReleaseValue,
} from "../tree/statement.js";
import {
    Break,
    Continue,
    Storage,
    Try,
    Guard,
    Passage,
    When,
    Raise,
    Unreachable,
    Assign,
    If,
    Goto,
    Label,
    Line,
    Return,
    type Statement,
    type Condition,
} from "../tree/statement.js";
import { expression, invocation, operand, machine } from "./code.js";

export function label(value: Label): string {
    return `L${value.number}_${value.part.suffix}`;
}

function collect(symbols: Symbols, call: string, enabled: boolean): string {
    return enabled
        ? `try { ${call} } catch (${symbols.support("Fault")} ${symbols.cleanupFailure}) { releaseError = ${symbols.cleanupFailure}; }`
        : call;
}

function release(symbols: Symbols, value: ReleaseValue): string {
    const place = operand(symbols, value.place);
    if (value.block) {
        return place + ".Free();";
    }
    const retire = value.retire;
    if (retire !== null) {
        return collect(symbols, `${place}.Retire(${symbols.executor.delegate(retire)});`, value.collect);
    }
    const policy = value.policy;
    if (policy !== null) {
        const args = withCaller(symbols.executor.releases.contains(policy), "ref " + place);
        return collect(symbols, `M0.R${policy}.End(${args});`, value.collect);
    }
    const group = value.group;
    const hook = value.hook;
    let call = "";
    if (hook !== null) {
        const args = withCaller(symbols.executor.methods.contains(hook), "ref " + place);
        call = `M0.${symbols.method(hook)}(${args});`;
    }
    if (group !== null) {
        const action = value.binding ? symbols.support("Binding") : `S${group}`;
        if (value.push) {
            return `Work<${action}>.Push(ref pending, ref ${place});`;
        }
        call = `Work<${action}>.Run(${withCaller(value.caller, "ref " + place)});`;
    }
    if (value.free) {
        call += place + ".End(" + symbols.executor.policy(value.element) + ");";
    }
    return collect(symbols, call, value.collect);
}

const enterWait = "{ bool wasInterrupted = Interrupted; try { ";
export const leaveWait = "} finally { if (!wasInterrupted && Interrupted) {";

function suspension(symbols: Symbols, value: Background | Wait): string {
    if (is<Background>(value)) {
        const root = symbols.root;
        if (root === null || root.report === null) {
            throw new Error("Missing selected background report");
        }
        const report = root.report;
        const failure = symbols.taskFailure;
        const args = withCaller(
            symbols.executor.methods.contains(report),
            `${symbols.support("ErrorValue")}.Hold(${failure}), true`,
        );
        return (
            `try { ${symbols.slots[value.task]}.Background(${symbols.admission()}); } ` +
            `catch (${symbols.support("Fault")} ${failure}) { M0.${symbols.method(report)}(${args}); }`
        );
    }
    if (is<Wait>(value)) {
        const call = `await ${symbols.slots[value.task]}.Wait(this)`;
        const result = value.result;
        if (result === null) {
            return enterWait + call + ";";
        }
        return (
            enterWait +
            `var ${symbols.received} = ${call}; ` +
            (value.install
                ? `${symbols.slots[result]}.Set(${symbols.received});`
                : `${symbols.slots[result]} = ${symbols.received};`)
        );
    }
    return leaveWait;
}

function producer(symbols: Symbols, value: Park, row: Routine): string {
    if (row.directIterator) {
        const offer: borrow<Operand | null> = value.item;
        return offer === null ? "" : `yield return ${operand(symbols, offer)};`;
    }
    const iterator = row.iterator;
    const item: borrow<Operand | null> = value.item;
    if (item === null) {
        return iterator ? "if (Interrupted) {" : enterWait + "await Open(); " + leaveWait;
    }
    if (iterator) {
        const offered = operand(symbols, item);
        if (row.asyncIterator) {
            return `try { yield return ${offered}; } finally { if (Interrupted) {`;
        }
        const stop = value.relay ? "" : `if (!Consumer(${offered})) `;
        return `try { if (Consumer == null) yield return ${offered}; else ${stop}yield return default; } finally { if (Interrupted) {`;
    }
    return enterWait + `await Offer(${operand(symbols, item)}); ` + leaveWait;
}

export function extent(symbols: Symbols, slot: uint32): string {
    const form = symbols.lists.get(slot);
    const name = symbols.slots[slot];
    return form === null ? `${name}.Count()` : `(uint)${name}.${form === "list" ? "Count" : "Length"}`;
}

function scan(symbols: Symbols, value: BeginScan | Scan): string {
    const slot = value.source;
    if (is<BeginScan>(value)) {
        const limit = value.bounded ? ` uint extent${slot} = ${extent(symbols, slot)};` : "";
        return `uint scan${slot} = 0;` + limit;
    }
    const target = value.result;
    const method = value.method;
    if (method === null) {
        return `bool more${target} = scan${slot} < extent${slot}; if (more${target}) ${symbols.slots[target]} = scan${slot}++;`;
    }
    return `bool more${target} = ${symbols.slots[slot]}.${method}(ref scan${slot}, out var read${target}); if (more${target}) ${symbols.slots[target]} = read${target};`;
}

// Use the reader at this request only. Step succeeds after Current,
// so failure in either CLR call consumes the cursor before unwinding.
function synchronous(symbols: Symbols, value: RequestItem, iterator: boolean): string {
    const id = value.result;
    const cursor = `${symbols.slots[value.cursor]}`;
    if (value.walk) {
        return `bool more${id} = ${cursor}.Walk(Take${id});`;
    }
    const relay =
        iterator && value.relay
            ? `if (Consumer != null) { turn${id} = default; more${id} = ${cursor}.Walk(Consumer); } else `
            : "";
    return (
        `${value.item} turn${id}; bool more${id} = false; ` +
        relay +
        `if (${cursor}.Reader is { } reader${id}) { ` +
        `try { more${id} = reader${id}.Step(out turn${id}); } ` +
        `finally { if (!more${id}) ${cursor}.End(); } } ` +
        `else more${id} = ${cursor}.MoveNext(out turn${id});`
    );
}

function asynchronous(symbols: Symbols, value: RequestItem): string {
    const id = value.result;
    const cursor = `${symbols.slots[value.cursor]}`;
    const move = `pendingMove${id}`;
    const reader = `moves${id}`;
    return (
        `Turn<${value.item}> turn${id} = default; Advance<${value.item}>? ${move} = null; ` +
        `if (${cursor}.Moves is { } ${reader}) { bool live${id} = false; try { ` +
        `bool more${id} = ${reader}.Step(out var item${id}, out var pending${id}); ` +
        `live${id} = more${id} || pending${id}; ` +
        `if (more${id}) turn${id} = new(${cursor}.Take(), item${id}); ` +
        `if (pending${id}) ${move} = new(this, ${cursor}.Take(), ${reader}, ${reader}); ` +
        `} finally { if (!live${id}) ${cursor}.Forget(); } } ` +
        `else ${move} = ${cursor}.Take().Next(this, out turn${id}); ` +
        `if (${move} != null) ${enterWait}turn${id} = await ${move};`
    );
}

function advance(symbols: Symbols, row: Routine, value: RequestItem | IfEnded | ReceiveItem | Round): string {
    const target = value.result;
    const turn = `turn${target}`;
    if (is<Round>(value)) {
        return value.walk
            ? `bool Take${target}(${typeName(row.slots[target].type)} ${turn}) { ${symbols.slots[target]} = ${turn};`
            : "";
    }
    if (is<IfEnded>(value)) {
        const id = value.operation;
        // Exhaustion leaves the protected region by a jump before item delivery.
        const done = id === null ? "" : ` done${id} = true;`;
        return value.waits ? `if (!${turn}.More) {${done}` : `if (!more${target}) {${done}`;
    }
    const cursor = `${symbols.slots[value.cursor]}`;
    if (is<RequestItem>(value)) {
        return value.waits
            ? asynchronous(symbols, value)
            : synchronous(symbols, value, row.iterator && !row.asyncIterator);
    }
    const item = value.waits ? turn + ".Item" : turn;
    const take = value.install ? `${symbols.slots[target]}.Set(${item});` : `${symbols.slots[target]} = ${item};`;
    if (value.walk) {
        return "";
    }
    if (row.iterator && !row.asyncIterator && value.relay) {
        return "if (Consumer == null) " + take;
    }
    return value.waits ? `${cursor} = ${turn}.Rest; ${take}` : take;
}

function selection(
    value: BindWaiting | SetFlag | IfFlag | SelectCase | RememberFailure | IfReleaseFailed | Propagate,
): string {
    if (is<BindWaiting>(value)) {
        return `way${value.passage.guard} = ${value.passage.edge};`;
    }
    if (is<SetFlag>(value)) {
        const unless = value.unless;
        const prefix = unless === null ? "" : `if (!flag${unless}) `;
        return `${prefix}flag${value.flag} = ${value.value ? "true" : "false"};`;
    }
    if (is<IfFlag>(value)) {
        return `if (flag${value.flag}) {`;
    }
    if (is<SelectCase>(value)) {
        if (value.test) {
            return `if (case${value.scope} == ${value.number}) {`;
        }
        return `case${value.scope} = ${value.number};`;
    }
    if (is<RememberFailure>(value)) {
        return "if (releaseError != null) { lastRelease = releaseError; releaseError = null;";
    }
    if (is<IfReleaseFailed>(value)) {
        const cell = value.saved ? "lastRelease" : "releaseError";
        return `if (${cell} != null) { var fault${value.start} = ${cell}; ${cell} = null;`;
    }
    return `throw fault${value.start};`;
}

function extend(symbols: Symbols, step: Extend): string {
    const target = operand(symbols, step.prefix);
    const held = operand(symbols, step.held);
    if (step.direct) {
        return `${symbols.support("Text")}.Extend(ref ${target}, ${held});`;
    }
    const call = step.text
        ? `${symbols.support("Text")}.Extend(ref ${target}, ${held}); ${held} = ${target};`
        : `${target}.AppendOwned(0, ${held}.Take()); ${held}.Set(${target}.Take());`;
    return step.flag === null ? call : `if (flag${step.flag}) { ${call} }`;
}

function branch(symbols: Symbols, row: Routine, value: If): string {
    const test: borrow<Expression | Condition> = value.test;
    if (is<IfFlag>(test) && value.invert) {
        return `if (!flag${test.flag}) {`;
    }
    const op = value.invert ? "!=" : "==";
    if (is<When>(test)) {
        return `if (way${test.passage.guard} ${op} ${test.passage.edge}) {`;
    }
    if (is<SelectCase>(test)) {
        return `if (case${test.scope} ${op} ${test.number}) {`;
    }
    if (is<IfEnded>(test)) {
        return advance(symbols, row, test);
    }
    if (is<Condition>(test)) {
        return selection(test);
    }
    let text = "";
    if (value.predicate !== null) {
        const step: borrow<Statement> = row.nodes[value.predicate];
        if (!is<Assign>(step)) {
            throw new Error("Missing scalar predicate");
        }
        text = expression(symbols, step.value, "");
    } else {
        text = expression(symbols, test, "");
    }
    return value.invert ? `if (!(${text})) {` : `if (${text}) {`;
}

export function statement(symbols: Symbols, row: Routine, value: Statement, callback: boolean): string {
    const waits = row.outcome !== null && !row.inlineBody && !row.directIterator;
    if (is<Park>(value)) {
        return producer(symbols, value, row);
    }
    if (is<BeginScan | Scan>(value)) {
        return scan(symbols, value);
    }
    if (is<RequestItem | ReceiveItem | Round>(value)) {
        return advance(symbols, row, value);
    }
    if (is<Background | Wait>(value)) {
        return suspension(symbols, value);
    }
    if (is<BindWaiting | SetFlag | SelectCase | Propagate>(value)) {
        return selection(value);
    }
    if (is<Extend>(value)) {
        return extend(symbols, value);
    }
    if (is<ReleaseValue>(value)) {
        return release(symbols, value);
    }
    if (is<Storage>(value)) {
        return "try {";
    }
    if (is<Try>(value)) {
        const id = value.operation;
        const reset = value.reset;
        if (reset !== null) {
            return `case${reset} = -1; try {`;
        }
        if (id !== null) {
            const close = waits ? `bool interrupted${id} = Interrupted; ` : "";
            return `${close}bool done${id} = false; try {`;
        }
        const slot = value.handler;
        return !waits || slot === null ? "try {" : `bool closing${slot} = Interrupted; try {`;
    }
    if (is<Raise>(value)) {
        return `throw ${symbols.slots[value.slot]}.Raise();`;
    }
    if (is<Guard>(value)) {
        return `long way${value.id} = -1; ${waits ? "global::System.Exception" : symbols.support("Fault")}? pending${value.id} = null; try {`;
    }
    if (is<Passage>(value)) {
        return `way${value.guard} = ${value.edge}; goto finish${value.guard};`;
    }
    if (is<Unreachable>(value)) {
        return "throw new global::System.Diagnostics.UnreachableException();";
    }
    if (is<Line>(value)) {
        return value.hidden ? "#line hidden" : `#line ${value.line} "${value.path}"`;
    }
    if (is<Assign>(value)) {
        return collect(symbols, assignment(symbols, row, value, waits), value.collect);
    }
    if (is<Return>(value)) {
        const resultType = row.outcome ?? row.result;
        const slot = value.slot;
        if (row.constructs) {
            return "return;";
        }
        if (row.iterator) {
            return "yield break;";
        }
        if (slot === null) {
            return waits || resultType.keyword === "global::Tsonic.Runtime.Unit" ? "return default;" : "return;";
        }
        if (!resultType.refReturn.isEmpty()) {
            return `return ref ${symbols.slots[slot]};`;
        }
        if (resultType.address) {
            return `return loan${slot};`;
        }
        return resultType.storage() ? `return ${symbols.slots[slot]}.Take();` : `return ${symbols.slots[slot]};`;
    }
    if (is<If>(value)) {
        return branch(symbols, row, value);
    }
    if (is<Break>(value)) {
        return callback ? "return false;" : "break;";
    }
    if (is<Continue>(value)) {
        return callback ? "return true;" : "continue;";
    }
    if (is<Goto>(value)) {
        return `goto ${label(value.target)};`;
    }
    if (is<Label>(value)) {
        return label(value) + ": ;";
    }
    throw new Error("Expected a leaf or a block header");
}

function guarded(symbols: Symbols, assign: string, site: string): string {
    return `try { ${assign} } catch (global::System.OverflowException) { throw ${symbols.support("Fault")}.At(${site}, ${symbols.support("Messages")}.ConversionRange); }`;
}

function assignedValue(symbols: Symbols, item: Assign, site: string): string {
    const target: borrow<Reference | null> = item.target;
    const value: borrow<Expression> = item.value;
    if (target !== null && !target.constant && symbols.nullable.contains(target.slot)) {
        if (is<Aggregate>(value) && value.armIndex !== null) {
            if (value.armIndex === 0) {
                return "null";
            }
            return operand(symbols, value.items[0]);
        }
        if (is<DefaultValue>(value)) {
            return "null";
        }
    }
    return expression(symbols, value, site);
}

function assignment(symbols: Symbols, row: Routine, value: Assign, waits: boolean): string {
    const target: borrow<Reference | null> = value.target;
    const site = symbols.site(row.method, value.site);
    if (target !== null && target.address && !target.constant && row.slots[target.slot].type.stackOnly) {
        return `${operand(symbols, target)} = ref ${expression(symbols, value.value, site)};`;
    }
    if (target !== null && (target.address || (value.bind && row.kept.contains(target.slot)))) {
        const source: borrow<Expression> = value.value;
        const next = is<Invoke>(source)
            ? invocation(symbols, source, "loan")
            : is<MachineUnit>(source)
              ? machine(symbols, source, site, true)
              : is<Reference>(source)
                ? retainedPlace(symbols, source)
                : `${symbols.support("Loan")}.Snapshot(${expression(symbols, source, site)})`;
        if (target.address) {
            return `${operand(symbols, target)} = ${next};`;
        }
        const id = target.slot;
        if (waits && row.nativeSlots.contains(id)) {
            return `loan${id} = ${next};`;
        }
        if (!row.atBinding.contains(id)) {
            return `loan${id} = ${next}; ${symbols.slots[id]} = ref loan${id}.Value;`;
        }
        const mode = row.slots[id].mode === "in " ? "ref readonly" : "ref";
        return `var loan${id} = ${next}; ${mode} var ${symbols.slots[id]} = ref loan${id}.Value;`;
    }
    const native =
        target !== null && !target.constant && target.fields.len() === 0 && symbols.lists.containsKey(target.slot);
    if (target !== null && native && value.install && is<DefaultValue>(value.value)) {
        return `${operand(symbols, target)} = [];`;
    }
    const plain =
        target !== null &&
        !target.constant &&
        target.fields.len() === 0 &&
        row.slots[target.slot].type.plainCollection();
    if (!native && !plain && value.install && target !== null) {
        const policy = target.fields.len() === 0 ? symbols.policies.get(target.slot) : null;
        const suffix = policy === null ? "" : ", " + policy;
        return `${operand(symbols, target)}.Set(${expression(symbols, value.value, site)}${suffix});`;
    }
    if (!native && !plain && value.install) {
        return expression(symbols, value.value, site) + ".End();";
    }
    const left = target === null ? "" : operand(symbols, target);
    const right = assignedValue(symbols, value, site);
    const prefix = value.returning ? "return " : target === null ? "" : left + (value.bind ? " = ref " : " = ");
    const assign = prefix + right + ";";
    if (value.bind && target !== null && row.atBinding.contains(target.slot)) {
        const local = row.slots[target.slot];
        const mode = local.mode === "in " ? "ref readonly" : "ref";
        return `${mode} ${symbols.spelling(typeName(local.type))} ${assign}`;
    }
    const rhs: borrow<Expression> = value.value;
    if (is<Cast>(rhs) && rhs.truncating) {
        return guarded(symbols, assign, site);
    }
    return assign;
}
