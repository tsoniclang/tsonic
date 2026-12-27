class Packet { value:int32; constructor(){this.value=1;} }
class Safe{sum:int32;constructor(value:int32){this.sum=value+1;} constructor(bad:boolean){throw new Error("wrong constructor");}}
export function run(input:int32):int32{
  let item=new Packet();
  const before=move(item.value);
  const made=new Safe(input);
  item.value=before;
  return made.sum*10+item.value;
}