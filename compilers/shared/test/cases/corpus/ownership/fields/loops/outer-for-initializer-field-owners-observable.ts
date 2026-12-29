class Box{value:int32;constructor(value:int32){this.value=value;}}
export function run(flag:boolean,limit:int32):int32{
  let cell=new Box(1);
  while(flag){move(cell.value);break;}
  if(flag){cell.value=4;}else{cell.value=2;}
  let rounds:int32=limit;
  let last:int32=0;
  for(let box=new Box(5);rounds>0;box.value=9){
    last=move(box.value);
    rounds-=1;
  }
  return cell.value*100 + last*10 + rounds;
}