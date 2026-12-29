function pick(flag:boolean):int32|null{return (flag?1:null).clone();}
function pair():int32{return (pick(true)??2)*10+(pick(false)??2);}
export function run():int32{return comptime(pair())*100+pair();}