class Box{value:int32;constructor(value:int32){this.value=value;}}
class Pure{static keep(n:int32):int32{return n+1;}}
export function run(limit:int32):int32{
  let cell=new Box(4);
  let rounds:int32=limit;
  while(rounds>0){
    const prior=move(cell.value);
    const next=Pure.keep(prior);
    cell.value=next;
    rounds-=1;
  }
  return cell.value;
}