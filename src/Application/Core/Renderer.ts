//@ts-nocheck
import * as THREE from "three"
import * as THREETypes from "@/types/types"

import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js'

import { Sizes } from "../Utils/Sizes"
import { useEventBus } from '@/store/appliction/useEventBus';
import { useMenuStore } from "@/store/appStore/useMenuStore";
import { useSceneState } from "@/store/appliction/useSceneState";
import { useRoomOptions } from "@/components/left-menu/option/roomOptions/useRoomOptons";
import { getToneMappingExposure, normalizeToneMapping } from "./toneMapping";
import { PostProcessing } from "./PostProcessing";
import { NewYearMod } from "@/features/newYearMod/NewYearMod";
import { TCameraState, TSceneSignature, createCameraState, createSceneSignature, getSceneSignature, hasCameraMoved, saveCameraState } from "./renderSignature";

export class Renderer {

    /**
     * Тип карты теней задаёт переключатель «Мягкие тени» в панели.
     *
     * PCF считает видимость выборками: край резче, зато без артефактов. VSM хранит тень как
     * среднее и дисперсию глубины — край мягче, но внутри тени от близкого к стене шкафа
     * может появиться размытое светлое пятно (протекание света). Это свойство метода,
     * настройками оно не лечится, поэтому по умолчанию включён PCF
     */
    static readonly SHADOW_MAP_TYPES = {
        soft: THREE.VSMShadowMap,
        sharp: THREE.PCFSoftShadowMap,
    }

    parent: THREETypes.TApplication
    /** Глобальное хранилище Events */
    eventBus: ReturnType<typeof useEventBus> = useEventBus()
    menuStore: ReturnType<typeof useMenuStore> = useMenuStore()
    sceneState: ReturnType<typeof useSceneState> = useSceneState()
    roomOptions: ReturnType<typeof useRoomOptions> = useRoomOptions()
    sizes: Sizes
    canvas: HTMLElement
    camera: THREE.Camera | null = null
    scene: THREE.Scene | null = null

    instance: THREE.WebGLRenderer | any
    labelRenderer: CSS2DRenderer = new CSS2DRenderer();
    labelPool: CSS2DObject[] = [];
    maxPoolSize: number = 1000
    labelCullingThreshold: number = 10000;
    antialiasing: boolean
    rulerVisible: boolean = true
    private newYearMod: NewYearMod | null = null

    postProcessing: PostProcessing | null = null
    quality: THREETypes.TQualityValue = 'off'

    onSetQuality: (value: string) => void
    onSetToneMapping: (value: number) => void
    onLoadVisualSettings = () => {
        this.setQuality(this.sceneState.getVisualSettings.quality)
        this.setToneMapping(this.sceneState.getToneMapping)
    }
    onToggleAmbientOcclusion: (() => void) | null = null
    onToggleSoftShadows: (() => void) | null = null
    onToggleRulerVisibility = (value: boolean) => {
        this.rulerVisible = value
        this.requestRender()
    }
    onResourceLoaded: (() => void) | null = null

    constructor(parent: THREETypes.TApplication) {

        this.antialiasing = true
        this.parent = parent

        this.sizes = parent._sizes
        this.canvas = parent._canvas
        this.scene = parent._scene
        this.camera = parent._camera

        this.setInstance();
        this.setLableRenderer()
        this.setQuality(this.sceneState.getVisualSettings.quality)
        this.vueEvents()

    }

    get _instance() {
        return this.instance
    }

    /** Переключает декор и прозрачность WebGL-канваса для GIF-фона. */
    setNewYearMode(enabled: boolean) {
        if (enabled === Boolean(this.newYearMod)) return

        if (enabled) {
            this.newYearMod = new NewYearMod(this.canvas)
        } else {
            this.instance.shadowMap.needsUpdate = true
            this.newYearMod.dispose()
            this.newYearMod = null
        }
        this.postProcessing?.setTransparentBackground(enabled)
        this.requestRender()
    }

    /** Рисует слой снега под WebGL-кадром при экспорте PNG. */
    paintSnowBackground(context: CanvasRenderingContext2D, width: number, height: number) {
        this.newYearMod?.background.paint(context, width, height, this.instance.getPixelRatio())
    }

    /** Рендерит превью пресета и помечает карту теней для следующего кадра. */
    renderWithoutNewYearDecorations() {
        const shadowMap = this.instance.shadowMap
        const refreshTreeShadow = shadowMap.enabled && this.newYearMod?.hasTree
        if (refreshTreeShadow) shadowMap.needsUpdate = true

        try {
            this.instance.render(this.scene, this.camera)
        } finally {
            if (refreshTreeShadow) {
                shadowMap.needsUpdate = true
                this.requestRender()
            }
        }
    }

    setInstance() {

        if (this.instance) {
            try {
                if (this.canvas.contains(this.instance.domElement)) {
                    this.canvas.removeChild(this.instance.domElement);
                }

                // Безопасно освобождаем ресурсы старого рендерера
                if (typeof this.instance.dispose === 'function') {
                    try {
                        this.instance.dispose();
                    } catch (error) {
                        console.warn('Ошибка при dispose старого рендерера:', error);
                    }
                }
            } catch (error) {
                console.warn('Ошибка при очистке старого рендерера:', error);
            }
        }

        try {
            this.instance = new THREE.WebGLRenderer({
                alpha: true,
                antialias: this.antialiasing,
                preserveDrawingBuffer: true
            });

            this.instance.outputColorSpace = THREE.SRGBColorSpace;
            this.instance.setSize(this.sizes.width, this.sizes.height);
            this.instance.setPixelRatio(this.sizes.pixelRatio);
            // this.instance.logarithmicDepthBuffer = true
            // Карта теней обновляется при изменении сцены и по запросу источника света.
            this.instance.shadowMap.autoUpdate = false;
            this.canvas.appendChild(this.instance.domElement)

            this.instance.shadowMap.enabled = this.quality !== 'off';
            this.instance.shadowMap.type = this.shadowMapType;

            // Режим берём из параметров проекта: у нового это режим по умолчанию, у сохранённого — свой
            this.setToneMapping(this.sceneState.getToneMapping);

            this.setCamera(this.camera)

        } catch (error) {
            console.error('Ошибка при создании нового WebGL рендерера:', error);
        }

    }

    setCamera(camera: THREE.Camera) {
        this.camera = camera
        this.postProcessing?.dispose()
        this.postProcessing = new PostProcessing(this.instance, this.scene, camera, this.sizes)
        this.postProcessing.setTransparentBackground(Boolean(this.newYearMod))
        this.applyAmbientOcclusion()
        this.requestRender()
    }

    // Принимает константу тонового отображения three.js; неизвестное значение
    // приводится к режиму по умолчанию. Экспозиция своя у каждого режима
    public setToneMapping(value: number) {
        if (!this.instance) return

        this.instance.toneMapping = normalizeToneMapping(value);
        this.instance.toneMappingExposure = getToneMappingExposure(value);
        this.requestRender();
    }

    setLableRenderer() {
        this.labelRenderer.setSize(this.sizes.width, this.sizes.height);
        this.labelRenderer.domElement.style.position = 'absolute';
        this.labelRenderer.domElement.style.top = '0px';
          this.labelRenderer.domElement.style.pointerEvents = 'none';
        this.canvas.appendChild(this.labelRenderer.domElement);
    }

    getLabelFromPool(text: string, position: THREE.Vector3): CSS2DObject {
        let label = this.labelPool.pop();
        if (!label) {
            const div = document.createElement('div');
            // div.className = 'label';
            label = new CSS2DObject(div);
        }
        label.element.textContent = text;
        label.position.copy(position);
        // label.visible = true;
        return label;
    }

    recycleLabel(label: CSS2DObject) {
        if (this.labelPool.length < this.maxPoolSize) {
            label.visible = false;
            label.element.textContent = '';
            this.labelPool.push(label);
        } else {
            if (label.parent) label.parent.remove(label);
            label.element.remove();
        }
    }

    cullLabelsByDistance() {
        if (!this.scene || !this.camera) return;
        const cameraPosition = this.camera.position;
        const worldPosition = new THREE.Vector3();
        let visibleCount = 0;
        this.scene.traverse((obj) => {

            if (obj instanceof CSS2DObject || obj.name === 'SIZE_VISUAL') {
                if (!this.rulerVisible) {
                    obj.visible = this.rulerVisible
                    return
                }

                obj.getWorldPosition(worldPosition);
                const distance = worldPosition.distanceTo(cameraPosition);
                obj.visible = distance < this.labelCullingThreshold;
                if (obj.visible) visibleCount++;

                // const distance = obj.position.distanceTo(cameraPosition);
                // obj.visible = distance < this.labelCullingThreshold;
            }
        });
    }

    // toggleAntialias(params: string) {
    //     if (!this.antialiasing && params == 'hight') {
    //         this.antialiasing = true
    //         this.setInstance()
    //         return
    //     }
    //     if (this.antialiasing && params != 'hight') {
    //         this.antialiasing = false
    //         this.setInstance()
    //         return
    //     }
    // }

    resize() {
        this.instance.setSize(this.sizes.width, this.sizes.height)
        this.labelRenderer.setSize(this.sizes.width, this.sizes.height);
        this.instance.setPixelRatio(this.pixelRatio)
        this.postProcessing?.setSize(this.sizes.width, this.sizes.height)
        this.requestRender()
    }

    /**
     * Сколько ещё рисовать после последнего замеченного изменения, мс. Хвост нужен против
     * изменений, которые приходят с задержкой: колбэк загруженной текстуры, setTimeout в билдерах
     */
    static readonly RENDER_TAIL = 300

    /** Кадр не реже, чем раз в секунду: страховка на случай изменения, которое никто не отметил */
    static readonly HEARTBEAT = 1000

    /**
     * Насколько камера должна сдвинуться, чтобы кадр считался устаревшим: 1 мм при комнате
     * в несколько метров и поворот в сотую долю градуса — это меньше пикселя на экране.
     * Без этого порога доводка OrbitControls после отпускания мыши считается движением
     * ещё несколько секунд, и кадр в полном качестве всё это время откладывается
     */
    static readonly CAMERA_SHIFT = 1
    static readonly CAMERA_TURN = 0.0002

    private renderUntil: number = 0
    /**
     * До какого момента считаем, что картинка меняется на глазах. Отдельно от renderUntil:
     * кадр просят нарисовать и события приложения, и загрузка текстур, но это разовые
     * изменения, а не движение — откладывать из-за них кадр в полном качестве незачем
     */
    private movingUntil: number = 0
    private nextHeartbeat: number = 0
    private sceneSignature: TSceneSignature = createSceneSignature()
    private cameraState: TCameraState = createCameraState()
    /** Движение закончилось, но кадр в полном качестве ещё не нарисован */
    private qualityFramePending: boolean = false
    /** Счётчики для разбора, кто просит кадры: включается через window.__renderDebug */
    private debugCounters: Record<string, number> = { scene: 0, camera: 0, external: 0, frames: 0 }
    private debugUntil: number = 0

    /** Просит нарисовать кадр: сцена изменилась так, что сам рендерер об этом не узнает */
    public requestRender() {
        this.renderUntil = performance.now() + Renderer.RENDER_TAIL
        this.qualityFramePending = true
        this.debugCounters.external++
    }

    /** Картинка меняется прямо сейчас: вращение, перетаскивание, изменение размеров */
    private markMoving() {
        this.movingUntil = performance.now() + Renderer.RENDER_TAIL
        this.renderUntil = this.movingUntil
        this.qualityFramePending = true
    }

    /**
     * Разбор того, кто заставляет перерисовывать кадр. Включается из консоли:
     * window.__renderDebug = true
     */
    private reportDebug(now: number) {
        if (!(window as any).__renderDebug || now < this.debugUntil) {
            return
        }

        const { scene, camera, external, frames } = this.debugCounters

        // Пустые секунды не печатаем, чтобы консоль не забивалась в покое
        if (scene || camera || external || frames) {
            // console.log(`[render] сцена:${scene} камера:${camera} события:${external} кадров:${frames}`
                // + ` движение:${now <= this.movingUntil}`)
        }

        this.debugCounters = { scene: 0, camera: 0, external: 0, frames: 0 }
        this.debugUntil = now + 1000
    }

    update() {

        if (!this.scene || !this.camera) return

        const now = performance.now()
        const newYearMod = this.newYearMod

        // Состав и положение объектов изменились: нужен и новый кадр, и новая карта теней
        if (getSceneSignature(this.scene, this.sceneSignature)) {
            newYearMod?.invalidateLayout()
            this.instance.shadowMap.needsUpdate = true
            this.debugCounters.scene++
            this.markMoving()
        }

        if (hasCameraMoved(this.camera, this.cameraState, Renderer.CAMERA_SHIFT, Renderer.CAMERA_TURN)) {
            saveCameraState(this.camera, this.cameraState)
            this.debugCounters.camera++
            this.markMoving()
        }

        this.reportDebug(now)

        // Кадр рисуется, пока идут изменения, плюс контрольный кадр раз в секунду
        const moving = now <= this.movingUntil
        const heartbeat = now >= this.nextHeartbeat
        const sceneFrame = now <= this.renderUntil || heartbeat || this.qualityFramePending
        const layoutChanged = newYearMod?.updateLayout(now, this.parent._roomManager, this.menuStore.getDrowModeValue)

        // Движение закончилось — досылаем один кадр в полном качестве, не дожидаясь контрольного
        if (!sceneFrame && !layoutChanged && !newYearMod?.needsLightFrame(now, this.postProcessing?.enabled ?? false)) {
            return
        }

        if (sceneFrame) this.nextHeartbeat = now + Renderer.HEARTBEAT
        this.debugCounters.frames++

        newYearMod?.beginFrame(this.scene, this.instance, now, this.sizes.height)
        try {
            if (this.postProcessing?.enabled) {
                this.postProcessing.setHighQuality(!moving);
                this.postProcessing.render();
            } else {
                this.instance.render(this.scene, this.camera);
            }
        } finally {
            newYearMod?.endFrame()
        }

        if (!moving) {
            this.qualityFramePending = false
        }

        if (sceneFrame) {
            this.cullLabelsByDistance();
            this.labelRenderer.render(this.scene, this.camera);
        }
    }

    setQuality(params: string) {

        if (!['off', 'low', 'medium', 'hight'].includes(params)) {
            throw new Error(`Качество ${params}`);
        }

        this.quality = params as THREETypes.TQualityValue;

        this.instance.shadowMap.enabled = params !== 'off';
        // Со сменой качества меняется и тип карты теней: на лёгких режимах мягких теней нет
        this.applyShadowMapType();

        // В лёгких режимах рисуем в один пиксель экрана вместо двух: вчетверо меньше работы
        this.instance.setPixelRatio(this.pixelRatio);

        this.applyAmbientOcclusion();

        this.requestRender();
    }

    private get pixelRatio(): number {
        return this.quality === 'low' || this.quality === 'off' ? 1 : this.sizes.pixelRatio
    }

    /** Мягкие тени доступны на среднем и высоком качестве, на лёгких режимах всегда PCF */
    private get shadowMapType(): number {
        const types = Renderer.SHADOW_MAP_TYPES
        const soft = this.quality !== 'low' && this.quality !== 'off'  && this.roomOptions.getSoftShadowValue
        return soft ? types.soft : types.sharp
    }

    /**
     * Тип карты теней входит в шейдер материала через defines, поэтому при его смене шейдеры
     * надо пересобрать — иначе тени останутся считаться по-старому до следующей правки материала
     */
    private applyShadowMapType() {
        this.instance.shadowMap.type = this.shadowMapType
        this.instance.shadowMap.needsUpdate = true

        this.scene?.traverse((object: any) => {
            if (!object.isMesh) {
                return
            }

            const materials = Array.isArray(object.material) ? object.material : [object.material]

            materials.forEach((material: THREE.Material) => {
                if (material) {
                    material.needsUpdate = true
                }
            })
        })
    }

    /** Затенение в стыках считается только на высоком качестве и только если включено в панели */
    private applyAmbientOcclusion() {
        const available = this.quality === 'hight'

        this.postProcessing?.setEnabled(available && this.roomOptions.getAmbientOcclusionValue);
    }

    vueEvents() {

        this.onSetQuality = (value) => {
            this.setQuality(value)
        }

        this.onSetToneMapping = (value) => {
            this.setToneMapping(value)
        }

        this.onToggleAmbientOcclusion = () => {
            this.applyAmbientOcclusion()
            this.requestRender()
        }

        this.onToggleSoftShadows = () => {
            this.applyShadowMapType()
            this.requestRender()
        }

        this.eventBus.on('A:Quality', this.onSetQuality)
        this.eventBus.on('A:ToneMapping', this.onSetToneMapping)
        this.eventBus.on('A:Load', this.onLoadVisualSettings)
        this.eventBus.on('A:ToggleAmbientOcclusion', this.onToggleAmbientOcclusion)
        this.eventBus.on('A:ToggleSoftShadows', this.onToggleSoftShadows)
        this.eventBus.on('A:ToggleRulerVisibility', this.onToggleRulerVisibility)

        // Текстуры и модели приходят асинхронно и меняют материалы уже после кадра,
        // в котором их запросили. Отпечаток сцены этого не видит, поэтому просим кадр сами
        const loadingManager = this.parent._resources?.loadingManager

        if (loadingManager) {
            this.onResourceLoaded = () => {
                this.requestRender()
            }

            loadingManager.onStart = this.onResourceLoaded
            loadingManager.onProgress = this.onResourceLoaded
            loadingManager.onLoad = this.onResourceLoaded
        }
    }

    removeVueEvents() {
        this.newYearMod?.dispose()
        this.newYearMod = null

        this.eventBus.off('A:Quality', this.onSetQuality)
        this.eventBus.off('A:ToneMapping', this.onSetToneMapping)
        this.eventBus.off('A:Load', this.onLoadVisualSettings)
        this.eventBus.off('A:ToggleAmbientOcclusion', this.onToggleAmbientOcclusion)
        this.eventBus.off('A:ToggleSoftShadows', this.onToggleSoftShadows)
        this.eventBus.off('A:ToggleRulerVisibility', this.onToggleRulerVisibility)

        const loadingManager = this.parent._resources?.loadingManager
        if (loadingManager && loadingManager.onLoad === this.onResourceLoaded) {
            loadingManager.onStart = undefined
            loadingManager.onProgress = undefined
            loadingManager.onLoad = () => {}
        }

        this.postProcessing?.dispose()
        this.postProcessing = null

        // Безопасная очистка WebGL рендерера
        if (this.instance) {
            try {
                // Очищаем DOM элементы
                this.cleanupRenderer(this.instance)
                this.cleanupRenderer(this.labelRenderer)

                // Безопасно освобождаем ресурсы рендерера
                if (this.instance.renderLists && typeof this.instance.renderLists.dispose === 'function') {
                    try {
                        this.instance.renderLists.dispose();
                    } catch (error) {
                        console.warn('Ошибка при освобождении renderLists:', error);
                    }
                }

                // Освобождаем ресурсы рендерера
                if (typeof this.instance.dispose === 'function') {
                    try {
                        this.instance.dispose();
                    } catch (error) {
                        console.warn('Ошибка при dispose рендерера:', error);
                    }
                }

                // Очистка пула лейблов
                this.labelPool.forEach(label => {
                    if (label.parent) label.parent.remove(label);
                    label.element.remove();
                });
                this.labelPool = [];

                // Очищаем ссылки
                this.instance.domElement = null;
                this.instance = null;
            } catch (error) {
                console.error('Ошибка при очистке WebGL рендерера:', error);
            }
        }
    }

    cleanupRenderer(renderer) {
        if (!renderer || !renderer.domElement) {
            return;
        }

        try {
            // Проверяем, не является ли это PIXI рендерером
            if (renderer.constructor && renderer.constructor.name &&
                renderer.constructor.name.toLowerCase().includes('pixi')) {
                console.warn('Обнаружен PIXI рендерер, пропускаем очистку DOM элементов');
                return;
            }

            // Удаляем все дочерние элементы
            const rendererElements = renderer.domElement.querySelectorAll('*');
            rendererElements.forEach((element) => {
                if (element && element.remove) {
                    try {
                        element.remove();
                    } catch (error) {
                        console.warn('Ошибка при удалении элемента:', error);
                    }
                }
            });

            // Удаляем DOM элемент из родителя
            if (renderer.domElement.parentElement) {
                try {
                    renderer.domElement.parentElement.removeChild(renderer.domElement);
                } catch (error) {
                    console.warn('Ошибка при удалении DOM элемента из родителя:', error);
                }
            }

            // Очищаем ссылку на DOM элемент
            renderer.domElement = null;
        } catch (error) {
            console.warn('Ошибка при очистке DOM элементов рендерера:', error);
        }
    }
}
