class Item{left:int32;right:int32;readonly fixed:int32;constructor(left:int32,right:int32,fixed:int32){this.left=left;this.right=right;this.fixed=fixed;}}
export function run(a:int32,b:int32):int32{
  let value=new Item(a,b,a+b);
  const prior = move(value.left);
  value.right=b+10;
  value.left=prior+20;
  return value.left*100 + value.right*10 + value.fixed;
}