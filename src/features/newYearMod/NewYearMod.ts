import * as THREE from 'three'
import type { RoomManager } from '@/Application/Room/RoomManager'
import {
  createBulbs, createTree, createTreeContactShadow, MAX_WALL_BULBS, TREE_BULBS,
  TREE_HEIGHT, TREE_STAR_COLOR, TREE_STAR_Y, treeBulbOffset, updateBulbLightColor,
} from './effects'
import { createTreeGifts } from './gifts'
import { SnowBackground } from './SnowBackground'
import { findTreePosition, getWallNormal } from './treePlacement'

const WALL_BULB_SPACING = 160 // Номинальный шаг лампочек вдоль стены, мм.
const WALL_GARLAND_ARC_WIDTH = 1000 // Ориентировочная ширина одного провиса, мм.
const WALL_GARLAND_MAX_SAG = 280 // Максимальная глубина провиса, мм.
// Общий предел для источников на стенах и в звезде.
const MAX_GARLAND_LIGHTS = 6
// Сдвиг от стены в сторону комнаты, чтобы свет падал на её поверхность.
const WALL_LIGHT_OFFSET = 145
const WALL_LIGHT_DISTANCE = 2450
const WALL_LIGHT_INTENSITY = 1200
const STAR_LIGHT_DISTANCE = 2300
const STAR_LIGHT_INTENSITY = 780
const LAYOUT_INTERVAL = 160 // Пауза между пересчётами размещения, мс.
// Дополнительные кадры для гирлянд в покое. С AO они дороже.
const NORMAL_FRAME_INTERVAL = 1000 / 24
const AO_FRAME_INTERVAL = 1000 / 12

export class NewYearMod {
  readonly background: SnowBackground
  private readonly group = new THREE.Group()
  private readonly bulbs = createBulbs()
  private readonly tree = createTree()
  private readonly treeGifts = createTreeGifts()
  private readonly treeContactShadow = createTreeContactShadow()
  private readonly lightSources = Array.from({ length: MAX_GARLAND_LIGHTS }, () => {
    const light = new THREE.PointLight(0xffffff, 0, 0, 1)
    light.visible = false
    return { light, bulbIndex: 0 }
  })
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  private readonly startedAt = performance.now()
  private lastFrame = 0
  private nextLayout = 0
  private layoutDirty = true
  private drawingMode = false
  // Запоминаем место ёлки для возврата из режима чертежа.
  private lastTreePosition: THREE.Vector3 | null = null
  // Карта теней хранит силуэт ёлки до следующего пересчёта.
  private treeShadowDirty = false

  constructor(container: HTMLElement) {
    this.background = new SnowBackground(container)
    this.tree.add(this.treeContactShadow, this.treeGifts)
    this.group.add(this.tree, this.bulbs.points, ...this.lightSources.map(source => source.light))
  }

  get hasTree(): boolean {
    return this.tree.visible
  }

  get animatesLights(): boolean {
    return this.bulbs.points.geometry.drawRange.count > 0 && !this.reducedMotion.matches
  }

  /** Запрашивает кадр для гирлянд, когда сцена неподвижна. */
  needsLightFrame(now: number, ambientOcclusion: boolean): boolean {
    const interval = ambientOcclusion ? AO_FRAME_INTERVAL : NORMAL_FRAME_INTERVAL
    return this.animatesLights && now - this.lastFrame >= interval
  }

  /** Откладывает пересчёт после изменения геометрии или положения мебели. */
  invalidateLayout(): void {
    this.layoutDirty = true
  }

  /** Перестраивает точки гирлянд и выбирает место для ёлки. */
  updateLayout(now: number, room: RoomManager | null, drawingMode = false): boolean {
    // При переключении чертежа обновляем декор сразу.
    if (drawingMode === this.drawingMode && (!this.layoutDirty || now < this.nextLayout)) return false
    this.drawingMode = drawingMode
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

    const treePosition = !drawingMode && room && floor?.parent && floor.geometry && room._wallsGroupSize.height >= TREE_HEIGHT
      ? findTreePosition(floor, activeWalls, room._roomTotalContant as THREE.Object3D[], this.lastTreePosition)
      : null
    const visibleWalls = activeWalls.filter(wall => wall.visible)
    const totalWidth = visibleWalls.reduce((width, wall) => width + wall.userData.dimensions[0], 0)
    const spacing = Math.max(WALL_BULB_SPACING, totalWidth / MAX_WALL_BULBS)

    for (const wall of visibleWalls) {
      const [width, height] = wall.userData.dimensions as number[]
      const bulbCount = Math.max(1, Math.floor(width / spacing))
      const endInset = Math.min(spacing / 2, width / 4)
      const garlandWidth = width - 2 * endInset
      // Число дуг ограничено плотностью лампочек, чтобы их форма оставалась видимой.
      const arcCount = Math.max(1, Math.min(
        Math.round(garlandWidth / WALL_GARLAND_ARC_WIDTH),
        Math.floor(bulbCount / 4),
      ))
      const sag = Math.min(WALL_GARLAND_MAX_SAG, height * 0.15, garlandWidth / arcCount * 0.29)
      const anchorY = height / 2 - Math.min(95, height / 5)
      getWallNormal(wall, normal)
      for (let i = 0; i < bulbCount && count < MAX_WALL_BULBS; i++) {
        const progress = bulbCount === 1 ? 0.5 : i / (bulbCount - 1)
        const x = (progress - 0.5) * garlandWidth
        // Каждый полупериод идёт от верхнего крепления вниз и обратно.
        const y = anchorY - sag * Math.abs(Math.sin(Math.PI * arcCount * progress))
        point.set(x, y, 0).applyMatrix4(wall.matrixWorld)
        positions.setXYZ(count, point.x, point.y, point.z)
        normals.setXYZ(count++, normal.x, normal.y, normal.z)
      }
    }

    const wallBulbCount = count
    // Ореол занимает последнюю точку. Индекс -1 скрывает его вместе с ёлкой.
    const starGlowIndex = points.material.uniforms.starGlowIndex
    starGlowIndex.value = -1
    const treeVisible = treePosition !== null
    if (treeVisible !== this.tree.visible || (treePosition && !this.tree.position.equals(treePosition))) {
      this.treeShadowDirty = true
    }
    this.tree.visible = treeVisible
    if (treePosition) {
      this.tree.position.copy(treePosition)
      this.lastTreePosition = this.tree.position
      for (let i = 0; i < TREE_BULBS; i++) {
        treeBulbOffset(i, point).add(treePosition)
        positions.setXYZ(count, point.x, point.y, point.z)
        normals.setXYZ(count++, 0, 0, 0)
      }
      starGlowIndex.value = count
      positions.setXYZ(count, treePosition.x, treePosition.y + TREE_STAR_Y, treePosition.z)
      normals.setXYZ(count++, 0, 0, 0)
    }

    points.geometry.setDrawRange(0, count)
    positions.needsUpdate = true
    normals.needsUpdate = true
    this.updateLightSources(wallBulbCount, starGlowIndex.value)
    return true
  }

  /** Распределяет источники по периметру и выделяет один для звезды. */
  private updateLightSources(wallBulbCount: number, starIndex: number): void {
    const { positions, normals } = this.bulbs
    const treeVisible = this.tree.visible
    const wallLightCount = Math.min(wallBulbCount, MAX_GARLAND_LIGHTS - Number(treeVisible))
    const wallNormal = new THREE.Vector3()

    this.lightSources.forEach((source, i) => {
      const { light } = source
      const onWall = i < wallLightCount
      light.visible = onWall || (treeVisible && i === wallLightCount)
      if (!light.visible) return

      source.bulbIndex = onWall
        ? Math.floor((i + 0.5) * wallBulbCount / wallLightCount)
        : starIndex
      light.position.fromBufferAttribute(positions, source.bulbIndex)
      if (onWall) {
        wallNormal.fromBufferAttribute(normals, source.bulbIndex)
        light.position.addScaledVector(wallNormal, WALL_LIGHT_OFFSET)
      } else {
        light.color.set(TREE_STAR_COLOR)
      }
      light.distance = onWall ? WALL_LIGHT_DISTANCE : STAR_LIGHT_DISTANCE
      light.intensity = onWall ? WALL_LIGHT_INTENSITY : STAR_LIGHT_INTENSITY
    })
  }

  /** Обновляет цвета лампочек и временно добавляет декор в сцену. */
  beginFrame(scene: THREE.Scene, renderer: THREE.WebGLRenderer, now: number, height: number): void {
    const time = this.animatesLights ? (now - this.startedAt) * 0.001 : 0
    const pixelRatio = renderer.getPixelRatio()
    const { uniforms } = this.bulbs.points.material
    uniforms.time.value = time
    uniforms.pixelRatio.value = pixelRatio
    uniforms.viewportHeight.value = height * pixelRatio
    this.lastFrame = now
    for (const { light, bulbIndex } of this.lightSources) {
      if (light.visible && bulbIndex !== uniforms.starGlowIndex.value) {
        updateBulbLightColor(light.color, bulbIndex, time)
      }
    }

    // Декор подключается после обхода объектов проекта и проверки изменений сцены.
    scene.add(this.group)
    if (this.treeShadowDirty) {
      renderer.shadowMap.needsUpdate = true
      this.treeShadowDirty = false
    }
  }

  /** Убирает декор после кадра, чтобы редактор работал с объектами проекта. */
  endFrame(): void {
    this.group.removeFromParent()
  }

  dispose(): void {
    this.group.removeFromParent()
    this.background.dispose()
    this.lightSources.forEach(({ light }) => light.dispose())
    this.tree.geometry.dispose()
    this.tree.material.forEach(material => material.dispose())
    for (const object of [this.treeContactShadow, this.treeGifts, this.bulbs.points]) {
      object.geometry.dispose()
      object.material.dispose()
    }
  }
}
