import * as THREE from "three"

/**
 * Физические параметры поверхностей для MeshStandardMaterial / MeshPhysicalMaterial.
 *
 * Краска, ЛДСП, пластик, стекло и штукатурка — диэлектрики, у них metalness всегда 0.
 * С metalness > 0 поверхность перестаёт рассеивать свой цвет и окрашивается отражениями,
 * поэтому цветной фасад выглядит тёмным металлом.
 *
 * roughness по умолчанию у MeshStandardMaterial равен 1 — полностью матовая поверхность
 * без единого блика. Реальные ламинированные панели дают сатиновый блеск.
 */

type TSurfacePreset = {
    /** MeshPhysicalMaterial нужен только для лака (clearcoat): он дороже в шейдере */
    physical: boolean
    params: THREE.MeshPhysicalMaterialParameters
}

export const SURFACE_PRESETS = {
    /** Ламинированные панели: ЛДСП, МДФ в плёнке, HPL-столешницы — сатиновый блеск */
    panel: { physical: false, params: { metalness: 0, roughness: 0.55 } },
    /** Матовая эмаль */
    paintMatte: { physical: false, params: { metalness: 0, roughness: 0.5 } },
    /** Глянцевая эмаль: цветной слой под прозрачным лаком, резкие отражения даёт лак */
    paintGloss: { physical: true, params: { metalness: 0, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.03 } },
    /** Пластик: ножки, заглушки */
    plastic: { physical: false, params: { metalness: 0, roughness: 0.4 } },
    /** Металл: ручки, профили, техника */
    metal: { physical: false, params: { metalness: 1, roughness: 0.3 } },
    /** Стены: краска или штукатурка почти без блика */
    wall: { physical: false, params: { metalness: 0, roughness: 0.9 } },
    /** Пол: ламинат или плитка с лёгким бликом */
    floor: { physical: false, params: { metalness: 0, roughness: 0.7 } },
} satisfies Record<string, TSurfacePreset>

export type TSurfacePresetName = keyof typeof SURFACE_PRESETS

/**
 * Окружение для металла. Металл светится только отражением, а в панораме интерьера у горизонта
 * тёмные арки, и хромированная ручка выходит тёмно-серой. Поэтому мелкий металл (ручки, техника)
 * отражает яркую студию — приём предметной съёмки. Текстуру задаёт Environment
 */
const METAL_ENV_INTENSITY = 2.5
let metalIntensity = METAL_ENV_INTENSITY
let metalEnvMap: THREE.Texture | null = null

export const setMetalEnvironment = (texture: THREE.Texture | null): void => {
    metalEnvMap = texture
    metalIntensity = METAL_ENV_INTENSITY
}

export const setMetalEnvironmentScale = (scene: THREE.Scene, scale: number): void => {
    const intensity = METAL_ENV_INTENSITY * scale
    if (!metalEnvMap || intensity === metalIntensity) return
    metalIntensity = intensity

    // Обновляем и копии материалов, сохранившие студийную карту.
    const update = (material: THREE.Material) => {
        if (material instanceof THREE.MeshStandardMaterial && material.envMap === metalEnvMap) {
            material.envMapIntensity = intensity
        }
    }
    scene.traverse(object => {
        const material = (object as THREE.Mesh).material
        if (Array.isArray(material)) material.forEach(update)
        else if (material) update(material)
    })
}

const applyMetalEnvironment = (material: THREE.MeshStandardMaterial): void => {
    if (metalEnvMap) {
        material.envMap = metalEnvMap
        material.envMapIntensity = metalIntensity
    }
}

/** Материал по пресету поверхности; params дополняют и перекрывают параметры пресета */
export function createSurfaceMaterial(
    preset: TSurfacePresetName,
    params: THREE.MeshStandardMaterialParameters = {},
): THREE.MeshStandardMaterial {
    const { physical, params: base } = SURFACE_PRESETS[preset] as TSurfacePreset

    const material = physical
        ? new THREE.MeshPhysicalMaterial({ ...base, ...params })
        : new THREE.MeshStandardMaterial({ ...base, ...params } as THREE.MeshStandardMaterialParameters)

    if (preset === 'metal') {
        applyMetalEnvironment(material)
    }

    return material
}

/**
 * Имена материалов и изделий, по которым понятно, что это металл. Слово ищется с начала слова,
 * иначе «Остальное» совпало бы со «сталь». \b с кириллицей не работает, а lookbehind ломает
 * разбор модуля в Safari до 16.4, поэтому граница — начало строки или не-буква перед словом
 */
const METAL_NAME = /(?:^|[^a-z])(?:metal|steel|chrom|inox|alumin|brass|bronze|silver|nickel|gold(?!en))|(?:^|[^а-яё])(?:металл|стал[ьи]|нерж|хром|алюмин|латун|бронз|золот|серебр|никел)/i

export const isMetalName = (name: string | null | undefined): boolean =>
    !!name && METAL_NAME.test(name)

/**
 * Переводит блеск по Фонгу (shininess, 0..1000, в three.js по умолчанию 30) в roughness (0..1)
 * по соответствию экспоненты Блинна-Фонга и GGX: roughness = sqrt(2 / (shininess + 2))
 */
export const shininessToRoughness = (shininess: number | null | undefined): number => {
    const value = Number.isFinite(shininess) ? Math.max(0, shininess as number) : 30

    return Math.sqrt(2 / (value + 2))
}

/** Свойства, общие у MeshPhong/MeshLambert и MeshStandard: цвет, карты и их параметры */
const SHARED_MATERIAL_KEYS = [
    'color', 'map',
    'lightMap', 'lightMapIntensity',
    'aoMap', 'aoMapIntensity',
    'emissive', 'emissiveIntensity', 'emissiveMap',
    'bumpMap', 'bumpScale',
    'normalMap', 'normalMapType', 'normalScale',
    'displacementMap', 'displacementScale', 'displacementBias',
    'alphaMap', 'wireframe', 'flatShading', 'fog',
] as const

/**
 * Загрузчики DAE и FBX создают MeshPhong/MeshLambert. Такие материалы не видят
 * scene.environment: на глянце нет отражений, а белый specular из файла даёт от точечного
 * света засвеченное пятно. Переводим в MeshStandard с теми же цветом и картами.
 *
 * Металл в Phong ничем не отмечен, поэтому узнаём его по имени материала («Chrome»,
 * «Steel_brushed», «Нержавейка»). specularMap у MeshStandard нет, он теряется.
 * Прочие материалы возвращаются как есть
 */
export const toStandardMaterial = (material: THREE.Material): THREE.Material => {
    const isPhong = material instanceof THREE.MeshPhongMaterial

    if (!isPhong && !(material instanceof THREE.MeshLambertMaterial)) {
        return material
    }

    const standard = new THREE.MeshStandardMaterial()

    // Базовые свойства Material: имя, прозрачность, сторона, глубина, userData и т. д.
    THREE.Material.prototype.copy.call(standard, material)

    // Набор свойств у Phong и Lambert разный, поэтому копируем по именам как у словаря
    const source = material as unknown as Record<string, any>
    const target = standard as unknown as Record<string, any>

    for (const key of SHARED_MATERIAL_KEYS) {
        const value = source[key]

        if (value === undefined) {
            continue
        }

        if (value?.isColor || value?.isVector2) {
            target[key].copy(value)
        } else {
            target[key] = value
        }
    }

    standard.roughness = isPhong ? shininessToRoughness((material as THREE.MeshPhongMaterial).shininess) : 1
    standard.metalness = 0

    if (isMetalName(material.name)) {
        standard.metalness = 1
        applyMetalEnvironment(standard)
    }

    // Текстуры переходят в новый материал, освобождается только сам старый материал
    material.dispose()

    return standard
}

/** Переводит материалы всех мешей загруженной модели, см. toStandardMaterial */
export const convertModelMaterials = (root: THREE.Object3D): void => {
    root.traverse((child) => {
        const mesh = child as THREE.Mesh

        if (!mesh.isMesh) {
            return
        }

        mesh.material = Array.isArray(mesh.material)
            ? mesh.material.map(toStandardMaterial)
            : toStandardMaterial(mesh.material)
    })
}
