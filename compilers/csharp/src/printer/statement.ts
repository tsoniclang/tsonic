import { initializer } from "./numbers.js";
import type { Type } from "../tree/type.js";
import type { Expression } from "../tree/expression.js";
import { withCaller } from "./runtime/executor.js";
import { ReadyTask, AsyncTask } from "../tree/routine.js";
import {
    Aggregate,
    DefaultValue,
    Syntax,
    Reference,
    Literal,
    FieldAccess,
    Binary,
    Child,
    Invoke,
    Cast,
    type Operand,
} from "../tree/expression.js";
import { typeName } from "./types.js";
import { referenceCode } from "./loan.js";
import { construction, childCode, directCode, declarationCode, initialAddress, invocation, lineValue } from "./code.js";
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
    let name = row.lexical ? `L${row.method}_${number}` : `L${number}`;
    while (row.labels.contains(name)) {
        name = "_" + name;
    }
    return name;
}

export function extent(symbols: Symbols, slot: uint32): string {
    const home = symbols.lists.get(slot);
    return symbols.slots[slot] + (home !== null && home === "list" ? ".Count" : ".Length");
}

export function statement(
    symbols: Symbols,
    row: Routine,
    value: Statement,
    indent: string | null,
    branchPrefix: string,
): string {
    if (is<Declare | Evaluate | Assign>(value)) {
        return component(symbols, row, value, indent) + ";";
    }
    if (is<If>(value)) {
        const lead = branchPrefix + "if (";
        return lead + lineValue(symbols, row, value.condition, lead, indent) + ")";
    }
    if (is<While>(value)) {
        return value.after ? "do" : `while (${lineValue(symbols, row, value.condition, "while (", indent)})`;
    }
    if (is<For>(value)) {
        const initial = value.initial;
        const condition = value.condition;
        const advance = value.advance;
        const first = initial === null ? "" : component(symbols, row, row.statements[initial], null);
        const test = condition === null ? "" : directCode(symbols, row, condition);
        const step = advance === null ? "" : component(symbols, row, row.statements[advance], null);
        const flat = `for (${first}; ${test}; ${step})`;
        if (indent === null || (indent + flat).characterCount() <= 120) {
            return flat;
        }
        const next = "\n" + indent + "    ";
        return `for (${next}${first};${next}${test};${next}${step})`;
    }
    if (is<ForEach>(value)) {
        const collection = childCode(symbols, row, value.collection);
        const prefix = value.asynchronous ? "await " : "";
        const item = row.variables[value.variable].type;
        const type = item.scalar && !item.address ? symbols.spelling(typeName(item)) : "var";
        return `${prefix}foreach (${value.byRef ? "ref readonly " : ""}${type} ${symbols.slots[value.variable]} in ${collection})`;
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
            const receiver = row.receiver;
            if (row.constructs && row.explicitReceiver && receiver !== null) {
                return `return ${symbols.slots[receiver]};`;
            }
            return is<ReadyTask | AsyncTask>(row.execution) ? "return default;" : "return;";
        }
        const lead = value.byRef ? "return ref " : "return ";
        return lead + lineValue(symbols, row, index, lead, indent) + ";";
    }
    if (is<Raise>(value)) {
        const failure = value.failure;
        if (failure === null) {
            return "throw;";
        }
        const site = value.located ? symbols.site(row, failure) : "";
        const origin = site.isEmpty() ? "" : `.AtThrow(${site})`;
        return "throw " + childCode(symbols, row, failure) + origin + ";";
    }
    if (is<Break>(value)) {
        return value.label.isEmpty() ? "break;" : "goto " + value.label + ";";
    }
    if (is<Continue>(value)) {
        const target = value.target;
        const step = target === null ? "" : row.blocks[target].advance;
        return step.isEmpty() ? "continue;" : "goto " + step + ";";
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
    const place = referenceCode(symbols, value.place);
    if (value.block) {
        return place + ".Free();";
    }
    if (!value.retireWith.isEmpty()) {
        return collect(
            symbols,
            `${place}.Retire(${symbols.spelling(symbols.executor.ending(value.retireWith))});`,
            value.collect,
        );
    }
    if (!value.action.isEmpty()) {
        return `${symbols.support("Work")}<${symbols.spelling(value.action)}>.Push(ref pending, ref ${place});`;
    }
    if (!value.forwarded.isEmpty()) {
        const caller = symbols.executor.demanded ? ", " + symbols.executor.caller : "";
        return collect(symbols, `${value.forwarded}.End(ref ${place}${caller});`, value.collect);
    }
    const slot = value.slot;
    if (slot !== null) {
        return collect(
            symbols,
            symbols.spelling(slot.endOf(place, symbols.executor.demanded ? symbols.executor.caller : "")) + ";",
            value.collect,
        );
    }
    const retire = value.retire;
    if (retire !== null) {
        return collect(symbols, `${place}.Retire(${symbols.executor.delegate(retire)});`, value.collect);
    }
    const policy = value.policy;
    if (policy !== null) {
        const args = withCaller(symbols.executor.caller, symbols.executor.releases.contains(policy), "ref " + place);
        return collect(
            symbols,
            `CompilerServices.Release${symbols.executor.endNames[policy]}.End(${args});`,
            value.collect,
        );
    }
    const group = value.group;
    const hook = value.hook;
    let call = "";
    if (hook !== null) {
        const member = symbols.members.contains(symbols.body(hook));
        const stored = value.storedReceiver;
        const receiver = stored !== null ? "__releaseHome" : "ref " + place;
        const args = withCaller(
            symbols.executor.caller,
            symbols.executor.methods.contains(hook),
            member ? "" : receiver,
        );
        const target = member ? place + "." + symbols.method(symbols.body(hook)) : symbols.applied(hook);
        call = `${target}(${args});`;
        if (!member && stored !== null) {
            const type = symbols.spelling(typeName(stored));
            const home = `${symbols.support("Loan")}.Of(new ${symbols.support("Cell")}<${type}>(__releasePlace))`;
            call = `{ ref var __releasePlace = ref ${place}; var __releaseHome = ${home}; __releasePlace = default!; try { ${call} } finally { __releasePlace = __releaseHome.Value; } }`;
        }
    }
    if (group !== null) {
        const action = value.binding
            ? symbols.support("Binding")
            : `CompilerServices.Unwind${symbols.executor.endNames[group]}`;
        if (value.push) {
            return `${symbols.support("Work")}<${action}>.Push(ref pending, ref ${place});`;
        }
        call = `${symbols.support("Work")}<${action}>.Run(${withCaller(symbols.executor.caller, value.caller, "ref " + place)});`;
    }
    if (!value.endMethod.isEmpty()) {
        const list: borrow<Type | null> = value.list;
        const policy = list === null ? "" : symbols.spelling(symbols.executor.of(list));
        call += `${place}.${value.endMethod}(${policy});`;
    }
    return collect(symbols, call, value.collect);
}

function showsType(symbols: Symbols, item: Expression, type: string): boolean {
    if (is<Invoke>(item)) {
        const name = construction(symbols, item);
        return name !== null && name === type;
    }
    if (is<Aggregate>(item)) {
        return item.extent === null && item.armIndex === null && item.type.keyword === type;
    }
    if (is<Syntax>(item) && item.typePrefix === "new ") {
        return type === item.qualifier || type === item.qualifier + "[]";
    }
    return false;
}

function assignment(left: string, operator: string, right: string, indent: string | null): string {
    const head = left + " " + operator;
    const flat = head + " " + right;
    if (indent !== null && !right.contains("\n") && (indent + flat).characterCount() >= 120) {
        const next = indent + "    " + right;
        if (next.characterCount() < 120) {
            return head + "\n" + next;
        }
    }
    return flat;
}

function component(symbols: Symbols, row: Routine, value: Statement, indent: string | null): string {
    if (is<Declare>(value)) {
        const variable = row.variables[value.variable];
        const type = symbols.spelling(typeName(variable.type));
        const name = symbols.slots[value.variable];
        const initial = variable.descriptor ?? value.initial;
        if (variable.conditional) {
            const cell = variable.backing;
            if (initial === null) {
                return cell.isEmpty()
                    ? `${type} ${name} = default!`
                    : `${symbols.support("Loan")}<${type}> ${cell} = default`;
            }
            const supplied = directCode(symbols, row, initial);
            return cell.isEmpty()
                ? `${name} = ${supplied}`
                : `${cell} = ${symbols.support("Loan")}.Of(new ${symbols.support("Cell")}<${type}>(${supplied}))`;
        }
        if (!variable.backing.isEmpty()) {
            const source = initial === null ? "default" : directCode(symbols, row, initial);
            if (!variable.mode.isEmpty()) {
                return `var ${variable.backing} = ${source}`;
            }
            return `var ${variable.backing} = ${symbols.support("Loan")}.Of(new ${symbols.support("Cell")}<${type}>(${source}))`;
        }
        if (
            value.lendInitial &&
            initial !== null &&
            !variable.captured &&
            variable.mode.isEmpty() &&
            !variable.type.cell &&
            typeName(row.expressionTypes[initial]) === typeName(variable.type)
        ) {
            const place = initialAddress(symbols, row, initial);
            if (place !== null) {
                return `ref readonly ${type} ${name} = ref ${place}`;
            }
        }
        const byref = value.materialized ? "" : variable.mode === "in " ? "ref readonly " : variable.mode;
        const prefix = value.usingValue ? "using " : variable.scoped ? "scoped " + byref : byref;
        if (initial === null) {
            return `${prefix}${type} ${name}`;
        }
        const item: borrow<Expression> = row.expressions[initial];
        if (is<DefaultValue>(item) && (type === "string" || type === "object") && byref.isEmpty()) {
            return `${prefix}${type} ${name} = default!`;
        }
        const inferred = byref.isEmpty() && showsType(symbols, item, typeName(variable.type));
        const declaration = `${prefix}${inferred ? "var" : type} ${name}`;
        const operator = byref.isEmpty() ? "=" : "= ref";
        const lead = `${declaration} ${operator} `;
        const source =
            byref.isEmpty() && is<Literal>(item)
                ? initializer(item, symbols, type)
                : byref.isEmpty() && is<Cast>(item)
                  ? declarationCode(symbols, row, initial, type)
                  : lineValue(symbols, row, initial, lead, indent);
        return assignment(declaration, operator, source, indent);
    }
    if (is<Evaluate>(value)) {
        const node: borrow<Expression> = row.expressions[value.value];
        const text = is<Invoke>(node)
            ? invocation(symbols, row, node, "", indent)
            : childCode(symbols, row, value.value);
        return (is<Reference | Literal>(node) ? "_ = " : "") + text;
    }
    if (is<Assign>(value)) {
        const left = childCode(symbols, row, value.target);
        const lead = `${left} ${value.operator} `;
        const right = lineValue(symbols, row, value.value, lead, indent);
        const target: borrow<Expression> = row.expressions[value.target];
        const type = row.expressionTypes[value.target];
        if (type.cell && type.address && is<FieldAccess>(target)) {
            return `${left} = (${symbols.support("Cell")}<${symbols.spelling(type.keyword)}>)(${right}).Source`;
        }
        if (value.operator === "=" && is<Reference>(target) && target.plainLocal()) {
            const change = update(symbols, row, target.slot, left, value.value);
            if (!change.isEmpty()) {
                return change;
            }
        }
        return assignment(left, value.operator, right, indent);
    }
    throw new Error("Invalid C# statement component");
}

function update(symbols: Symbols, row: Routine, slot: uint32, name: string, index: uint32): string {
    const binary: borrow<Expression> = row.expressions[index];
    if (!is<Binary>(binary) || binary.modular || binary.text || binary.pointerIdentity || slot >= row.variables.len()) {
        return "";
    }
    const cast = binary.cast;
    const lhs: borrow<Operand> = binary.left;
    const rhs: borrow<Operand> = binary.right;
    if (cast === null || !is<Child>(lhs) || !is<Child>(rhs)) {
        return "";
    }
    const local = row.variables[slot];
    const keyword = local.type.keyword;
    const integer = keyword === "int" || keyword === "uint" || keyword === "long" || keyword === "ulong";
    if (
        (!integer && keyword !== "double" && keyword !== "float") ||
        cast.keyword !== keyword ||
        !local.backing.isEmpty() ||
        local.type.address ||
        local.captured ||
        !local.mode.isEmpty()
    ) {
        return "";
    }
    const source: borrow<Expression> = row.expressions[lhs.index];
    const sign = binary.operator;
    if (
        !is<Reference>(source) ||
        !source.plainLocal() ||
        source.slot !== slot ||
        (sign !== "+" && sign !== "-" && sign !== "*" && sign !== "&" && sign !== "|" && sign !== "^")
    ) {
        return "";
    }
    const other: borrow<Expression> = row.expressions[rhs.index];
    if (
        integer &&
        (sign === "+" || sign === "-") &&
        is<Literal>(other) &&
        other.type.keyword === keyword &&
        other.bits.word2 === 0 &&
        other.bits.word3 === 1
    ) {
        return name + sign + sign;
    }
    return name + " " + sign + "= " + directCode(symbols, row, rhs.index);
}
