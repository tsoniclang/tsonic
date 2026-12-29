class Leaf{value:int32;other:int32;readonly fixed:int32;constructor(value:int32,other:int32,fixed:int32){this.value=value;this.other=other;this.fixed=fixed;}}
class Root{left:Leaf;right:Leaf;readonly frozen:Leaf;constructor(){this.left=new Leaf(1,2,3);this.right=new Leaf(4,5,6);this.frozen=new Leaf(7,8,9);}}
function readRoot(value:Root):int32{return value.left.value*1000+value.left.other*100+value.right.value*10+value.right.other;}
export function run(x:int32):int32{
 let value:Root=new Root();
 move(value.left.value);
 move(value.right.value);
 value.left.other=7+x;
 value.right.other=8+x;
 const leftOther:int32=value.left.other;
 const rightOther:int32=value.right.other;
 value.left.value=9+x;
 value.right.value=10+x;
 return readRoot(value)+leftOther+rightOther;
}