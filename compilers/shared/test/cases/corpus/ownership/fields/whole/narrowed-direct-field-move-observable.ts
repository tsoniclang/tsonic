class Cell{field:int32|null;constructor(value:int32){this.field=value;}}
export function run(seed:int32):int32{
  let cell=new Cell(seed);
  if(cell.field!==null){
    const n:int32=move(cell.field);
    cell.field=n+10;
  }
  if(cell.field!==null){
    return cell.field+seed*100;
  }
  return 0;
}