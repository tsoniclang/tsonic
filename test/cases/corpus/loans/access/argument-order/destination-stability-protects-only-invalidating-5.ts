class Screen{p:Pixel;constructor(){this.p=new Pixel();}}function reset(value:mut<Pixel>):int32{value=new Pixel();return 2;}function observeWhole(value:Pixel):int32{return value.red;}class Pixel{
    red:int32;
    green:int32;
    readonly blue:int32;
    constructor(){this.red=1;this.green=2;this.blue=3;}
    change(this:mut<Pixel>,other:int32):void{this.red=other;}
    inspect(other:mut<int32>):void{other=this.green;}
}function advance(value:mut<int32>):void{value+=1;}function edit(left:mut<int32>,right:mut<int32>):void{left=right;}function view(left:int32,right:mut<int32>):void{right=left;}function show(left:mut<int32>,right:int32):void{left=right;}function look(first:int32,second:int32):void{}function read(value:int32):int32{return value;}function modify(value:mut<int32>):int32{advance(value);return value;}export function main():void{let sample=new Pixel();let n:int32=3;let screen = new Screen();screen.p.red=reset(screen.p);}