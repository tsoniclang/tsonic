import { initializer } from "./numbers.js";
import type { Expression } from "../tree/expression.js";
import { withCaller } from "./runtime/executor.js";
import { ReadyTask, AsyncTask } from "../tree/routine.js";
import { Reference, Literal, FieldAccess } from "../tree/expression.js";
import { typeName } from "./types.js";
import { operand, childCode } from "./code.js";
import {
    Declare,
    Evaluate,
    Assign,
    If,
    While,
    For,
    ForEach,
    Switch,
    Try,
    Break,
    Continue,
    Return,
    Raise,
    Yield,
    Goto,
    ReleaseValue,
} from "../tree/statement.js";
import type { Routine } from "../tree/routine.js";
import { type Symbols } from "./types.js";
import { Label, type Statement } from "../tree/statement.js";

function label(row: Routine, number: uint32): string {
    return row.lexical ? `L${row.method}_${number}` : `L${number}`;
}

export function extent(symbols: Symbols, slot: uint32): string {
    const home = symbols.lists.get(slot);
    return symbols.slots[slot] + (home !== null && home === "list" ? ".Count" : ".Length");
}

export function statement(symbols: Symbols, row: Routine, value: Statement): string {
    if (is<Declare>(value)) {
        const variable = row.variables[value.variable];
        const type = symbols.spelling(typeName(variable.type));
        const name = symbols.slots[value.variable];
        const initial = value.initial;
        if (variable.conditional) {
            const cell = variable.backing;
            if (initial === null) {
                return cell.isEmpty()
                    ? `${type} ${name} = default!;`
                    : `${symbols.support("Loan")}<${type}> ${cell} = default;`;
            }
            const supplied = childCode(symbols, row, initial);
            return cell.isEmpty()
                ? `${name} = ${supplied};`
                : `${cell} = ${symbols.support("Loan")}.Of(new ${symbols.support("Cell")}<${type}>(${supplied}));`;
        }
        if (!variable.backing.isEmpty()) {
            const source = initial === null ? "default" : childCode(symbols, row, initial);
            if (!variable.mode.isEmpty()) {
                return `var ${variable.backing} = ${source};`;
            }
            return `var ${variable.backing} = ${symbols.support("Loan")}.Of(new ${symbols.support("Cell")}<${type}>(${source}));`;
        }
        const byref = value.materialized ? "" : variable.mode === "in " ? "ref readonly " : variable.mode;
        const prefix = value.usingValue ? "using " : variable.scoped ? "scoped " + byref : byref;
        if (initial === null) {
            return `${prefix}${type} ${name};`;
        }
        const item: borrow<Expression> = row.expressions[initial];
        const source =
            byref.isEmpty() && is<Literal>(item) ? initializer(item, symbols, type) : childCode(symbols, row, initial);
        const bind = byref.isEmpty() ? "" : "ref ";
        return `${prefix}${type} ${name} = ${bind}${source};`;
    }
    if (is<Evaluate>(value)) {
        const text = childCode(symbols, row, value.value);
        const node: borrow<Expression> = row.expressions[value.value];
        return (is<Reference | Literal>(node) ? "_ = " : "") + text + ";";
    }
    if (is<Assign>(value)) {
        const left = childCode(symbols, row, value.target);
        const right = childCode(symbols, row, value.value);
        const target: borrow<Expression> = row.expressions[value.target];
        const type = row.expressionTypes[value.target];
        if (type.cell && type.address && is<FieldAccess>(target)) {
            return `${left} = (global::Tsonic.Runtime.Cell<${type.keyword}>)(${right}).Source;`;
        }
        return `${left} ${value.operator} ${right};`;
    }
    if (is<If>(value)) {
        return `if (${childCode(symbols, row, value.condition)})`;
    }
    if (is<While>(value)) {
        return value.after ? "do" : `while (${childCode(symbols, row, value.condition)})`;
    }
    if (is<For>(value)) {
        const initial = value.initial;
        const condition = value.condition;
        const advance = value.advance;
        const first = initial === null ? "" : childCode(symbols, row, initial);
        const test = condition === null ? "" : childCode(symbols, row, condition);
        const step = advance === null ? "" : childCode(symbols, row, advance);
        return `for (${first}; ${test}; ${step})`;
    }
    if (is<ForEach>(value)) {
        const collection = childCode(symbols, row, value.collection);
        const prefix = value.asynchronous ? "await " : "";
        return `${prefix}foreach (${value.byRef ? "ref readonly " : ""}var ${symbols.slots[value.variable]} in ${collection})`;
    }
    if (is<Switch>(value)) {
        return `switch (${childCode(symbols, row, value.subject)})`;
    }
    if (is<Try>(value)) {
        return "try";
    }
    if (is<Return>(value)) {
        const index = value.value;
        if (index === null) {
            return is<ReadyTask | AsyncTask>(row.execution) ? "return default;" : "return;";
        }
        return (value.byRef ? "return ref " : "return ") + childCode(symbols, row, index) + ";";
    }
    if (is<Raise>(value)) {
        const failure = value.failure;
        if (failure === null) {
            return "throw;";
        }
        const origin = value.located ? `.AtThrow(${symbols.site(row.method, failure)})` : "";
        return "throw " + childCode(symbols, row, failure) + origin + ";";
    }
    if (is<Break>(value)) {
        return value.label.isEmpty() ? "break;" : "goto " + value.label + ";";
    }
    if (is<Continue>(value)) {
        return value.label.isEmpty() ? "continue;" : "goto " + value.label + ";";
    }
    if (is<Yield>(value)) {
        const result = value.value;
        return result === null ? "yield break;" : "yield return " + childCode(symbols, row, result) + ";";
    }
    if (is<Label>(value)) {
        return label(row, value.number) + ": ;";
    }
    if (is<Goto>(value)) {
        return `goto ${label(row, value.target)};`;
    }
    if (is<ReleaseValue>(value)) {
        return release(symbols, value);
    }
    throw new Error("Missing structured C# statement");
}
function collect(symbols: Symbols, call: string, enabled: boolean): string {
    return enabled
        ? `try { ${call} } catch (${symbols.support("Fault")} ${symbols.cleanupFailure}) { releaseError = ${symbols.cleanupFailure}; }`
        : call;
}

function release(symbols: Symbols, value: ReleaseValue): string {
    const place = operand(symbols, null, value.place);
    if (value.block) {
        return place + ".Free();";
    }
    const retire = value.retire;
    if (retire !== null) {
        return collect(symbols, `${place}.Retire(${symbols.executor.delegate(retire)});`, value.collect);
    }
    const policy = value.policy;
    if (policy !== null) {
        const args = withCaller(symbols.executor.caller, symbols.executor.releases.contains(policy), "ref " + place);
        return collect(symbols, `CompilerServices.R${policy}.End(${args});`, value.collect);
    }
    const group = value.group;
    const hook = value.hook;
    let call = "";
    if (hook !== null) {
        const member = symbols.members.contains(hook);
        const stored = value.storedReceiver;
        const receiver = stored !== null ? "__releaseHome" : "ref " + place;
        const args = withCaller(
            symbols.executor.caller,
            symbols.executor.methods.contains(hook),
            member ? "" : receiver,
        );
        const target = member ? place + "." + symbols.method(hook) : symbols.qualified(hook);
        call = `${target}(${args});`;
        if (!member && stored !== null) {
            const type = symbols.spelling(typeName(stored));
            const home = `${symbols.support("Loan")}.Of(new ${symbols.support("Cell")}<${type}>(__releasePlace))`;
            call = `{ ref var __releasePlace = ref ${place}; var __releaseHome = ${home}; __releasePlace = default!; try { ${call} } finally { __releasePlace = __releaseHome.Value; } }`;
        }
    }
    if (group !== null) {
        const action = value.binding ? symbols.support("Binding") : `CompilerServices.S${group}`;
        if (value.push) {
            return `Work<${action}>.Push(ref pending, ref ${place});`;
        }
        call = `Work<${action}>.Run(${withCaller(symbols.executor.caller, value.caller, "ref " + place)});`;
    }
    if (value.free) {
        call += place + ".End(" + symbols.executor.policy(value.element) + ");";
    }
    return collect(symbols, call, value.collect);
}
