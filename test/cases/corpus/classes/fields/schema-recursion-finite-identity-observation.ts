class Box<T> {
  item: T;
  constructor(item: owned<T>) { this.item = move(item); }
}
class Point {
  value: int32;
  constructor(value: int32) { this.value = value; }
}
class Finite {
  item: Box<Box<Point>>;
  constructor(item: owned<Box<Box<Point>>>) { this.item = move(item); }
}
class Ignore<T> {
  constructor() {}
}
class Phantom {
  item: Ignore<Phantom>;
  value: int32;
  constructor(value: int32) {
    this.item = new Ignore<Phantom>();
    this.value = value;
  }
}
@reference class Link {
  item: Link | null;
  value: int32;
  constructor(value: int32) {
    this.item = null;
    this.value = value;
  }
}
export function run(x: int32): int32 {
  let finite = new Finite(new Box<Box<Point>>(new Box<Point>(new Point(x))));
  let link = new Link(2);
  let phantom = new Phantom(1);
  return finite.item.item.item.value + link.value + phantom.value;
}