// The interfaces of the chosen functions and the policies that implement them.
import { type Choice, type ItemPolicy, type HookPolicy, type MemberSignature } from "../../tree/choice.js";
import { distinct } from "../../tree/item.js";
import type { Routine, Variable } from "../../tree/routine.js";
import type { Tree } from "../../tree/tree.js";
import type { Type } from "../../tree/type.js";
import { typeName, type Symbols, movesOnly } from "../types.js";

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
function answerHead(
    symbols: Symbols,
    row: Routine,
    choice: Choice,
    own: string,
    signature: MemberSignature | null,
): string {
    const receiver = row.receiver;
    if (receiver === null) {
        throw new Error("A function of an interface without a receiver");
    }
    const mine = typeName(row.variables[receiver].type);
    const taken = choice.stored ? `${symbols.support("Loan")}<${own}>` : choice.receiver + own;
    let inputs: string[] = [`${taken} ${selfName(row)}`];
    let at: uint32 = 0;
    for (const id of row.inputs) {
        if (id !== receiver) {
            const slot = row.variables[id];
            const open: borrow<Variable | null> = signature === null ? null : signature.inputs[at];
            at += 1;
            if (open !== null) {
                inputs.push(`${open.mode}${symbols.spelling(typeName(open.type))} ${slot.name}`);
                continue;
            }
            const type = typeName(slot.type);
            const written = type === mine ? own : symbols.spelling(type);
            inputs.push(`${slot.scoped ? "scoped " : ""}${slot.mode}${written} ${slot.name}`);
        }
    }
    const open: borrow<Type | null> = signature === null ? null : signature.result;
    if (open !== null) {
        return `${symbols.spelling(typeName(open))} ${choice.name}(${inputs.join(", ")})`;
    }
    const result = typeName(row.result);
    return `${result === mine ? own : symbols.spelling(result)} ${choice.name}(${inputs.join(", ")})`;
}

// , K, V, VItems
function memberArguments(symbols: Symbols, signature: MemberSignature): string {
    let text = "";
    for (const name of signature.parameters) {
        text += ", " + symbols.spelling(name);
    }
    return text;
}

function selfName(row: Routine): string {
    let taken = new Set<string>();
    for (const id of row.inputs) {
        taken.insert(row.variables[id].name);
    }
    return distinct("self", taken);
}

// The function that a policy calls, and the parameters of the class if the policy has them.
class Answerer {
    readonly method: uint32;
    readonly parameters: borrow<string[], parameters>;

    constructor(method: uint32, parameters: string[]) {
        this.method = method;
        this.parameters = parameters;
    }

    // Union.Merge<Q, QItems>, or the closed types of the one application.
    name(symbols: Symbols, body: uint32): string {
        return this.parameters.len() === 0
            ? symbols.applied(this.method)
            : symbols.qualified(body) + symbols.arguments(body, this.parameters, []);
    }
}

function answerBody(symbols: Symbols, row: Routine, choice: Choice, answer: Answerer): string {
    const receiver = row.receiver;
    let inputs: string[] = [];
    for (const id of row.inputs) {
        if (receiver === null || id !== receiver) {
            inputs.push(row.variables[id].mode + row.variables[id].name);
        }
    }
    const reference = row.result.refReturn.isEmpty() ? "" : "ref ";
    const loan = selfName(row);
    const kept = symbols.storedReceivers.contains(row.method);
    if (kept && !choice.stored) {
        throw new Error("An answer keeps a receiver that its interface only lends");
    }
    const self = choice.stored && !kept ? loan + ".Value" : loan;
    if (symbols.members.contains(row.method)) {
        return `${reference}${self}.${symbols.method(row.method)}(${inputs.join(", ")})`;
    }
    inputs.insert(0, kept ? self : choice.receiver + self);
    return `${reference}${answer.name(symbols, row.method)}(${inputs.join(", ")})`;
}

export function choiceInterface(symbols: Symbols, row: Choice, tree: Tree): string[] {
    const sample = row.sample;
    if (sample !== null) {
        const answer: borrow<Routine> = routineOf(tree, symbols.body(sample));
        const signature: borrow<MemberSignature | null> = row.signature;
        const own = signature === null ? "T" : signature.own;
        const parameters = signature === null ? "" : memberArguments(symbols, signature);
        const constraints = signature === null ? "" : symbols.spelling(signature.constraints);
        return [
            `    internal interface ${row.name}Items<${own}${parameters}>${constraints}`,
            "    {",
            `        ${answerHead(symbols, answer, row, own, signature)};`,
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
        `        ${result} ${row.name}(${inputs.join(", ")});`,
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
        const signature: borrow<MemberSignature | null> = target.signature;
        const parameters = signature === null ? "" : memberArguments(symbols, signature);
        contracts += `, ${choices[target.choice].name}Items<${type}${parameters}>`;
    }
    const own = row.parameters.len() === 0 ? "" : `<${row.parameters.join(", ")}>`;
    const constraints = symbols.spelling(row.constraints);
    let lines: string[] = [
        `    internal ${row.called ? "" : "readonly "}struct Items${row.name}${own} : ${contracts}${constraints}`,
        "    {",
        `        public ${row.called ? "readonly " : ""}bool Releases => default(${storage}).Releases;`,
    ];
    const copy = row.type.copyMethod() ? `default(${storage}).Copy(value)` : movesOnly;
    lines.push(`        public ${type} Copy(${type} value) => ${copy};`);
    lines.push(
        `        public void Release(ref ${type} value) => ${row.called ? "policy" : `default(${storage})`}.Release(ref value);`,
    );
    lines.push(`        public bool Called => ${row.called ? `default(${storage}).Called` : "false"};`);
    if (row.called) {
        lines.push(`        private ${storage} policy;`);
        lines.push(
            `        public void Enter(object caller) => policy = ${symbols.support("Transfer")}.For<${type}, ${storage}>(caller);`,
        );
    } else {
        lines.push("        public void Enter(object caller) { }");
    }
    if (row.equal) {
        lines.push(`        public bool Same(${type} left, ${type} right) => left == right;`);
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
                    : answerBody(symbols, routine, choice, new Answerer(answers, row.parameters));
            lines.push(`        public ${answerHead(symbols, routine, choice, type, target.signature)} => ${text};`);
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
        lines.push(`        public ${result} ${choice.name}(${inputs.join(", ")}) => ${answer};`);
    }
    lines.push("    }");
    return move(lines);
}

// A policy has the caller as an object.
function hookInputs(symbols: Symbols, row: HookPolicy, method: uint32, receiver: string): string {
    if (!symbols.takesExecutor(method)) {
        return receiver;
    }
    const caller = `(${row.executor})caller!`;
    const optional = symbols.executor.optional.contains(symbols.body(method));
    return optional ? receiver + ", " + caller : caller + ", " + receiver;
}

// The call keeps a loan of the value. The value waits in a cell during the call and returns to its place for the ends of
// its fields, also after a failure.
export function releaseHome(symbols: Symbols, type: Type, place: string, call: string): string {
    const cell = `new ${symbols.support("Cell")}<${symbols.spelling(typeName(type))}>(__releasePlace)`;
    const home = `var __releaseHome = ${symbols.support("Loan")}.Of(${cell});`;
    const back = "finally { __releasePlace = __releaseHome.Value; }";
    return `{ ref var __releasePlace = ref ${place}; ${home} __releasePlace = default!; try { ${call} } ${back} }`;
}

export function hookPolicy(symbols: Symbols, row: HookPolicy): string[] {
    const type = symbols.spelling(typeName(row.type));
    const method = row.method;
    const stored = method !== null && symbols.storedReceivers.contains(symbols.body(method));
    const call =
        method === null
            ? 'throw new global::System.InvalidOperationException("The end of a value that the program never ends")'
            : `${symbols.applied(method)}(${hookInputs(symbols, row, method, stored ? "__releaseHome" : "ref value")})`;
    const body = stored ? releaseHome(symbols, row.type, "value", call + ";") : `=> ${call};`;
    return [
        `    internal readonly struct ${row.name} : ${symbols.support("EndHook")}<${type}>`,
        "    {",
        `        public void End(ref ${type} value, object? caller) ${body}`,
        "    }",
    ];
}
