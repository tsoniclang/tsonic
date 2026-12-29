class Box{x:string;constructor(){this.x="ab";}}
export function run():string{let box=new Box();box.x+=box.x;return box.x;}