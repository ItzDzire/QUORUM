// Only minimum headcounts are allowed. Removing someone never increases
// any count, so a failed pledge cannot belong to any smaller workable set.
function prune(candidates, counts) {
  let group = candidates
  while (true) {
    const available = counts(group)
    const next = group.filter(p => p.needs.every((n,i) => available[i] >= n))
    if (next.length === group.length) return group
    group = next
  }
}

export function solve({roles, pledges}) {
  const counts = list => roles.map((_, i) => list.filter(p => p.role === i).length)
  const total = counts(pledges)
  const group = prune(pledges, counts)
  // Consent is separate from feasibility. A yes can itself depend on
  // someone who has yet to reply. Check the consenting group from scratch.
  const accepted = prune(group.filter(p => p.yes), counts)
  const byRole = counts(accepted)
  const active = roles.every((r,i) => byRole[i] >= r.min)
  const eligible = counts(group)
  const ready = roles.every((r,i) => eligible[i] >= r.min)
  // Minimum unconditional additions to support EVERY current pledge.
  const gaps = roles.map((r,i) =>
    Math.max(0, Math.max(r.min,...pledges.map(p => p.needs[i])) - total[i]))
  const edges = roles.map((_,i) => roles.map((_,j) =>
    Math.max(0,...pledges.filter(p => p.role === i).map(p => p.needs[j]))))
  const reach = edges.map(row => row.map(Boolean))
  for (let k in roles) for (let i in roles) for (let j in roles)
    reach[i][j] ||= reach[i][k] && reach[k][j]
  return {total, eligible, ready, gaps, edges, cycle:roles.map((_,i)=>reach[i][i]),
    ids:group.map(p=>p.id), acceptedIds:accepted.map(p=>p.id),
    confirmed:accepted.length, byRole, active}
}
