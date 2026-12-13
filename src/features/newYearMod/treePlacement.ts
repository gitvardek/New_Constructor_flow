import * as THREE from 'three'
import type { OBB } from 'three/examples/jsm/math/OBB.js'
import { getObbCenterOffset, getWorldRotationMatrix } from '@/Application/Room/OBBCollider'
import { TREE_HEIGHT, TREE_RADIUS } from './effects'

// Запас для шаров, выступающих за ветки, и зазор до мебели.
const CLEARANCE = TREE_RADIUS + 65

type Edge = { from: number; to: number; count: number }

export function getWallNormal(wall: THREE.Mesh, target: THREE.Vector3): THREE.Vector3 {
  const side = (wall.material as THREE.Material).side
  if (side === THREE.DoubleSide) return target.set(0, 0, 0)
  return target.set(0, 0, side === THREE.BackSide ? -1 : 1).transformDirection(wall.matrixWorld)
}

function getObstacleBounds(object: THREE.Object3D): THREE.Box3 {
  const obb = object.userData.obb as OBB | undefined
  if (!obb?.halfSize?.isVector3) return new THREE.Box3().setFromObject(object)

  const center = object.position.clone().add(getObbCenterOffset(object))
  const { x, y, z } = obb.halfSize
  const bounds = new THREE.Box3(new THREE.Vector3(-x, -y, -z), new THREE.Vector3(x, y, z))
  return bounds.applyMatrix4(getWorldRotationMatrix(object)).translate(center)
}

export function findTreePosition(
  floor: THREE.Mesh,
  walls: readonly THREE.Mesh[],
  objects: readonly THREE.Object3D[],
  previous: THREE.Vector3 | null,
): THREE.Vector3 | null {
  const { index } = floor.geometry
  if (!index) return null

  floor.updateWorldMatrix(true, false)
  const positions = floor.geometry.getAttribute('position')
  const vertices = Array.from({ length: positions.count }, (_, i) =>
    new THREE.Vector3().fromBufferAttribute(positions, i).applyMatrix4(floor.matrixWorld)
  )
  const triangles: THREE.Triangle[] = []
  const edges = new Map<string, Edge>()

  function addEdge(from: number, to: number) {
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
  const boundary: THREE.Line3[] = []
  const neighbors = new Map<number, number[]>()
  for (const { from, to, count } of edges.values()) {
    if (count !== 1) continue
    boundary.push(new THREE.Line3(vertices[from], vertices[to]))
    neighbors.set(from, [...(neighbors.get(from) ?? []), to])
    neighbors.set(to, [...(neighbors.get(to) ?? []), from])
  }

  const wallSegments = walls.map(wall => {
    const [width] = wall.userData.dimensions as number[]
    const start = new THREE.Vector3(-width / 2, 0, 0).applyMatrix4(wall.matrixWorld)
    const end = new THREE.Vector3(width / 2, 0, 0).applyMatrix4(wall.matrixWorld)
    start.y = end.y = floorY
    return new THREE.Line3(start, end)
  })
  const obstacles = objects.filter(object => object.parent && object.visible)
    .map(getObstacleBounds)
    .filter(box => !box.isEmpty() && box.max.y > floorY && box.min.y < floorY + TREE_HEIGHT)
  const closest = new THREE.Vector3()
  const clearanceSquared = CLEARANCE * CLEARANCE

  function fits(position: THREE.Vector3) {
    if (!triangles.some(triangle => triangle.containsPoint(position))) return false
    if (boundary.some(segment => segment.closestPointToPoint(position, true, closest).distanceToSquared(position) < clearanceSquared)) return false
    if (wallSegments.some(segment => segment.closestPointToPoint(position, true, closest).distanceToSquared(position) < clearanceSquared)) return false

    return obstacles.every(box => {
      const x = THREE.MathUtils.clamp(position.x, box.min.x, box.max.x)
      const z = THREE.MathUtils.clamp(position.z, box.min.z, box.max.z)
      return (x - position.x) ** 2 + (z - position.z) ** 2 >= clearanceSquared
    })
  }

  if (previous?.y === floorY && fits(previous)) return previous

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
    if (fits(inside)) return inside
    const outside = corner.clone().sub(offset)
    outside.y = floorY
    if (fits(outside)) return outside
  }
  return null
}

