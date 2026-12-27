interface Drawable {draw():int32;}
interface Resizable {resize(this:mut<this>,size:uint32):void;}
function resizeAndDraw<T extends Drawable & Resizable>(item:mut<T>):int32 {
    item.resize(true);
    return item.draw();
}export function main(): void {}