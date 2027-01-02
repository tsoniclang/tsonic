// The members that a generic body asks of a type: the interface for the structs of the program, and the function that names
// every other type.
import type { Applied } from "../../tree/applied.js";
import {
    type AskedMember,
    CallAnswer,
    type Discarded,
    type MemberAnswer,
    type MemberCase,
    type MemberHead,
    type MemberInput,
    type NumberStruct,
    type OwnAnswer,
    TextAnswer,
} from "../../tree/member.js";
import type { Type } from "../../tree/type.js";
import { inlineHint } from "../attribute.js";
import { directCode } from "../code.js";
import { NativeMembers, type Symbols, typeName } from "../types.js";

function inputTexts(symbols: Symbols, head: MemberHead): string[] {
    let inputs: string[] = [];
    if (!head.executor.isEmpty()) {
        inputs.push(`${symbols.spelling(head.executor)} caller`);
    }
    for (const input of head.inputs) {
        inputs.push(`${input.mode}${symbols.spelling(typeName(input.type))} ${input.name}`);
    }
    return move(inputs);
}

// int Take<U>(ref T self, U key)
function headText(symbols: Symbols, head: MemberHead, name: string, parameters: string[]): string {
    const own = parameters.len() === 0 ? "" : `<${parameters.join(", ")}>`;
    return `${symbols.spelling(typeName(head.result))} ${name}${own}(${inputTexts(symbols, head).join(", ")})`;
}

// C# takes the constraints of an explicit member from the interface.
//     readonly bool KeepsItems<Above>.Keeps(in Above self, int n) => self.Keeps(n);
export function nativeMembers(symbols: Symbols, rows: OwnAnswer[], home: uint32): NativeMembers {
    let result = new NativeMembers();
    for (const row of rows) {
        if (row.home !== home) {
            continue;
        }
        const contract = symbols.spelling(row.contract);
        result.contracts.push(contract);
        for (const line of inlineHint().split("\n")) {
            result.lines.push("    " + line);
        }
        const head: borrow<MemberHead> = row.head;
        const text = answerText(symbols, head, head, row.answer);
        result.lines.push(
            `    readonly ${headText(symbols, head, contract + "." + head.name, head.parameters)} => ${text};`,
        );
    }
    return move(result);
}

export function memberInterface(symbols: Symbols, row: AskedMember): string[] {
    const head = headText(symbols, row.head, row.name, row.head.parameters);
    return [
        `    internal interface ${row.name}Items<${row.parameters.join(", ")}>${symbols.spelling(row.constraints)}`,
        "    {",
        `        ${head}${symbols.spelling(row.head.constraints)};`,
        "    }",
    ];
}

// static uint Hash<K>(in K key)
// .NET knows the type of every test, so one branch remains.
export function memberFunction(symbols: Symbols, row: AskedMember): string[] {
    const head: borrow<MemberHead> = row.head;
    let names: string[] = [];
    for (const name of row.parameters) {
        names.push(name);
    }
    for (const name of head.parameters) {
        names.push(name);
    }
    let lines: string[] = [];
    for (const line of inlineHint().split("\n")) {
        lines.push("    " + line);
    }
    const where = symbols.spelling(row.constraints + head.constraints);
    lines.push(`    internal static ${headText(symbols, head, row.name, names)}${where}`);
    lines.push("    {");
    for (const item of row.cases) {
        memberCase(symbols, lines, head, item);
    }
    lines.push("        " + lastLine(symbols, row));
    lines.push("    }");
    return move(lines);
}

function lastLine(symbols: Symbols, row: AskedMember): string {
    if (row.test) {
        return "return false;";
    }
    if (!row.contract) {
        return 'throw new global::System.InvalidOperationException("No answer for this type");';
    }
    const head: borrow<MemberHead> = row.head;
    let inputs: string[] = [];
    if (!head.executor.isEmpty()) {
        inputs.push("caller");
    }
    for (const input of head.inputs) {
        inputs.push(input.mode + input.name);
    }
    const owner = `CompilerServices.${row.name}Items<${row.parameters.join(", ")}>`;
    const own = head.parameters.len() === 0 ? "" : `<${head.parameters.join(", ")}>`;
    const call = `((${owner})default(${row.parameters[0]})!).${row.name}${own}(${inputs.join(", ")})`;
    return head.result.keyword === "void" ? `${call};` : `return ${referenceOf(head)}${call};`;
}

function referenceOf(head: MemberHead): string {
    return head.result.refReturn.isEmpty() ? "" : "ref ";
}

// if (typeof(K) == typeof(int)) return Numbers.Hash((int)(object)key!);
function memberCase(symbols: Symbols, lines: mut<string[]>, head: MemberHead, item: MemberCase): void {
    let tests: string[] = [];
    for (let i: uint32 = 0; i < item.parameters.len(); i += 1) {
        tests.push(`typeof(${item.parameters[i]}) == typeof(${symbols.spelling(item.types[i])})`);
    }
    const call = answerText(symbols, head, item.head, item.answer);
    const given = typeName(head.result);
    const own = typeName(item.head.result);
    let before: string[] = [];
    let after: string[] = [];
    for (let i: uint32 = 0; i < head.inputs.len(); i += 1) {
        const input: borrow<MemberInput> = head.inputs[i];
        if (converted(input, item.head.inputs[i]) && item.head.inputs[i].passed === "ref ") {
            const type = symbols.spelling(typeName(item.head.inputs[i].type));
            before.push(`var ${input.name}_2 = (${type})(object)${input.name}!;`);
            after.push(`${input.name} = (${typeName(input.type)})(object)${input.name}_2!;`);
        }
    }
    const test = `        if (${tests.join(" && ")})`;
    if (head.result.keyword === "void") {
        lines.push(`${test} { ${[...before, call + ";", ...after, "return;"].join(" ")} }`);
        return;
    }
    if (given !== own && !head.result.refReturn.isEmpty()) {
        throw new Error("A place whose type the function of its member does not name");
    }
    const value = given === own ? referenceOf(head) + call : `(${symbols.spelling(given)})(object)${held(call)}!`;
    if (before.len() === 0) {
        lines.push(`${test} return ${value};`);
        return;
    }
    lines.push(`${test} { ${[...before, `var result = ${value};`, ...after, "return result;"].join(" ")} }`);
}

// A cast binds closer than an operator.
function held(text: string): string {
    return text.endsWith(")") && !text.startsWith("(") && !text.contains(" ") ? text : `(${text})`;
}

function converted(outer: MemberInput, inner: MemberInput): boolean {
    return typeName(outer.type) !== typeName(inner.type);
}

// The written function with the inputs of the member.
function callText(symbols: Symbols, outer: MemberHead, head: MemberHead, answer: CallAnswer): string {
    const applied: borrow<Applied> = answer.applied;
    const body = applied.body;
    const member = symbols.members.contains(body);
    let inputs: string[] = [];
    for (let i: uint32 = 0; i < head.inputs.len(); i += 1) {
        const input: borrow<MemberInput> = head.inputs[i];
        const name = outer.inputs[i].name;
        if (!converted(outer.inputs[i], input)) {
            inputs.push((member && i === 0 ? "" : input.passed) + name);
        } else if (input.passed === "ref ") {
            inputs.push(`${member && i === 0 ? "" : "ref "}${name}_2`);
        } else {
            const cast = `(${symbols.spelling(typeName(input.type))})(object)${name}!`;
            inputs.push(member && i === 0 ? `(${cast})` : cast);
        }
    }
    const receiver = member ? inputs.remove(0) : "";
    const passed = head.executor.isEmpty()
        ? inputs.join(", ")
        : symbols.executor.given(body, "caller", inputs.join(", "));
    return member
        ? `${receiver}.${symbols.method(body)}${symbols.given(applied)}(${passed})`
        : `${symbols.qualified(body)}${symbols.arguments(body, applied.owner, applied.own)}(${passed})`;
}

function answerText(symbols: Symbols, outer: MemberHead, head: MemberHead, answer: MemberAnswer): string {
    if (is<TextAnswer>(answer)) {
        return answer.text;
    }
    if (is<CallAnswer>(answer)) {
        return callText(symbols, outer, head, answer);
    }
    return directCode(symbols, answer.routine, answer.value);
}

// struct Number4 : Number<uint> { public uint Value => 4U; }
export function numberStruct(symbols: Symbols, row: NumberStruct): string[] {
    const own = row.parameters.len() === 0 ? "" : `<${row.parameters.join(", ")}>`;
    const contract = `${symbols.support("Number")}<${row.type}>`;
    const text = directCode(symbols, row.value.routine, row.value.value);
    return [
        `    internal readonly struct ${row.name}${own} : ${contract}${symbols.spelling(row.constraints)}`,
        "    {",
        `        public ${row.type} Value => ${text};`,
        "    }",
    ];
}

// A result that nobody uses. A task runs in the background and reports its failure. Every other value ends here.
export function discard(symbols: mut<Symbols>, row: Discarded): string[] {
    const executor = row.executor;
    const caller = executor.isEmpty() ? "" : "caller";
    const input = executor.isEmpty() ? "" : `${symbols.spelling(executor)} caller, `;
    const ask = symbols.support("Ask");
    const end = `${ask}.End(ref value${caller.isEmpty() ? "" : ", caller"});`;
    let lines: string[] = [`    internal static void Discard<T>(${input}T value)`, "    {"];
    const report = row.report;
    if (report === null) {
        lines.push("        " + end);
        lines.push("    }");
        return move(lines);
    }
    const outer = symbols.executor.caller;
    symbols.executor.caller = "caller";
    const task = `${symbols.support("ITask")}<T>`;
    const fault = `${symbols.support("ErrorValue")}.Hold(error)`;
    const failed = `${symbols.qualified(report)}(${symbols.executor.given(report, "caller", `${fault}, true`)})`;
    lines.push(`        if (default(T) is ${task})`);
    lines.push("        {");
    lines.push(`            try { ((${task})default(T)!).Background(ref value, ${symbols.admission()}); }`);
    lines.push(`            catch (${symbols.support("Fault")} error) { ${failed}; }`);
    symbols.executor.caller = outer;
    lines.push("            return;");
    lines.push("        }");
    lines.push("        " + end);
    lines.push("    }");
    return move(lines);
}

// The call keeps a loan of the value. The value waits in a cell during the call and returns to its place for the ends of
// its fields, also after a failure.
export function releaseHome(symbols: Symbols, type: Type, place: string, call: string): string {
    const cell = `new ${symbols.support("Cell")}<${symbols.spelling(typeName(type))}>(__releasePlace)`;
    const home = `var __releaseHome = ${symbols.support("Loan")}.Of(${cell});`;
    const back = "finally { __releasePlace = __releaseHome.Value; }";
    return `{ ref var __releasePlace = ref ${place}; ${home} __releasePlace = default!; try { ${call} } ${back} }`;
}
