interface Drawable{draw():int32;}
interface Resizable{resize(this:mut<this>,size:uint32):void;}
class Pixel implements Drawable,Resizable{size:uint32;constructor(){this.size=1;}draw():int32{return int32(this.size)*10;}resize(this:mut<Pixel>,size:uint32):void{this.size=size;}}
function resizeAndDraw<T extends Drawable&Resizable>(item:mut<T>):int32{item.resize(4);return item.draw();}
export function run():int32{let pixel=new Pixel();return pixel.draw()*100+resizeAndDraw(pixel);}