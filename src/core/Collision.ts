/**
 * Pure TypeScript collision math functions for circular sectors (검기 부채꼴),
 * line segments (발도/돌진 궤적), and circles.
 */
export class Collision {
  /**
   * Normalizes an angle to [-PI, PI].
   */
  public static normalizeAngle(angle: number): number {
    while (angle > Math.PI) angle -= Math.PI * 2;
    while (angle < -Math.PI) angle += Math.PI * 2;
    return angle;
  }

  /**
   * Checks if a circle (targetX, targetY, targetRadius) intersects a circular sector
   * (originX, originY, range, facingAngle, arcAngle).
   */
  public static checkSectorCircle(
    originX: number,
    originY: number,
    range: number,
    facingAngle: number,
    arcAngle: number,
    targetX: number,
    targetY: number,
    targetRadius: number
  ): boolean {
    const dx = targetX - originX;
    const dy = targetY - originY;
    const distSq = dx * dx + dy * dy;
    const maxDist = range + targetRadius;

    if (distSq > maxDist * maxDist) {
      return false;
    }

    // Close enough to center always hits
    if (distSq <= targetRadius * targetRadius) {
      return true;
    }

    const angleToTarget = Math.atan2(dy, dx);
    const diff = Math.abs(this.normalizeAngle(angleToTarget - facingAngle));
    const angularSlack = Math.asin(Math.min(1, targetRadius / Math.sqrt(distSq)));

    return diff <= arcAngle * 0.5 + angularSlack;
  }

  /**
   * Checks if a line segment (x1, y1) -> (x2, y2) with thickness intersects a circle (cx, cy, r).
   */
  public static checkSegmentCircle(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    cx: number,
    cy: number,
    r: number
  ): boolean {
    const abx = x2 - x1;
    const aby = y2 - y1;
    const acx = cx - x1;
    const acy = cy - y1;

    const abLenSq = abx * abx + aby * aby;
    let t = 0;
    if (abLenSq > 0.0001) {
      t = Math.max(0, Math.min(1, (acx * abx + acy * aby) / abLenSq));
    }

    const closestX = x1 + t * abx;
    const closestY = y1 + t * aby;
    const distX = cx - closestX;
    const distY = cy - closestY;

    return distX * distX + distY * distY <= r * r;
  }

  /**
   * Simple circle vs circle overlap test.
   */
  public static checkCircleCircle(
    x1: number,
    y1: number,
    r1: number,
    x2: number,
    y2: number,
    r2: number
  ): boolean {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const radSum = r1 + r2;
    return dx * dx + dy * dy <= radSum * radSum;
  }
}
