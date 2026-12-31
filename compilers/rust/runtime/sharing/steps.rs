#![forbid(unsafe_code)]

use crate::{Failure, remember};

/// A source owner steps once. Its children are queued as values of the
/// recursive group's closed work enum, in reverse execution order.
pub trait Step<W, C = ()>: Sized {
    fn step(self, steps: &mut Steps<W, C>) -> Result<(), Failure>;
}

pub trait Work<C = ()>: Sized {
    fn resume(self, steps: &mut Steps<Self, C>) -> Result<(), Failure>;
}

pub struct Steps<W, C = ()> {
    pending: Vec<W>,
    caller: C,
}

impl<W, C> Steps<W, C> {
    #[inline]
    pub fn push(&mut self, work: W) { self.pending.push(work); }
}

impl<'a, W, E> Steps<W, &'a E> {
    pub fn executor(&self) -> &'a E { self.caller }
}

pub fn release_steps<W: Work, T: Step<W>>(owner: T) -> Result<(), Failure> { walk(owner, ()) }

pub fn release_steps_with<'a, W, E, T>(owner: T, caller: &'a E) -> Result<(), Failure>
where W: Work<&'a E>, T: Step<W, &'a E> {
    walk(owner, caller)
}

fn walk<W: Work<C>, C, T: Step<W, C>>(owner: T, caller: C) -> Result<(), Failure> {
    let mut steps = Steps { pending: Vec::new(), caller };
    let mut outcome = owner.step(&mut steps);
    // A failed hook still scheduled its remaining duties. Never return
    // through a Rust drop of the unvisited suffix.
    while let Some(job) = steps.pending.pop() {
        remember(&mut outcome, job.resume(&mut steps));
    }
    outcome
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{cell::Cell, rc::Rc};

    struct Link {
        children: Vec<Link>,
        visits: Rc<Cell<usize>>,
        failure: Option<&'static str>,
    }

    enum Job {
        Range(std::vec::IntoIter<Link>),
        Dynamic(Box<dyn View>),
    }

    impl Work for Job {
        fn resume(self, steps: &mut Steps<Self>) -> Result<(), Failure> {
            match self {
                Self::Range(mut items) => {
                    if let Some(item) = items.next_back() {
                        steps.push(Self::Range(items));
                        return item.step(steps);
                    }
                    Ok(())
                }
                Self::Dynamic(item) => item.end(steps),
            }
        }
    }

    impl Step<Job> for Link {
        fn step(self, steps: &mut Steps<Job>) -> Result<(), Failure> {
            self.visits.set(self.visits.get() + 1);
            if !self.children.is_empty() {
                steps.push(Job::Range(self.children.into_iter()));
            }
            match self.failure {
                Some(place) => Err(crate::fault::Failure::new(crate::Text::literal("The index is out of range"), place)),
                None => Ok(()),
            }
        }
    }

    #[test]
    fn deep_chain_in_a_list() {
        let visits = Rc::new(Cell::new(0));
        let link = |children, failure| Link { children, visits: visits.clone(), failure };
        let mut root = link(Vec::new(), Some("tail"));
        for _ in 0..100_000 {
            root = link(vec![root], None);
        }
        root = link(vec![root, link(Vec::new(), Some("sibling"))], Some("root"));
        let failure = release_steps(root).unwrap_err();
        assert_eq!(failure.place(), "tail");
        assert_eq!(visits.get(), 100_003);
        assert_eq!(Rc::strong_count(&visits), 1);
    }

    trait View {
        fn end(self: Box<Self>, steps: &mut Steps<Job>) -> Result<(), Failure>;
    }

    struct Node(Option<Box<dyn View>>, Rc<Cell<usize>>);

    impl View for Node {
        fn end(self: Box<Self>, steps: &mut Steps<Job>) -> Result<(), Failure> { (*self).step(steps) }
    }

    impl Step<Job> for Node {
        fn step(self, steps: &mut Steps<Job>) -> Result<(), Failure> {
            self.1.set(self.1.get() + 1);
            if let Some(child) = self.0 {
                steps.push(Job::Dynamic(child));
            }
            Ok(())
        }
    }

    #[test]
    fn dynamic_dispatch_queues_the_owned_child() {
        let visits = Rc::new(Cell::new(0));
        let mut value = Node(None, visits.clone());
        for _ in 0..100_000 {
            value = Node(Some(Box::new(value)), visits.clone());
        }
        release_steps(value).unwrap();
        assert_eq!(visits.get(), 100_001);
        assert_eq!(Rc::strong_count(&visits), 1);
    }
}
