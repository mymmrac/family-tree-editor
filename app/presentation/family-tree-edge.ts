export function familyTreeEdgePath(
  sourceX: number,
  sourceY: number,
  targetX: number,
  targetY: number,
  sourceSide: 'left' | 'right',
  targetSide: 'left' | 'right',
  routeY?: number,
  routeX?: number,
  familyJunctionX?: number,
  otherParentY?: number
): string {
  const horizontalOffset = 24
  const sourceExitX = sourceX + (sourceSide === 'right' ? horizontalOffset : -horizontalOffset)
  const targetExitX = targetX + (targetSide === 'right' ? horizontalOffset : -horizontalOffset)

  if (familyJunctionX !== undefined && otherParentY !== undefined) {
    const junctionTop = Math.min(sourceY, otherParentY)
    const junctionBottom = Math.max(sourceY, otherParentY)
    const junctionCenter = (sourceY + otherParentY) / 2
    return `M ${sourceX} ${sourceY} H ${familyJunctionX} M ${sourceX} ${otherParentY} H ${familyJunctionX} M ${familyJunctionX} ${junctionTop} V ${junctionBottom} M ${familyJunctionX} ${junctionCenter} V ${targetY} H ${targetX}`
  }

  if (routeX !== undefined) return `M ${sourceX} ${sourceY} H ${routeX} V ${targetY} H ${targetX}`

  if (routeY === undefined) return ''

  return `M ${sourceX} ${sourceY} H ${sourceExitX} V ${routeY} H ${targetExitX} V ${targetY} H ${targetX}`
}
