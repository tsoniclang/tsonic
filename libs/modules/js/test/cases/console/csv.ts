import { Map } from "common:collections";
import { after, code as textCode, next, end, fromCode, isEmpty, join, parseFloat64, start } from "common:text";
import { Copy, NonNull } from "lang:capabilities";

// A table from a text: lists of lists that are filled step by step, and groups in a map with a function that joins.
import { console } from "js:console";

class Table {
    readonly head: string[];
    readonly rows: string[][];
    constructor(head: owned<string[]>, rows: owned<string[][]>) {
        this.head = move(head);
        this.rows = move(rows);
    }

    column(name: string): uint32 {
        for (let i: uint32 = 0; i < this.head.len(); i += 1) if (this.head[i] === name) return i;
        throw new Error(`There is no column ${name}`);
    }

    sum(name: string): float64 {
        const at = this.column(name);
        let total = 0.0;
        for (const row of this.rows) total += parseFloat64(row[at]) ?? 0.0;
        return total;
    }

    // One value for each value of a column.
    group<R extends Copy & NonNull>(
        name: string,
        start: R,
        join: (sum: R, row: string[]) => origins<R, sum>,
    ): origins<Map<string, R>, start> {
        const at = this.column(name);
        let groups = new Map<string, R>();
        for (const row of this.rows) {
            const old = groups.get(row[at]) ?? start;
            groups.set(row[at], join(old, row));
        }
        return move(groups);
    }
}

function parse(text: string): Table {
    let rows: string[][] = [];
    let row: string[] = [];
    let cell = "";
    let quoted = false;
    let at = text.start();
    while (true) {
        const code = text.textCode(at);
        if (code === null) break;
        at = text.next(at) ?? text.end();
        if (quoted) {
            if (code !== char('"').code) cell += fromCode(code) ?? "";
            else if (text.after(at, '"') !== null) {
                cell += '"';
                at = text.next(at) ?? text.end();
            } else quoted = false;
        } else if (code === char('"').code) quoted = true;
        else if (code === char(",").code) {
            row.push(cell);
            cell = "";
        } else if (code === char("\n").code) {
            row.push(cell);
            cell = "";
            rows.push(move(row));
            row = [];
        } else cell += fromCode(code) ?? "";
    }
    if (!cell.isEmpty() || row.len() > 0) {
        row.push(cell);
        rows.push(move(row));
    }
    if (rows.len() === 0) throw new Error("The table is empty");
    const head = rows.remove(0);
    return new Table(move(head), move(rows));
}

export function main(): void {
    const table = parse('city,item,price\nParis,"tea, green",3.5\nRome,"the ""best"" ice",2\nParis,bread,1.25\n');
    console.log(`${table.head.join(";")} ${table.rows.len()}`);
    for (const row of table.rows) console.log(row.join(";"));
    console.log(`${table.sum("price")}`);
    const price = table.column("price");
    for (const { key, value } of table.group("city", 0.0, (sum, row) => sum + (parseFloat64(row[price]) ?? 0.0))) {
        console.log(`${key} ${value}`);
    }
    try {
        table.sum("weight");
    } catch (error) {
        console.log(error.message);
    }
}
