class Cell {
    value:int32|null;
    constructor(value:int32|null){this.value=value;}
    static [operators.add](a:Cell,b:int32):Cell{return new Cell(null);}reset(this:mut<Cell>):void{this.value=null;}
}function run(c:mut<Cell|null>):int32{
        if(c===null || c.value===null)return 0;
        (c.value)+=1;
        c+=1;
        return c.value??0;
    }export function main(): void {}