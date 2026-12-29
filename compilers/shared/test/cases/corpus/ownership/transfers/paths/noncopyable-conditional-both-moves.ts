class Packet{value:int32;constructor(value:int32){this.value=value;}}
function accept(value:owned<Packet>):int32{return value.value;}
function choose(flag:boolean):int32{let left:Packet=new Packet(10);let right:Packet=new Packet(20);return accept(flag?move(left):move(right));}
export function run(flag:boolean):int32{return choose(flag);}