

class Cell {
    value: int32;
    constructor() { this.value=1; }
    choose(this:mut<Cell>, other:mut<int32>, flag:boolean):mut<int32,this|other> {
        if (flag) return this.value;
        return other;
    }
}

        function use(a:mut<Cell>, b:mut<int32>, flag:boolean):void {
            let selected:mut<int32> = a.choose(b,flag);
            a.value = 9;
            selected += 1;
        }export function main(): void {}