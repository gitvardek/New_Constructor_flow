import * as THREE from 'three'
import type { RoomManager } from '@/Application/Room/RoomManager'
import { createBulbs, createTree, MAX_WALL_BULBS, TREE_BULBS, TREE_HEIGHT, treeBulbOffset } from './effects'
import { SnowBackground } from './SnowBackground'
import { findTreePosition, getWallNormal } from './treePlacement'

const WALL_BULB_SPACING = 240
const LAYOUT_INTERVAL = 160
const NORMAL_FRAME_INTERVAL = 1000 / 24
const AO_FRAME_INTERVAL = 1000 / 12

export class NewYearMod {
  readonly background: SnowBackground
  private readonly group = new THREE.Group()
  private readonly bulbs = createBulbs()
  private readonly tree = createTree()
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  private readonly startedAt = performance.now()
  private lastFrame = 0
  private nextLayout = 0
  private layoutDirty = true

  constructor(container: HTMLElement) {
    this.background = new SnowBackground(container)
    this.group.add(this.tree, this.bulbs.points)
  }

  get animatesLights(): boolean {
    return this.bulbs.points.geometry.drawRange.count > 0 && !this.reducedMotion.matches
  }

  needsLightFrame(now: number, ambientOcclusion: boolean): boolean {
    const interval = ambientOcclusion ? AO_FRAME_INTERVAL : NORMAL_FRAME_INTERVAL
    return this.animatesLights && now - this.lastFrame >= interval
  }

  invalidateLayout(): void {
    this.layoutDirty = true
  }

  updateLayout(now: number, room: RoomManager | null): boolean {
    if (!this.layoutDirty || now < this.nextLayout) return false
    this.layoutDirty = false
    this.nextLayout = now + LAYOUT_INTERVAL

    const floor = room?._roomFloor as THREE.Mesh | null | undefined
    const walls = (room?._roomWalls ?? []) as THREE.Mesh[]
    const activeWalls = walls.filter(wall => wall.parent && wall.geometry && wall.material)
    for (const wall of activeWalls) wall.updateWorldMatrix(true, false)

    const { points, positions, normals } = this.bulbs
    const point = new THREE.Vector3()
    const normal = new THREE.Vector3()
    let count = 0

    const treePosition = room && floor?.parent && floor.geometry && room._wallsGroupSize.height >= TREE_HEIGHT
      ? findTreePosition(floor, activeWalls, room._roomTotalContant as THREE.Object3D[], this.tree.visible ? this.tree.position : null)
      : null
    const visibleWalls = activeWalls.filter(wall => wall.visible)
    const totalWidth = visibleWalls.reduce((width, wall) => width + wall.userData.dimensions[0], 0)
    const spacing = Math.max(WALL_BULB_SPACING, totalWidth / MAX_WALL_BULBS)

    for (const wall of visibleWalls) {
      const [width, height] = wall.userData.dimensions as number[]
      const bulbs = Math.max(1, Math.floor(width / spacing))
      getWallNormal(wall, normal)
      for (let i = 0; i < bulbs && count < MAX_WALL_BULBS; i++) {
        const x = ((i + 0.5) / bulbs - 0.5) * width
        point.set(x, height / 2 - Math.min(95, height / 5), 0).applyMatrix4(wall.matrixWorld)
        positions.setXYZ(count, point.x, point.y, point.z)
        normals.setXYZ(count++, normal.x, normal.y, normal.z)
      }
    }

    this.tree.visible = treePosition !== null
    if (treePosition) {
      this.tree.position.copy(treePosition)
      for (let i = 0; i < TREE_BULBS; i++) {
        treeBulbOffset(i, point).add(treePosition)
        positions.setXYZ(count, point.x, point.y, point.z)
        normals.setXYZ(count++, 0, 0, 0)
      }
    }

    points.geometry.setDrawRange(0, count)
    positions.needsUpdate = true
    normals.needsUpdate = true
    return true
  }

  beginFrame(scene: THREE.Scene, renderer: THREE.WebGLRenderer, now: number, height: number): void {
    const time = this.animatesLights ? (now - this.startedAt) * 0.001 : 0
    const pixelRatio = renderer.getPixelRatio()
    this.bulbs.points.material.uniforms.time.value = time
    this.bulbs.points.material.uniforms.pixelRatio.value = pixelRatio
    this.bulbs.points.material.uniforms.viewportHeight.value = height * pixelRatio
    this.lastFrame = now

    // Обход объектов проекта и определение изменений сцены происходят вне отрисовки.
    scene.add(this.group)
  }

  endFrame(): void {
    this.group.removeFromParent()
  }

  dispose(): void {
    this.group.removeFromParent()
    this.background.dispose()
    for (const object of [this.tree, this.bulbs.points]) {
      object.geometry.dispose()
      object.material.dispose()
    }
  }
}
