class Cell {
    value:int32|null;
    constructor(value:int32|null){this.value=value;}
    reset(this:mut<Cell>):void{this.value=null;}
}
class Pair {
    left:Cell;
    right:Cell;
    constructor(){this.left=new Cell(5);this.right=new Cell(2);}
}
function read(pair:mut<Pair>, flag:boolean):int32{
    if(pair.left.value===null)return 0;
    pair.right.reset();
    if(flag){pair.left.reset();return 1;}
    return pair.left.value;
}
export function run(flag:boolean):int32{
    let pair=new Pair();
    return read(pair,flag);
}