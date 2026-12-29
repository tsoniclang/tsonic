class Packet { value:int32; constructor(){this.value=1;} }
class Source{get(value:int32):int32{return 1+value;}static [operators.add](left:Source,right:int32):int32{return 2+right;}}
export function run(input:int32):int32{
  let item=new Packet();
  const before=move(item.value);
  const m=new Source().get(input);
  const o=new Source()+input;
  item.value=before;
  return m*10+o+item.value;
}