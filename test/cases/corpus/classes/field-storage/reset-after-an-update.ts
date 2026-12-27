class Cell{value:int32|null;constructor(value:int32|null){this.value=value;}reset(this:mut<Cell>):void{this.value=null;}}
function change(c:mut<Cell>,clear:boolean):int32{if(c.value===null)return -1;(c.value)+=1;if(clear)(c).reset();return c.value??0;}
export function run(start:int32|null,clear:boolean):int32{let c=new Cell(start);return change(c,clear);}