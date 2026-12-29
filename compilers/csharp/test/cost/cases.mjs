// The same literals and operations are used on both sides. Keep arithmetic within range.
const large = JSON.stringify("p".repeat(4096) + "{value}" + "s".repeat(1024));
const count = 100000;
export const groups = {
    basics: {
        chains: "50000",
        calls: "28",
        divisions: "100000, 11",
        series: "1000000",
        texts: '50000, "name"',
    },
    growth: { localText: '50000, "éx"', fieldText: '50000, "éx"' },
    lists: {
        sieve: "200000",
        matrix: "80",
        sorted: "50000",
        points: "50000",
        words: '20000, "name"',
        counted: String(count),
        spread: "source",
        middle: "source, 11, 65000",
        transfer: "source",
        copyWords: "source",
    },
    operations: {
        methods: "500000, 7",
        captures: "500000, 7",
        joined: '20000, "name"',
        cuts: '20000, "name"',
        largeCut: `5000, ${large}`,
        compared: '100000, "another name"',
        spelling: "50000",
        records: String(count),
        countedWords: '50000, "name"',
        removals: "50000",
        choices: "500000",
        optional: "500000",
        caught: "5000",
        owners: "50000, 37",
        labelledBreak: "50000, 37",
        floatText: "1.23456789123456",
    },
    waits: {
        items: "50000",
        nested: "10000",
        asyncReady: "100000",
        asyncWaiting: "100000",
        bodyWaiting: "100000",
        delegated: "100000",
        tree: "100000",
        passed: "100000",
        stored: "100000",
        repeated: "100000",
    },
};

function collection(name, args, hand) {
    const words = name === "copyWords";
    const type = words ? "string" : "uint8";
    const element = words ? '"name"' : "7";
    const source = name === "transfer" ? "move(source)" : args;
    const take = words ? ".byteCount()" : "";
    const length = words ? "16384" : "65536";
    if (hand) {
        const item = words ? "string" : "byte";
        const read = words ? "System.Text.Encoding.UTF8.GetByteCount(value)" : "value";
        return `var source = new System.Collections.Generic.List<${item}>(); for (int i = 0; i < ${length}; ++i) source.Add(${element}); uint sum = 0; foreach (var value in Hand.${hand}(${args})) sum += (uint)${read}; return sum;`;
    }
    return `let source: ${type}[] = []; for (let i: int32 = 0; i < ${length}; i += 1) source.push(${element}); const values = ${name}(${source}); let sum: uint32 = 0; for (const value of values) sum += uint32(value${take}); return sum;`;
}

export function probes(group, source) {
    const exported = [...source.matchAll(/export (async )?function (\w+)\([^\n]*?\): (\w+(?:<\w+>|\[\])?) /g)];
    const rows = [];
    for (const [, waits, name, type] of exported) {
        const args = groups[group][name];
        if (!args) {
            throw new Error("Missing inputs for " + name);
        }
        if (rows.some(row => row.name === name)) {
            throw new Error("Duplicate pair " + name);
        }
        const method = name[0].toUpperCase() + name.slice(1);
        let generated = `return ${waits ? "await " : ""}${name}(${args});`;
        const sequence = group === "waits" && name !== "nested" && name !== "items";
        let hand = `Hand.${method}(${args})`;
        if (waits) {
            hand = sequence ? `Complete(${hand})` : hand + ".GetAwaiter().GetResult()";
        }
        let result = type;
        if (type.endsWith("[]")) {
            result = "uint32";
            generated = collection(name, args, null);
            hand = "{ " + collection(name, args, method) + " }";
        } else if (name === "floatText") {
            result = "boolean";
            generated = `return ${name}(${args}) === "${args}";`;
            hand += ` == "${args}"`;
        }
        const call = "probe" + method + "()";
        const turns = name === "asyncWaiting" ? 98 : name === "bodyWaiting" ? 65 : 0;
        const sum = name === "repeated" ? 4166633334 : 3333266667;
        rows.push({
            name,
            hand,
            sequence,
            turns,
            sum,
            waits: !!waits,
            run: (waits ? "await " : "") + call + ";",
            definition: `${waits ?? ""}function ${call}: ${result} { ${generated} }`,
        });
    }
    if (rows.length !== Object.keys(groups[group]).length) {
        throw new Error("Incomplete cost pairs in " + group);
    }
    return rows;
}
