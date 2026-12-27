

class Cell {
    value: int32;
    constructor() { this.value=1; }
    choose(this:mut<Cell>, other:mut<int32>, flag:boolean):mut<int32> {
        if (flag) return this.value;
        return other;
    }
}
export function main(): void {}