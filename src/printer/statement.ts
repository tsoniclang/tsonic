import { retainedPlace } from "./loan.js";
import type { Routine } from "../tree/routine.js";
import { DefaultValue } from "../tree/expression.js";
import { type Symbols, typeName } from "./types.js";
import { Invoke, Binary, Cast, type Operand, type Expression, Reference } from "../tree/expression.js";
import { Extend, BeginScan, Scan, Round, RequestItem, IfEnded, ReceiveItem, Park, EndPark, Wait, Background, OnClose, Propagate, BindWaiting, SetFlag, IfFlag, SelectCase, Cleanup, EndCondition, RememberFailure, IfReleaseFailed, ReleaseValue } from "../tree/statement.js";
import { Skip, Repeat, Switch, Case, loopTest, giveResult, Storage, StorageEnd, Try, Catch, Guard, Passage, Finalize, Resume, When, Raise, Unreachable, Assign, Else, End, If, Goto, Label, Line, Return, type Statement } from "../tree/statement.js";
import { expression, invocation, operand, projection } from "./code.js";

export function label(value: Label): string { return `L${value.number}_${value.part.suffix}`; }

function collect(call: string, enabled: boolean): string {
    return enabled ? `try { ${call} } catch (Fault failure) { releaseError = failure; }` : call;
}

function release(symbols: Symbols, value: ReleaseValue): string {
    const place = operand(symbols, value.place);
    const policy = value.policy;
    if (policy !== null) return collect(`M0.R${policy}.End(ref ${place});`, value.collect);
    const group = value.group;
    const hook = value.hook;
    let call = hook === null ? "" : `M0.${symbols.method(hook)}(ref ${place});`;
    if (group !== null) {
        const action = value.binding ? "Binding" : `S${group}`;
        if (value.push) return `Work<${action}>.Push(ref pending, ref ${place});`;
        call = `Work<${action}>.Run(ref ${place});`;
    }
    if (value.free) call += place + ".End();";
    return collect(call, value.collect);
}

const enterWait = "{ bool wasInterrupted = Interrupted; try { ";
const leaveWait = "} finally { if (!wasInterrupted && Interrupted) {";

function suspension(symbols: Symbols, value: Background | Wait | OnClose): string {
    if (is<Background>(value)) return `${symbols.slots[value.task]}.Background();`;
    if (is<Wait>(value)) {
        const call = `await ${symbols.slots[value.task]}.Wait(this)`;
        const result = value.result;
        if (result === null) return enterWait + call + ";";
        return enterWait + `var received = ${call}; ` + (value.install ? `${symbols.slots[result]}.Set(received);` : `${symbols.slots[result]} = received;`);
    }
    return leaveWait;
}

function producer(symbols: Symbols, value: Park | EndPark, row: Routine): string {
    if (row.directIterator) {
        if (is<EndPark>(value)) return "";
        const offer: borrow<Operand | null> = value.item;
        return offer === null ? "" : `yield return ${operand(symbols, offer)};`;
    }
    const iterator = row.iterator;
    if (is<EndPark>(value)) {
        if (!iterator) return "} } }";
        return value.start ? "yield break; }" : "} }";
    }
    const item: borrow<Operand | null> = value.item;
    if (item === null) return iterator ? "if (Interrupted) {" : enterWait + "await Open(); " + leaveWait;
    if (iterator) {
        const offered = operand(symbols, item);
        if (row.asyncIterator) return `try { yield return ${offered}; } finally { if (Interrupted) {`;
        const stop = value.relay ? "" : `if (!Consumer(${offered})) `;
        return `try { if (Consumer == null) yield return ${offered}; else ${stop}yield return default; } finally { if (Interrupted) {`;
    }
    return enterWait + `await Offer(${operand(symbols, item)}); ` + leaveWait;
}

function scan(symbols: Symbols, value: BeginScan | Scan): string {
    const slot = value.source;
    if (is<BeginScan>(value)) {
        const form = symbols.lists.get(slot);
        const count = form === null ? `${symbols.slots[slot]}.Count()` : `(uint)${symbols.slots[slot]}.${form === "list" ? "Count" : "Length"}`;
        const extent = value.bounded ? ` uint extent${slot} = ${count};` : "";
        return `uint scan${slot} = 0;` + extent;
    }
    const target = value.result;
    const method = value.method;
    if (method === null) return `bool more${target} = scan${slot} < extent${slot}; if (more${target}) ${symbols.slots[target]} = scan${slot}++;`;
    return `bool more${target} = ${symbols.slots[slot]}.${method}(ref scan${slot}, out var read${target}); if (more${target}) ${symbols.slots[target]} = read${target};`;
}

// Use the reader at this request only. Step succeeds after Current,
// so failure in either CLR call consumes the cursor before unwinding.
function synchronous(symbols: Symbols, value: RequestItem, iterator: boolean): string {
    const id = value.result;
    const cursor = `${symbols.slots[value.cursor]}`;
    if (value.walk) return `bool more${id} = ${cursor}.Walk(Take${id});`;
    const relay = iterator && value.relay ? `if (Consumer != null) { turn${id} = default; more${id} = ${cursor}.Walk(Consumer); } else ` : "";
    return `${value.item} turn${id}; bool more${id} = false; ` + relay +
        `if (${cursor}.Reader is { } reader${id}) { ` +
        `try { more${id} = reader${id}.Step(out turn${id}); } ` +
        `finally { if (!more${id}) ${cursor}.End(); } } ` +
        `else more${id} = ${cursor}.MoveNext(out turn${id});`;
}

function asynchronous(symbols: Symbols, value: RequestItem): string {
    const id = value.result;
    const cursor = `${symbols.slots[value.cursor]}`;
    const move = `pendingMove${id}`;
    const reader = `moves${id}`;
    return `Turn<${value.item}> turn${id} = default; Advance<${value.item}>? ${move} = null; ` +
        `if (${cursor}.Moves is { } ${reader}) { bool live${id} = false; try { ` +
        `bool more${id} = ${reader}.Step(out var item${id}, out var pending${id}); ` +
        `live${id} = more${id} || pending${id}; ` +
        `if (more${id}) turn${id} = new(${cursor}.Take(), item${id}); ` +
        `if (pending${id}) ${move} = new(this, ${cursor}.Take(), ${reader}, ${reader}); ` +
        `} finally { if (!live${id}) ${cursor}.Forget(); } } ` +
        `else ${move} = ${cursor}.Take().Next(this, out turn${id}); ` +
        `if (${move} != null) ${enterWait}turn${id} = await ${move};`;
}

function advance(symbols: Symbols, row: Routine, value: RequestItem | IfEnded | ReceiveItem | Round): string {
    const target = value.result;
    const turn = `turn${target}`;
    if (is<Round>(value)) return value.walk ? `bool Take${target}(${typeName(row.slots[target].type)} ${turn}) { ${symbols.slots[target]} = ${turn};` : "";
    if (is<IfEnded>(value)) {
        const id = value.operation;
        // Exhaustion leaves the protected region by a jump before item delivery.
        const done = id === null ? "" : ` done${id} = true;`;
        return value.waits ? `if (!${turn}.More) {${done}` : `if (!more${target}) {${done}`;
    }
    const cursor = `${symbols.slots[value.cursor]}`;
    if (is<RequestItem>(value)) return value.waits ? asynchronous(symbols, value) : synchronous(symbols, value, row.iterator && !row.asyncIterator);
    const item = value.waits ? turn + ".Item" : turn;
    const take = value.install ? `${symbols.slots[target]}.Set(${item});` : `${symbols.slots[target]} = ${item};`;
    if (value.walk) return "";
    if (row.iterator && !row.asyncIterator && value.relay) return "if (Consumer == null) " + take;
    return value.waits ? `${cursor} = ${turn}.Rest; ${take}` : take;
}

function selection(value: BindWaiting | SetFlag | IfFlag | SelectCase | Cleanup | EndCondition | RememberFailure | IfReleaseFailed | Propagate, waits: boolean): string {
    if (is<BindWaiting>(value)) return `way${value.passage.guard} = ${value.passage.edge};`;
    if (is<SetFlag>(value)) {
        const unless = value.unless;
        const prefix = unless === null ? "" : `if (!flag${unless}) `;
        return `${prefix}flag${value.flag} = ${value.value ? "true" : "false"};`;
    }
    if (is<IfFlag>(value)) return `if (flag${value.flag}) {`;
    if (is<SelectCase>(value)) {
        if (value.test) return `if (case${value.scope} == ${value.number}) {`;
        return `case${value.scope} = ${value.number};`;
    }
    if (is<Cleanup>(value)) {
        const id = value.operation;
        if (id === null) return "} finally {";
        const failed = waits ? `!done${id} && interrupted${id} == Interrupted` : `!done${id}`;
        return `done${id} = true; } finally { if (${failed}) {`;
    }
    if (is<EndCondition>(value)) return value.suspension ? "} }" : "}";
    if (is<RememberFailure>(value)) return "if (releaseError != null) { lastRelease = releaseError; releaseError = null;";
    if (is<IfReleaseFailed>(value)) {
        const cell = value.saved ? "lastRelease" : "releaseError";
        return `if (${cell} != null) { var fault${value.start} = ${cell}; ${cell} = null;`;
    }
    return `throw fault${value.start};`;
}

function extend(symbols: Symbols, step: Extend): string {
    const target = operand(symbols, step.prefix);
    const held = operand(symbols, step.held);
    if (step.direct) return `Text.Extend(ref ${target}, ${held});`;
    const call = step.text
        ? `Text.Extend(ref ${target}, ${held}); ${held} = ${target};`
        : `${target}.AppendOwned(0, ${held}.Take()); ${held}.Set(${target}.Take());`;
    return step.flag === null ? call : `if (flag${step.flag}) { ${call} }`;
}

export function statement(symbols: Symbols, row: Routine, value: Statement, named: boolean): string {
    const waits = row.outcome !== null && row.immediate === null && !row.directIterator;
    const iterator = row.iterator;
    if (is<Park | EndPark>(value)) return producer(symbols, value, row);
    if (is<BeginScan | Scan>(value)) return scan(symbols, value);
    if (is<RequestItem | ReceiveItem | IfEnded | Round>(value)) return advance(symbols, row, value);
    if (is<Background>(value) || is<Wait>(value) || is<OnClose>(value)) return suspension(symbols, value);
    if (is<BindWaiting | SetFlag | IfFlag | SelectCase | Cleanup | EndCondition | RememberFailure | IfReleaseFailed | Propagate>(value)) return selection(value, waits);
    if (is<Extend>(value)) return extend(symbols, value);
    if (is<ReleaseValue>(value)) return release(symbols, value);
    if (is<Storage>(value)) return "try {";
    if (is<StorageEnd>(value)) return endStorage(symbols, value);
    if (is<Try>(value)) {
        const id = value.operation;
        const reset = value.reset;
        if (reset !== null) return `case${reset} = -1; try {`;
        if (id !== null) {
            const close = waits ? `bool interrupted${id} = Interrupted; ` : "";
            return `${close}bool done${id} = false; try {`;
        }
        const slot = value.handler;
        return !waits || slot === null ? "try {" : `bool closing${slot} = Interrupted; try {`;
    }
    if (is<Catch>(value)) {
        const filter = waits ? ` when (closing${value.slot} == Interrupted)` : "";
        return `} catch (Fault caught${value.slot})${filter} { ${symbols.slots[value.slot]} = ErrorValue.Hold(caught${value.slot});`;
    }
    if (is<Raise>(value)) return `throw ${symbols.slots[value.slot]}.Raise();`;
    if (is<Guard>(value)) return `long way${value.id} = -1; ${waits ? "global::System.Exception" : "Fault"}? pending${value.id} = null; try {`;
    if (is<Passage>(value)) return `way${value.guard} = ${value.edge}; goto finish${value.guard};`;
    if (is<Finalize>(value)) {
        const id = value.id;
        const finish = named ? ` finish${id}: ;` : "";
        if (waits) return `} catch (global::System.Exception e${id}) when (e${id} is Fault or Closed) { pending${id} = e${id}; }${finish}`;
        return `} catch (Fault e${id}) { pending${id} = e${id}; }${finish}`;
    }
    if (is<Resume>(value)) return `if (pending${value.id} != null) throw pending${value.id};`;
    if (is<When>(value)) return `if (way${value.passage.guard} == ${value.passage.edge}) {`;
    if (is<Unreachable>(value)) return "throw new global::System.Diagnostics.UnreachableException();";
    if (is<Line>(value)) return value.hidden ? "#line hidden" : `#line ${value.line} "${value.path}"`;
    if (is<Assign>(value)) return collect(assignment(symbols, row, value, waits), value.collect);
    if (is<Return>(value)) {
        const resultType = row.outcome ?? row.result;
        const slot = value.slot;
        if (row.constructs) return "return;";
        if (iterator) return "yield break;";
        if (slot === null) return waits || resultType.keyword === "Unit" ? "return default;" : "return;";
        if (resultType.address) return `return loan${slot};`;
        return resultType.storage() ? `return ${symbols.slots[slot]}.Take();` : `return ${symbols.slots[slot]};`;
    }
    if (is<Skip | Switch | Case | Repeat>(value)) return branch(symbols, value);
    if (is<If>(value)) return `if (${expression(symbols, value.test, "")}) {`;
    if (is<Else>(value)) return "} else {";
    if (is<End>(value)) return "}";
    if (is<Goto>(value) && value.round) return value.target.part.suffix === loopTest.suffix ? "return true; }" : "return false;";
    if (is<Goto>(value)) return `goto ${label(value.target)};`;
    return destination(value, waits, named);
}

function destination(value: Label, waits: boolean, named: boolean): string {
    const target = named ? label(value) + ": ;" : "";
    if (!waits || value.part.suffix === giveResult.suffix) return target;
    if (value.part.suffix === loopTest.suffix) return `bool closingLoop${value.number} = Interrupted; ` + target;
    return target + ` Interrupted = closingLoop${value.number};`;
}

function guarded(assign: string, fault: string, site: string): string {
    return `try { ${assign} } catch (global::System.OverflowException) { throw Fault.At(${site}, Messages.${fault}); }`;
}

function place(symbols: Symbols, row: Routine, slot: uint32): string {
    let current = slot;
    while (true) {
        const index = row.directPlaces.get(current);
        if (index === null) return symbols.slots[current];
        const item: borrow<Statement> = row.statements[index];
        if (!is<Assign>(item)) throw new Error("Missing place definition");
        const source: borrow<Expression> = item.value;
        if (!is<Reference>(source) || source.constant || !row.directPlaces.has(source.slot)) return expression(symbols, source, symbols.site(row.method, item.site));
        if (source.fields.count !== 0) return projection(symbols, place(symbols, row, source.slot), source);
        current = source.slot;
    }
}

function assignment(symbols: Symbols, row: Routine, value: Assign, waits: boolean): string {
    const target: borrow<Reference | null> = value.target;
    const site = symbols.site(row.method, value.site);
    if (target !== null && (target.address || (value.bind && row.kept.has(target.slot)))) {
        const source: borrow<Expression> = value.value;
        const next = is<Invoke>(source) ? invocation(symbols, source, "loan") : is<Reference>(source)
            ? retainedPlace(symbols, source) : `Loan.Snapshot(${expression(symbols, source, site)})`;
        if (target.address) return `${operand(symbols, target)} = ${next};`;
        const id = target.slot;
        if (waits && row.nativeSlots.has(id)) return `loan${id} = ${next};`;
        if (!row.atBinding.has(id)) return `loan${id} = ${next}; ${symbols.slots[id]} = ref loan${id}.Value;`;
        const mode = row.slots[id].mode === "in " ? "ref readonly" : "ref";
        return `var loan${id} = ${next}; ${mode} var ${symbols.slots[id]} = ref loan${id}.Value;`;
    }
    const native = target !== null && !target.constant && target.fields.count === 0 && symbols.lists.has(target.slot);
    if (target !== null && native && value.install && is<DefaultValue>(value.value)) return `${operand(symbols, target)} = [];`;
    if (!native && value.install && target !== null) return `${operand(symbols, target)}.Set(${expression(symbols, value.value, site)});`;
    if (!native && value.install) return expression(symbols, value.value, site) + ".End();";
    const left = target === null ? "" : !target.constant && row.directPlaces.has(target.slot)
        ? place(symbols, row, target.slot) : operand(symbols, target);
    const right = value.bind && is<Reference>(value.value) && !value.value.constant && row.directPlaces.has(value.value.slot)
        ? projection(symbols, place(symbols, row, value.value.slot), value.value) : expression(symbols, value.value, site);
    const assign = (target === null ? "" : left + (value.bind ? " = ref " : " = ")) + right + ";";
    if (value.bind && target !== null && row.atBinding.has(target.slot)) {
        const local = row.slots[target.slot];
        const mode = local.mode === "in " ? "ref readonly" : "ref";
        return `${mode} ${typeName(local.type)} ${assign}`;
    }
    const rhs: borrow<Expression> = value.value;
    if (is<Binary>(rhs) && rhs.exact) return guarded(assign, "Overflow", site);
    if (is<Cast>(rhs) && rhs.exact) return guarded(assign, rhs.truncating ? "ConversionRange" : "Overflow", site);
    return assign;
}

function endStorage(symbols: Symbols, value: StorageEnd): string {
    let result = "} finally {";
    for (const slot of value.slots) result += ` ${symbols.slots[slot]}.End();`;
    return result;
}

function branch(symbols: Symbols, value: Skip | Switch | Case | Repeat): string {
    if (is<Skip>(value)) return "";
    if (is<Switch>(value)) return `switch (${symbols.slots[value.subject]}) {`;
    if (is<Case>(value)) return value.value === null ? "} default: {" : `case ${operand(symbols, value.value)}: {`;
    const condition: borrow<Expression | null> = value.test;
    if (condition === null) return "do {";
    const test = expression(symbols, condition, "");
    return value.after ? `} while (${test});` : `while (${test}) {`;
}
