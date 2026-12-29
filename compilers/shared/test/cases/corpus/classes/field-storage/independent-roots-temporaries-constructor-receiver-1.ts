class Cell {
    value:int32|null;
    constructor(value:int32|null){this.value=value;}
    reset(this:mut<Cell>):void{this.value=null;}
}function get():Cell{return new Cell(3);}function read():int32{if(get().value===null)return 1;return get().value;}export function main(): void {}