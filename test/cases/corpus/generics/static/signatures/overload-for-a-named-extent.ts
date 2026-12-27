class Dim<N extends comptime<uint32>>implements ImplicitlyCopyable{}
const four:uint32=4;
function pick(value:Dim<four>):int32{return 4;}
function pick(value:Dim<5>):int32{return 5;}
export function run():int32{return pick(new Dim<4>())*100+pick(new Dim<four>())*10+pick(new Dim<5>());}