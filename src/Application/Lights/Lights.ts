
//@ts-nocheck
import * as THREE from "three"
import * as THREETypes from "@/types/types"
import { useEventBus } from '@/store/appliction/useEventBus';
import { useSceneState } from "@/store/appliction/useSceneState"
import { useRoomOptions } from "@/components/left-menu/option/roomOptions/useRoomOptons";
import { ILightDirection } from "@/types/interfases";
import { TQualityValue } from "@/types/types";
import { directionToVector } from "./lightDirection";

/** Качества, при которых тени считаются: на 'off' они выключены совсем */
type TShadowQuality = Exclude<TQualityValue, 'off'>

/**
 * Свет сцены. Основной мягкий свет даёт окружение (Environment.ts), здесь два источника:
 *
 * - направленный «ключевой» свет сверху-сбоку: объём и тени (под навесными шкафами, вокруг
 *   острова). Именно направленный, а не точечный: тень точечного — кубическая карта, шесть
 *   проходов по сцене, у направленного — один;
 * - полусферическая заливка, чтобы стороны, куда ключевой свет не попадает, не проваливались.
 *
 * Ползунки «Направленное» и «Основное освещение» и их значения в сохранённых проектах
 * остаются прежними (5 и 1.5); в интенсивность источников они переводятся коэффициентами
 */
export class AppLights {

    /**
     * Интенсивность = значение ползунка × коэффициент. Подобраны замером: с окружением
     * средняя яркость кадра та же, что у прежнего точечного света
     */
    static readonly KEY_SCALE = 0.5
    static readonly FILL_SCALE = 0.3

    /**
     * Когда пользователь отключает окружение, усиливаем направленный и полусферический свет.
     */
    static readonly KEY_SCALE_NO_ENV = 0.9
    static readonly FILL_SCALE_NO_ENV = 2.5

    /**
     * Размер карты теней по качеству и радиус размытия для VSM, в текселях. Радиус растёт
     * вместе с картой, поэтому мягкость края от качества не зависит — меняется только точность.
     * У PCF своей настройки размытия нет: там мягкость задана размером текселя
     */
    static readonly SHADOW_QUALITY: Record<TShadowQuality, { mapSize: number, radius: number }> = {
        low: { mapSize: 1024, radius: 6 },
        medium: { mapSize: 2048, radius: 6 },
        hight: { mapSize: 4096, radius: 12},
    }

    parent: THREETypes.TApplication
    eventsStore: ReturnType<typeof useEventBus> = useEventBus()
    sceneState: ReturnType<typeof useSceneState> = useSceneState()
    roomOptions: ReturnType<typeof useRoomOptions> = useRoomOptions()
    scene: THREE.Scene
    params: any

    private keyLight: THREE.DirectionalLight | null = null
    private fillLight: THREE.HemisphereLight | null = null
    private quality: TQualityValue
    /** Границы комнаты: по ним подгоняется камера тени при повороте света */
    private roomBox: THREE.Box3 = new THREE.Box3()

    private onQuality: (value: TQualityValue) => void
    private onToggleRefraction = () => this.applyIntensities()
    private onToggleShadow: (value: boolean) => void
    private onKeyPower: (value: number | string) => void
    private onFillPower: (value: number | string) => void
    private onLightDirection: (value: Partial<ILightDirection>) => void
    private onToggleSoftShadows: () => void

    constructor(parent: THREETypes.TApplication) {

        this.parent = parent
        this.scene = parent.scene

        this.params = this.sceneState.getStartLightsData
        this.quality = this.sceneState.getVisualSettings.quality

        this.vueEvents()
    }

    setLight(position: { [key: string]: number } | any, lightCount: number, wallsGroup: THREE.Object3D) {

        this.removeLights()

        if (lightCount === 0) {
            return
        }

        this.quality = this.sceneState.getVisualSettings.quality
        this.roomBox = new THREE.Box3().setFromObject(wallsGroup)

        this.keyLight = this.createKeyLight()
        this.fillLight = new THREE.HemisphereLight(
            new THREE.Color('rgb(228, 228, 228)'), // Цвет неба
            new THREE.Color('rgb(175, 175, 175)'), // Цвет земли
            Number(this.roomOptions.getAmbientLightRange) * this.fillScale
        )

        this.scene.add(this.fillLight)
        this.toggleShadow(this.roomOptions.getShadowValue)
    }

    private createKeyLight(): THREE.DirectionalLight {
        const light = new THREE.DirectionalLight(
            this.params.pointLight.color,
            Number(this.roomOptions.getPointLightRange) * this.keyScale
        )

        // bias в долях глубины, normalBias — сдвиг вдоль нормали в мм: убирают «рябь» самозатенения
        light.shadow.bias = -0.0005
        light.shadow.normalBias = 2


        this.scene.add(light, light.target)

        this.placeKeyLight(light)
        this.applyShadowQuality(light)

        return light
    }

    /** Ставит источник над комнатой по азимуту и высоте из параметров проекта */
    private placeKeyLight(light: THREE.DirectionalLight) {
        const room = this.roomBox
        const isEmpty = room.isEmpty()

        const center = isEmpty ? new THREE.Vector3() : room.getCenter(new THREE.Vector3())
        const radius = isEmpty ? 5000 : room.getSize(new THREE.Vector3()).length() * 0.5
        const direction = directionToVector(this.sceneState.getLightDirection)

        light.position.copy(center).addScaledVector(direction, radius * 2)
        light.target.position.copy(center)

        if (!isEmpty) {
            this.fitShadowCamera(light, room)
        }
    }

    /** Свет повернули в панели: пересобираем позицию и камеру тени */
    setLightDirection() {
        if (!this.keyLight) {
            return
        }

        this.placeKeyLight(this.keyLight)
        this.requestShadowUpdate()
    }

    /**
     * Ортокамера тени подгоняется под углы комнаты в пространстве света: вся карта теней
     * тратится на комнату, и тень не обрезается у дальних стен
     */
    private fitShadowCamera(light: THREE.DirectionalLight, room: THREE.Box3) {
        const MARGIN = 50
        const camera = light.shadow.camera
        const bounds = new THREE.Box3()
        const corner = new THREE.Vector3()

        camera.position.copy(light.position)
        camera.lookAt(light.target.position)
        camera.updateMatrixWorld()

        for (const x of [room.min.x, room.max.x]) {
            for (const y of [room.min.y, room.max.y]) {
                for (const z of [room.min.z, room.max.z]) {
                    bounds.expandByPoint(corner.set(x, y, z).applyMatrix4(camera.matrixWorldInverse))
                }
            }
        }

        camera.left = bounds.min.x - MARGIN
        camera.right = bounds.max.x + MARGIN
        camera.bottom = bounds.min.y - MARGIN
        camera.top = bounds.max.y + MARGIN
        // Камера смотрит вдоль -Z, поэтому ближняя граница — это наибольший z
        camera.near = Math.max(1, -bounds.max.z - MARGIN)
        camera.far = -bounds.min.z + MARGIN
        camera.updateProjectionMatrix()
    }

    private applyShadowQuality(light: THREE.DirectionalLight) {
        const { mapSize, radius } = AppLights.SHADOW_QUALITY[this.quality as TShadowQuality] ?? AppLights.SHADOW_QUALITY.medium

        light.shadow.mapSize.set(mapSize, mapSize)
        // PCF эти настройки не использует
        light.shadow.radius = radius
        light.shadow.blurSamples = 16

        // Карты под старый размер пересоздаются при следующем рендере теней
        light.shadow.dispose()
        light.shadow.map = null
        light.shadow.mapPass = null

        this.requestShadowUpdate()
    }

    /** Карта теней обновляется при следующем кадре */
    private requestShadowUpdate() {
        const renderer = this.parent._renderer

        if (renderer) {
            renderer.shadowMap.needsUpdate = true
        }
        this.parent._renderClass?.requestRender()
    }

    private removeLights() {
        if (this.keyLight) {
            this.scene.remove(this.keyLight, this.keyLight.target)
            this.keyLight.dispose()
            this.keyLight = null
        }

        if (this.fillLight) {
            this.scene.remove(this.fillLight)
            this.fillLight.dispose()
            this.fillLight = null
        }
    }

    setQuality(value: TQualityValue) {
        if (value !== 'off' && !AppLights.SHADOW_QUALITY[value]) {
            throw new Error(`Unsupported light type: ${value}`);
        }

        this.quality = value

        if (this.keyLight) {
            this.applyShadowQuality(this.keyLight)
        }

        this.toggleShadow(this.roomOptions.getShadowValue)
    }

    toggleShadow(value: boolean) {
        if (!this.keyLight) {
            return
        }

        this.keyLight.castShadow = value && this.quality !== 'off'
        this.requestShadowUpdate()
    }

    private get keyScale(): number {
        return this.roomOptions.getRefractionValue ? AppLights.KEY_SCALE : AppLights.KEY_SCALE_NO_ENV
    }

    private get fillScale(): number {
        return this.roomOptions.getRefractionValue ? AppLights.FILL_SCALE : AppLights.FILL_SCALE_NO_ENV
    }

    /** Пересчитывает яркость обоих источников из ползунков панели */
    private applyIntensities() {
        this.changePointLightPower(this.roomOptions.getPointLightRange)
        this.changeAmbientLightPower(this.roomOptions.getAmbientLightRange)
    }

    changePointLightPower(value: number | string) {
        if (this.keyLight) {
            this.keyLight.intensity = Number(value) * this.keyScale
        }
    }

    changeAmbientLightPower(value: number | string) {
        if (this.fillLight) {
            this.fillLight.intensity = Number(value) * this.fillScale
        }
    }

    vueEvents() {
        this.onQuality = (value) => {
            this.setQuality(value)
        }
        this.onToggleShadow = (value) => {
            this.toggleShadow(value)
        }
        this.onKeyPower = (value) => {
            this.changePointLightPower(value)
        }
        this.onFillPower = (value) => {
            this.changeAmbientLightPower(value)
        }
        // Сами углы уже лежат в параметрах проекта, отсюда берём только сигнал
        this.onLightDirection = () => {
            this.setLightDirection()
        }

        // У VSM и PCF разный формат карты теней, поэтому её надо пересоздать
        this.onToggleSoftShadows = () => {
            if (this.keyLight) {
                this.applyShadowQuality(this.keyLight)
            }
        }

        this.eventsStore.on('A:Quality', this.onQuality)
        this.eventsStore.on('A:ToggleRefraction', this.onToggleRefraction)
        this.eventsStore.on('A:ToggleShadow', this.onToggleShadow)
        this.eventsStore.on('A:ChangePointLightPower', this.onKeyPower)
        this.eventsStore.on('A:ChangeAmbientLightPower', this.onFillPower)
        this.eventsStore.on('A:ChangeLightDirection', this.onLightDirection)
        this.eventsStore.on('A:ToggleSoftShadows', this.onToggleSoftShadows)
    }

    dispose() {
        this.eventsStore.off('A:Quality', this.onQuality)
        this.eventsStore.off('A:ToggleRefraction', this.onToggleRefraction)
        this.eventsStore.off('A:ToggleShadow', this.onToggleShadow)
        this.eventsStore.off('A:ChangePointLightPower', this.onKeyPower)
        this.eventsStore.off('A:ChangeAmbientLightPower', this.onFillPower)
        this.eventsStore.off('A:ChangeLightDirection', this.onLightDirection)
        this.eventsStore.off('A:ToggleSoftShadows', this.onToggleSoftShadows)

        this.removeLights()
    }
}
