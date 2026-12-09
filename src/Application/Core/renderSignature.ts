import * as THREE from "three"

/**
 * Отпечатки сцены и камеры: по ним Renderer понимает, что кадр надо перерисовать.
 *
 * Отпечаток — это число: если оно не изменилось, считаем, что и картинка не изменилась.
 * Совпадение у разных состояний в принципе возможно, но слагаемые с разными множителями
 * делают его крайне маловероятным, а раз в секунду кадр рисуется в любом случае.
 */

/** [число объектов, сумма, взвешенная сумма]: вторая сумма ловит перестановку объектов */
export type TSceneSignature = [number, number, number]

export const createSceneSignature = (): TSceneSignature => [NaN, NaN, NaN]

/**
 * Состав видимых объектов, их положение, геометрия и материалы.
 *
 * Берём локальные position/quaternion/scale, а не matrixWorld: мировые матрицы считаются
 * внутри render, и если кадр пропущен, изменение в них ещё не попало.
 *
 * Свойства материала (загрузилась текстура, сменился цвет) отпечаток не ловит — об этом
 * сообщают загрузчик ресурсов и события приложения
 */
export const getSceneSignature = (scene: THREE.Scene, target: TSceneSignature): boolean => {
    let count = 0
    let sum = 0
    let weighted = 0

    scene.traverseVisible((object: THREE.Object3D) => {
        // Камера тоже лежит в сцене, но её движение отслеживается отдельно и с порогом.
        // Иначе доводка OrbitControls после отпускания мыши считалась бы изменением сцены
        // и ещё несколько секунд не давала бы нарисовать кадр в полном качестве
        if ((object as THREE.Camera).isCamera) {
            return
        }

        const { position, quaternion, scale } = object
        const mesh = object as THREE.Mesh
        const geometryPosition = mesh.geometry?.attributes?.position as THREE.BufferAttribute | undefined
        const material = mesh.material as THREE.Material | undefined

        const value = object.id * 7
            + (mesh.geometry?.id ?? 0) * 13
            + (geometryPosition?.version ?? 0) * 17
            + (material?.id ?? 0) * 19
            + position.x + position.y * 2 + position.z * 3
            + quaternion.x * 5 + quaternion.y * 7 + quaternion.z * 11 + quaternion.w * 13
            + scale.x * 17 + scale.y * 19 + scale.z * 23

        count++
        sum += value
        weighted += value * count
    })

    if (target[0] === count && target[1] === sum && target[2] === weighted) {
        return false
    }

    target[0] = count
    target[1] = sum
    target[2] = weighted

    return true
}

/** Состояние камеры на последнем нарисованном кадре */
export type TCameraState = {
    position: THREE.Vector3
    quaternion: THREE.Quaternion
    projection: number
}

export const createCameraState = (): TCameraState => ({
    position: new THREE.Vector3(NaN, NaN, NaN),
    quaternion: new THREE.Quaternion(),
    projection: NaN,
})

const getProjection = (camera: THREE.Camera): number => {
    const perspective = camera as THREE.PerspectiveCamera

    return (perspective.zoom ?? 1) * 29 + (perspective.fov ?? 0) * 31 + (perspective.aspect ?? 0) * 37
}

/**
 * Сдвинулась ли камера настолько, чтобы это было видно в кадре.
 *
 * Порог нужен из-за затухания OrbitControls: после того как пользователь отпустил мышь,
 * камера ещё долго доезжает всё меньшими шагами. Точное сравнение считает движением и такие
 * доли микрона, поэтому сцена не успокаивалась секундами. Сравниваем с состоянием последнего
 * нарисованного кадра, а не предыдущего: мелкие шаги копятся и рано или поздно пересекут порог
 */
export const hasCameraMoved = (
    camera: THREE.Camera,
    state: TCameraState,
    positionThreshold: number,
    angleThreshold: number,
): boolean => {
    if (getProjection(camera) !== state.projection) {
        return true
    }

    if (camera.position.distanceTo(state.position) > positionThreshold) {
        return true
    }

    return camera.quaternion.angleTo(state.quaternion) > angleThreshold
}

/** Запоминает камеру как нарисованную: от неё отсчитываются следующие сдвиги */
export const saveCameraState = (camera: THREE.Camera, state: TCameraState): void => {
    state.position.copy(camera.position)
    state.quaternion.copy(camera.quaternion)
    state.projection = getProjection(camera)
}
