import * as THREE from 'three'
import { OBB } from 'three/examples/jsm/math/OBB.js'
import { getObbCenterOffset, getWorldRotationMatrix } from '@/Application/Room/OBBCollider'
import { TREE_HEIGHT, TREE_RADIUS } from './effects'

// Запас для шаров, выступающих за ветки, и зазор до мебели.
const CLEARANCE = TREE_RADIUS + 65
const WALL_SAMPLE_LIMIT = 256
const FLOOR_SAMPLE_LIMIT = 1536
const FLOOR_SEARCH_TOLERANCE = 12 // Допустимый размер участка при поиске, мм.

type Edge = { from: number; to: number; count: number }
type Obstacle = { bounds: THREE.Box3; uprightBox?: OBB }
type SearchCell = { x: number; z: number; halfWidth: number; halfDepth: number }

/** Записывает нормаль видимой стороны стены. Нулевая нормаль означает видимость с обеих сторон. */
export const getWallNormal = (wall: THREE.Mesh, target: THREE.Vector3): THREE.Vector3 => {
  const side = (wall.material as THREE.Material).side
  if (side === THREE.DoubleSide) return target.set(0, 0, 0)
  return target.set(0, 0, side === THREE.BackSide ? -1 : 1).transformDirection(wall.matrixWorld)
}

/** Сохраняет поворот мебели вокруг вертикали при проверке её контура на полу. */
const getObstacle = (object: THREE.Object3D): Obstacle => {
  const obb = object.userData.obb as OBB | undefined
  if (!obb?.halfSize?.isVector3) return { bounds: new THREE.Box3().setFromObject(object) }

  const center = object.position.clone().add(getObbCenterOffset(object))
  object.parent?.localToWorld(center)
  const rotation = getWorldRotationMatrix(object)
  const { x, y, z } = obb.halfSize
  const bounds = new THREE.Box3(new THREE.Vector3(-x, -y, -z), new THREE.Vector3(x, y, z))
    .applyMatrix4(rotation)
    .translate(center)
  const uprightBox = Math.abs(rotation.elements[5]) > 1 - 1e-8
    ? new OBB(center, obb.halfSize, new THREE.Matrix3().setFromMatrix4(rotation))
    : undefined
  return { bounds, uprightBox }
}

/** Делит свободный участок, пока не найдёт место с зазором до препятствий. */
const findInteriorPosition = (
  bounds: THREE.Box3,
  floorY: number,
  clearanceAt: (position: THREE.Vector3) => number,
): THREE.Vector3 | null => {
  const halfWidth = (bounds.max.x - bounds.min.x) / 2 - CLEARANCE
  const halfDepth = (bounds.max.z - bounds.min.z) / 2 - CLEARANCE
  if (halfWidth < 0 || halfDepth < 0) return null

  const center = bounds.getCenter(new THREE.Vector3())
  const cells: SearchCell[] = [{ x: center.x, z: center.z, halfWidth, halfDepth }]
  const position = new THREE.Vector3()
  for (let checked = 0; checked < FLOOR_SAMPLE_LIMIT && checked < cells.length; checked++) {
    const cell = cells[checked]
    position.set(cell.x, floorY, cell.z)
    const clearance = clearanceAt(position)
    if (clearance >= CLEARANCE) return position

    const radius = Math.hypot(cell.halfWidth, cell.halfDepth)
    // В пределах участка расстояние может увеличиться максимум на его радиус.
    if (clearance + radius < CLEARANCE || radius <= FLOOR_SEARCH_TOLERANCE) continue

    if (cell.halfWidth >= cell.halfDepth) {
      const halfWidth = cell.halfWidth / 2
      cells.push({ ...cell, x: cell.x + halfWidth, halfWidth }, { ...cell, x: cell.x - halfWidth, halfWidth })
    } else {
      const halfDepth = cell.halfDepth / 2
      cells.push({ ...cell, z: cell.z + halfDepth, halfDepth }, { ...cell, z: cell.z - halfDepth, halfDepth })
    }
  }
  return null
}

/** Сохраняет место ёлки или ищет свободную точку в углах, вдоль стен и внутри комнаты. */
export const findTreePosition = (
  floor: THREE.Mesh,
  walls: readonly THREE.Mesh[],
  objects: readonly THREE.Object3D[],
  previous: THREE.Vector3 | null,
): THREE.Vector3 | null => {
  const { index } = floor.geometry
  if (!index) return null

  floor.updateWorldMatrix(true, false)
  const positions = floor.geometry.getAttribute('position')
  const vertices = Array.from({ length: positions.count }, (_, i) =>
    new THREE.Vector3().fromBufferAttribute(positions, i).applyMatrix4(floor.matrixWorld)
  )
  const triangles: THREE.Triangle[] = []
  const edges = new Map<string, Edge>()

  const addEdge = (from: number, to: number) => {
    const key = from < to ? `${from}:${to}` : `${to}:${from}`
    const edge = edges.get(key)
    if (edge) edge.count++
    else edges.set(key, { from, to, count: 1 })
  }

  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i)
    const b = index.getX(i + 1)
    const c = index.getX(i + 2)
    const triangle = new THREE.Triangle(vertices[a], vertices[b], vertices[c])
    if (triangle.getArea() < 1) continue
    triangles.push(triangle)
    addEdge(a, b)
    addEdge(b, c)
    addEdge(c, a)
  }
  if (triangles.length === 0) return null

  const floorY = triangles[0].a.y
  // Граница пола состоит из рёбер, принадлежащих одному треугольнику.
  const boundary: THREE.Line3[] = []
  const neighbors = new Map<number, number[]>()
  for (const { from, to, count } of edges.values()) {
    if (count !== 1) continue
    boundary.push(new THREE.Line3(vertices[from], vertices[to]))
    neighbors.set(from, [...(neighbors.get(from) ?? []), to])
    neighbors.set(to, [...(neighbors.get(to) ?? []), from])
  }

  const wallSegments = walls.map(wall => {
    wall.updateWorldMatrix(true, false)
    const [width] = wall.userData.dimensions as number[]
    const start = new THREE.Vector3(-width / 2, 0, 0).applyMatrix4(wall.matrixWorld)
    const end = new THREE.Vector3(width / 2, 0, 0).applyMatrix4(wall.matrixWorld)
    start.y = end.y = floorY
    return new THREE.Line3(start, end)
  })
  const obstacles = objects.filter(object => object.parent && object.visible)
    .map(getObstacle)
    .filter(({ bounds }) => !bounds.isEmpty() && bounds.max.y > floorY && bounds.min.y < floorY + TREE_HEIGHT)
  const closest = new THREE.Vector3()
  const obstaclePoint = new THREE.Vector3()

  /** Возвращает зазор до ближайшего края или препятствия. Вне пола зазор отрицательный. */
  const clearanceAt = (position: THREE.Vector3): number => {
    let distanceSquared = Infinity
    for (const segment of boundary) {
      distanceSquared = Math.min(distanceSquared, segment.closestPointToPoint(position, true, closest).distanceToSquared(position))
    }
    if (!triangles.some(triangle => triangle.containsPoint(position))) return -Math.sqrt(distanceSquared)

    for (const segment of wallSegments) {
      distanceSquared = Math.min(distanceSquared, segment.closestPointToPoint(position, true, closest).distanceToSquared(position))
    }
    for (const { bounds, uprightBox } of obstacles) {
      const x = THREE.MathUtils.clamp(position.x, bounds.min.x, bounds.max.x)
      const z = THREE.MathUtils.clamp(position.z, bounds.min.z, bounds.max.z)
      const boundsDistance = (x - position.x) ** 2 + (z - position.z) ** 2
      if (boundsDistance >= distanceSquared) continue

      // Быстрая проверка габаритов отсеивает дальние объекты перед точной проверкой поворота.
      if (uprightBox) {
        obstaclePoint.set(position.x, uprightBox.center.y, position.z)
        uprightBox.clampPoint(obstaclePoint, closest)
        distanceSquared = Math.min(distanceSquared, (closest.x - position.x) ** 2 + (closest.z - position.z) ** 2)
      } else {
        distanceSquared = boundsDistance
      }
    }
    return Math.sqrt(distanceSquared)
  }

  if (previous) {
    const position = previous.y === floorY ? previous : previous.clone().setY(floorY)
    if (clearanceAt(position) >= CLEARANCE) return position
  }

  for (const [vertex, adjacent] of neighbors) {
    if (adjacent.length !== 2) continue

    const corner = vertices[vertex]
    const first = vertices[adjacent[0]].clone().sub(corner).normalize()
    const second = vertices[adjacent[1]].clone().sub(corner).normalize()
    const sine = Math.sqrt((1 - THREE.MathUtils.clamp(first.dot(second), -1, 1)) / 2)
    const bisector = first.add(second)
    if (sine < 0.1 || bisector.lengthSq() < 0.01) continue

    const offset = bisector.normalize().multiplyScalar((CLEARANCE + 15) / sine)
    const inside = corner.clone().add(offset)
    inside.y = floorY
    if (clearanceAt(inside) >= CLEARANCE) return inside
    const outside = corner.clone().sub(offset)
    outside.y = floorY
    if (clearanceAt(outside) >= CLEARANCE) return outside
  }

  // После углов проверяем точки с отступом от стен, в том числе в середине пролёта.
  const wallLength = wallSegments.reduce((length, segment) => length + segment.distance(), 0)
  const wallStep = Math.max(CLEARANCE / 2, wallLength / WALL_SAMPLE_LIMIT)
  const wallPoint = new THREE.Vector3()
  const wallOffset = new THREE.Vector3()
  const candidate = new THREE.Vector3()
  for (const segment of wallSegments) {
    const samples = Math.ceil(segment.distance() / wallStep)
    wallOffset.set(segment.start.z - segment.end.z, 0, segment.end.x - segment.start.x)
      .setLength(CLEARANCE + 15)
    for (let i = 0; i < samples; i++) {
      segment.at((i + 0.5) / samples, wallPoint)
      if (clearanceAt(candidate.copy(wallPoint).add(wallOffset)) >= CLEARANCE) return candidate
      if (clearanceAt(candidate.copy(wallPoint).sub(wallOffset)) >= CLEARANCE) return candidate
    }
  }

  return findInteriorPosition(new THREE.Box3().setFromPoints(vertices), floorY, clearanceAt)
}

