class Cell {
    value:int32|null;
    constructor(value:int32|null){this.value=value;}
    reset(this:mut<Cell>):void{this.value=null;}
}function run(a:Cell,b:Cell):int32{if(a.value===null)return 1;return b.value;}export function main(): void {}