class Empty<U> {}
function choose<T extends Add<T, Empty<U>>, U>(x: U, y: U): U { while (true) {} }
