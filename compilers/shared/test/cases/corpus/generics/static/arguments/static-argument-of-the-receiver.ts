class Cell<N extends comptime<int8>>{width():int8{return N;}}
export function run():int8{return new Cell<-1>().width();}