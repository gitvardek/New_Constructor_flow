import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

type Gift = {
  position: [x: number, y: number, z: number]
  size: [width: number, height: number, depth: number]
  rotation: number
  paper: string
  ribbon: string
  bow?: boolean
}

// Размеры и позиции в миллиметрах относительно основания ёлки.
const GIFTS: readonly Gift[] = [
  { position: [-247, 0, 166], size: [260, 155, 190], rotation: -0.12, paper: '#ce1729', ribbon: '#164b37', bow: false },
  { position: [-245, 157, 167], size: [140, 55, 112], rotation: 0.06, paper: '#245170', ribbon: '#d52a3b' },
  { position: [122, 0, 289], size: [245, 82, 146], rotation: 0.1, paper: '#24445a', ribbon: '#153e35', bow: false },
  { position: [123, 84, 284], size: [170, 114, 110], rotation: 0.04, paper: '#b71024', ribbon: '#12513d' },
  { position: [244, 0, -150], size: [235, 145, 176], rotation: -0.22, paper: '#174653', ribbon: '#c72b3d', bow: false },
  { position: [244, 147, -150], size: [136, 60, 100], rotation: -0.14, paper: '#bf2031', ribbon: '#216044' },
  { position: [-134, 0, -271], size: [195, 100, 143], rotation: 0.2, paper: '#d62732', ribbon: '#216044', bow: false },
  { position: [-134, 102, -271], size: [125, 66, 94], rotation: 0.28, paper: '#245170', ribbon: '#d52a3b' },
  { position: [318, 0, 113], size: [158, 123, 140], rotation: 0.18, paper: '#b71024', ribbon: '#205641' },
  { position: [-305, 0, -78], size: [135, 125, 125], rotation: -0.09, paper: '#214960', ribbon: '#cb2339' },
  { position: [65, 0, -310], size: [142, 97, 118], rotation: -0.19, paper: '#a81829', ribbon: '#24604f' },
  { position: [-135, 0, 370], size: [136, 85, 96], rotation: 0.17, paper: '#183f55', ribbon: '#c8283a' },
]

/** Собирает коробки, ленты и банты в один меш с цветами вершин. */
export const createTreeGifts = () => {
  const parts: THREE.BufferGeometry[] = []

  for (const { position, size, rotation, paper, ribbon, bow = true } of GIFTS) {
    const [width, height, depth] = size
    const ribbonWidth = Math.min(width, depth) * 0.17
    const ribbonThickness = 1.6

    /** Переносит деталь из координат коробки в координаты ёлки. */
    const add = (geometry: THREE.BufferGeometry, color: string, x: number, y: number, z: number) => {
      const part = geometry.index ? geometry.toNonIndexed() : geometry
      if (part !== geometry) geometry.dispose()

      part.translate(x, y, z).rotateY(rotation).translate(...position)
      const vertexCount = part.getAttribute('position').count
      const colors = new Float32Array(vertexCount * 3)
      const tint = new THREE.Color(color)
      for (let i = 0; i < vertexCount; i++) tint.toArray(colors, i * 3)
      part.setAttribute('color', new THREE.BufferAttribute(colors, 3))
      parts.push(part)
    }

    add(new RoundedBoxGeometry(width, height, depth, 1, 4), paper, 0, height / 2, 0)
    // Верхние полосы лежат на разной высоте, чтобы не мерцать на пересечении.
    add(new THREE.BoxGeometry(ribbonWidth, ribbonThickness, depth), ribbon, 0, height + 0.3, 0)
    add(new THREE.BoxGeometry(width, ribbonThickness, ribbonWidth), ribbon, 0, height + 0.65, 0)

    for (const side of [-1, 1]) {
      add(new THREE.BoxGeometry(ribbonThickness, height - 2, ribbonWidth), ribbon, side * width / 2, height / 2, 0)
      add(new THREE.BoxGeometry(ribbonWidth, height - 2, ribbonThickness), ribbon, 0, height / 2, side * depth / 2)

      if (bow) {
        const loopWidth = ribbonWidth * 0.83
        const loopHeight = ribbonWidth * 0.32
        const loop = new THREE.TorusGeometry(1, 0.18, 5, 14)
          .scale(loopWidth, loopHeight, ribbonWidth * 0.7)
          .rotateZ(side * 0.19)
        const tail = new THREE.BoxGeometry(ribbonWidth * 0.65, 2, ribbonWidth * 1.9)
          .rotateY(side * 0.48)
        add(loop, ribbon, side * loopWidth * 0.9, height + loopHeight + 3, 0)
        add(tail, ribbon, side * ribbonWidth * 0.46, height + 1.8, ribbonWidth * 0.68)
      }
    }

    if (bow) {
      add(new RoundedBoxGeometry(ribbonWidth * 0.8, 8, ribbonWidth * 0.6, 1, 2), ribbon, 0, height + 6, 0)
    }
  }

  const geometry = mergeGeometries(parts)
  parts.forEach(part => part.dispose())
  const gifts = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.56 }))
  gifts.castShadow = true
  gifts.receiveShadow = true
  return gifts
}
