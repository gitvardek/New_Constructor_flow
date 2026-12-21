
//@ts-nocheck

import * as THREE from "three"
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js"
import { RGBELoader } from "three/examples/jsm/loaders/RGBELoader.js"
import * as THREETypes from "@/types/types"

import { useEventBus } from '@/store/appliction/useEventBus';
import { useRoomOptions } from '@/components/left-menu/option/roomOptions/useRoomOptons';
import { useSceneState } from '@/store/appliction/useSceneState';
import { DEFAULT_ENVIRONMENT_INTENSITY } from "./lightDirection";
import { setMetalEnvironment, setMetalEnvironmentScale } from "../Meshes/Utils/materialPresets";

/**
 * Панорама интерьера для отражений: светлый лофт с окнами, цветонейтральный, чтобы не окрашивать
 * фасады. Poly Haven, «Studio Small 08», лицензия CC0.
 */
const ENVIRONMENT_HDR = `${import.meta.env.BASE_URL}environmentMap/studio_small_08_1k.hdr`

/**
 * Переключатель «Отражение» подключает HDR-окружение сцены для PBR-материалов.
 * Направленный и полусферический свет компенсируют его вклад, когда оно выключено.
 *
 * Пока грузится HDR, окружение создаётся из процедурной студии RoomEnvironment.
 * В ней нет изображения — это коробка со светящимися панелями, и на зеркальном стекле
 * (варочная панель, глянец) видно одно белое пятно. Поэтому после загрузки сцену освещает
 * фотопанорама интерьера, а студия остаётся запасным вариантом, если панорама не загрузилась.
 *
 * Студия не удаляется и после загрузки панорамы: её отражает металл (см. setMetalEnvironment)
 */
export class Environment {

    /**
     * Источники светят по-разному, поэтому интенсивность умножается на коэффициент источника:
     * он подобран замером так, чтобы средняя яркость кадра со студией и с панорамой совпадала
     */
    static readonly STUDIO_SCALE = 1
    static readonly PANORAMA_SCALE = 1.25

    parent: THREETypes.TApplication
    eventsStore: ReturnType<typeof useEventBus> = useEventBus()
    scene: THREE.Scene

    private pmremGenerator: THREE.PMREMGenerator | null = null
    private studioTarget: THREE.WebGLRenderTarget | null = null
    private panoramaTarget: THREE.WebGLRenderTarget | null = null
    private texture: THREE.Texture | null = null
    private sourceScale: number = Environment.STUDIO_SCALE
    private enabled = useRoomOptions().getRefractionValue
    private disposed: boolean = false
    private onToggleRefraction = (value: boolean) => this.toggleRefraction(value)
    private onIntensity = () => this.applyIntensity()
    private onLoad = () => {
        this.toggleRefraction(this.sceneState.getVisualSettings.refraction)
        this.applyRotation()
    }
    private onRotation: () => void

    sceneState: ReturnType<typeof useSceneState> = useSceneState()

    constructor(parent: THREETypes.TApplication) {

        this.parent = parent
        this.scene = this.parent.scene

        // Сам угол лежит в параметрах проекта, отсюда берём только сигнал
        this.onRotation = () => {
            this.applyRotation()
        }

        this.pmremGenerator = new THREE.PMREMGenerator(this.parent._renderer)

        this.setStudio()
        this.applyRotation()
        this.loadPanorama()
        this.addVueEvents()
    }

    /**
     * Поворот панорамы вокруг вертикальной оси. Отражения на глянце и в стекле разворачиваются
     * вслед за ним, поэтому окна панорамы можно увести из кадра или, наоборот, подставить
     * под фасады. На освещение влияет слабо: панорама почти равномерная
     */
    private applyRotation() {
        const azimuth = THREE.MathUtils.degToRad(this.sceneState.getEnvironmentRotation)

        this.scene.environmentRotation.set(0, azimuth, 0)
        this.parent._renderClass?.requestRender()
    }

    private setStudio() {
        const roomEnvironment = new RoomEnvironment()

        // sigma размывает источники студии, чтобы блики на глянце были мягкими, а не точками
        this.studioTarget = this.pmremGenerator!.fromScene(roomEnvironment, 0.04)
        roomEnvironment.dispose()

        setMetalEnvironment(this.studioTarget.texture)
        this.useSource(this.studioTarget.texture, Environment.STUDIO_SCALE)
    }

    private loadPanorama() {
        new RGBELoader().load(
            ENVIRONMENT_HDR,
            (texture: THREE.DataTexture) => {
                // Сцену могли закрыть, пока файл грузился
                if (this.disposed) {
                    texture.dispose()
                    return
                }

                texture.mapping = THREE.EquirectangularReflectionMapping
                this.panoramaTarget = this.pmremGenerator!.fromEquirectangular(texture)
                this.useSource(this.panoramaTarget.texture, Environment.PANORAMA_SCALE)

                texture.dispose()
                this.disposeGenerator()
            },
            undefined,
            (error: unknown) => {
                // Остаёмся на студии: сцена освещена, пропадает только рисунок в отражениях
                console.warn('Не удалось загрузить панораму окружения, используется студия:', error)
                this.disposeGenerator()
            }
        )
    }

    private useSource(texture: THREE.Texture, scale: number) {
        this.texture = texture
        this.sourceScale = scale
        this.applyIntensity()
    }

    private applyIntensity() {
        this.scene.environment = this.enabled ? this.texture : null
        const intensity = this.sceneState.getEnvironmentIntensity
        this.scene.environmentIntensity = intensity * this.sourceScale
        // Металл отражает студию даже при отключённой панораме.
        setMetalEnvironmentScale(this.scene, this.enabled ? intensity / DEFAULT_ENVIRONMENT_INTENSITY : 1)
        this.parent._renderClass?.requestRender()
    }

    toggleRefraction(value: boolean) {
        this.enabled = value
        this.applyIntensity()
    }

    private disposeGenerator() {
        this.pmremGenerator?.dispose()
        this.pmremGenerator = null
    }

    addVueEvents() {
        this.eventsStore.on('A:ToggleRefraction', this.onToggleRefraction)
        this.eventsStore.on('A:ChangeEnvironmentRotation', this.onRotation)
        this.eventsStore.on('A:ChangeEnvironmentIntensity', this.onIntensity)
        this.eventsStore.on('A:Load', this.onLoad)
    }

    dispose() {
        this.disposed = true
        this.eventsStore.off('A:ToggleRefraction', this.onToggleRefraction)
        this.eventsStore.off('A:ChangeEnvironmentRotation', this.onRotation)
        this.eventsStore.off('A:ChangeEnvironmentIntensity', this.onIntensity)
        this.eventsStore.off('A:Load', this.onLoad)

        if (this.scene.environment === this.texture) {
            this.scene.environment = null
        }

        setMetalEnvironment(null)

        this.studioTarget?.dispose()
        this.panoramaTarget?.dispose()
        this.studioTarget = null
        this.panoramaTarget = null
        this.texture = null
        this.disposeGenerator()
    }
}
