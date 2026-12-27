class Cell {
    value:int32|null;
    constructor(value:int32|null){this.value=value;}
    reset(this:mut<Cell>):void{this.value=null;}
}class Pair {
    left:Cell;
    right:Cell;
    constructor(){this.left=new Cell(1);this.right=new Cell(2);}
}function reset(item:mut<int32|null>):void{item=null;}
function increment(item:mut<int32>):void{item+=1;}function read(pair:mut<Pair>,flag:boolean):int32{
        if(pair.left.value===null)return 0;
        reset(pair.left.value);increment(pair.left.value);
        return pair.left.value;
    }export function main(): void {}