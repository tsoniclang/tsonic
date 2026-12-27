class Cell{n:int32;constructor(n:int32){this.n=n;}static [operators.add](a:Cell,b:Cell):Cell{return new Cell(a.n+b.n);}}
function change(q:mut<int32>):int32{q=5;return 3;}
function other(n:mut<int32>):Cell{return new Cell(change(n));}
export function run():int32{let c=new Cell(2);c+=other(c.n);return c.n;}