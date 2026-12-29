class Cell {
    value:int32|null;
    constructor(value:int32|null){this.value=value;if(this.value!==null)this.value+=1;}
    read():int32{if(this.value===null)return 1;return this.value;}
    
}
export function run(flag:boolean):int32{
    let empty=new Cell(null);
    let filled=new Cell(4);
    if(flag)return empty.read();
    return filled.read();
}