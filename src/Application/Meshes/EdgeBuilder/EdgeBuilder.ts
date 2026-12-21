//@ts-nocheck
import * as THREE from 'three'
import { toRaw } from 'vue'
import { FasadeEdgesGeometry } from './FasadeEdgesGeometry'
// import { TBuildProduct } from '@/types/types'

type TEdgeParams = {
    mesh: THREE.Mesh,
    thresholdAngle?: number,
    name?: string,
    manualParent?: THREE.Object3D,
    material: THREE.Material
}

export class EdgeBuilder {
    // private parent: TBuildProduct


    private fasadeMaterial: THREE.MeshBasicMaterial
    private defaultMaterial: THREE.MeshBasicMaterial
    private lineMaterial: THREE.LineBasicMaterial

    constructor() {
        // this.parent = parent
        this.defaultMaterial = new THREE.MeshBasicMaterial({
            color: 'rgba(252, 252, 139, 1)',
            // transparent: true,
            // opacity: 0.15,
            side: THREE.DoubleSide // иначе будет видно только снаружи
        })
        this.fasadeMaterial = new THREE.MeshBasicMaterial({
            color: 'rgba(154, 154, 255, 1)',
            depthTest: false,
            depthWrite: false,
            // transparent: true,
            // opacity: 1,
            side: THREE.DoubleSide // иначе будет видно только снаружи
        })
        this.lineMaterial = new THREE.LineBasicMaterial({
            color: 'rgba(32, 32, 32, 1)', linewidth: 1,
            depthTest: false,
            depthWrite: false,
            transparent: true,
            opacity: 1,
        })

        this.defaultLineMaterial = new THREE.LineBasicMaterial({
            color: 'rgb(34, 34, 34)', linewidth: 1,
            // depthTest: false,
            // depthWrite: false,
            transparent: false,
            opacity: 0.5,
        })

    }

    // У универсальных модулей свой EdgeBuilder, а события изменения фасада общие.
    private static readonly fasadeEdges = new WeakMap<THREE.Mesh, {
        visible: THREE.LineSegments
        drawing: THREE.LineSegments
        face: THREE.Mesh
        handle?: THREE.Object3D
    }>()

    public createFasadeEdges = (mesh: THREE.Mesh) => {
        // Обе обводки строятся в локальных координатах фасада, без стекла и навесных деталей.
        const geometry = new THREE.EdgesGeometry(mesh.geometry)
        const drawing = this.createSingleEdge({ mesh, name: mesh.name, material: this.lineMaterial }, geometry)
        const visible = this.createSingleEdge({ mesh, name: 'default', material: this.defaultLineMaterial }, geometry)
        const face = this.createSingleFace(mesh, mesh.name)

        const fasadeEdge = new THREE.Object3D()
        fasadeEdge.userData.edge = true
        fasadeEdge.visible = false
        fasadeEdge.add(drawing, face)
        const defaultEdge = new THREE.Object3D()
        defaultEdge.add(visible)
        EdgeBuilder.fasadeEdges.set(toRaw(mesh), { visible, drawing, face })
        return { fasadeEdge, defaultEdge }
    }

    public updateFasadeEdges = (mesh: THREE.Mesh, mode: 'base' | 'showcase' = 'base', source = mesh.geometry) => {
        const edges = EdgeBuilder.fasadeEdges.get(toRaw(mesh))
        const shape = toRaw(source)
        if (!edges || edges.face.geometry === shape) return

        const previous = edges.visible.geometry
        const geometry = mode === 'showcase'
            ? new FasadeEdgesGeometry(shape)
            : new THREE.EdgesGeometry(shape)
        edges.visible.geometry = edges.drawing.geometry = geometry
        // Геометрией заливки владеет сам фасад.
        edges.face.geometry = shape
        previous.dispose()
    }

    public createHandleEdges = (handle: THREE.Object3D, fasade: THREE.Mesh) => {
        const edges = EdgeBuilder.fasadeEdges.get(toRaw(fasade))
        if (!edges?.drawing.parent) return

        const drawing = new THREE.Object3D()
        drawing.userData.edge = true
        drawing.userData.name = 'fasade'
        drawing.userData.parent = fasade
        drawing.visible = edges.drawing.parent.visible && !!fasade.userData.SHOW
        // Модель может загрузиться как до включения чертежа, так и после.
        drawing.userData.ensureHandleEdges = () => {
            this.addMeshLines(handle, drawing, this.lineMaterial, 15)
            delete drawing.userData.ensureHandleEdges
        }
        if (drawing.visible) drawing.userData.ensureHandleEdges()
        edges.drawing.parent.add(drawing)
        edges.handle = drawing
        this.updateHandleEdges(handle, fasade)

        // Материал общий для всех ручек.
        const disposeEdges = () => {
            handle.removeEventListener('removed', disposeEdges)
            drawing.removeFromParent()
            if (edges.handle === drawing) delete edges.handle
            for (const line of drawing.children) {
                if (line instanceof THREE.LineSegments) line.geometry.dispose()
            }
        }
        handle.addEventListener('removed', disposeEdges)
    }

    public updateHandleEdges = (handle: THREE.Object3D, fasade: THREE.Mesh) => {
        const drawing = EdgeBuilder.fasadeEdges.get(toRaw(fasade))?.handle
        if (!drawing) return
        drawing.position.copy(handle.position)
        drawing.quaternion.copy(handle.quaternion)
        drawing.scale.copy(handle.scale)
    }

    public createEdge(object: THREE.Object3D, manualParent?: THREE.Object3D) {
        const edgeBody = new THREE.Object3D()
        // Привязываем ссылку на родителя для возможного внешнего использования
        edgeBody.userData.parentProduct = manualParent ?? this.parent

        // Матрица object нужна для перевода world-трансформа меша в локальное пространство object
        object.updateMatrixWorld(true)
        const invObjectMatrix = new THREE.Matrix4().copy(object.matrixWorld).invert()

        object.traverse((child) => {
            if (child instanceof THREE.Mesh) {
                // Трансформ child относительно object (с учётом всей иерархии родителей)
                const relativeMatrix = new THREE.Matrix4().multiplyMatrices(invObjectMatrix, child.matrixWorld)

                // линии
                const edge = this.createSingleEdge({ mesh: child, name: object.name, manualParent, material: this.lineMaterial })
                if (edge) {
                    edge.applyMatrix4(relativeMatrix)
                    edgeBody.add(edge)
                }

                // плоскости
                const face = this.createSingleFace(child, object.name, manualParent)
                face.applyMatrix4(relativeMatrix)
                edgeBody.add(face)
            }
        })

        object.matrix.decompose(edgeBody.position, edgeBody.quaternion, new THREE.Vector3(1, 1, 1))

        edgeBody.userData.edge = true
        edgeBody.visible = false
        return edgeBody
    }

    public createVisibleEdge(object: THREE.Object3D) {
        const edgeBody = new THREE.Object3D()
        this.addMeshLines(object, edgeBody, this.defaultLineMaterial)
        object.matrix.decompose(edgeBody.position, edgeBody.quaternion, new THREE.Vector3(1, 1, 1))
        return edgeBody
    }

    private addMeshLines = (object: THREE.Object3D, edgeBody: THREE.Object3D, material: THREE.LineBasicMaterial, thresholdAngle = 1) => {
        object.updateMatrixWorld(true)
        const invObjectMatrix = new THREE.Matrix4().copy(object.matrixWorld).invert()

        object.traverse((child) => {
            if (child instanceof THREE.Mesh) {
                const relativeMatrix = new THREE.Matrix4().multiplyMatrices(invObjectMatrix, child.matrixWorld)
                // линии
                const edge = this.createSingleEdge({ mesh: child, name: 'default', material, thresholdAngle })
                if (edge) {
                    edge.applyMatrix4(relativeMatrix)
                    edgeBody.add(edge)
                }
            }
        })

    }

    private createSingleEdge({ mesh, name, manualParent, material, thresholdAngle }: TEdgeParams, geometry?: THREE.BufferGeometry) {


        if (!mesh.geometry || !mesh.geometry.isBufferGeometry) {
            console.warn('Not ready или не BufferGeometry', mesh.geometry);
            return null;
        }

        const posAttr = mesh.geometry.getAttribute('position');

        if (!posAttr || typeof posAttr.count !== 'number') {
            console.warn('Geometry без position attribute', mesh.geometry);
            return null;
        }


        const edges = geometry ?? new THREE.EdgesGeometry(mesh.geometry, thresholdAngle)

        const meshEdge = new THREE.LineSegments(
            edges,
            material
        )
        meshEdge.renderOrder = 1;

        if (name != 'default') {
            meshEdge.userData.edge = true
            meshEdge.userData.name = name
            meshEdge.userData.parent = manualParent ?? mesh
        }

        return meshEdge
    }

    private createSingleFace(mesh: THREE.Mesh, name?: string, manualParent?: THREE.Object3D) {
        const material = name === 'fasade' ? this.fasadeMaterial : this.defaultMaterial

        let faceMesh = new THREE.Mesh(mesh.geometry, material)
        if (name === 'fasade') faceMesh.renderOrder = 1;

        faceMesh.userData.edge = true
        faceMesh.userData.name = name
        faceMesh.userData.parent = manualParent ?? mesh


        return faceMesh
    }
}
