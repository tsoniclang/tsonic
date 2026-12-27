class Packet { value:int32; constructor(){this.value=1;} }
function keep(value:int32):int32{return 10/value;}
function keep(value:boolean):int32{return 7;}
function left(value:int32):int32{return right(value);}
function right(value:int32):int32{return value>0?value+1:left(1);}
export function run(input:int32):int32{
  let item=new Packet();
  const before=move(item.value);
  const computed=left(input)*10+keep(false);
  item.value=before;
  return computed+item.value;
}