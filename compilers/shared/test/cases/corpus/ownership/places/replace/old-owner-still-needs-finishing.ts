class Tx{n:int32;constructor(n:int32){this.n=n;}@finish close(this:owned<Tx>):void{}}
export function run():int32{let x=new Tx(3);replace(x,new Tx(7));move(x).close();return 0;}