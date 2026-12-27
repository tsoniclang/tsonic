class Pixel { red: int32; green: int32; constructor() { this.red = 1; this.green = 2; } }
class Screen{p:Pixel;constructor(){this.p=new Pixel();}}
function advance(value:mut<int32>):void{value+=1;}
function modify(value:mut<int32>):int32{advance(value);return value;}
function observeWhole(value:Pixel):int32{return value.red;}
function edit(left:mut<int32>,right:mut<int32>):void{left=right;}
export function run(flag:boolean):int32{
    let sample=new Pixel();
    sample.red=observeWhole(sample);
    sample.red=modify(sample.green);
    let screen=new Screen();
    edit(screen.p.red,screen.p.green);
    if(flag){return sample.red*10+screen.p.red;}
    return sample.green+screen.p.green;
}