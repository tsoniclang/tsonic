class Pair{left:int32;right:int32;constructor(){this.left=1;this.right=2;}}
function build():Pair{let local=new Pair();const old=move(local.left);const other=local.right+old;local.left=other;return move(local);}
export function run():int32{const pair=build();return pair.left*10+pair.right;}