// The interfaces of the chosen functions and the policies that implement them.
import { type Choice, type ItemPolicy, type HookPolicy } from "../../tree/choice.js";
import { typeName, type Symbols } from "../types.js";

export function choiceInterface(symbols: Symbols, row: Choice): string[] {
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

export function itemPolicy(symbols: Symbols, row: ItemPolicy, choices: Choice[]): string[] {
    const type = symbols.spelling(typeName(row.type));
    const storage = symbols.spelling(row.storage);
    let contracts = `Items<${type}>`;
    if (row.equal) {
        contracts += `, EqualItems<${type}>`;
    }
    for (const target of row.targets) {
        contracts += `, ${choices[target.choice].name}Items<${type}>`;
    }
    let lines: string[] = [
        `    internal readonly struct Items${row.name} : ${contracts}`,
        "    {",
        `        public static bool Releases => ${storage}.Releases;`,
        `        public static ${type} Copy(${type} value) => ${storage}.Copy(value);`,
        `        public void Release(ref ${type} value) => default(${storage}).Release(ref value);`,
    ];
    if (row.equal) {
        lines.push(`        public static bool Same(${type} left, ${type} right) => left == right;`);
    }
    for (const target of row.targets) {
        const choice: borrow<Choice> = choices[target.choice];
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

export function hookPolicy(symbols: Symbols, row: HookPolicy): string[] {
    const type = symbols.spelling(typeName(row.type));
    const method = row.method;
    const call =
        method === null
            ? 'throw new global::System.InvalidOperationException("The end of a value that the program never ends")'
            : symbols.applied(method) + "(ref value)";
    return [
        `    internal readonly struct ${row.name} : EndHook<${type}>`,
        "    {",
        `        public static void End(ref ${type} value) => ${call};`,
        "    }",
    ];
}
