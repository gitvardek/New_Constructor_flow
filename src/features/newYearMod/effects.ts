import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export const TREE_RADIUS = 460
export const TREE_HEIGHT = 1780
export const TREE_BULBS = 48
export const MAX_WALL_BULBS = 384

export function createBulbs() {
  const capacity = TREE_BULBS + MAX_WALL_BULBS
  const positions = new THREE.Float32BufferAttribute(new Float32Array(capacity * 3), 3)
  const normals = new THREE.Float32BufferAttribute(new Float32Array(capacity * 3), 3)
  positions.setUsage(THREE.DynamicDrawUsage)
  normals.setUsage(THREE.DynamicDrawUsage)
  const geometry = new THREE.BufferGeometry()
    .setAttribute('position', positions)
    .setAttribute('wallNormal', normals)
  geometry.setDrawRange(0, 0)
  const material = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, viewportHeight: { value: 1 }, pixelRatio: { value: 1 } },
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      attribute vec3 wallNormal;
      uniform float time;
      uniform float viewportHeight;
      uniform float pixelRatio;
      varying vec3 bulbColor;

      void main() {
        vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
        vec3 viewNormal = mat3(modelViewMatrix) * wallNormal;
        if (dot(viewNormal, -viewPosition.xyz) < 0.0) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          gl_PointSize = 1.0;
          return;
        }

        viewPosition.xyz -= normalize(viewPosition.xyz) * 10.0;
        gl_Position = projectionMatrix * viewPosition;
        float diameter = 54.0 * projectionMatrix[1][1] * viewportHeight * 0.5 / max(gl_Position.w, 1.0);
        gl_PointSize = clamp(diameter, 4.0 * pixelRatio, 22.0 * pixelRatio);

        float phase = time * 0.58 + float(gl_VertexID) * 2.39996;
        bulbColor = 0.53 + 0.47 * cos(phase + vec3(0.0, 2.0944, 4.1888));
      }
    `,
    fragmentShader: `
      varying vec3 bulbColor;

      void main() {
        float radius = length(gl_PointCoord - 0.5) * 2.0;
        float glow = (1.0 - smoothstep(0.10, 0.93, radius)) * 0.48;
        float glass = 1.0 - smoothstep(0.29, 0.45, radius);
        float core = 1.0 - smoothstep(0.06, 0.30, radius);
        gl_FragColor = vec4(mix(bulbColor, vec3(1.0), core * 0.75), max(glass, glow));
        #include <colorspace_fragment>
      }
    `,
  })

  const points = new THREE.Points(geometry, material)
  points.frustumCulled = false
  return { points, positions, normals }
}

export function createTree() {
  const parts: THREE.BufferGeometry[] = []
  const color = new THREE.Color()

  function add(geometry: THREE.BufferGeometry, tint: string, y: number, angle = 0) {
    const part = geometry.index ? geometry.toNonIndexed() : geometry
    if (part !== geometry) geometry.dispose()
    part.rotateY(angle).translate(0, y, 0)
    const normals = part.getAttribute('normal')
    const positions = part.getAttribute('position')
    const colors = new Float32Array(normals.count * 3)

    for (let i = 0; i < normals.count; i++) {
      const light = THREE.MathUtils.clamp(0.75 + normals.getX(i) * 0.15 + normals.getY(i) * 0.15 + normals.getZ(i) * 0.15, 0.52, 1)
      color.set(tint).multiplyScalar(light + (positions.getY(i) - y) * 0.00015)
      color.toArray(colors, i * 3)
    }

    part.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    parts.push(part)
  }

  add(new THREE.CylinderGeometry(82, 110, 270, 8), '#68473d', 135)
  add(new THREE.ConeGeometry(TREE_RADIUS, 820, 12), '#146046', 640)
  add(new THREE.ConeGeometry(370, 760, 12), '#1b7353', 890, 0.19)
  add(new THREE.ConeGeometry(278, 675, 12), '#218260', 1110)
  add(new THREE.ConeGeometry(178, 555, 12), '#2c906a', 1320, 0.19)

  const star = new THREE.Shape()
  for (let i = 0; i < 10; i++) {
    const angle = Math.PI / 2 + i * Math.PI / 5
    const radius = i % 2 === 0 ? 105 : 47
    const x = Math.cos(angle) * radius
    const y = Math.sin(angle) * radius
    if (i === 0) star.moveTo(x, y)
    else star.lineTo(x, y)
  }
  star.closePath()
  add(new THREE.ExtrudeGeometry(star, { depth: 25, bevelEnabled: false }).translate(0, 0, -12.5), '#ffc655', TREE_HEIGHT - 105)

  const geometry = mergeGeometries(parts)
  parts.forEach(part => part.dispose())
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }))
  mesh.visible = false
  return mesh
}

export function treeBulbOffset(index: number, target: THREE.Vector3): THREE.Vector3 {
  const fraction = index / (TREE_BULBS - 1)
  const y = 247 + fraction * 1230
  const angle = fraction * Math.PI * 12
  // Спираль проходит снаружи ярусов и повторяет их сужение.
  const radius = Math.max(
    TREE_RADIUS * (1 - (y - 230) / 820),
    y >= 510 ? 370 * (1 - (y - 510) / 760) : 0,
    y >= 772.5 ? 278 * (1 - (y - 772.5) / 675) : 0,
    y >= 1042.5 ? 178 * (1 - (y - 1042.5) / 555) : 0,
  ) + 13
  return target.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius)
}
