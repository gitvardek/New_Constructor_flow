import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export const TREE_RADIUS = 460
export const TREE_HEIGHT = 1780
export const TREE_BULBS = 148
export const MAX_WALL_BULBS = 384
const STAR_RADIUS = 105
// Высота центра звезды от основания ёлки, мм.
export const TREE_STAR_Y = TREE_HEIGHT - STAR_RADIUS
export const TREE_STAR_COLOR = '#ffd17c'

// Скорость смены оттенка и разница фаз между лампочками.
const COLOR_SPEED = 5.1
const BULB_PHASE_STEP = 2.39996
const GREEN_PHASE = 2.0944
const BLUE_PHASE = 4.1888

/** Синхронизирует цвет источника света с оттенком лампочки в шейдере. */
export const updateBulbLightColor = (color: THREE.Color, bulbIndex: number, time: number): void => {
  const phase = time * COLOR_SPEED + bulbIndex * BULB_PHASE_STEP
  color.setRGB(
    0.53 + 0.47 * Math.cos(phase),
    0.53 + 0.47 * Math.cos(phase + GREEN_PHASE),
    0.53 + 0.47 * Math.cos(phase + BLUE_PHASE),
  )
}

/** Собирает лампочки и ореол звезды в одном объекте Points. */
export const createBulbs = () => {
  const capacity = TREE_BULBS + MAX_WALL_BULBS + 1
  const positions = new THREE.Float32BufferAttribute(new Float32Array(capacity * 3), 3)
  // Нормали стен скрывают лампочки при взгляде с обратной стороны.
  const normals = new THREE.Float32BufferAttribute(new Float32Array(capacity * 3), 3)
  positions.setUsage(THREE.DynamicDrawUsage)
  normals.setUsage(THREE.DynamicDrawUsage)
  const geometry = new THREE.BufferGeometry()
    .setAttribute('position', positions)
    .setAttribute('wallNormal', normals)
  geometry.setDrawRange(0, 0)
  const material = new THREE.ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      viewportHeight: { value: 1 },
      pixelRatio: { value: 1 },
      starGlowIndex: { value: -1 },
      starColor: { value: new THREE.Color(TREE_STAR_COLOR) },
    },
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      attribute vec3 wallNormal;
      uniform float time;
      uniform float viewportHeight;
      uniform float pixelRatio;
      uniform int starGlowIndex;
      varying vec3 bulbColor;
      varying float starGlow;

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
        starGlow = gl_VertexID == starGlowIndex ? 1.0 : 0.0;
        float diameter = mix(74.0, 570.0, starGlow) * projectionMatrix[1][1] * viewportHeight * 0.5 / max(gl_Position.w, 1.0);
        gl_PointSize = clamp(diameter, 5.0 * pixelRatio, mix(28.0, 96.0, starGlow) * pixelRatio);

        float phase = time * ${COLOR_SPEED} + float(gl_VertexID) * ${BULB_PHASE_STEP};
        bulbColor = 0.53 + 0.47 * cos(phase + vec3(0.0, ${GREEN_PHASE}, ${BLUE_PHASE}));
      }
    `,
    fragmentShader: `
      uniform vec3 starColor;
      varying vec3 bulbColor;
      varying float starGlow;

      void main() {
        float radius = length(gl_PointCoord - 0.5) * 2.0;
        if (starGlow > 0.5) {
          float halo = 1.0 - smoothstep(0.12, 1.0, radius);
          gl_FragColor = vec4(starColor * 1.4, halo * halo * 0.68);
        } else {
          float glow = (1.0 - smoothstep(0.18, 0.99, radius)) * 0.62;
          float glass = 1.0 - smoothstep(0.32, 0.52, radius);
          float core = 1.0 - smoothstep(0.08, 0.34, radius);
          vec3 haloColor = bulbColor * 1.25 + vec3(0.04);
          gl_FragColor = vec4(mix(haloColor, vec3(1.4), core * 0.72), max(glass, glow));
        }
        #include <colorspace_fragment>
      }
    `,
  })

  const points = new THREE.Points(geometry, material)
  points.frustumCulled = false
  return { points, positions, normals }
}

/** Собирает ёлку в один меш с отдельным светящимся материалом звезды. */
export const createTree = () => {
  const parts: THREE.BufferGeometry[] = []
  const color = new THREE.Color()

  const add = (geometry: THREE.BufferGeometry, tint: string, y: number, angle = 0) => {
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
    return positions.count
  }

  add(new THREE.CylinderGeometry(82, 110, 270, 8), '#68473d', 135)
  add(new THREE.ConeGeometry(TREE_RADIUS, 820, 12), '#146046', 640)
  add(new THREE.ConeGeometry(370, 760, 12), '#1b7353', 890, 0.19)
  add(new THREE.ConeGeometry(278, 675, 12), '#218260', 1110)
  add(new THREE.ConeGeometry(178, 555, 12), '#2c906a', 1320, 0.19)

  const star = new THREE.Shape()
  for (let i = 0; i < 10; i++) {
    const angle = Math.PI / 2 + i * Math.PI / 5
    const radius = i % 2 === 0 ? STAR_RADIUS : 47
    const x = Math.cos(angle) * radius
    const y = Math.sin(angle) * radius
    if (i === 0) star.moveTo(x, y)
    else star.lineTo(x, y)
  }
  star.closePath()
  const starVertexCount = add(
    new THREE.ExtrudeGeometry(star, { depth: 25, bevelEnabled: false }).translate(0, 0, -12.5),
    TREE_STAR_COLOR,
    TREE_STAR_Y,
  )

  const geometry = mergeGeometries(parts)
  parts.forEach(part => part.dispose())
  const starStart = geometry.getAttribute('position').count - starVertexCount // Первая вершина звезды в общей геометрии.
  geometry.addGroup(0, starStart, 0)
  geometry.addGroup(starStart, starVertexCount, 1)
  const mesh = new THREE.Mesh(geometry, [
    new THREE.MeshStandardMaterial({ vertexColors: true, toneMapped: false }),
    new THREE.MeshStandardMaterial({
      color: '#b36510',
      emissive: TREE_STAR_COLOR,
      emissiveIntensity: 1.15,
      toneMapped: false,
    }),
  ])
  mesh.castShadow = true
  mesh.visible = false
  return mesh
}

/** Создаёт мягкую тень у основания, видимую при любом качестве теней сцены. */
export const createTreeContactShadow = () => {
  const diameter = (TREE_RADIUS + 60) * 2
  const geometry = new THREE.PlaneGeometry(diameter, diameter).rotateX(-Math.PI / 2)
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    vertexShader: `
      varying vec2 shadowUv;
      void main() {
        shadowUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 shadowUv;
      void main() {
        float distanceFromCenter = length(shadowUv * 2.0 - 1.0);
        float opacity = (1.0 - smoothstep(0.06, 1.0, distanceFromCenter)) * 0.32;
        gl_FragColor = vec4(0.0, 0.0, 0.0, opacity);
      }
    `,
  })
  return new THREE.Mesh(geometry, material)
}

/** Записывает положение лампочки относительно основания ёлки. */
export const treeBulbOffset = (index: number, target: THREE.Vector3): THREE.Vector3 => {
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
