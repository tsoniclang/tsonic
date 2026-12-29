#![forbid(unsafe_code)]

pub use crate::releases::Held;

#[cfg(test)]
mod tests {
    use super::Held;
    use crate::{Failure, Step, Steps, TryRelease, Work};
    use std::cell::Cell;

    enum Unary<'a> {
        Plain(fn(i32) -> Result<i32, Failure>),
        Frame(&'a Cell<i32>),
        Stored(Box<&'a Cell<i32>>),
    }

    impl Unary<'_> {
        fn call(&self, n: i32) -> Result<i32, Failure> {
            let sum = match self {
                Self::Plain(f) => return f(n),
                Self::Frame(slot) => *slot,
                Self::Stored(slot) => **slot,
            };
            sum.set(sum.get() + n);
            Ok(sum.get())
        }
    }

    impl TryRelease for Unary<'_> {
        fn try_release(self) -> Result<(), Failure> {
            let sum = match self {
                Self::Plain(_) => return Ok(()),
                Self::Frame(slot) => slot,
                Self::Stored(slot) => *slot,
            };
            sum.set(sum.get() + 1);
            Ok(())
        }
    }

    fn next(value: i32) -> Result<i32, Failure> { Ok(value.wrapping_add(1)) }

    #[test]
    fn declared_entry_and_arrow_share_one_signature() {
        for (function, expected) in [(Unary::Plain(next), 4), (Unary::Plain(|n| Ok(-n)), -3)] {
            assert_eq!(function.call(3).unwrap(), expected);
            function.try_release().unwrap();
        }
        type Plain = fn(i32) -> Result<i32, Failure>;
        assert_eq!(size_of::<Option<Plain>>(), size_of::<usize>());
    }

    #[test]
    fn native_callback_releases_once_on_drop_or_transfer() {
        let sum = Cell::new(0);
        let held = Held::new(Unary::Stored(Box::new(&sum)));
        let callback = move |n| held.function().call(n);
        assert_eq!(callback(3).unwrap(), 3);
        assert_eq!(callback(2).unwrap(), 5);
        drop(callback);
        assert_eq!(sum.get(), 6);
        drop(Held::new(Unary::Stored(Box::new(&sum))));
        assert_eq!(sum.get(), 7);
        let once = Held::new(Unary::Frame(&sum)).take();
        assert_eq!(once.call(2).unwrap(), 9);
        once.try_release().unwrap();
        assert_eq!(sum.get(), 10);
    }

    #[test]
    fn release_a_borrowed_capture_in_either_storage() {
        let sum = Cell::new(0);
        let frame = Unary::Frame(&sum);
        assert_eq!(frame.call(3).unwrap(), 3);
        frame.try_release().unwrap();
        let stored = Unary::Stored(Box::new(&sum));
        assert_eq!(stored.call(2).unwrap(), 6);
        stored.try_release().unwrap();
        assert_eq!(sum.get(), 7);
    }

    struct Chain<'a> {
        next: Option<Box<Chain<'a>>>,
        visited: &'a Cell<usize>,
    }

    impl Work for Chain<'_> {
        fn resume(self, steps: &mut Steps<Self>) -> Result<(), Failure> { self.step(steps) }
    }

    impl Step<Self> for Chain<'_> {
        fn step(self, steps: &mut Steps<Self>) -> Result<(), Failure> {
            self.visited.set(self.visited.get() + 1);
            if let Some(child) = self.next {
                steps.push(*child);
            }
            Ok(())
        }
    }

    #[test]
    fn frame_and_box_share_one_walk() {
        let visited = &Cell::new(0);
        let mut next = None;
        let depth = if cfg!(miri) { 1024 } else { 300_000 };
        for _ in 0..depth {
            next = Some(Box::new(Chain { next, visited }));
        }
        crate::release_steps(Chain { next, visited }).unwrap();
        assert_eq!(visited.get(), depth + 1);
    }
}
