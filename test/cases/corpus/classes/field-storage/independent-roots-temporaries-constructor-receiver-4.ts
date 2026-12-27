class Cell {
    value:int32|null;
    constructor(value:int32|null){this.value;this.value=value;if(this.value!==null)this.value+=1;}
    read():int32{if(this.value===null)return 1;return this.value;}reset(this:mut<Cell>):void{this.value=null;}
}export function main(): void {}