// The interface of each member that a type answers, and the structs with the answers.
import type { Applied } from "../../tree/applied.js";
import {
    CallAnswer,
    DisposalAnswer,
    OperationAnswer,
    PolicyAnswer,
    type PolicyHead,
    type PolicyInterface,
    type PolicyRow,
    TextAnswer,
} from "../../tree/policy.js";
import type { Type } from "../../tree/type.js";
import { directCode } from "../code.js";
import { inlineHint } from "../attribute.js";
import { NativeMembers, type Symbols, typeName } from "../types.js";

// int Take<U, UItems>(ref T self, U key) where UItems : struct, Items<U>
function headText(symbols: Symbols, head: PolicyHead): string {
    return memberText(symbols, head, head.name, symbols.spelling(head.constraints));
}

function memberText(symbols: Symbols, head: PolicyHead, name: string, constraints: string): string {
    let inputs: string[] = [];
    if (!head.executor.isEmpty()) {
        inputs.push(`${symbols.spelling(head.executor)} caller`);
    }
    for (const input of head.inputs) {
        inputs.push(`${input.mode}${symbols.spelling(typeName(input.type))} ${input.name}`);
    }
    const own = head.parameters.len() === 0 ? "" : `<${head.parameters.join(", ")}>`;
    const result = symbols.spelling(typeName(head.result));
    return `${result} ${name}${own}(${inputs.join(", ")})${constraints}`;
}

// A struct of the program that answers a bound itself. C# takes the constraints from the interface.
//     bool KeepsItems<Above>.Keeps(in Above self, int n) => self.Keeps(n);
export function nativeMembers(symbols: Symbols, rows: PolicyRow[], home: uint32): NativeMembers {
    let result = new NativeMembers();
    for (const row of rows) {
        const head: borrow<PolicyHead | null> = row.head;
        if (row.home === null || row.home !== home || head === null) {
            continue;
        }
        const contract = symbols.spelling(row.contract);
        result.contracts.push(contract);
        for (const line of inlineHint().split("\n")) {
            result.lines.push("    " + line);
        }
        const text = answerText(symbols, row);
        result.lines.push(`    ${memberText(symbols, head, contract + "." + head.name, "")} => ${text};`);
    }
    return move(result);
}

export function memberInterface(symbols: Symbols, row: PolicyInterface): string[] {
    let lines: string[] = [
        `    internal interface ${row.name}<${row.parameters.join(", ")}>${symbols.spelling(row.constraints)}`,
        "    {",
        `        ${headText(symbols, row.head)};`,
        "    }",
    ];
    if (row.objects.len() !== 0) {
        staticObject(symbols, lines, row);
    }
    return move(lines);
}

// The one object that answers for a type. .NET knows its class, so the call is direct.
function staticObject(symbols: Symbols, lines: mut<string[]>, row: PolicyInterface): void {
    const types = row.parameters.join(", ");
    const own = row.head.name + "Of";
    const limits = symbols.spelling(row.constraints);
    let inputs: string[] = [];
    if (!row.head.executor.isEmpty()) {
        inputs.push("caller");
    }
    for (const input of row.head.inputs) {
        inputs.push(input.mode + input.name);
    }
    const text = headText(symbols, row.head);
    const reference = row.head.result.refReturn.isEmpty() ? "" : "ref ";
    lines.push(`    internal abstract class ${own}<${types}>${limits}`);
    lines.push("    {");
    lines.push(`        internal static readonly ${own}<${types}> Default = Select();`);
    lines.push(`        internal abstract ${text};`);
    lines.push(`        private static ${own}<${types}> Select()`);
    lines.push("        {");
    for (const item of row.objects) {
        const made = `new ${row.head.name}Object<${item.parameters}, CompilerServices.${item.answer}>()`;
        lines.push(
            symbols.spelling(
                `            if (typeof(${row.parameters[0]}) == typeof(${item.type})) return (${own}<${types}>)(object)${made};`,
            ),
        );
    }
    lines.push('            throw new global::System.InvalidOperationException("A type without an answer");');
    lines.push("        }");
    lines.push("    }");
    const answer = `where TAnswer : struct, ${row.name}<${types}>`;
    lines.push(
        `    internal sealed class ${row.head.name}Object<${types}, TAnswer> : ${own}<${types}>${limits} ${answer}`,
    );
    lines.push("    {");
    const call = `${reference}default(TAnswer).${row.head.name}(${inputs.join(", ")})`;
    lines.push(`        internal override ${text} => ${call};`);
    lines.push("    }");
}

// The written function with the inputs of the member.
function callText(symbols: Symbols, head: PolicyHead, answer: CallAnswer): string {
    const applied: borrow<Applied> = answer.applied;
    const body = applied.body;
    const reference = head.result.refReturn.isEmpty() ? "" : "ref ";
    const member = symbols.members.contains(body);
    let inputs: string[] = [];
    for (let i: uint32 = member ? 1 : 0; i < head.inputs.len(); i += 1) {
        inputs.push(head.inputs[i].passed + head.inputs[i].name);
    }
    const passed = head.executor.isEmpty()
        ? inputs.join(", ")
        : symbols.executor.given(body, "caller", inputs.join(", "));
    if (member) {
        return `${reference}${head.inputs[0].name}.${symbols.method(body)}${symbols.given(applied)}(${passed})`;
    }
    return `${reference}${symbols.qualified(body)}${symbols.arguments(body, applied.owner, applied.own)}(${passed})`;
}

// The statements of a member that ends a result nobody uses.
function disposalLines(symbols: Symbols, answer: DisposalAnswer): string[] {
    const report = answer.report;
    if (report === null) {
        const end = answer.type.storage() ? answer.type.endOf("value", "caller") + ";" : "";
        return end.isEmpty() ? [] : ["            " + symbols.spelling(end)];
    }
    const inputs = answer.called ? symbols.executor.given(report, "caller", "error, true") : "error, true";
    return [
        `            try { value.Background(${symbols.admission()}); }`,
        `            catch (${symbols.support("Fault")} error) { ${symbols.qualified(report)}(${inputs}); }`,
    ];
}

function answerText(symbols: Symbols, row: PolicyRow): string {
    const answer: borrow<PolicyAnswer> = row.answer;
    if (is<DisposalAnswer>(answer)) {
        throw new Error("The end of a result has statements");
    }
    if (is<TextAnswer>(answer)) {
        return answer.text;
    }
    if (is<CallAnswer>(answer)) {
        const head: borrow<PolicyHead | null> = row.head;
        if (head === null) {
            throw new Error("A number that calls a function");
        }
        return callText(symbols, head, answer);
    }
    return directCode(symbols, answer.routine, answer.value);
}

export function memberAnswer(symbols: Symbols, row: PolicyRow): string[] {
    const own = row.parameters.len() === 0 ? "" : `<${row.parameters.join(", ")}>`;
    const head: borrow<PolicyHead | null> = row.head;
    const answer: borrow<PolicyAnswer> = row.answer;
    const disposal = is<DisposalAnswer>(answer);
    const text = disposal ? "" : answerText(symbols, row);
    let lines: string[] = [
        `    internal readonly struct ${row.name}${own} : ${symbols.spelling(row.contract)}${symbols.spelling(row.constraints)}`,
        "    {",
    ];
    if (is<DisposalAnswer>(answer) && head !== null) {
        lines.push(`        public ${headText(symbols, head)}`);
        lines.push("        {");
        for (const line of disposalLines(symbols, answer)) {
            lines.push(line);
        }
        lines.push("        }");
    } else if (head === null) {
        const type = is<OperationAnswer>(answer) ? answer.number : "";
        lines.push(`        public ${type} Value => ${text};`);
    } else {
        lines.push(`        public ${headText(symbols, head)} => ${text};`);
    }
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
