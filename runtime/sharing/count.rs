#![forbid(unsafe_code)]

use std::cell::Cell;
use std::sync::atomic::{AtomicUsize, Ordering::{Acquire, Relaxed, Release}, fence};

mod private {
    pub trait Sealed {}
}

// Only these two representations may decide when a shared allocation dies.
pub trait Count: private::Sealed {
    fn one() -> Self;
    fn retain(&self) -> bool;
    fn last(&self) -> bool;
}

pub struct Plain(Cell<usize>);
pub struct Atomic(AtomicUsize);

impl private::Sealed for Plain {}
impl private::Sealed for Atomic {}

fn increment(value: usize) -> usize {
    value.checked_add(1).unwrap_or_else(|| std::process::abort())
}

impl Count for Plain {
    fn one() -> Self { Self(Cell::new(1)) }

    fn retain(&self) -> bool {
        let value = self.0.get();
        if value == 0 { return false; }
        self.0.set(increment(value));
        true
    }

    fn last(&self) -> bool {
        let before = self.0.get();
        self.0.set(before - 1);
        before == 1
    }
}

impl Count for Atomic {
    fn one() -> Self { Self(AtomicUsize::new(1)) }

    fn retain(&self) -> bool {
        let mut current = self.0.load(Relaxed);
        loop {
            if current == 0 { return false; }
            match self.0.compare_exchange_weak(current, increment(current), Acquire, Relaxed) {
                Ok(_) => return true,
                Err(value) => current = value,
            }
        }
    }

    fn last(&self) -> bool {
        if self.0.fetch_sub(1, Release) != 1 { return false; }
        fence(Acquire);
        true
    }
}
