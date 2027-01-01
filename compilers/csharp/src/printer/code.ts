import { quoted } from "./machine/words.js";
import type { Routine } from "../tree/routine.js";
import {
    Child,
    Syntax,
    FieldAccess,
    Conditional,
    Await,
    BoundFailure,
    CheckedElement,
    TaskStart,
    AsyncReader,
} from "../tree/expression.js";
import { withCaller } from "./runtime/executor.js";
import { Indexed, listAction, sliceAction } from "./indexed.js";
import { machineCall } from "./machine/machine.js";
import { MachineUnit } from "../tree/expression.js";
import { retainedPlace, referenceCode } from "./loan.js";
import { type Symbols, typeName, siteArgument } from "./types.js";
import type { Type } from "../tree/type.js";
import {
    View,
    Environment,
    TextLiteral,
    TextCall,
    OptionalElement,
    CollectionCall,
    ArmTest,
    Widening,
    Aggregate,
    Allocate,
    NumericCall,
    Cast,
    DefaultValue,
    Binary,
    type Expression,
    Invoke,
    Literal,
    Negated,
    type Operand,
    Reference,
} from "../tree/expression.js";
import { numberText } from "./numbers.js";

function denseArray(value: Aggregate, extent: uint32): boolean {
    if (
        value.fill ||
        (!value.type.block && value.type.listForm !== "list") ||
        (!value.type.inlineStorage.isEmpty() && (!value.type.plainCollection() || extent === 0)) ||
        value.indices.len() !== extent
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < extent; i += 1) {
        if (value.indices[i] !== i) {
            return false;
        }
    }
    return true;
}

export function operand(symbols: Symbols, row: Routine | null, value: Operand): string {
    if (is<Child>(value)) {
        if (row === null) {
            throw new Error("Routine child in constant");
        }
        return childCode(symbols, row, value.index);
    }
    if (is<TextLiteral>(value)) {
        return textLiteral(symbols, value);
    }
    if (is<Aggregate>(value)) {
        return aggregateCode(symbols, row, value);
    }
    if (is<Reference>(value)) {
        return referenceCode(symbols, value);
    }
    return numberText(value, symbols);
}

function textLiteral(symbols: Symbols, value: TextLiteral): string {
    return `${symbols.support("Text")}.Literal(${quoted(value.value)})`;
}

function aggregateCode(symbols: Symbols, row: Routine | null, value: Aggregate): string {
    const extent = value.extent;
    if (extent !== null) {
        const block = value.parameter.isEmpty() ? value.type.keyword : value.parameter;
        if (denseArray(value, extent)) {
            let elements: string[] = [];
            for (const item of value.items) {
                elements.push(operand(symbols, row, item));
            }
            if (value.parameter.isEmpty() && value.type.listForm === "list") {
                return extent === 0 ? "[]" : `[with(capacity: ${extent}), ${elements.join(", ")}]`;
            }
            const method = value.type.inlineStorage.isEmpty() ? "Adopt" : "Create";
            return `${symbols.spelling(block)}.${method}([${elements.join(", ")}])`;
        }
        const policy = symbols.executor.policy(value.type.policy);
        const suffix = policy.isEmpty() ? "" : ", " + policy;
        const init = value.fill
            ? `Filled(${extent}U, ${operand(symbols, row, value.items[0])}${suffix})`
            : `Create(${extent}U)`;
        let parts: string[] = [`${symbols.qualifier(block)}.${init}`];
        const start: uint32 = value.fill ? 1 : 0;
        for (let i: uint32 = 0; i < value.indices.len(); i += 1) {
            parts.push(`.Initial(${value.indices[i]}U, ${operand(symbols, row, value.items[i + start])}${suffix})`);
        }
        return parts.join("");
    }
    const armIndex = value.armIndex;
    if (armIndex !== null) {
        const item: borrow<Operand> = value.items[0];
        const raw = operand(symbols, row, item);
        const text = armIndex === 0 ? raw : armInput(symbols, row, item, raw);
        return tagged(symbols, value.type, armIndex, text);
    }
    if (value.items.len() === 0) {
        return "new " + symbols.spelling(value.type.keyword) + "()";
    }
    let items: string[] = [];
    for (let i: uint32 = 0; i < value.items.len(); i += 1) {
        const field = value.indices.len() === 0 ? i : value.indices[i];
        items.push(`${symbols.field(value.type.keyword, field)} = ${operand(symbols, row, value.items[i])}`);
    }
    return `new ${symbols.spelling(value.type.keyword)} { ${items.join(", ")} }`;
}

// A default expression must select a present source value. Leaving it
// target typed would instead create an absent union. A collection literal
// also needs its own target before a user-defined conversion can apply.
function armInput(symbols: Symbols, row: Routine | null, item: Operand, text: string): string {
    if (is<Child>(item) && row !== null) {
        const source: borrow<Expression> = row.expressions[item.index];
        if (is<DefaultValue>(source) && source.keyword.isEmpty()) {
            return "default(" + symbols.spelling(typeName(row.expressionTypes[item.index])) + ")";
        }
        if (is<Aggregate>(source) && source.extent !== null && source.type.listForm === "list") {
            return "(" + symbols.spelling(typeName(source.type)) + ")" + text;
        }
    }
    if (is<Aggregate>(item) && item.extent !== null && item.type.listForm === "list") {
        return "(" + symbols.spelling(typeName(item.type)) + ")" + text;
    }
    return text;
}

function selectedArm(symbols: Symbols, row: Routine, value: Aggregate, lead: string, indent: string | null): string {
    const arm = value.armIndex;
    if (arm === null || arm === 0) {
        throw new Error("Missing present union arm");
    }
    const item: borrow<Operand> = value.items[0];
    const text = is<Child>(item) ? lineValue(symbols, row, item.index, lead, indent) : operand(symbols, row, item);
    return presentArm(symbols, value.type, arm, armInput(symbols, row, item, text), true);
}

function argumentText(symbols: Symbols, row: Routine, value: Invoke, i: uint32): string {
    const arg: borrow<Operand> = value.arguments[i];
    const mode = value.modes[i];
    if (mode === "arraySlice" && is<Reference>(arg)) {
        const array = symbols.slots[arg.slot];
        return `new(${array}, (uint)${array}.Length)`;
    }
    if (mode === "loan" && is<Reference>(arg)) {
        return retainedPlace(symbols, arg);
    }
    if (
        mode.isEmpty() &&
        value.direct &&
        !value.native &&
        !value.lexical &&
        value.slot === null &&
        !symbols.overloaded.contains(value.method)
    ) {
        if (is<Child>(arg)) {
            const child: borrow<Expression> = row.expressions[arg.index];
            if (is<Aggregate>(child) && child.armIndex !== null && child.armIndex !== 0) {
                return selectedArm(symbols, row, child, "", null);
            }
        } else if (is<Aggregate>(arg) && arg.armIndex !== null && arg.armIndex !== 0) {
            return selectedArm(symbols, row, arg, "", null);
        }
    }
    const text = operand(symbols, row, arg);
    if (mode === "readList") {
        return text + ".Part()";
    }
    return mode === "loan" ? `${symbols.support("Loan")}.Snapshot(${text})` : mode + text;
}

export function parameterList(head: string, inputs: string[], tail: string, indent: string): string {
    const joined = inputs.join(", ");
    if (inputs.len() === 0 || (!joined.contains("\n") && (head + "(" + joined + ")" + tail).characterCount() <= 120)) {
        return "(" + joined + ")";
    }
    const next = "\n" + indent + "    ";
    if (!joined.contains("\n") && (indent + "    " + joined + ")" + tail).characterCount() <= 120) {
        return "(" + next + joined + ")";
    }
    return "(" + next + inputs.join("," + next) + ")";
}

export function construction(symbols: Symbols, value: Invoke): string | null {
    if (!value.direct || value.native || value.lexical || value.slot !== null || !value.qualifier.isEmpty()) {
        return null;
    }
    const type = symbols.constructors.get(value.method);
    return type === null || value.constructed.isEmpty() ? type : value.constructed;
}

export function invocation(symbols: Symbols, row: Routine, value: Invoke, lead: string, indent: string | null): string {
    if (value.native && value.modes.len() !== 0 && value.modes[0] === "project") {
        const owner = operand(symbols, row, value.arguments[0]);
        return `${symbols.support("Loan")}.From(${owner}, CompilerServices.N${value.method})`;
    }
    let args: string[] = [];
    if (!value.lexical && value.requiresExecutor) {
        args.push(row.caller);
    }
    const callee: borrow<Operand | null> = value.callee;
    if (callee !== null) {
        args.push(operand(symbols, row, callee));
    }
    const direct = value.direct && !value.native && value.slot === null;
    const member = direct && value.qualifier.isEmpty() && symbols.members.contains(value.method);
    const ctor = construction(symbols, value);
    const extension = direct && symbols.extensions.contains(value.method);
    let target = "";
    if (extension) {
        target =
            value.modes[0] === "ref " || value.modes[0] === "in "
                ? operand(symbols, row, value.arguments[0])
                : argumentText(symbols, row, value, 0);
    }
    for (let i: uint32 = member || extension ? 1 : 0; i < value.arguments.len(); i += 1) {
        args.push(argumentText(symbols, row, value, i));
    }
    const worker = value.scopedWorker;
    if (worker !== null) {
        args.push(`${symbols.qualified(worker)}`);
    }
    const slot = value.slot;
    const name = !value.qualifier.isEmpty()
        ? value.qualifier + "." + symbols.method(value.method)
        : value.lexical
          ? symbols.method(value.method)
          : extension
            ? `${target}.${symbols.method(value.method)}`
            : member
              ? `${operand(symbols, row, value.arguments[0])}.${symbols.method(value.method)}`
              : ctor !== null
                ? "new " + symbols.spelling(ctor)
                : slot !== null
                  ? `CompilerServices.I${value.method}_${slot}`
                  : value.native
                    ? `CompilerServices.N${value.method}`
                    : !value.direct
                      ? `CompilerServices.D${value.method}`
                      : `${symbols.qualified(value.method)}`;
    const head = name + symbols.spelling(value.typeArguments);
    const tail = value.retainsTask ? `.Retain(${symbols.admission()})` : "";
    const inputs =
        indent === null ? "(" + args.join(", ") + ")" : parameterList(indent + lead + head, args, tail + ";", indent);
    return head + inputs + tail;
}

export function machine(symbols: Symbols, row: Routine, value: MachineUnit, site: string, kept: boolean): string {
    let args: string[] = [];
    for (const arg of value.arguments) {
        args.push(operand(symbols, row, arg));
    }
    return machineCall(symbols, value, args, site, kept);
}

function logicalLines(symbols: Symbols, row: Routine, value: Binary, continuation: string): string {
    const left: borrow<Operand> = value.left;
    let first = "";
    if (is<Child>(left)) {
        const previous: borrow<Expression> = row.expressions[left.index];
        if (is<Binary>(previous) && previous.operator === value.operator) {
            first = logicalLines(symbols, row, previous, continuation);
        }
    }
    if (first.isEmpty()) {
        first = binaryOperand(symbols, row, left, value, false);
    }
    return first + " " + value.operator + "\n" + continuation + binaryOperand(symbols, row, value.right, value, true);
}

export function lineValue(symbols: Symbols, row: Routine, index: uint32, lead: string, indent: string | null): string {
    const value: borrow<Expression> = row.expressions[index];
    if (is<Invoke>(value)) {
        return invocation(symbols, row, value, lead, indent);
    }
    if (is<Aggregate>(value) && value.armIndex !== null && value.armIndex !== 0) {
        return selectedArm(symbols, row, value, lead, indent);
    }
    const flat = directCode(symbols, row, index);
    if (indent === null || (indent + lead + flat).characterCount() < 120) {
        return flat;
    }
    const next = indent + "    ";
    if (is<Binary>(value) && (value.operator === "&&" || value.operator === "||")) {
        return logicalLines(symbols, row, value, next);
    }
    if (is<Conditional>(value)) {
        const test = is<Conditional>(row.expressions[value.condition])
            ? childCode(symbols, row, value.condition)
            : lineValue(symbols, row, value.condition, lead, indent);
        const prefix = value.byRef ? "ref " : "";
        const yes = value.byRef ? childCode(symbols, row, value.yes) : lineValue(symbols, row, value.yes, "? ", next);
        const no = value.byRef ? childCode(symbols, row, value.no) : lineValue(symbols, row, value.no, ": ", next);
        const body = test + "\n" + next + "? " + prefix + yes + "\n" + next + ": " + prefix + no;
        return value.byRef ? "(" + body + ")" : body;
    }
    if (is<Widening>(value)) {
        return convert(symbols, operand(symbols, row, value.source), value.destination, value.tags, indent);
    }
    return flat;
}

export function directCode(symbols: Symbols, row: Routine, index: uint32): string {
    const item: borrow<Expression> = row.expressions[index];
    if (is<Binary>(item)) {
        return binaryExpression(symbols, row, item, false, true);
    }
    if (is<Conditional>(item) && !item.byRef) {
        return choiceCode(symbols, row, item, true);
    }
    if (is<ArmTest>(item)) {
        return armCondition(symbols, row, item, false, true);
    }
    if (is<Negated>(item)) {
        const child: borrow<Operand> = item.value;
        if (is<Child>(child)) {
            const test: borrow<Expression> = row.expressions[child.index];
            if (is<ArmTest>(test)) {
                return armCondition(symbols, row, test, true, true);
            }
        }
    }
    if (is<Aggregate>(item)) {
        return aggregateCode(symbols, row, item);
    }
    return childCode(symbols, row, index);
}

export function initialAddress(symbols: Symbols, row: Routine, index: uint32): string | null {
    const item: borrow<Expression> = row.expressions[index];
    if (is<Conditional>(item)) {
        const yes = initialAddress(symbols, row, item.yes);
        const no = initialAddress(symbols, row, item.no);
        if (
            yes === null ||
            no === null ||
            typeName(row.expressionTypes[item.yes]) !== typeName(row.expressionTypes[item.no])
        ) {
            return null;
        }
        const test = is<Conditional>(row.expressions[item.condition])
            ? childCode(symbols, row, item.condition)
            : directCode(symbols, row, item.condition);
        return "(" + test + " ? ref " + yes + " : ref " + no + ")";
    }
    if (is<FieldAccess>(item)) {
        const indirect: borrow<Set<uint32> | null> = symbols.indirectFields.get(item.owner);
        if (item.physical || (indirect !== null && indirect.contains(item.field))) {
            return null;
        }
        const place = initialAddress(symbols, row, item.receiver);
        return place === null ? null : place + "." + symbols.field(item.owner, item.field);
    }
    if (!is<Reference>(item) || item.constant || item.lend || item.arm !== null || item.materialize !== null) {
        return null;
    }
    const variable = row.variables[item.slot];
    if (!variable.backing.isEmpty() || variable.captured || symbols.nullable.contains(item.slot)) {
        return null;
    }
    for (const member of item.fields) {
        const product = member.product;
        const field = member.position;
        if (member.name !== "f" || product === null || field === null || member.index !== null) {
            return null;
        }
        const indirect: borrow<Set<uint32> | null> = symbols.indirectFields.get(symbols.product(product));
        if (indirect !== null && indirect.contains(field)) {
            return null;
        }
    }
    return directCode(symbols, row, index);
}

export function childCode(symbols: Symbols, row: Routine, index: uint32): string {
    const site = symbols.site(row, index);
    const item: borrow<Expression> = row.expressions[index];
    const type = row.expressionTypes[index];
    if (is<MachineUnit>(item) && type.address && type.refReturn.isEmpty()) {
        return machine(symbols, row, item, site, true);
    }
    if (is<Aggregate>(item)) {
        const arm = item.armIndex;
        if (arm !== null && arm !== 0 && symbols.constructorsByArm[item.type.keyword][arm].isEmpty()) {
            return "(" + aggregateCode(symbols, row, item) + ")";
        }
    }
    return expression(symbols, row, item, site);
}

function syntaxCode(symbols: Symbols, row: Routine, value: Syntax): string {
    if (value.transfer && !row.transfer.isEmpty()) {
        const source = value.children[0];
        const type = row.expressionTypes[source];
        if (!type.parameter.isEmpty() && !type.parameter.contains("<")) {
            return `${row.transfer}(ref ${childCode(symbols, row, source)})`;
        }
    }
    let text = value.parts[0];
    if (!value.qualifier.isEmpty()) {
        const name = value.typePrefix.isEmpty()
            ? symbols.qualifier(value.qualifier)
            : symbols.spelling(value.qualifier);
        text = value.typePrefix + name + text;
    }
    for (let i: uint32 = 0; i < value.children.len(); i += 1) {
        text += childCode(symbols, row, value.children[i]) + value.parts[i + 1];
    }
    if (!value.typeArgument.isEmpty()) {
        text += "<" + symbols.spelling(value.typeArgument) + ">()";
    }
    return text;
}

export function expression(symbols: Symbols, row: Routine, value: Expression, site: string): string {
    if (is<Child>(value)) {
        return childCode(symbols, row, value.index);
    }
    if (is<Syntax>(value)) {
        return syntaxCode(symbols, row, value);
    }
    if (is<FieldAccess>(value)) {
        const receiver = childCode(symbols, row, value.receiver);
        const name = value.physical
            ? symbols.physicalField(value.owner, value.field)
            : symbols.field(value.owner, value.field);
        return receiver + "." + name;
    }
    if (is<Conditional>(value)) {
        return choiceCode(symbols, row, value, false);
    }
    if (is<CheckedElement>(value)) {
        const receiver = childCode(symbols, row, value.receiver);
        const index = childCode(symbols, row, value.index);
        const cast = row.expressionTypes[value.index].keyword === "uint" ? "" : "(uint)";
        return `${receiver}.At(${cast}${index}${siteArgument(site)})`;
    }
    if (is<BoundFailure>(value)) {
        return `${symbols.support("Fault")}.At(${symbols.support("Messages")}.Bounds${siteArgument(site)})`;
    }
    if (is<TaskStart>(value)) {
        const text = childCode(symbols, row, value.task);
        const job = is<Await>(row.expressions[value.task]) ? "(" + text + ")" : text;
        return `${job}.Background(${symbols.admission()})`;
    }
    if (is<AsyncReader>(value)) {
        const text = childCode(symbols, row, value.cursor);
        const cursor = is<Await>(row.expressions[value.cursor]) ? "(" + text + ")" : text;
        const caller = row.flow.isEmpty() ? "this" : row.flow + " ??= new()";
        return `${cursor}.ReadAsync(${caller})`;
    }
    if (is<Await>(value)) {
        const target = childCode(symbols, row, value.value);
        const caller = row.flow.isEmpty() ? "this" : "ref " + row.flow;
        const gate = value.job ? target + ".Wait(" + caller + ")" : target;
        return "await " + gate;
    }
    if (is<MachineUnit>(value)) {
        return machine(symbols, row, value, site, false);
    }
    if (is<View>(value)) {
        return viewBinding(symbols, value);
    }
    if (is<Environment>(value)) {
        return environment(symbols, row, value);
    }
    if (is<TextLiteral>(value)) {
        return textLiteral(symbols, value);
    }
    if (is<TextCall>(value)) {
        return runtimeExpression(
            symbols,
            row,
            value,
            value.method === "Concat" || value.method === "Extend" ? "" : site,
        );
    }
    if (is<OptionalElement>(value)) {
        return optionalElement(symbols, value);
    }
    if (is<CollectionCall>(value)) {
        return collection(symbols, row, value, site);
    }
    if (is<ArmTest>(value)) {
        return armCondition(symbols, row, value, false, false);
    }
    if (is<Widening>(value)) {
        return widening(symbols, row, value);
    }
    if (is<Aggregate>(value)) {
        return aggregateCode(symbols, row, value);
    }
    if (is<Allocate>(value)) {
        const name = value.type.keyword;
        return `${symbols.support("Owner")}.Create<${name}>()`;
    }
    if (is<NumericCall>(value)) {
        return numericCall(symbols, row, value, site);
    }
    if (is<Cast>(value)) {
        return castExpression(symbols, row, value, site, false);
    }
    if (is<DefaultValue>(value)) {
        return value.keyword.isEmpty() ? "default" : "default(" + symbols.spelling(value.keyword) + ")";
    }
    if (is<Reference>(value)) {
        return referenceCode(symbols, value);
    }
    if (is<Literal>(value)) {
        return numberText(value, symbols);
    }
    if (is<Negated>(value)) {
        const input: borrow<Operand> = value.value;
        if (is<Child>(input)) {
            const test: borrow<Expression> = row.expressions[input.index];
            if (is<ArmTest>(test)) {
                return armCondition(symbols, row, test, true, false);
            }
        }
        return "!" + operand(symbols, row, input);
    }
    if (is<Binary>(value)) {
        return binaryExpression(symbols, row, value, false, false);
    }
    if (is<Invoke>(value)) {
        return invocation(symbols, row, value, "", null);
    }
    throw new Error("Invalid C# expression");
}

function numericCall(symbols: Symbols, row: Routine, call: NumericCall, site: string): string {
    const name = call.method.name;
    const args = operand(symbols, row, call.left) + ", " + operand(symbols, row, call.right);
    if (name === "Pow") {
        if (call.type.small()) {
            const wide = `(double)(${operand(symbols, row, call.left)}), (double)(${operand(symbols, row, call.right)})`;
            return rounded(symbols, call.type, `global::System.Math.Pow(${wide})`);
        }
        const math = call.type.keyword === "float" ? "MathF" : "Math";
        return `global::System.${math}.Pow(${args})`;
    }
    if (name === "Divide" || name === "Remainder") {
        const remainder = name === "Remainder" ? "true" : "false";
        return `${symbols.support("Number")}.Divide(${args}, ${remainder}${siteArgument(site)})`;
    }
    if (name === "Right" || name === "RightLogical") {
        const logical = name === "RightLogical" ? "true" : "false";
        return `${symbols.support("Number")}.Right(${args}, ${logical}${siteArgument(site)})`;
    }
    if (name === "Power" || name === "WrappingPower") {
        return `${symbols.support("Number")}.${name}(${args})`;
    }
    return `${symbols.support("Number")}.Left(${args}${siteArgument(site)})`;
}

function rounded(symbols: Symbols, type: Type, input: string): string {
    const name = type.keyword === "global::Tsonic.Runtime.BFloat" ? "ToBFloat" : "ToHalf";
    return `${symbols.support("SmallFloat")}.${name}(${input})`;
}

export function tagged(symbols: Symbols, type: Type, armIndex: uint32, value: string): string {
    const name = symbols.spelling(type.keyword);
    if (armIndex === 0) {
        return symbols.absent.contains(type.keyword) ? symbols.qualifier(type.keyword) + ".Absent" : `default(${name})`;
    }
    return presentArm(symbols, type, armIndex, value, false);
}

function presentArm(symbols: Symbols, type: Type, arm: uint32, value: string, contextual: boolean): string {
    const name = symbols.spelling(type.keyword);
    const factory = symbols.constructorsByArm[type.keyword][arm];
    if (!factory.isEmpty()) {
        return symbols.qualifier(type.keyword) + "." + factory + "(" + value + ")";
    }
    return contextual ? value : "(" + name + ")(" + value + ")";
}

function widening(symbols: Symbols, row: Routine, data: Widening): string {
    return convert(symbols, operand(symbols, row, data.source), data.destination, data.tags, null);
}

function convert(symbols: Symbols, source: string, type: Type | null, tags: uint32[], indent: string | null): string {
    const local = symbols.patternLocal;
    let arms: string[] = [];
    for (const armIndex of tags) {
        const item = armIndex === 0 ? "(byte)0" : `${local}.Data.${symbols.arm(armIndex)}`;
        const pattern = `{ Tag: ${symbols.tag(armIndex)} } ${local} => `;
        const value = type === null ? item : tagged(symbols, type, armIndex, item);
        arms.push(pattern + value);
    }
    arms.push("_ => throw new global::System.Diagnostics.UnreachableException()");
    if (indent !== null) {
        const line = "\n" + indent;
        const next = line + "    ";
        return "(" + source + " switch" + line + "{" + next + arms.join("," + next) + line + "})";
    }
    return `(${source} switch { ${arms.join(", ")} })`;
}

function integerText(symbols: Symbols, row: Routine, call: TextCall, at: uint32): string {
    let before: string[] = [];
    let after: string[] = [];
    for (let i: uint32 = 0; i < call.arguments.len(); i += 1) {
        if (i < at) {
            before.push(operand(symbols, row, call.arguments[i]));
        }
        if (i > at) {
            after.push(operand(symbols, row, call.arguments[i]));
        }
    }
    return `${symbols.support("Text")}.Integer([${before.join(", ")}], ${operand(symbols, row, call.arguments[at])}, [${after.join(", ")}])`;
}

function runtimeExpression(symbols: Symbols, row: Routine, call: TextCall, site: string): string {
    if (call.integerAt !== null) {
        return integerText(symbols, row, call, call.integerAt);
    }
    let parts: string[] = [];
    for (let i: uint32 = 0; i < call.arguments.len(); i += 1) {
        const argument: borrow<Operand> = call.arguments[i];
        if (call.method === "Concat" && is<Child>(argument)) {
            const part: borrow<Expression> = row.expressions[argument.index];
            if (is<TextLiteral>(part)) {
                parts.push(quoted(part.value));
                continue;
            }
            if (row.expressionTypes[argument.index].keyword === "global::Tsonic.Runtime.Text") {
                parts.push(directCode(symbols, row, argument.index));
                continue;
            }
        }
        const text = operand(symbols, row, argument);
        if (call.method === "Concat") {
            const format = call.formats[i];
            const input = format === "Brain" ? `(${text}).Bits` : text;
            parts.push(`${symbols.support("Text")}.Part.${format}(${input})`);
        } else {
            parts.push(call.method === "Extend" && i === 0 ? `ref ${text}` : text);
        }
    }
    if (!site.isEmpty()) {
        parts.push(site);
    }
    const inputs = parts.join(", ");
    const name = symbols.spelling(call.owner);
    if (call.method === "Concat" && parts.len() === 1) {
        return `${symbols.support("Text")}.Single(${inputs})`;
    }
    return `${name}.${call.method}(${inputs})`;
}

function choiceCode(symbols: Symbols, row: Routine, value: Conditional, grouped: boolean): string {
    const test = is<Conditional>(row.expressions[value.condition])
        ? childCode(symbols, row, value.condition)
        : directCode(symbols, row, value.condition);
    const yes = value.byRef ? "ref " + childCode(symbols, row, value.yes) : directCode(symbols, row, value.yes);
    const no = value.byRef ? "ref " + childCode(symbols, row, value.no) : directCode(symbols, row, value.no);
    const text = test + " ? " + yes + " : " + no;
    return grouped ? text : "(" + text + ")";
}

function precedence(operator: string): uint32 {
    switch (operator) {
        case "*":
        case "/":
        case "%":
            return 10;
        case "+":
        case "-":
            return 9;
        case "<<":
        case ">>":
        case ">>>":
            return 8;
        case "<":
        case ">":
        case "<=":
        case ">=":
            return 7;
        case "==":
        case "!=":
            return 6;
        case "&":
            return 5;
        case "^":
            return 4;
        case "|":
            return 3;
        case "&&":
            return 2;
        case "||":
            return 1;
        default:
            return 0;
    }
}

function binaryOperand(symbols: Symbols, row: Routine, value: Operand, parent: Binary, right: boolean): string {
    if (is<Child>(value)) {
        const child: borrow<Expression> = row.expressions[value.index];
        if (parent.text && is<DefaultValue>(child) && child.keyword.isEmpty()) {
            return "default(" + symbols.support("Text") + ")";
        }
        if ((parent.operator === "&&" || parent.operator === "||") && is<ArmTest | Negated>(child)) {
            return directCode(symbols, row, value.index);
        }
        if (is<Binary>(child)) {
            const outer = precedence(parent.operator);
            const inner = precedence(child.operator);
            const grouped = outer !== 0 && (inner > outer || (inner === outer && !right));
            return binaryExpression(symbols, row, child, parent.modular, grouped);
        }
    }
    return arithmeticOperand(symbols, row, value, parent.modular);
}

export function declarationCode(symbols: Symbols, row: Routine, index: uint32, target: string): string {
    const cast: borrow<Expression> = row.expressions[index];
    if (
        is<Cast>(cast) &&
        cast.type.keyword === target &&
        !cast.truncating &&
        cast.via.isEmpty() &&
        cast.symbol.isEmpty()
    ) {
        const value: borrow<Operand> = cast.value;
        if (is<Child>(value)) {
            const from = row.expressionTypes[value.index].keyword;
            const narrow = from === "byte" || from === "sbyte" || from === "short" || from === "ushort";
            const whole = narrow || from === "int" || from === "uint";
            const wide = whole || from === "long" || from === "ulong";
            const widening =
                (target === "int" && narrow) ||
                (target === "long" && whole) ||
                ((target === "uint" || target === "ulong") &&
                    (from === "byte" || from === "ushort" || from === "uint")) ||
                (target === "float" && wide) ||
                (target === "double" && (wide || from === "float"));
            if (widening) {
                return directCode(symbols, row, value.index);
            }
        }
    }
    return directCode(symbols, row, index);
}

function arithmeticOperand(symbols: Symbols, row: Routine, value: Operand, wrapped: boolean): string {
    if (wrapped && is<Child>(value)) {
        const part: borrow<Expression> = row.expressions[value.index];
        if (is<Binary>(part) && part.modular) {
            return binaryExpression(symbols, row, part, true, false);
        }
        if (is<Cast>(part) && part.modular) {
            const site = symbols.site(row, value.index);
            return castExpression(symbols, row, part, site, true);
        }
    }
    return operand(symbols, row, value);
}

function castExpression(symbols: Symbols, row: Routine, value: Cast, site: string, wrapped: boolean): string {
    const name = value.type.keyword;
    const via = value.via;
    const inner = arithmeticOperand(symbols, row, value.value, value.modular);
    const source = via === "" ? inner : `(${via})(${inner})`;
    if (value.type.small()) {
        const argument = via === "" ? `${value.symbol}(double)(${inner})` : source;
        return rounded(symbols, value.type, argument);
    }
    if (via === "global::System.Int128" || via === "global::System.UInt128") {
        const method = name === "float" ? "ToSingle" : "ToDouble";
        return `${symbols.support("SmallFloat")}.${method}(${source})`;
    }
    if (value.truncating) {
        return `${symbols.support("Number")}.Truncate<${name}>(${source}${siteArgument(site)})`;
    }
    if ((name === "float" || name === "double") && value.symbol !== "") {
        if (value.symbol === "+") {
            return source;
        }
        return source.startsWith("-") ? "-(" + source + ")" : "-" + source;
    }
    let input = source;
    if (value.symbol === "-" && name === "ulong") {
        input = "0UL - " + input;
    } else if (value.symbol === "-" && name === "global::System.UInt128") {
        input = "(global::System.UInt128)0 - " + input;
    } else {
        input = value.symbol + input;
    }
    const converted = `((${name})(${input}))`;
    return wrapped || !value.modular ? converted : "unchecked" + converted;
}

function comparisonLiteral(row: Routine, value: Operand): string | null {
    if (is<TextLiteral>(value)) {
        return value.value;
    }
    if (is<Child>(value)) {
        const child: borrow<Expression> = row.expressions[value.index];
        if (is<TextLiteral>(child)) {
            return child.value;
        }
    }
    return null;
}

function binaryExpression(symbols: Symbols, row: Routine, value: Binary, wrapped: boolean, grouped: boolean): string {
    const cast = value.cast;
    const first = binaryOperand(symbols, row, value.left, value, false);
    const a: borrow<Operand> = value.left;
    const b: borrow<Operand> = value.right;
    if (
        value.floating &&
        (value.operator === "==" || value.operator === "!=") &&
        is<Reference>(a) &&
        is<Reference>(b) &&
        a.slot === b.slot &&
        a.constant === b.constant &&
        a.fields.len() === 0 &&
        b.fields.len() === 0 &&
        a.arm === null &&
        b.arm === null
    ) {
        const negate = value.operator === "==" ? "!" : "";
        return `${negate}double.IsNaN((double)(${first}))`;
    }
    if (value.text) {
        if (value.operator !== "==" && value.operator !== "!=") {
            throw new Error("Unexpected ordered text comparison");
        }
        const right = comparisonLiteral(row, b);
        const left = right === null ? comparisonLiteral(row, a) : null;
        const actual = left === null ? first : binaryOperand(symbols, row, b, value, false);
        const literal = right ?? left;
        const expected = literal === null ? binaryOperand(symbols, row, b, value, true) : quoted(literal);
        const comparison = actual + " " + value.operator + " " + expected;
        return grouped ? comparison : "(" + comparison + ")";
    }
    if (value.pointerIdentity) {
        const prefix = value.operator === "==" ? "" : "!";
        return `${prefix}${first}.Same(${operand(symbols, row, value.right)})`;
    }
    const second = binaryOperand(symbols, row, value.right, value, true);
    const operation = `${first} ${value.operator} ${second}`;
    const inner = "(" + operation + ")";
    if (cast !== null && cast.small()) {
        return rounded(symbols, cast, `(double)(${first}) ${value.operator} (double)(${second})`);
    }
    if (cast === null) {
        return grouped ? operation : inner;
    }
    if (
        cast.keyword === "float" ||
        cast.keyword === "double" ||
        cast.keyword === "int" ||
        cast.keyword === "uint" ||
        cast.keyword === "long" ||
        cast.keyword === "ulong"
    ) {
        return wrapped || !value.modular ? (grouped ? operation : inner) : "unchecked" + inner;
    }
    const converted = `((${cast.keyword})${inner})`;
    return wrapped || !value.modular ? converted : "unchecked" + converted;
}

function environment(symbols: Symbols, row: Routine, value: Environment): string {
    if (value.captures.len() === 0) {
        return `new ${symbols.support("Binding")}(${value.method}U)`;
    }
    let fields: string[] = [];
    for (let i: uint32 = 0; i < value.captures.len(); i += 1) {
        const input = symbols.slots[value.captures[i]];
        fields.push(`f${i} = ${input}`);
    }
    const type = `CompilerServices.E${value.method}`;
    const data = `new ${type} { ${fields.join(", ")} }`;
    if (symbols.environmentEnds.contains(value.method)) {
        return `${symbols.support("Binding")}.Box<${type}, ${type}>(${value.method}U, ${data})`;
    }
    return `${symbols.support("Binding")}.Capture(${value.method}U, ${data})`;
}

function collection(symbols: Symbols, row: Routine, value: CollectionCall, site: string): string {
    const slot = value.slot;
    const receiver = slot === null ? symbols.spelling(value.owner) : symbols.slots[slot];
    let inputs: string[] = [];
    for (const input of value.arguments) {
        inputs.push(operand(symbols, row, input));
    }
    const form = slot === null ? "" : (symbols.lists.get(slot) ?? "");
    const op = value.indexed;
    if (op !== null) {
        let layout = new Indexed();
        if (slot !== null) {
            layout.policy = symbols.policies.get(slot) ?? "";
        }
        layout.clrList = form === "list";
        layout.array = form === "array";
        layout.span = form === "read";
        layout.fixed = !layout.array && !value.view.isEmpty();
        layout.viewItem = value.view;
        let args: string[] = [receiver];
        for (const input of inputs) {
            args.push(input);
        }
        if (op.name !== "ReadPart" && op.name !== "Part") {
            const id = op.clone;
            if (id !== null) {
                const name = symbols.method(id);
                const caller = symbols.executor.methods.contains(id);
                const member = symbols.members.contains(id);
                const stored = symbols.storedReceivers.contains(id);
                if (member || caller || stored) {
                    const prefix = caller ? "" : "static ";
                    const target = member ? "seed." + name : symbols.qualified(id);
                    const input = stored ? symbols.support("Loan") + ".Snapshot(seed)" : "in seed";
                    const args = withCaller(symbols.executor.caller, caller, member ? "" : input);
                    layout.clone = `${prefix}(in ${value.cloneInput} seed) => ${target}(${args})`;
                } else {
                    layout.clone = symbols.qualified(id);
                }
            }
            return listAction(symbols, op, layout, args, site);
        }
        return sliceAction(op, layout, args, site);
    }
    if (
        slot !== null &&
        (value.method === "EndRange" ||
            value.method === "DiscardAt" ||
            value.method === "DiscardLast" ||
            value.method === "ResizeOwned")
    ) {
        const policy = symbols.policies.get(slot);
        if (policy !== null) {
            inputs.push(policy);
        }
    }
    if (!site.isEmpty()) {
        inputs.push(value.method === "DiscardAt" ? "site: " + site : site);
    }
    if (value.method === "Items") {
        return `[${inputs.join(", ")}]`;
    }
    if (!form.isEmpty() && value.method === "Count") {
        return `(uint)${receiver}.${form === "list" ? "Count" : "Length"}`;
    }
    if (form === "list") {
        const ops = symbols.support("ListOps");
        if (value.method === "DiscardLast") {
            return `${ops}.DiscardLast(${receiver})`;
        }
        const name = value.method === "DiscardAt" ? "Remove" : value.method;
        return `${ops}.${name}(${receiver}, ${inputs.join(", ")})`;
    }
    if (form === "array" && (value.method === "Part" || value.method === "Window")) {
        const part = `new Slice<${value.view}>(${receiver}, (uint)${receiver}.Length)`;
        return inputs.len() === 0 ? part : `${part}.${value.method}(${inputs.join(", ")})`;
    }
    if (value.method === "Range") {
        inputs[0] = "ref " + inputs[0];
    }
    if (!value.view.isEmpty()) {
        return `${receiver}.${value.view}().${value.method}(${inputs.join(", ")})`;
    }
    if (value.method === "Window") {
        return `${receiver}.Part().Window(${inputs.join(", ")})`;
    }
    return `${receiver}.${value.method}(${inputs.join(", ")})`;
}

function viewBinding(symbols: Symbols, value: View): string {
    const source = symbols.slots[value.source];
    if (value.type.view) {
        return `${symbols.support("Binding")}.Range(${value.armIndex}U, ${source})`;
    }
    if (!value.own) {
        return `${symbols.support("Binding")}.Borrow(${value.armIndex}U, ${source})`;
    }
    const argument = value.type.storage() ? source + value.type.operation("Take") : source;
    const types = `${symbols.spelling(typeName(value.type))}, CompilerServices.Unwind${symbols.executor.endNames[value.concrete]}`;
    return `${symbols.support("Binding")}.Box<${types}>(${value.armIndex}U, ${argument})`;
}

function optionalElement(symbols: Symbols, value: OptionalElement): string {
    const source = symbols.slots[value.source];
    const index = value.index;
    if ((symbols.lists.get(value.source) ?? "") === "list" && index === null) {
        const item = `${symbols.support("ListOps")}.Pop(${source})`;
        const arm = !value.type.union
            ? item
            : value.tags.len() === 0
              ? tagged(symbols, value.type, value.armIndex, item)
              : convert(symbols, item, value.type, value.tags, null);
        return `(${source}.Count > 0 ? ${arm} : default(${symbols.spelling(value.type.keyword)}))`;
    }
    const at = index === null ? `${source}.Count() - 1U` : `${index}U`;
    const name = index === null ? "RemoveKnown" : "TakeAt";
    const item = `${source}.${name}(${at})`;
    const present = !value.type.union
        ? item
        : value.tags.len() === 0
          ? tagged(symbols, value.type, value.armIndex, item)
          : convert(symbols, item, value.type, value.tags, null);
    return `(${source}.Count() > ${index ?? 0}U ? ${present} : default(${symbols.spelling(value.type.keyword)}))`;
}

function armCondition(symbols: Symbols, row: Routine, test: ArmTest, negative: boolean, grouped: boolean): string {
    if (test.tags.len() === 0) {
        return negative ? "true" : "false";
    }
    const input: borrow<Operand> = test.source;
    if (is<Reference>(input) && !input.constant && symbols.nullable.contains(input.slot)) {
        const name = symbols.slots[input.slot];
        return (test.tags[0] === 0) !== negative ? `!${name}.HasValue` : `${name}.HasValue`;
    }
    const read = operand(symbols, row, input);
    let tests: string[] = [];
    for (const armIndex of test.tags) {
        tests.push(symbols.tag(armIndex));
    }
    const pattern = tests.join(" or ");
    const match = negative && tests.len() > 1 ? "(" + pattern + ")" : pattern;
    const relation = negative ? " is not " : " is ";
    const condition = read + ".Tag" + relation + match;
    return grouped ? condition : "(" + condition + ")";
}
