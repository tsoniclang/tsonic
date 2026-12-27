class Pixel { red:uint8; constructor(red:uint8){this.red=red;} }
class Image { pixel:Pixel; constructor(){this.pixel=new Pixel(0);} }export function main():void {
        let view = new Image();
        view.pixel.red = 41;
        (view.pixel).red += 1;
        let ratio:float32 = 1;
        ratio *= 0.5;
    }