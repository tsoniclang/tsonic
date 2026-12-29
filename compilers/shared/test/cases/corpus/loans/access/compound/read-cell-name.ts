class Cell{n:int32;constructor(n:int32){this.n=n;}static [operators.add](a:Cell,b:Cell):Cell{return new Cell(a.n+b.n);}}
export function run():int32{let x:Cell=new Cell(3);x+=x;return x.n;}