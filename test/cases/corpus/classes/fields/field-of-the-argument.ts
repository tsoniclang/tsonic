class Pixel{red:int32;constructor(red:int32){this.red=red;}}
function channel(p:Pixel):int32{return p.red;}
export function run(red:int32):int32{return channel(new Pixel(red));}