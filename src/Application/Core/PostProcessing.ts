//@ts-nocheck
import * as THREE from "three"
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js"
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js"
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js"
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js"
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js"
import { SMAAPass } from "three/examples/jsm/postprocessing/SMAAPass.js"
import { SSAARenderPass } from "three/examples/jsm/postprocessing/SSAARenderPass.js"
import { FXAAShader } from "three/examples/jsm/shaders/FXAAShader.js"

type Antialiasing = "SSAA" | "SMAA" | "FXAA"

/**
 * Пост-обработка кадра: затенение в стыках и нишах (ambient occlusion).
 *
 * Свет и окружение дают ровную заливку, поэтому углы между шкафами, зазоры у цоколя и
 * пространство под навесными модулями выглядят такими же светлыми, как открытые плоскости.
 * Именно это выдаёт «компьютерную» картинку. AO добавляет мягкое затенение там, где
 * поверхности сходятся, и предметы перестают «парить».
 *
 * После отрисовки сцены GTAOPass накладывает затенение, а OutputPass выполняет тоновое
 * отображение и перевод в sRGB. SSAA сглаживает при отрисовке сцены, SMAA и FXAA
 * обрабатывают готовый кадр после OutputPass.
 */
export class PostProcessing {

    /** Сглаживание при включённом GTAO. SMAA и FXAA рисуют цветную сцену одним проходом. */
    static readonly ANTIALIASING: Antialiasing = "SMAA"

    /**
     * Радиус сбора затенения в миллиметрах: на 600 мм затеняются углы комнаты, ниши под
     * навесными модулями и стык столешницы со стеной. Больше — затенение расползается
     * по стенам, меньше — остаются только тонкие линии в стыках
     */
    static readonly AO_RADIUS = 600

    /** Сглаживание шума AO, в пикселях */
    static readonly AO_DENOISE_RADIUS = 8

    /** Число выборок AO: на 16 в углах комнаты заметна зернистость, на 32 её нет */
    static readonly AO_SAMPLES = 32

    /**
     * Фон в буфере до тонового отображения. Кадр идёт через OutputPass, поэтому фон тонируется
     * вместе со сценой, и обычный белый выходит серым. Все режимы отображения приводят большие
     * значения к белому, 1000 хватает с запасом
     */
    static readonly BACKGROUND_VALUE = 1000

    private renderer: THREE.WebGLRenderer
    private scene: THREE.Scene
    private camera: THREE.Camera
    private sizes: { width: number, height: number }

    /**
     * Уровень суперсэмплинга в покое: сцена рисуется 2^2 = 4 раза со сдвигом в доли пикселя.
     * Пока камера или сцена движутся, уровень падает до нуля — один проход, как обычно
     */
    static readonly SSAA_SAMPLE_LEVEL = 2

    private composer: EffectComposer | null = null
    private renderTarget: THREE.WebGLRenderTarget | null = null
    private gtaoPass: GTAOPass | null = null
    private ssaaPass: SSAARenderPass | null = null
    private highQuality: boolean = true
    private transparentBackground: boolean = false

    constructor(
        renderer: THREE.WebGLRenderer,
        scene: THREE.Scene,
        camera: THREE.Camera,
        sizes: { width: number, height: number },
    ) {
        this.renderer = renderer
        this.scene = scene
        this.camera = camera
        this.sizes = sizes
    }

    /** Кадр идёт через пост-обработку только когда включено затенение */
    get enabled(): boolean {
        return this.composer !== null
    }

    /**
     * Полное сглаживание нужно только на кадре, который зритель разглядывает. Пока он
     * вращает камеру или двигает мебель, кадры сменяются быстро и разницы не видно,
     * зато дополнительные проходы сцены заметно их замедляют
     */
    setHighQuality(value: boolean) {
        if (this.highQuality === value) {
            return
        }

        this.highQuality = value
        this.applySampleLevel()
    }

    setTransparentBackground(value: boolean) {
        this.transparentBackground = value
        this.applyBackground()
    }

    /** В движении меняется число выборок SSAA. GTAO, SMAA и FXAA работают в том же режиме. */
    private applySampleLevel() {
        if (this.ssaaPass) {
            this.ssaaPass.sampleLevel = this.highQuality ? PostProcessing.SSAA_SAMPLE_LEVEL : 0
        }
    }

    /** Затенением управляет отдельный переключатель в панели, доступный на высоком качестве */
    setEnabled(enabled: boolean) {
        if (!enabled) {
            this.disposeComposer()
            this.applyBackground()
            return
        }

        if (!this.composer) {
            this.createComposer()
        }

        // Плотность пикселей задаёт качество теней, поэтому размеры пересчитываем каждый раз
        this.setSize(this.sizes.width, this.sizes.height)
        this.applyBackground()
    }

    private createComposer() {
        const { width, height } = this.sizes
        const pixelRatio = this.renderer.getPixelRatio()
        const antialiasing = PostProcessing.ANTIALIASING

        this.renderTarget = new THREE.WebGLRenderTarget(width * pixelRatio, height * pixelRatio, {
            type: THREE.HalfFloatType,
            samples: antialiasing === "SSAA" ? 4 : 0,
        })

        this.composer = new EffectComposer(this.renderer, this.renderTarget)
        this.composer.setPixelRatio(pixelRatio)
        this.composer.setSize(width, height)

        if (antialiasing === "SSAA") {
            this.ssaaPass = new SSAARenderPass(this.scene, this.camera)
            this.ssaaPass.unbiased = true
            this.composer.addPass(this.ssaaPass)
            this.applySampleLevel()
        } else {
            this.composer.addPass(new RenderPass(this.scene, this.camera))
        }

        // 2. GTAO
        this.gtaoPass = new GTAOPass(this.scene, this.camera, width * pixelRatio, height * pixelRatio)
        // Default — сцена с наложенным затенением. Остальные режимы (Denoise, AO, Depth,
        // Normal) показывают только промежуточные буферы и нужны лишь для отладки:
        // в них самой сцены в кадре нет
        this.gtaoPass.output = GTAOPass.OUTPUT.Default
        // Затенение меняет цвет кадра, сохраняя маску прозрачности для фонового слоя.
        this.gtaoPass.blendMaterial.blendSrcAlpha = THREE.ZeroFactor
        this.gtaoPass.blendMaterial.blendDstAlpha = THREE.OneFactor
        this.gtaoPass.updateGtaoMaterial({
            radius: PostProcessing.AO_RADIUS,
            thickness: PostProcessing.AO_RADIUS,
            distanceExponent: 1,
            scale: 1,
            samples: PostProcessing.AO_SAMPLES,
            screenSpaceRadius: false,
        })
        this.gtaoPass.updatePdMaterial({ radius: PostProcessing.AO_DENOISE_RADIUS })
        this.excludeTransparentFromAo()
        this.composer.addPass(this.gtaoPass)

        this.composer.addPass(new OutputPass())

        if (antialiasing === "SMAA") {
            this.composer.addPass(this.createSmaaPass(width * pixelRatio, height * pixelRatio))
        } else if (antialiasing === "FXAA") {
            const pass = new ShaderPass(FXAAShader)
            // EffectComposer передаёт размеры буфера в физических пикселях.
            pass.setSize = (bufferWidth: number, bufferHeight: number) => {
                pass.uniforms.resolution.value.set(1 / bufferWidth, 1 / bufferHeight)
            }
            this.composer.addPass(pass)
        }
    }

    private createSmaaPass(width: number, height: number): SMAAPass {
        const pass = new SMAAPass(width, height)
        const render = pass.render.bind(pass)
        const clearColor = new THREE.Color()

        // Шейдер пропускает пиксели без границ. Их вес должен остаться нулевым.
        pass.clear = true
        pass.render = (renderer, writeBuffer, readBuffer) => {
            renderer.getClearColor(clearColor)
            const clearAlpha = renderer.getClearAlpha()
            renderer.setClearColor(0x000000, 0)
            try {
                render(renderer, writeBuffer, readBuffer)
            } finally {
                renderer.setClearColor(clearColor, clearAlpha)
            }
        }
        return pass
    }

    /**
     * Стекло витрин и полок свет пропускает, поэтому затенения под собой не даёт. GTAOPass
     * же строит карту глубины по всем мешам подряд, и под стеклянной полкой появляется
     * тёмное пятно, как под глухой панелью. Прячем прозрачные меши на время этого прохода.
     *
     * Видимость до наших изменений запоминает сам GTAOPass в начале overrideVisibility,
     * поэтому его restoreVisibility вернёт сцену в исходное состояние.
     *
     * Заодно из затенения выпадают маркеры перемещения: их материалы тоже прозрачные
     */
    private excludeTransparentFromAo() {
        const overrideVisibility = this.gtaoPass!.overrideVisibility.bind(this.gtaoPass)

        this.gtaoPass!.overrideVisibility = () => {
            overrideVisibility()

            this.scene.traverse((object: any) => {
                if (!object.isMesh) {
                    return
                }

                const materials = Array.isArray(object.material) ? object.material : [object.material]

                if (materials.some((material: any) => material?.transparent || material?.transmission > 0)) {
                    object.visible = false
                }
            })
        }
    }

    /**
     * Цвет фона зависит от того, идёт ли кадр через пост-обработку: после неё фон тонируется
     * вместе со сценой, без неё попадает в канвас напрямую
     */
    private applyBackground() {
        const alpha = this.transparentBackground ? 0 : 1
        const opaqueValue = this.enabled ? PostProcessing.BACKGROUND_VALUE : 1
        const value = this.transparentBackground ? 0 : opaqueValue
        const color = new THREE.Color().setRGB(value, value, value, THREE.LinearSRGBColorSpace)

        // SSAARenderPass очищает буфер каждой выборки своим цветом и альфой.
        if (this.ssaaPass) {
            this.ssaaPass.clearColor = color
            this.ssaaPass.clearAlpha = alpha
        }
        this.renderer.setClearColor(color, alpha)
    }

    setSize(width: number, height: number) {
        this.sizes = { width, height }

        if (!this.composer) {
            return
        }

        // Размеры пассов composer пересчитывает сам, переводя их в пиксели
        this.composer.setPixelRatio(this.renderer.getPixelRatio())
        this.composer.setSize(width, height)
    }

    render() {
        this.composer!.render()
    }

    private disposeComposer() {
        this.composer?.passes.forEach((pass: any) => pass.dispose?.())
        // Освобождает и переданный ему буфер кадра
        this.composer?.dispose()

        this.composer = null
        this.gtaoPass = null
        this.ssaaPass = null
        this.renderTarget = null
    }

    dispose() {
        this.disposeComposer()
    }
}
