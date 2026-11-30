export function familyTreeEdgePath(
  sourceX: number,
  sourceY: number,
  targetX: number,
  targetY: number,
  sourceSide: 'left' | 'right',
  targetSide: 'left' | 'right',
  routeY: number
): string {
  const horizontalOffset = 24
  const sourceExitX = sourceX + (sourceSide === 'right' ? horizontalOffset : -horizontalOffset)
  const targetExitX = targetX + (targetSide === 'right' ? horizontalOffset : -horizontalOffset)

  return `M ${sourceX} ${sourceY} H ${sourceExitX} V ${routeY} H ${targetExitX} V ${targetY} H ${targetX}`
}