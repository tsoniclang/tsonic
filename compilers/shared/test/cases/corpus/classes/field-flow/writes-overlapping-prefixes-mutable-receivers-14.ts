class Cell {
    value:int32|null;
    constructor(value:int32|null){this.value=value;}
    reset(this:mut<Cell>):void{this.value=null;}
}class Pair {
    left:Cell;
    right:Cell;
    constructor(){this.left=new Cell(1);this.right=new Cell(2);}
}function replace(item:mut<Pair>):boolean{item=new Pair();return true;}function read(p:mut<Pair>):int32{if(p.left.value!==null&&replace(p))return p.left.value;return 0;}export function main(): void {}