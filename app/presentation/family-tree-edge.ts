export function familyTreeEdgePath(
  sourceX: number,
  sourceY: number,
  targetX: number,
  targetY: number,
  sourceSide: 'left' | 'right',
  targetSide: 'left' | 'right',
  routeY?: number,
  routeX?: number
): string {
  const horizontalOffset = 24
  const sourceExitX = sourceX + (sourceSide === 'right' ? horizontalOffset : -horizontalOffset)
  const targetExitX = targetX + (targetSide === 'right' ? horizontalOffset : -horizontalOffset)

  if (routeX !== undefined) return `M ${sourceX} ${sourceY} H ${routeX} V ${targetY} H ${targetX}`

  if (routeY === undefined) return ''

  return `M ${sourceX} ${sourceY} H ${sourceExitX} V ${routeY} H ${targetExitX} V ${targetY} H ${targetX}`
}