class Pixel{red:uint8;constructor(red:uint8){this.red=red;}}
class Image{pixel:Pixel;constructor(){this.pixel=new Pixel(0);}}
export function run():uint8{let view=new Image();view.pixel.red=41;(view.pixel).red+=1;return view.pixel.red;}