

class Cell {
    value: int32;
    constructor() { this.value=1; }
    choose(this:mut<Cell>, other:mut<int32>, flag:boolean):mut<int32,this|other> {
        if (flag) return this.value;
        return other;
    }
}
function use(a:mut<Cell>):void { a.choose(a.value,true); }export function main(): void {}