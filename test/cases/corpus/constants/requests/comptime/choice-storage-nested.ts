function f(a:boolean,b:boolean):int32|null{return (a?(b?1:2):null).clone();}
export function run():int32{return (comptime(f(true,false))??3)*10+(f(false,true)??3);}