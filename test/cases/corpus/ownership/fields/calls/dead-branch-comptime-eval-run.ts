class Packet { value:int32; constructor(){this.value=1;} }
function hidden(value:int32):int32{return 10/value;}
function quiet():int32{if(false){return hidden(0);}const known=comptime(hidden(1));return known-6;}
export function run(n:int32):int32{
  let item=new Packet();
  const before=move(item.value);
  const q=quiet();
  item.value=before;
  return q*10+n+item.value;
}