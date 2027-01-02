// The classes of function values. Function<T, U> is the class of a type, After one arrow, and DoubleFunction a function with
// a name.
import type { Adapter, DelegateCall } from "../../tree/binding.js";
import {
    type CallableFamily,
    type CallableForm,
    type CallableInput,
    type Callables,
    type FunctionClass,
    functionKey,
} from "../../tree/callable.js";
import type { Execution } from "../../tree/routine.js";
import { AsyncTask, GatedBody, IteratorBody, type Routine } from "../../tree/routine.js";
import type { Tree } from "../../tree/tree.js";
import { Type } from "../../tree/type.js";
import { actions } from "../control.js";
import { typeName, type Symbols } from "../types.js";

// internal abstract class Function<T, U> : Callable { internal abstract U Invoke(in T a0); }
export function functionClasses(callables: Callables): string {
    let lines: string[] = [];
    for (const row of callables.families) {
        const family: borrow<CallableFamily> = row.value;
        let names: string[] = [];
        let inputs: string[] = [];
        const count = family.inputs.len();
        for (let i: uint32 = 0; i < count; i += 1) {
            const name = count === 1 ? "T" : `T${i + 1}`;
            names.push(name);
            inputs.push(family.loan(i) ? `Loan<${name}> a${i}` : `${family.mode(i)}${name} a${i}`);
        }
        names.push("U");
        const lent = family.result !== "value";
        const changes = family.result === "change" || family.changes;
        const output = !lent ? "U" : family.stored ? "Loan<U>" : changes ? "ref U" : "ref readonly U";
        lines.push(`internal abstract class ${family.name}<${names.join(", ")}> : Callable`);
        lines.push("{");
        lines.push(`    internal abstract ${output} Invoke(${inputList(callables, family, inputs)});`);
        lines.push("}");
    }
    return lines.len() === 0 ? "" : "namespace Tsonic.Runtime;\n\n" + lines.join("\n") + "\n";
}

// The executor is the first input, or the last one with a default if only some functions of the name need it.
function inputList(callables: Callables, family: CallableFamily, inputs: string[]): string {
    const executor = callables.executor + " executor";
    return around(inputs, family, executor, executor + " = null!").join(", ");
}

function around(inputs: string[], family: CallableFamily, first: string, last: string): string[] {
    let all: string[] = [];
    if (family.first()) {
        all.push(first);
    }
    for (const input of inputs) {
        all.push(input);
    }
    if (family.last() && !last.isEmpty()) {
        all.push(last);
    }
    return move(all);
}

// What a caller writes between the parentheses. `caller` is empty where it has no executor.
export function functionInputs(family: CallableFamily, inputs: string[], caller: string): string[] {
    return around(inputs, family, caller.isEmpty() ? "null!" : caller, caller);
}

export function formOf(symbols: Symbols, base: string): borrow<CallableForm, symbols> {
    return symbols.callables.forms[base];
}

// The class of a function type: Function<uint, string>.
export function functionBase(symbols: Symbols, type: uint32): string {
    const base = symbols.callables.types.get(type);
    if (base === null) {
        throw new Error("Missing the class of a function type");
    }
    return base;
}

// A call from a class of .NET, which has the values of the inputs in the form of a slot.
export function functionCall(symbols: Symbols, type: uint32, target: string, values: string[], caller: string): string {
    const form = formOf(symbols, functionBase(symbols, type));
    const family = symbols.callables.families[form.family];
    let inputs: string[] = [];
    for (let i: uint32 = 0; i < values.len(); i += 1) {
        const value = stored(form.inputs[i].type, values[i]);
        inputs.push(family.loan(i) ? `global::Tsonic.Runtime.Loan.Snapshot(${value})` : value);
    }
    const call = `${target}.Invoke(${functionInputs(family, inputs, caller).join(", ")})`;
    return form.result === "value" ? opened(form.output, call) : call;
}

// The inputs and the result of a function type as slots of .NET: string? where the class has Maybe<string>.
export class FunctionSlots {
    readonly inputs: Type[];
    readonly result: Type;

    constructor(inputs: owned<Type[]>, result: Type) {
        this.inputs = move(inputs);
        this.result = result;
    }
}

export function functionSlots(symbols: Symbols, type: uint32): FunctionSlots {
    const form = formOf(symbols, functionBase(symbols, type));
    let inputs: Type[] = [];
    for (const input of form.inputs) {
        inputs.push(slot(input.type));
    }
    return new FunctionSlots(move(inputs), slot(form.output));
}

function slot(type: Type): Type {
    return type.optional ? new Type(type.viewItem + "?") : type;
}

// A value of a slot as an element of a container: Maybe<string> for string?.
function stored(type: Type, value: string): string {
    return type.optional ? `global::Tsonic.Runtime.Maybe.From(${value})` : value;
}

// The other way round.
function opened(type: Type, value: string): string {
    return type.optional ? `${value}${type.viewItem === "string" ? ".Reference()" : ".Nullable()"}` : value;
}

function declared(symbols: Symbols, form: CallableForm, family: CallableFamily): string[] {
    let inputs: string[] = [];
    for (let i: uint32 = 0; i < form.inputs.len(); i += 1) {
        const type = symbols.spelling(typeName(form.inputs[i].type));
        inputs.push(family.loan(i) ? `${symbols.support("Loan")}<${type}> a${i}` : `${family.mode(i)}${type} a${i}`);
    }
    return move(inputs);
}

function output(symbols: Symbols, form: CallableForm, family: CallableFamily): string {
    if (form.result === "void") {
        return symbols.support("Unit");
    }
    if (!form.lends()) {
        return symbols.spelling(typeName(form.output));
    }
    const item = symbols.spelling(form.result === "optional" ? form.output.viewItem : form.output.keyword);
    if (family.stored) {
        return `${symbols.support("Loan")}<${item}>`;
    }
    return (form.result === "change" || family.changes ? "ref " : "ref readonly ") + item;
}

// The input of the class as the function behind it takes it.
function passed(
    symbols: Symbols,
    input: CallableInput,
    loan: boolean,
    position: uint32,
    type: Type,
    mode: string,
): string {
    const name = `a${position}`;
    if (loan) {
        return type.address ? name : `${mode}${name}${type.content()}`;
    }
    if (type.address) {
        return `${symbols.support("Loan")}.Snapshot(${name})`;
    }
    if (type.unionLoan) {
        return `${symbols.support("UnionLoan")}.Snapshot(${name})`;
    }
    if (input.type.optional && type.lentOptional) {
        return `in ${symbols.support("Maybe")}.Place(in ${name})`;
    }
    if (input.type.optional && type.nullable()) {
        return opened(input.type, name);
    }
    return mode + name;
}

// A function with a name, or one of another assembly, as a value.
export function functionClass(
    symbols: mut<Symbols>,
    row: FunctionClass,
    tree: Tree,
    adapters: Map<uint32, uint32>,
): string[] {
    const form = symbols.callables.forms[row.base].copy();
    const family = symbols.callables.families[form.family];
    symbols.executor.caller = "executor";
    symbols.executor.demanded = family.first() || family.last();
    let args: string[] = [];
    let call: string;
    let result: Type;
    if (row.native) {
        const adapter: borrow<Adapter> = tree.adapters[adapters[row.method]];
        for (let i: uint32 = 0; i < form.inputs.len(); i += 1) {
            const input = adapter.inputs[i];
            args.push(passed(symbols, form.inputs[i], family.loan(i), i, input.type, input.mode));
        }
        const caller = symbols.executor.adapters.contains(row.method) ? "executor" : "";
        const comma = caller.isEmpty() || args.len() === 0 ? "" : ", ";
        call = `N${row.method}(${caller}${comma}${args.join(", ")})`;
        result = adapter.result.type;
    } else {
        const routine: borrow<Routine> = tree.methods[symbols.rows[symbols.body(row.method)]];
        const offset = routine.inputs.len() - form.inputs.len();
        for (let i: uint32 = 0; i < form.inputs.len(); i += 1) {
            const formal = routine.variables[routine.inputs[offset + i]];
            args.push(passed(symbols, form.inputs[i], family.loan(i), i, formal.type, formal.mode));
        }
        call = `${symbols.applied(row.method)}(${symbols.passed(row.method, args.join(", "))})`;
        result = routine.result;
    }
    const inputs = inputList(symbols.callables, family, declared(symbols, form, family));
    const head = `internal override ${output(symbols, form, family)} Invoke(${inputs})`;
    let action: string;
    if (form.result === "void") {
        action = ` { ${call}; return default; }`;
    } else if (!form.lends()) {
        action = form.output.optional && !result.optional ? ` => ${stored(form.output, call)};` : ` => ${call};`;
    } else if (family.stored) {
        action = ` => ${call};`;
    } else {
        action = result.refReturn.isEmpty() ? ` => ref ${call}.Value;` : ` => ref ${call};`;
    }
    const name = symbols.functions[functionKey(row.method, row.native, row.base)];
    return [
        `    internal sealed class ${name} : ${symbols.spelling(row.base)}`,
        "    {",
        `        internal static readonly ${name} Shared = new();`,
        `        ${head}${action}`,
        "    }",
    ];
}

// A function that waits or yields has an activation, which reaches the captures of its arrow through the object.
function keepsFields(row: Routine): boolean {
    const form: borrow<Execution> = row.execution;
    return is<AsyncTask | GatedBody>(form) || (is<IteratorBody>(form) && (form.asyncRequest || row.unopened !== null));
}

// The arrow with its captures as the inputs of the constructor. `body` is its Invoke with everything behind it.
export function arrowClass(symbols: mut<Symbols>, row: Routine, body: string[], tree: Tree): string[] {
    let captures: string[] = [];
    let fields: string[] = [];
    const name = symbols.method(row.method);
    for (const slot of row.captures) {
        const variable = row.variables[slot];
        const type = symbols.spelling(typeName(variable.type));
        const loan = !variable.backing.isEmpty();
        const written = loan ? `${symbols.support("Loan")}<${type}>` : type;
        const capture = loan ? variable.backing : variable.name;
        captures.push(`${written} ${capture}`);
        if (row.lent.contains(slot) || keepsFields(row)) {
            fields.push(`        internal ${written} ${capture} = ${capture};`);
        }
    }
    const inputs = captures.len() === 0 ? "" : `(${captures.join(", ")})`;
    const parameters = symbols.arguments(row.method, row.ownerParameters, row.ownParameters);
    const where = symbols.spelling(row.ownerConstraints + row.ownConstraints);
    const head = `    private sealed class ${name}${parameters}${inputs} : ${symbols.spelling(row.base)}${where}`;
    let lines: string[] = [head, "    {"];
    for (const field of fields) {
        lines.push(field);
    }
    if (captures.len() === 0) {
        lines.push(`        internal static readonly ${name}${parameters} Shared = new();`);
    }
    for (const line of body) {
        for (const part of line.split("\n")) {
            lines.push(part.isEmpty() ? part : "    " + part);
        }
    }
    const end: borrow<Routine | null> = tree.environments.get(row.method);
    if (end !== null) {
        symbols.enter(end);
        symbols.active = row.sourceModule;
        lines.push("        internal override bool Releases => true;");
        lines.push(`        public override void Step(ref ${symbols.support("Pending")} pending)`);
        lines.push("        {");
        if (!end.executor.isEmpty()) {
            lines.push(`            var executor = pending.Caller<${symbols.spelling(end.executor)}>();`);
        }
        if (end.collecting) {
            lines.push("            ref var releaseError = ref pending.Error;");
        }
        lines.push("            switch (Next++)");
        lines.push("            {");
        actions(symbols, lines, end);
        lines.push("                default: pending.Pop(); break;");
        lines.push("            }");
        lines.push("        }");
    }
    lines.push("    }");
    return move(lines);
}

// A delegate of .NET as a function of the program. `invoke` has the statements of its call.
export function importedClass(symbols: Symbols, call: DelegateCall, invoke: string[]): string[] {
    const base = functionBase(symbols, call.id);
    const form = formOf(symbols, base);
    const family = symbols.callables.families[form.family];
    const inputs = inputList(symbols.callables, family, declared(symbols, form, family));
    const name = `Imported${call.id}`;
    let lines: string[] = [
        `    internal sealed class ${name}(${call.type} function, bool owns) : ${symbols.spelling(base)}`,
        "    {",
        `        internal static ${base} From(${call.type} function) =>`,
        `            global::Tsonic.Runtime.FunctionOwner<${base}>.Of(function) ?? new ${name}(function, true);`,
        `        internal static ${base} Lend(${call.type} function)`,
        "        {",
        "            global::System.ArgumentNullException.ThrowIfNull(function);",
        `            return new ${name}(function, false);`,
        "        }",
        "        internal override bool Releases => owns;",
        "        public override void Step(ref global::Tsonic.Runtime.Pending pending) => global::Tsonic.Runtime.ImportedEnd.Step(function, ref pending);",
        `        internal override ${output(symbols, form, family)} Invoke(${inputs})`,
        "        {",
    ];
    for (const line of invoke) {
        lines.push("    " + line);
    }
    lines.push("        }");
    lines.push("    }");
    return move(lines);
}

// The value of an input of such a class as the delegate takes it, and its result as the class returns it. A delegate that this
// program declares can have the form of the class itself: Action<Maybe<ErrorValue>>.
export function importedInput(symbols: Symbols, call: DelegateCall, position: uint32): string {
    const form = formOf(symbols, functionBase(symbols, call.id));
    const family = symbols.callables.families[form.family];
    const value = family.loan(position) ? `a${position}.Value` : `a${position}`;
    return call.inputs[position].type.optional ? value : opened(form.inputs[position].type, value);
}

export function importedResult(symbols: Symbols, call: DelegateCall, value: string): string {
    const form = formOf(symbols, functionBase(symbols, call.id));
    return form.result === "value" && !call.result.type.optional ? stored(form.output, value) : value;
}
