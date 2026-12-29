class Item{left:int32;right:int32;readonly fixed:int32;constructor(left:int32,right:int32,fixed:int32){this.left=left;this.right=right;this.fixed=fixed;}}
function pair(left:int32,right:int32):int32{return left*10+right;}
export function run(a:int32,b:int32):int32{
  let value=new Item(a,b,a+b);
  const merged:int32=pair(value.left,move(value.right));
  value.right=b+5;
  return merged*100 + value.left*10 + value.right + value.fixed;
}