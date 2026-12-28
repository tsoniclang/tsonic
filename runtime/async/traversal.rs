#![forbid(unsafe_code)]

use super::{Advance, Owner, Producer};
use crate::{Failure, task::Delivery::{self, *}};
use std::task::{Context, Poll, Waker};
use std::ops::ControlFlow::{self, Break, Continue};

// Borrow a concrete round until an input record erases its maker. If
// the round is already erased, relay the pointer itself at every depth.
pub trait Round<T>: FnMut(T) -> ControlFlow<()> {
    fn erased(&mut self) -> &mut dyn FnMut(T) -> ControlFlow<()>;
}

impl<T, F: FnMut(T) -> ControlFlow<()>> Round<T> for F {
    fn erased(&mut self) -> &mut dyn FnMut(T) -> ControlFlow<()> { self }
}

impl<T> Round<T> for dyn FnMut(T) -> ControlFlow<()> + '_ {
    fn erased(&mut self) -> &mut dyn FnMut(T) -> ControlFlow<()> { self }
}

// A direct producer owns only its arguments until the first request.
// No user instruction runs when the caller creates the sequence.
pub trait Walk: Sized {
    type Item;
    fn run(self, opened: bool, each: &mut (impl Round<Self::Item> + ?Sized)) -> Delivery<()>;
}

pub enum Direct<P> {
    Live(P),
    Ended(Result<(), Failure>),
}

impl<P: Walk> crate::TryRelease for Direct<P> {
    #[inline]
    fn try_release(self) -> Result<(), Failure> {
        match self {
            Self::Ended(result) => result,
            Self::Live(input) => match input.run(false, &mut |_| unreachable!()) {
                Closed(result) => result,
                _ => unreachable!("unopened sequence did not close at Start"),
            },
        }
    }
}

impl<P: Walk> crate::Release for Direct<P> {
    #[inline]
    fn release(self) { crate::TryRelease::try_release(self).expect("infallible producer close"); }
}

// The producer sees only the decision to close. The consumer keeps any
// payload of its departure. The close result belongs to its checked end.
#[inline]
pub fn walk<P: Walk, B>(slot: &mut Option<Direct<P>>, mut each: impl FnMut(P::Item) -> ControlFlow<B>)
    -> Result<ControlFlow<B>, Failure>
{
    let mut exit = None;
    let result = relay(slot, &mut |item| match each(item) {
        Continue(()) => Continue(()),
        Break(reason) => { exit = Some(reason); Break(()) }
    })?;
    Ok(result.map_break(|_| exit.expect("close without a consumer exit")))
}

// The consumer already owns the pending transfer. A forwarding round
// passes its exact pointer down, including through recursive delegation.
#[inline(always)]
pub fn relay<P: Walk>(slot: &mut Option<Direct<P>>, each: &mut (impl Round<P::Item> + ?Sized))
    -> Result<ControlFlow<()>, Failure>
{
    let Some(Direct::Live(input)) = slot.take() else { unreachable!("second traversal") };
    match input.run(true, each) {
        Delivered(()) => Ok(Continue(())),
        Failed(error) => Err(error),
        Closed(closed) => {
            *slot = Some(Direct::Ended(closed));
            Ok(Break(()))
        }
    }
}

#[test]
fn visitor_keeps_the_consumer_transfer_out_of_the_producer() {
    use crate::TryRelease;
    struct Pair;
    impl Walk for Pair {
        type Item = i32;
        fn run(self, opened: bool, each: &mut (impl Round<i32> + ?Sized)) -> Delivery<()> {
            if !opened { return Closed(Err(crate::fault::bounds("start"))); }
            for item in [1, 2] {
                if each(item).is_break() { return Closed(Err(crate::fault::bounds("yield"))); }
            }
            Delivered(())
        }
    }
    let mut slot = Some(Direct::Live(Pair));
    assert_eq!(slot.take().unwrap().try_release().unwrap_err().place(), "start");
    slot = Some(Direct::Live(Pair));
    let mut sum = 0;
    let outcome = walk(&mut slot, |value| { sum += value; Continue::<()>(()) });
    assert!(outcome.unwrap().is_continue());
    assert_eq!(sum, 3);
    assert!(slot.is_none());
    slot = Some(Direct::Live(Pair));
    let outcome = walk(&mut slot, |n| Break((n, crate::fault::bounds("body"))));
    let Break((n, error)) = outcome.unwrap() else { panic!() };
    assert_eq!((n, error.place()), (1, "body"));
    assert_eq!(slot.take().unwrap().try_release().unwrap_err().place(), "yield");
}

// A synchronous handle owns either still-unopened arguments or the only
// continuation of a started producer. No earlier item is available.
pub type Sequence<T> = Direct<Source<T>>;
pub struct Source<T>(State<T>);
enum State<T> {
    Inputs(Box<dyn Open<T>>),
    Started(Owner<T>),
    Cursor(Stored<T>),
}

pub trait Cursor<T> {
    fn step(&mut self) -> Result<Option<T>, Failure>;
    fn close(self: Box<Self>) -> Result<(), Failure>;
}

pub fn cursor<T>(input: impl Cursor<T> + 'static) -> Sequence<T> {
    Direct::Live(Source(State::Cursor(Stored(Some(Box::new(input))))))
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
                Advance::Item(Direct::Live(Source(State::Cursor(self))), value)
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
        if let Err(error) = state.close() { crate::start::unhandled(error); }
    }
}

trait Open<T> {
    fn start(self: Box<Self>) -> Sequence<T>;
    fn run(self: Box<Self>, opened: bool, each: &mut dyn FnMut(T) -> ControlFlow<()>) -> Delivery<()>;
}

struct Inputs<P: Walk> {
    arguments: Option<P>,
    start: fn(P) -> Sequence<P::Item>,
}

impl<P: Walk> Open<P::Item> for Inputs<P> {
    fn start(mut self: Box<Self>) -> Sequence<P::Item> {
        (self.start)(self.arguments.take().unwrap())
    }
    fn run(mut self: Box<Self>, opened: bool, each: &mut dyn FnMut(P::Item) -> ControlFlow<()>) -> Delivery<()> {
        self.arguments.take().unwrap().run(opened, each)
    }
}

impl<P: Walk> Drop for Inputs<P> {
    fn drop(&mut self) {
        let Some(arguments) = self.arguments.take() else { return };
        if std::thread::panicking() { return; }
        if let Err(error) = crate::TryRelease::try_release(Direct::Live(arguments)) {
            crate::start::unhandled(error);
        }
    }
}

#[inline]
pub fn prepare<P: Walk + 'static>(args: P, start: fn(P) -> Sequence<P::Item>) -> Sequence<P::Item> {
    Direct::Live(Source(State::Inputs(Box::new(Inputs { arguments: Some(args), start }))))
}

pub(super) fn started<T>(owner: Owner<T>) -> Sequence<T> {
    Direct::Live(Source(State::Started(owner)))
}

impl<T> Sequence<T> {
    #[inline(always)]
    pub fn next(self) -> Advance<Self, T> {
        let Self::Live(Source(state)) = self else { unreachable!("request after end") };
        let mut owner = match state {
            State::Inputs(input) => return input.start().next(),
            State::Cursor(state) => return state.next(),
            State::Started(owner) => owner,
        };
        let Poll::Ready(result) = owner.request(&mut Context::from_waker(Waker::noop()), started) else {
            panic!("synchronous producer waited without yielding");
        };
        result
    }

    pub fn close(self) -> Result<(), Failure> { crate::TryRelease::try_release(self) }
}

impl<T> Walk for Source<T> {
    type Item = T;
    #[inline]
    fn run(self, opened: bool, each: &mut (impl Round<T> + ?Sized)) -> Delivery<()> {
        let mut handle = match self.0 {
            State::Inputs(input) => return input.run(opened, each.erased()),
            State::Started(mut owner) if !opened => return Closed(owner.end()),
            State::Started(owner) => started(owner),
            State::Cursor(state) if !opened => return Closed(state.close()),
            State::Cursor(state) => Direct::Live(Source(State::Cursor(state))),
        };
        loop {
            match handle.next() {
                Advance::Item(rest, item) => {
                    if each(item).is_break() { return Closed(rest.close()); }
                    handle = rest;
                }
                Advance::Exhausted => return Delivered(()),
                Advance::Failed(error) => return Failed(error),
                Advance::Closed(_) => unreachable!("a synchronous request cannot be closed"),
            }
        }
    }
}

#[test]
fn opening_transfers_inputs_once_and_a_started_sequence_keeps_its_position() {
    use crate::TryRelease;
    use std::{cell::Cell, rc::Rc};
    struct Steps(Rc<Cell<u32>>);
    impl Walk for Steps {
        type Item = u32;
        fn run(self, opened: bool, each: &mut (impl Round<u32> + ?Sized)) -> Delivery<()> {
            assert_eq!(self.0.replace(1), 0);
            if !opened { return Closed(Ok(())); }
            if each(1).is_break() || each(2).is_break() { return Closed(Err(crate::fault::bounds("warm"))); }
            Delivered(())
        }
    }
    fn start(input: Steps) -> Sequence<u32> {
        assert_eq!(input.0.replace(2), 0);
        super::sequence(|items| async move {
            if let Closed(end) = items.start().await { return Closed(end); }
            for n in [1, 2] {
                if let Closed(_) = items.give(n, |_| panic!("claimed")).await {
                    return Closed(Err(crate::fault::bounds("frame")));
                }
            }
            Delivered(())
        })
    }
    let calls = Rc::new(Cell::new(0));
    let make = || prepare(Steps(calls.clone()), start);
    let cold = make();
    assert_eq!(calls.get(), 0);
    cold.try_release().unwrap();
    assert_eq!(calls.replace(0), 1);
    drop(make());
    assert_eq!(calls.replace(0), 1);
    for started in [false, true] {
        for stop in [false, true] {
            let stream = make();
            let mut slot = Some(if started {
                let Advance::Item(rest, 1) = stream.next() else { panic!() };
                rest
            } else { stream });
            let mut seen = 0;
            let result = walk(&mut slot, |x| {
                seen = 10 * seen + x;
                if stop { Break(7) } else { Continue(()) }
            }).unwrap();
            assert_eq!(calls.replace(0), if started { 2 } else { 1 });
            assert_eq!(seen, if started { 2 } else if stop { 1 } else { 12 });
            if stop {
                assert_eq!(result, Break(7));
                let error = slot.unwrap().try_release().unwrap_err();
                assert_eq!(error.place(), if started { "frame" } else { "warm" });
            } else { assert!(result.is_continue() && slot.is_none()); }
        }
    }
}
