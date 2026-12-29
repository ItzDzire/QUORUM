// At most one request is in flight. Skip redundant background reads, but
// preserve the action and roster version the user actually reviewed.
export function serialize(sync) {
  let tail = Promise.resolve()
  let pending = 0
  return function request(action) {
    if (!action && pending) return Promise.resolve()
    pending++
    const task = tail.then(() => sync(action)).finally(() => { pending-- })
    // A failed read must never prevent a pending action from running.
    tail = task.catch(() => {})
    return task
  }
}
