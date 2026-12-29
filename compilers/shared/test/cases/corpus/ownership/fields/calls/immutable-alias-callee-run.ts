class Packet { value:int32; constructor(){this.value=1;} }
function selected(input:int32):int32{return input*2;}
export function run(input:int32):int32{
  let item=new Packet();
  const before=move(item.value);
  const source=selected;
  const invoke=move(source);
  const result=invoke(input);
  item.value=before;
  return result+item.value;
}