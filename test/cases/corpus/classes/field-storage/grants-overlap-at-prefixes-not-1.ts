class Cell {
    value:int32|null;
    constructor(value:int32|null){this.value=value;}
    reset(this:mut<Cell>):void{this.value=null;}
}class Pair {
    left:Cell;
    right:Cell;
    constructor(){this.left=new Cell(1);this.right=new Cell(2);}
}function take(first:mut<int32>,second:mut<int32>):void{}function run(p:mut<Pair>):void{if(p.left.value===null||p.right.value===null)return;take(p.left.value,p.right.value);}export function main(): void {}