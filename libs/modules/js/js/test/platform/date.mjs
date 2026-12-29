// Run the same client under the requested TZ. Node supplies each expected local result.
export function dateCase(hostLimits = false) {
    const instants = hostLimits ? [-8640000000000000, 8640000000000000] : [-3000000000000, -1, 0];
    const fields = hostLimits
        ? [
              [275760, 11, 1],
              [275760, 8, 13],
              [275760, 8, 13, 1],
              [275760, 8, 14, 1],
              [-271821, 3, 20],
              [-271821, 3, 19, 23],
          ]
        : [
              [2024, 0, 1],
              [2024, 12, 1],
              [2024, 0, 0, 0, 0, 0, -1],
              [1969, 11, 31, 23, 59, 59, 999],
              [99, 0, 1, 12],
              [2147483647, 0, 1],
              [2024, 2, 10, 2, 30],
              [2024, 10, 3, 1, 30],
              [2026, 2, 29, 2, 30],
              [2026, 9, 25, 2, 30],
              [2026, 2, 29, 1, 30],
              [2026, 9, 25, 1, 30],
              [2011, 11, 30, 12],
              [2000, -13, -2, -25, -61, -61, -1],
              [2024, 0, 1, 0, 0, 2147483647, 2147483647],
              [2024, 0, 1, 0, 0, -2147483648, -2147483648],
              [2147483647, 2147483647],
              [-2147483648, -2147483648],
              [200001, -2400000, 1],
          ];
    const output = [];
    const source = [
        'import { end, find, slice, start, startsWith } from "common:text"; import { Date } from "js:date"; import { console } from "js:console";',
        'function beforeLabel(text: string): string { return text.slice(text.start(), text.find(" (") ?? text.end()); }',
        "function show(d: Date): void {",
        "    console.log(`${d.getTime()} ${d.getFullYear()} ${d.getMonth()} ${d.getDate()} ${d.getHours()} ${d.getMinutes()} ${d.getSeconds()} ${d.getMilliseconds()} ${d.getTimezoneOffset()}`);",
        '    console.log(d.toUTCString() + " | " + d.toDateString() + " | " + beforeLabel(d.toString()) + " | " + beforeLabel(d.toTimeString()));',
        "}",
        "export function main(): void {",
    ];
    for (const input of [...instants.map(value => [value]), ...fields]) {
        const d = new Date(...input);
        // Local Tsonic constructors take literal years, including years below 100.
        if (input.length > 1 && input[0] >= 0 && input[0] < 100) {
            d.setFullYear(input[0]);
        }
        if (Number.isNaN(d.getTime())) {
            output.push("range");
        } else {
            output.push(
                [
                    d.getTime(),
                    d.getFullYear(),
                    d.getMonth(),
                    d.getDate(),
                    d.getHours(),
                    d.getMinutes(),
                    d.getSeconds(),
                    d.getMilliseconds(),
                    d.getTimezoneOffset(),
                ].join(" "),
            );
        }
        if (!Number.isNaN(d.getTime())) {
            output.push(
                [d.toUTCString(), d.toDateString(), d.toString().split(" (")[0], d.toTimeString().split(" (")[0]].join(
                    " | ",
                ),
            );
        }
        source.push(
            "    try { show(new Date(" + input.join(", ") + ")); }",
            '    catch (error) { if (!error.message.startsWith("ERR_OUT_OF_RANGE:")) throw move(error); console.log("range"); }',
        );
    }
    return { source: source.join("\n") + "\n}\n", expected: output.join("\n") + "\n" };
}
