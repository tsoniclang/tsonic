function change(q:mut<Cell>):Cell{q=new Cell(3);return new Cell(3);}
class Cell{n:int32;constructor(n:int32){this.n=n;}static [operators.add](a:Cell,b:Cell):Cell{return new Cell(a.n+b.n);}}
class Box{x:Cell;constructor(){this.x=new Cell(3);}}
export function run():int32{let box=new Box();box.x+=change(box.x);return box.x.n;}