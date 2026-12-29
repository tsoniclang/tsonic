class Pixel { red:uint8; constructor(red:uint8){this.red=red;} }
class Image { pixel:Pixel; constructor(){this.pixel=new Pixel(0);} }function f(p:Pixel):void{p.red+=1;}export function main(): void {}