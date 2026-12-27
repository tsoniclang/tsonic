function change(q:mut<Cell>):Cell{q=new Cell(3);return new Cell(3);}
class Cell{n:int32;constructor(n:int32){this.n=n;}static [operators.add](a:Cell,b:Cell):Cell{return new Cell(a.n+b.n);}}
export function run():int32{let a:Cell[]=[new Cell(3)];a[0]+=change(a[0]);return a[0].n;}