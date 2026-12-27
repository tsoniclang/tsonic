class Unit { list: int32[]; suffix: string; constructor() { this.list = [2]; this.suffix = "!"; } }
class Row {
    text: string; nest: Unit; list: int32[]; endings: string[];
    constructor() { this.text = ""; this.nest = new Unit(); this.list = [1]; this.endings = ["?"]; }
    grow(this: mut<Row>): void {
        this.text += this.nest.suffix;
        this.list = [...this.list, ...this.nest.list];
        this.text += this.endings[0];
    }
}
function read(f: () => string): string { return f(); }
function add(text: mut<string>, f: () => string): void { text = text + read(f); }
export function run(): string {
    let row = new Row(); row.grow(); row.nest.list[0] = 4; row.grow();
    add(row.text, () => ".");
    return `${row.text}/${row.list[1]}/${row.list[2]}`;
}