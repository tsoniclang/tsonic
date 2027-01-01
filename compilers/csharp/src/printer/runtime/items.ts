// The interfaces of the chosen functions and the policies that implement them.
import { type Choice, type ItemPolicy, type HookPolicy } from "../../tree/choice.js";
import { distinct } from "../../tree/item.js";
import type { Routine } from "../../tree/routine.js";
import type { Tree } from "../../tree/tree.js";
import { typeName, type Symbols } from "../types.js";

// The function with this number.
function routineOf(tree: Tree, method: uint32): borrow<Routine, tree> {
    for (const row of tree.methods) {
        if (row.method === method) {
            return row;
        }
    }
    throw new Error("Missing a function that answers for an interface");
}

// int Next(ref T value, int n). The inputs and the result are those of a function that answers.
function answerHead(symbols: Symbols, row: Routine, choice: Choice, own: string): string {
    const receiver = row.receiver;
    if (receiver === null) {
        throw new Error("A function of an interface without a receiver");
    }
    const mine = typeName(row.variables[receiver].type);
    let inputs: string[] = [`${choice.receiver}${own} ${selfName(row)}`];
    for (const id of row.inputs) {
        if (id !== receiver) {
            const slot = row.variables[id];
            const type = typeName(slot.type);
            const written = type === mine ? own : symbols.spelling(type);
            inputs.push(`${slot.scoped ? "scoped " : ""}${slot.mode}${written} ${slot.name}`);
        }
    }
    const result = typeName(row.result);
    return `${result === mine ? own : symbols.spelling(result)} ${choice.name}(${inputs.join(", ")})`;
}

function selfName(row: Routine): string {
    let taken = new Set<string>();
    for (const id of row.inputs) {
        taken.insert(row.variables[id].name);
    }
    return distinct("self", taken);
}

function answerBody(symbols: Symbols, row: Routine, choice: Choice, method: uint32): string {
    const receiver = row.receiver;
    let inputs: string[] = [];
    for (const id of row.inputs) {
        if (receiver === null || id !== receiver) {
            inputs.push(row.variables[id].mode + row.variables[id].name);
        }
    }
    const reference = row.result.refReturn.isEmpty() ? "" : "ref ";
    const self = selfName(row);
    if (symbols.members.contains(row.method)) {
        return `${reference}${self}.${symbols.method(row.method)}(${inputs.join(", ")})`;
    }
    inputs.insert(0, choice.receiver + self);
    return `${reference}${symbols.applied(method)}(${inputs.join(", ")})`;
}

export function choiceInterface(symbols: Symbols, row: Choice, tree: Tree): string[] {
    const sample = row.sample;
    if (sample !== null) {
        const answer: borrow<Routine> = routineOf(tree, symbols.body(sample));
        return [
            `    internal interface ${row.name}Items<T>`,
            "    {",
            `        static abstract ${answerHead(symbols, answer, row, "T")};`,
            "    }",
        ];
    }
    let inputs: string[] = [];
    for (const input of row.inputs) {
        inputs.push(`${input.mode}T ${input.name}`);
    }
    const result = symbols.spelling(typeName(row.result));
    return [
        `    internal interface ${row.name}Items<T>`,
        "    {",
        `        static abstract ${result} ${row.name}(${inputs.join(", ")});`,
        "    }",
    ];
}

export function itemPolicy(symbols: Symbols, row: ItemPolicy, tree: Tree): string[] {
    const choices: borrow<Choice[]> = tree.choices;
    const type = symbols.spelling(typeName(row.type));
    const storage = symbols.spelling(row.storage);
    let contracts = `${symbols.support("Items")}<${type}>`;
    if (row.equal) {
        contracts += `, ${symbols.support("EqualItems")}<${type}>`;
    }
    for (const target of row.targets) {
        contracts += `, ${choices[target.choice].name}Items<${type}>`;
    }
    let lines: string[] = [
        `    internal ${row.called ? "" : "readonly "}struct Items${row.name} : ${contracts}`,
        "    {",
        `        public static bool Releases => ${storage}.Releases;`,
        `        public static ${type} Copy(${type} value) => ${storage}.Copy(value);`,
        `        public void Release(ref ${type} value) => ${row.called ? "policy" : `default(${storage})`}.Release(ref value);`,
    ];
    if (row.called) {
        lines.push(`        private ${storage} policy;`);
        lines.push(`        public static bool Called => ${storage}.Called;`);
        lines.push(
            `        public void Enter(object caller) => policy = ${symbols.support("Transfer")}.For<${type}, ${storage}>(caller);`,
        );
    }
    if (row.equal) {
        lines.push(`        public static bool Same(${type} left, ${type} right) => left == right;`);
    }
    for (const target of row.targets) {
        const choice: borrow<Choice> = choices[target.choice];
        const answers = target.method;
        const sample = choice.sample;
        if (sample !== null) {
            const routine: borrow<Routine> = routineOf(tree, symbols.body(answers ?? sample));
            const text =
                answers === null
                    ? 'throw new global::System.InvalidOperationException("No call for this type")'
                    : answerBody(symbols, routine, choice, answers);
            lines.push(`        public static ${answerHead(symbols, routine, choice, type)} => ${text};`);
            continue;
        }
        const result = symbols.spelling(typeName(choice.result));
        let inputs: string[] = [];
        let values: string[] = [];
        for (const input of choice.inputs) {
            inputs.push(`${input.mode}${type} ${input.name}`);
            values.push(input.name);
        }
        const method = target.method;
        const answer =
            method === null
                ? 'throw new global::System.InvalidOperationException("No call for this type")'
                : `${symbols.applied(method)}(${values.join(", ")})`;
        lines.push(`        public static ${result} ${choice.name}(${inputs.join(", ")}) => ${answer};`);
    }
    lines.push("    }");
    return move(lines);
}

// A policy has the caller as an object.
function hookInputs(symbols: Symbols, row: HookPolicy, method: uint32): string {
    const caller = `(${row.executor})caller!`;
    return symbols.executor.optional.contains(symbols.body(method)) ? "ref value, " + caller : caller + ", ref value";
}

export function hookPolicy(symbols: Symbols, row: HookPolicy): string[] {
    const type = symbols.spelling(typeName(row.type));
    const method = row.method;
    const call =
        method === null
            ? 'throw new global::System.InvalidOperationException("The end of a value that the program never ends")'
            : `${symbols.applied(method)}(${symbols.takesExecutor(method) ? hookInputs(symbols, row, method) : "ref value"})`;
    return [
        `    internal readonly struct ${row.name} : ${symbols.support("EndHook")}<${type}>`,
        "    {",
        `        public static void End(ref ${type} value, object? caller) => ${call};`,
        "    }",
    ];
}
