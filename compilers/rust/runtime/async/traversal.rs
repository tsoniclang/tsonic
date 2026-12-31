#![forbid(unsafe_code)]

use super::{Advance, Owner, Producer};
use crate::{Failure, start::unhandled};
use std::task::{Context, Poll, Waker};

// A synchronous handle owns the only continuation of its producer or one
// native iterator. No earlier item is available.
pub struct Sequence<T>(State<T>);

enum State<T> {
    Produced(Owner<T>),
    Cursor(Stored<T>),
}

pub trait Cursor<T> {
    fn step(&mut self) -> Result<Option<T>, Failure>;
    fn close(self: Box<Self>) -> Result<(), Failure>;
}

pub fn cursor<T>(input: impl Cursor<T> + 'static) -> Sequence<T> {
    Sequence(State::Cursor(Stored(Some(Box::new(input)))))
}

struct Stored<T>(Option<Box<dyn Cursor<T>>>);

impl<T> Stored<T> {
    fn close(mut self) -> Result<(), Failure> {
        self.0.take().unwrap().close()
    }

    fn next(mut self) -> Advance<Sequence<T>, T> {
        let mut state = self.0.take().unwrap();
        match state.step() {
            Ok(Some(value)) => {
                self.0 = Some(state);
                Advance::Item(Sequence(State::Cursor(self)), value)
            }
            Ok(None) => Advance::Exhausted,
            Err(error) => Advance::Failed(error),
        }
    }
}

impl<T> Drop for Stored<T> {
    fn drop(&mut self) {
        let Some(state) = self.0.take() else { return };
        if std::thread::panicking() { return; }
        if let Err(error) = state.close() { unhandled(error); }
    }
}

pub(super) fn started<T>(owner: Owner<T>) -> Sequence<T> { Sequence(State::Produced(owner)) }

impl<T> Sequence<T> {
    #[inline(always)]
    pub fn next(self) -> Advance<Self, T> {
        let mut owner = match self.0 {
            State::Cursor(state) => return state.next(),
            State::Produced(owner) => owner,
        };
        let Poll::Ready(result) = owner.request(&mut Context::from_waker(Waker::noop()), started) else {
            panic!("synchronous producer waited without yielding");
        };
        result
    }

    pub fn close(self) -> Result<(), Failure> {
        match self.0 {
            State::Produced(mut owner) => owner.end(),
            State::Cursor(state) => state.close(),
        }
    }
}

impl<T> crate::TryRelease for Sequence<T> {
    #[inline]
    fn try_release(self) -> Result<(), Failure> { self.close() }
}

impl<T> crate::Release for Sequence<T> {
    #[inline]
    fn release(self) { self.close().expect("infallible producer close"); }
}

#[test]
fn a_started_sequence_keeps_its_position_until_its_close() {
    use crate::task::Delivery::{Closed, Delivered};
    let make = || super::sequence(|items| async move {
        if let Closed(end) = items.start().await { return Closed(end); }
        for n in [1, 2] {
            if let Closed(_) = items.give(n, |_| panic!("claimed")).await {
                return Closed(Err(crate::fault::Failure::new(crate::Text::literal("The index is out of range"), "frame")));
            }
        }
        Delivered(())
    });
    make().close().unwrap();
    let Advance::Item(rest, 1) = make().next() else { panic!() };
    assert_eq!(rest.close().unwrap_err().place(), "frame");
    let Advance::Item(rest, 1) = make().next() else { panic!() };
    let Advance::Item(rest, 2) = rest.next() else { panic!() };
    assert!(matches!(rest.next(), Advance::Exhausted));
}
