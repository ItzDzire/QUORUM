// Start with everyone. Only remove a pledge if even this optimistic
// group cannot meet its conditions. This preserves self-supporting cycles.
export function solve({roles, pledges}) {
  const counts = list => roles.map((_, i) => list.filter(p => p.role === i).length)
  const total = counts(pledges)
  let group = pledges
  while (true) {
    const available = counts(group)
    const next = group.filter(p => p.needs.every((n,i) => available[i] >= n))
    if (next.length === group.length) break
    group = next
  }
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
  const confirmed = group.filter(p => p.yes).length
  return {total, eligible, ready, gaps, edges, cycle:roles.map((_,i)=>reach[i][i]),
    ids:group.map(p=>p.id), confirmed, active:ready && confirmed === group.length}
}
