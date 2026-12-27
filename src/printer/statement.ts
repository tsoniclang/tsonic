import type { Routine } from "../tree/routine.js";
import { type Symbols, typeName } from "./types.js";
import { Invoke, Binary, Cast, type Operand, type Expression, Reference } from "../tree/expression.js";
import { RequestItem, IfEnded, ReceiveItem, Park, EndPark, Wait, Background, OnClose, Propagate, SavedCase, SetFlag, IfFlag, SelectCase, Cleanup, EndCondition, IfReleaseFailed, ReleaseValue } from "../tree/statement.js";
import { loopTest, giveResult, Storage, StorageEnd, Try, Catch, Guard, Passage, Finalize, Resume, When, Raise, Unreachable, Assign, Else, End, If, Goto, Label, Line, Return, type Statement } from "../tree/statement.js";
import { invocation, expression, operand, projection } from "./code.js";

export function label(value: Label): string { return `L${value.number}_${value.part.suffix}`; }

function dispose(slot: uint32): string {
    return `using (var closing = v${slot}) { v${slot} = null; }`;
}

function release(symbols: Symbols, row: Routine, value: ReleaseValue): string {
    const place = operand(symbols, value.place);
    const group = value.group;
    const hook = value.hook;
    let call = hook === null ? "" : `F${hook}(ref ${place});`;
    if (group !== null) {
        const action = value.binding ? "Binding" : `S${group}`;
        if (value.push) return `Work<${action}>.Push(ref pending, ref ${place});`;
        call = `Work<${action}>.Run(ref ${place});`;
    }
    if (!value.place.constant && row.localLoops.has(value.place.slot)) call = dispose(value.place.slot);
    else if (value.free) call += place + ".End();";
    if (value.collect) return `try { ${call} } catch (Fault failure) { releaseError = failure; }`;
    return call;
}

const enterWait = "{ bool wasInterrupted = Interrupted; try { ";
const leaveWait = "} finally { if (!wasInterrupted && Interrupted) {";

function suspension(value: Background | Wait | OnClose): string {
    if (is<Background>(value)) return `v${value.task}.Background();`;
    if (is<Wait>(value)) {
        const call = `await v${value.task}.Wait(this)`;
        const result = value.result;
        if (result === null) return enterWait + call + ";";
        return enterWait + `var received = ${call}; ` + (value.install ? `v${result}.Set(received);` : `v${result} = received;`);
    }
    return leaveWait;
}

function producer(symbols: Symbols, value: Park | EndPark, iterator: boolean): string {
    if (is<EndPark>(value)) {
        if (!iterator) return "} } }";
        return value.start ? "yield break; }" : "} }";
    }
    const item: borrow<Operand | null> = value.item;
    if (item === null) return iterator ? "if (Interrupted) {" : enterWait + "await Open(); " + leaveWait;
    if (iterator) return `try { yield return ${operand(symbols, item)}; } finally { if (Interrupted) {`;
    return enterWait + `await Offer(${operand(symbols, item)}); ` + leaveWait;
}

function advance(row: Routine, value: RequestItem | IfEnded | ReceiveItem): string {
    const target = value.result;
    const turn = `turn${target}`;
    if (is<IfEnded>(value)) {
        const id = value.operation;
        // Exhaustion leaves the protected region by a jump before item delivery.
        const done = id === null ? "" : ` done${id} = true;`;
        return value.waits ? `if (!${turn}.More) {${done}` : `if (!more${target}) {${done}`;
    }
    const cursor = `v${value.cursor}`;
    const local = row.localLoops.has(value.cursor);
    if (is<RequestItem>(value)) {
        if (local) return `bool more${target} = ${cursor}!.MoveNext();`;
        if (!value.waits) return `bool more${target} = ${cursor}.MoveNext(out var ${turn});`;
        return `Turn<${value.item}> ${turn}; ${enterWait}${turn} = await ${cursor}.Take().Next(this);`;
    }
    const item = local ? cursor + "!.Current" : value.waits ? turn + ".Item" : turn;
    const take = value.install ? `v${target}.Set(${item});` : `v${target} = ${item};`;
    return value.waits ? `${cursor} = ${turn}.Rest; ${take}` : take;
}

function selection(value: SavedCase | SetFlag | IfFlag | SelectCase | Cleanup | EndCondition | IfReleaseFailed | Propagate, waits: boolean): string {
    if (is<SavedCase>(value)) {
        const name = `saved${value.scope}_${value.operation}`;
        return value.save ? `long ${name} = case${value.scope};` : `case${value.scope} = ${name};`;
    }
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
    if (is<IfReleaseFailed>(value)) return "if (releaseError != null) {";
    return "if (releaseError != null) { var last = releaseError; releaseError = null; throw last; }";
}

export function statement(symbols: Symbols, row: Routine, value: Statement, named: boolean): string {
    const waits = row.outcome !== null && row.immediate === null && !row.directIterator;
    const iterator = row.iterator;
    if (iterator && !waits && is<EndPark>(value)) return "";
    if (iterator && !waits && is<Park>(value)) {
        const item: borrow<Operand | null> = value.item;
        return item === null ? "" : `yield return ${operand(symbols, item)};`;
    }
    if (is<Park | EndPark>(value)) return producer(symbols, value, iterator);
    if (is<RequestItem | ReceiveItem | IfEnded>(value)) return advance(row, value);
    if (is<Background>(value) || is<Wait>(value) || is<OnClose>(value)) return suspension(value);
    if (is<SavedCase | SetFlag | IfFlag | SelectCase | Cleanup | EndCondition | IfReleaseFailed | Propagate>(value)) return selection(value, waits);
    if (is<ReleaseValue>(value)) return release(symbols, row, value);
    if (is<Storage>(value)) return "try {";
    if (is<StorageEnd>(value)) return endStorage(row, value);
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
        return `} catch (Fault caught${value.slot})${filter} { v${value.slot}.Set(Text.ErrorText(caught${value.slot}));`;
    }
    if (is<Raise>(value)) return `throw Text.Error(v${value.slot}.Take());`;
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
    if (is<Assign>(value)) return assignment(symbols, row, value, waits);
    if (is<Return>(value)) {
        const resultType = row.outcome ?? row.result;
        const slot = value.slot;
        if (iterator) return "yield break;";
        if (slot === null) return waits || resultType.keyword === "Unit" ? "return default;" : "return;";
        if (resultType.address) return `return Address.Of(in ${place(symbols, row, slot)});`;
        return resultType.storage() ? `return v${slot}.Take();` : `return v${slot};`;
    }
    if (is<If>(value)) return `if (${expression(symbols, value.test)}) {`;
    if (is<Else>(value)) return "} else {";
    if (is<End>(value)) return "}";
    if (is<Goto>(value)) return `goto ${label(value.target)};`;
    return destination(value, waits, named);
}

function destination(value: Label, waits: boolean, named: boolean): string {
    const target = named ? label(value) + ": ;" : "";
    if (!waits || value.part.suffix === giveResult.suffix) return target;
    if (value.part.suffix === loopTest.suffix) return `bool closingLoop${value.number} = Interrupted; ` + target;
    return target + ` Interrupted = closingLoop${value.number};`;
}

function guarded(assign: string, fault: string): string {
    return `try { ${assign} } catch (global::System.OverflowException) { throw new Fault(Messages.${fault}); }`;
}

function place(symbols: Symbols, row: Routine, slot: uint32): string {
    let current = slot;
    while (true) {
        const index = row.directPlaces.get(current);
        if (index === null) return symbols.slots[current];
        const item: borrow<Statement> = row.statements[index];
        if (!is<Assign>(item)) throw new Error("Missing place definition");
        const source: borrow<Expression> = item.value;
        if (!is<Reference>(source) || source.constant || !row.directPlaces.has(source.slot)) return expression(symbols, source);
        if (source.fields.count !== 0) return projection(place(symbols, row, source.slot), source);
        current = source.slot;
    }
}

function assignment(symbols: Symbols, row: Routine, value: Assign, waits: boolean): string {
    const target: borrow<Reference | null> = value.target;
    if (target !== null && !target.constant) {
        const cursor = row.localLoops.get(target.slot);
        if (cursor !== null) {
            if (!is<Invoke>(value.value)) return "";
            return `v${cursor} = ${invocation(symbols, value.value, "Items")};`;
        }
    }
    if (waits && target !== null && value.bind) return `loan${target.slot} = Address.Of(in ${expression(symbols, value.value)});`;
    if (target !== null && target.address) return `${operand(symbols, target)} = Address.Of(in ${expression(symbols, value.value)});`;
    if (value.install && target !== null) return `${operand(symbols, target)}.Set(${expression(symbols, value.value)});`;
    if (value.install) return expression(symbols, value.value) + ".End();";
    const left = target === null ? "" : !target.constant && row.directPlaces.has(target.slot)
        ? place(symbols, row, target.slot) : operand(symbols, target);
    const right = value.bind && is<Reference>(value.value) && !value.value.constant && row.directPlaces.has(value.value.slot)
        ? projection(place(symbols, row, value.value.slot), value.value) : expression(symbols, value.value);
    const assign = (target === null ? "" : left + (value.bind ? " = ref " : " = ")) + right + ";";
    if (value.bind && target !== null && row.atBinding.has(target.slot)) {
        const local = row.slots[target.slot];
        const mode = local.mode === "in " ? "ref readonly" : "ref";
        return `scoped ${mode} ${typeName(local.type)} ${assign}`;
    }
    const rhs: borrow<Expression> = value.value;
    if (is<Binary>(rhs) && rhs.exact) return guarded(assign, "Overflow");
    if (is<Cast>(rhs) && rhs.exact) return guarded(assign, rhs.truncating ? "ConversionRange" : "Overflow");
    return assign;
}

function endStorage(row: Routine, value: StorageEnd): string {
    let result = "} finally {";
    for (const slot of value.slots) {
        const cursor = row.localLoops.get(slot);
        if (cursor === null) result += ` v${slot}.End();`;
        else if (cursor === slot) result += " " + dispose(slot);
    }
    return result;
}
