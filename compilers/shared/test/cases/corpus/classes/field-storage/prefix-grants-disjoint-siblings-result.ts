class Cell {
    value:int32|null;
    constructor(value:int32|null){this.value=value;}
    
}
class Pair {
    left:Cell;
    right:Cell;
    constructor(){this.left=new Cell(1);this.right=new Cell(2);}
}
function take(first:mut<int32>,second:mut<int32>):int32{first+=1;second+=3;return 10*first+second;}
function read(p:mut<Pair>):int32{
    if(p.left.value===null||p.right.value===null)return 0;
    return take(p.left.value,p.right.value);
}
export function run():int32{
    let p=new Pair();
    return read(p);
}