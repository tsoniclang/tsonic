function change(q:mut<int32>):int32{q=5;return 3;}
export function run():int32{let p={x:1,y:2};p.x+=change(p.y);return p.x*10+p.y;}