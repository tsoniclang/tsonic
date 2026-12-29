import { Map } from "common:collections";
function change(q:mut<Cell>):Cell{q=new Cell(3);return new Cell(3);}
class Cell{n:int32;constructor(n:int32){this.n=n;}static [operators.add](a:Cell,b:Cell):Cell{return new Cell(a.n+b.n);}}
export function run():int32{let m=new Map<int32,Cell>();m.set(2,new Cell(3));m[2]+=change(m[2]);return m[2].n;}