class Pixel { red:uint8; constructor(red:uint8){this.red=red;} }
class Image { pixel:Pixel; constructor(){this.pixel=new Pixel(0);} }export function main():void{const p=new Pixel(1); p.red+=1;}