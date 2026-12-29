use crate::{Failure, Release, ReleaseWith, TryRelease, TryReleaseWith, remember};
use std::mem::ManuallyDrop;

/// # Safety
/// Each implementation owns the complete value at the given address.
/// Consume it exactly once, either directly or by queuing disjoint parts.
/// All queued addresses must remain valid until their actions have run.
pub unsafe trait Step<C = ()>: Sized {
    /// # Safety
    /// The pointer is the sole remaining owner of initialized Self.
    unsafe fn step(at: *mut Self, steps: &mut Steps<C>) -> Result<(), Failure>;
}

struct Work<C> {
    at: *mut (),
    next: usize,
    run: unsafe fn(*mut (), usize, &mut Steps<C>) -> Result<(), Failure>,
}

// Plain walks carry a zero-sized argument. One borrowed executor serves
// the entire demanding walk, independently of the number of queued items.
pub struct Steps<C = ()>(Vec<Work<C>>, C);

// Each queued function is paired with a pointer of its own T by Steps.
// The enqueue contracts transfer a single initialized owner and forbid
// storage reuse before this work runs. Only free_box sees a consumed T.
unsafe fn visit<T: Step<C>, C>(at: *mut (), _: usize, steps: &mut Steps<C>) -> Result<(), Failure> {
    unsafe { T::step(at.cast(), steps) }
}

// Selection fixes the kind of end for each field. The erased read is
// identical for all four cases and consumes the owner exactly once.
trait End<T, C> {
    fn run(value: T, caller: &C) -> Result<(), Failure>;
}

struct ReleaseItem;
struct AttemptItem;
struct ReleaseWithCaller;
struct AttemptWithCaller;

impl<T: Release, C> End<T, C> for ReleaseItem {
    fn run(value: T, _: &C) -> Result<(), Failure> { value.release(); Ok(()) }
}

impl<T: TryRelease, C> End<T, C> for AttemptItem {
    fn run(value: T, _: &C) -> Result<(), Failure> { value.try_release() }
}

impl<T: ReleaseWith<E>, E> End<T, &E> for ReleaseWithCaller {
    fn run(value: T, caller: &&E) -> Result<(), Failure> { value.release_with(caller); Ok(()) }
}

impl<T: TryReleaseWith<E>, E> End<T, &E> for AttemptWithCaller {
    fn run(value: T, caller: &&E) -> Result<(), Failure> { value.try_release_with(caller) }
}

unsafe fn finish<T, C, A: End<T, C>>(at: *mut (), _: usize, steps: &mut Steps<C>) -> Result<(), Failure> {
    A::run(unsafe { at.cast::<T>().read() }, &steps.1)
}

unsafe fn native<T, C>(at: *mut (), _: usize, _: &mut Steps<C>) -> Result<(), Failure> {
    unsafe { at.cast::<T>().drop_in_place() };
    Ok(())
}

// The value has already been consumed by its step. Return only its allocation.
unsafe fn free_box<T, C>(at: *mut (), _: usize, _: &mut Steps<C>) -> Result<(), Failure> {
    unsafe { drop(Box::from_raw(at.cast::<std::mem::MaybeUninit<T>>())) };
    Ok(())
}

impl<C> Steps<C> {
    /// Queue the allocation before its payload so it runs last. The payload
    /// remains at its original address throughout the entire subtree.
    pub fn boxed<T: Step<C> + 'static>(&mut self, value: Box<T>) {
        let at = Box::into_raw(value);
        self.0.push(Work { at: at.cast(), next: 0, run: free_box::<T, C> });
        unsafe { self.visit(at) }
    }

    /// # Safety
    /// Transfer the sole owner of a stable initialized value to this walk.
    pub unsafe fn visit<T: Step<C>>(&mut self, at: *mut T) {
        self.0.push(Work { at: at.cast(), next: 0, run: visit::<T, C> });
    }

    /// # Safety
    /// As for visit. The child belongs to a different release group.
    pub unsafe fn release<T: Release>(&mut self, at: *mut T) {
        self.0.push(Work { at: at.cast(), next: 0, run: finish::<T, C, ReleaseItem> });
    }

    /// # Safety
    /// As for release. The child may fail.
    pub unsafe fn attempt<T: TryRelease>(&mut self, at: *mut T) {
        self.0.push(Work { at: at.cast(), next: 0, run: finish::<T, C, AttemptItem> });
    }

    /// # Safety
    /// As for visit. This value owes only native storage destruction.
    pub unsafe fn native<T>(&mut self, at: *mut T) {
        if std::mem::needs_drop::<T>() {
            self.0.push(Work { at: at.cast(), next: 0, run: native::<T, C> });
        }
    }
}

pub fn release_steps<T: Step>(value: T) -> Result<(), Failure> {
    walk(value, ())
}

impl<'a, E> Steps<&'a E> {
    pub fn executor(&self) -> &'a E { self.1 }

    /// # Safety
    /// Transfer the sole owner of a stable initialized T as for release.
    pub unsafe fn release_with<T: ReleaseWith<E>>(&mut self, at: *mut T) {
        self.0.push(Work { at: at.cast(), next: 0, run: finish::<T, &E, ReleaseWithCaller> });
    }

    /// # Safety
    /// Transfer the sole owner of a stable initialized T as for attempt.
    pub unsafe fn attempt_with<T: TryReleaseWith<E>>(&mut self, at: *mut T) {
        self.0.push(Work { at: at.cast(), next: 0, run: finish::<T, &E, AttemptWithCaller> });
    }
}

pub fn release_steps_with<'a, T: Step<&'a E>, E>(value: T, executor: &'a E) -> Result<(), Failure> {
    walk(value, executor)
}

fn walk<T: Step<C>, C>(value: T, caller: C) -> Result<(), Failure> {
    let mut value = ManuallyDrop::new(value);
    let mut steps = Steps(Vec::new(), caller);
    let mut pending = unsafe { T::step(&raw mut *value, &mut steps) };
    // The root stays in ManuallyDrop until the stack drains. Each producer
    // pairs an address with its typed action and schedules backing storage
    // below the actions that still use it.
    while let Some(work) = steps.0.pop() {
        let result = unsafe { (work.run)(work.at, work.next, &mut steps) };
        remember(&mut pending, result);
    }
    pending
}

// Only the active payload is initialized. Transfer its single visit
// to the stack and leave the enclosing option undropped.
unsafe impl<T: Step<C>, C> Step<C> for Option<T> {
    unsafe fn step(at: *mut Self, steps: &mut Steps<C>) -> Result<(), Failure> {
        if let Some(item) = unsafe { &mut *at } {
            unsafe { steps.visit(item) };
        }
        Ok(())
    }
}

// Retain one cursor for a whole sequence of elements, even for a wide array.
// The first next elements are initialized. The queued continuation
// excludes the last element before that element is handed to visit.
unsafe fn elements<T: Step<C>, C>(at: *mut (), next: usize, steps: &mut Steps<C>) -> Result<(), Failure> {
    if next > 1 {
        steps.0.push(Work { at, next: next - 1, run: elements::<T, C> });
    }
    if next != 0 {
        let last = at.cast::<T>().wrapping_add(next - 1);
        unsafe { steps.visit(last) };
    }
    Ok(())
}

unsafe impl<T: Step<C>, C, const N: usize> Step<C> for [T; N] {
    unsafe fn step(at: *mut Self, steps: &mut Steps<C>) -> Result<(), Failure> {
        unsafe { elements::<T, C>(at.cast(), N, steps) }
    }
}

unsafe impl<T: Step<C>, C> Step<C> for Vec<T> {
    unsafe fn step(at: *mut Self, steps: &mut Steps<C>) -> Result<(), Failure> {
        let items = unsafe { &mut *at };
        let len = items.len();
        // Transfer all initialized elements to the walk. No resize follows.
        // The empty vector is dropped last, keeping its allocation live.
        unsafe { items.set_len(0) };
        let base = items.as_mut_ptr();
        unsafe {
            steps.native(at);
            elements::<T, C>(base.cast(), len, steps)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::Block;

    struct Link {
        counter: *mut usize,
        next: Option<Block<Link>>,
    }

    unsafe impl Step for Link {
        unsafe fn step(at: *mut Self, steps: &mut Steps) -> Result<(), Failure> {
            unsafe {
                *(*at).counter += 1;
                steps.visit(&raw mut (*at).next);
            }
            Ok(())
        }
    }

    #[test]
    fn deep_chain_in_a_list() {
        let mut visited = 0;
        let mut next = None;
        let depth = if cfg!(miri) { 1024 } else { 1_000_000 };
        for _ in 0..depth {
            next = Some(Block::new(Link { counter: &raw mut visited, next }));
        }
        release_steps(vec![next]).unwrap();
        assert_eq!(visited, depth);
    }
}

#[cfg(test)]
mod erased {
    use super::*;

    trait View {
        fn end(self: Box<Self>, steps: &mut Steps) -> Result<(), Failure>;
    }

    unsafe impl Step for Box<dyn View> {
        unsafe fn step(at: *mut Self, steps: &mut Steps) -> Result<(), Failure> {
            unsafe { at.read() }.end(steps)
        }
    }

    struct Node(Option<Box<dyn View>>, *mut usize);

    impl View for Node {
        fn end(self: Box<Self>, steps: &mut Steps) -> Result<(), Failure> {
            steps.boxed(self);
            Ok(())
        }
    }

    unsafe impl Step for Node {
        unsafe fn step(at: *mut Self, steps: &mut Steps) -> Result<(), Failure> {
            unsafe {
                *(*at).1 += 1;
                steps.visit(&raw mut (*at).0);
            }
            Ok(())
        }
    }

    #[test]
    fn dynamic_dispatch_keeps_the_original_allocation_until_children_end() {
        let mut count = 0;
        let mut chain: Option<Box<dyn View>> = None;
        let depth = if cfg!(miri) { 1024 } else { 300_000 };
        for _ in 0..depth {
            chain = Some(Box::new(Node(chain, &raw mut count)));
        }
        release_steps(chain).unwrap();
        assert_eq!(count, depth);
    }
}

// No elements to enqueue and no storage to release.
unsafe impl<T, C> Step<C> for crate::Empty<T> {
    unsafe fn step(_: *mut Self, _: &mut Steps<C>) -> Result<(), Failure> { Ok(()) }
}
