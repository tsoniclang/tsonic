class Box{value:int32;constructor(value:int32){this.value=value;}}
function mayFail(n:int32):void{const next:int32=n/n;}
export function run(limit:int32,other:boolean,n:int32):int32{
  let cell=new Box(5);
  let rounds:int32=limit;
  while(rounds>0){
    if(other){
      move(cell.value);
      cell.value=3;
    }
    mayFail(n);
    rounds-=1;
  }
  return cell.value;
}