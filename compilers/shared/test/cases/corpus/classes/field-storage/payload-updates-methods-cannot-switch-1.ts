class Cell {
    value:int32|null;
    constructor(value:int32|null){this.value=value;}
    reset(this:mut<Cell>):void{this.value=null;}
}function run(c:mut<Cell|null>):int32{
        if(c===null || c.value===null)return 0;
        (c.value)+=1;
        (c).reset();
        return c.value??0;
    }export function main(): void {}