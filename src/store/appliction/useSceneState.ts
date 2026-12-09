//@ts-nocheck

import { defineStore } from 'pinia';
import { useSchemeTransition } from '../canvasMerge/schemeTransition';
import { computed, ref } from 'vue';
import * as THREEInterfases from "../../types/interfases"
import { TLightRange, TQuality, TOptionsMap, TOptionItem } from '@/types/types';
import { IWallSizes, ICameraData, ILightDirection, ILightsObjects, IProjectParams } from '@/types/interfases';

import { START_PROJECT_PARAMS } from '@/Application/F-startData';
import { useRoomState } from './useRoomState';
import { useWallHeightStore } from '@/store/constructor2d/store/useWallHeightStore';
import { DEFAULT_TONE_MAPPING, normalizeToneMapping } from '@/Application/Core/toneMapping';
import { normalizeAzimuth, normalizeLightDirection } from '@/Application/Lights/lightDirection';

export const useSceneState = defineStore('SceneState', () => {

    // const schemeTransition = useSchemeTransition()
    // const roomState = useRoomState()

    const startParamsClone = JSON.parse(JSON.stringify(START_PROJECT_PARAMS))

    const startProjectParams = ref(JSON.parse(JSON.stringify(START_PROJECT_PARAMS)))

    const startRoomData = ref<IWallSizes>(startParamsClone.rooms[0].params);

    const startCameraData = ref<ICameraData>(startParamsClone.camera);

    const startLightsDat = ref<ILightsObjects>(startParamsClone.lights);

    const startHeightClamp = ref<number>(startParamsClone.height_clamp);

    const startToneMapping = ref<number>(normalizeToneMapping(startParamsClone.tone_mapping));

    const lightDirection = ref<ILightDirection>(normalizeLightDirection(startParamsClone.lights?.keyLight))

    const environmentRotation = ref<number>(normalizeAzimuth(startParamsClone.lights?.environmentRotation))

    // Отдельный клон чтобы мутации currentProjectParams не попадали в startRoomData/Camera/Lights
    const currentProjectParams = ref<IProjectParams>(JSON.parse(JSON.stringify(startParamsClone)))

    const keys: Partial<Record<keyof TOptionsMap, keyof IProjectParams>> = {
        moduleTop: 'default_module_color_top',
        moduleBottom: 'default_module_color_bottom',
        fasadsTop: 'default_fasade_top',
        fasadsBottom: 'default_fasade_bottom',
    };

    const externalPalitteKeys: Partial<Record<keyof TOptionsMap, keyof IProjectParams>> = {
        fasadsTop: 'default_palit_top',
        fasadsBottom: 'default_palit_bottom'
    }

    const shadowValue = ref<boolean>(false)
    const refractionValue = ref<boolean>(false)

    const updateProjectParams = (params: Partial<IProjectParams>) => {
        const base = startProjectParams.value;
        const current = currentProjectParams.value;

        const merged: IProjectParams = {
            ...base,
            ...current,
            ...params,
            // Если пришёл новый список комнат, считаем его источником истины.
            // Это важно для операций удаления: комнаты, отсутствующие в params.rooms,
            // не должны «добавляться обратно» из текущего состояния.
            rooms: params.rooms ?? current.rooms ?? base.rooms,
            camera: params.camera ?? current.camera ?? base.camera,
            lights: params.lights ?? current.lights ?? base.lights,
            height_clamp: params.height_clamp ?? current.height_clamp ?? base.height_clamp,
        };


        currentProjectParams.value = merged;
    };

    const setToneMapping = (value: number) => {
        const toneMapping = normalizeToneMapping(value)

        startToneMapping.value = toneMapping
        updateProjectParams({ tone_mapping: toneMapping })
    }

    // Направление света лежит внутри lights, поэтому в проект уходит весь объект целиком
    const setLightDirection = (value: Partial<ILightDirection>) => {
        const direction = normalizeLightDirection({ ...lightDirection.value, ...value })

        lightDirection.value = direction
        startLightsDat.value = { ...startLightsDat.value, keyLight: direction }
        updateProjectParams({ lights: startLightsDat.value })
    }

    const getLightDirection = computed(() => lightDirection.value)

    const setEnvironmentRotation = (value: number) => {
        const rotation = normalizeAzimuth(value)

        environmentRotation.value = rotation
        startLightsDat.value = { ...startLightsDat.value, environmentRotation: rotation }
        updateProjectParams({ lights: startLightsDat.value })
    }

    const getEnvironmentRotation = computed(() => environmentRotation.value)

    const setShadowValue = (value: boolean) => {
        shadowValue.value = value
    }

    const setRefractionValue = (value: boolean) => {
        refractionValue.value = value
    }

    const getRefractionValue = computed(() => refractionValue.value)

    const updateStartRoomData = (type: keyof IWallSizes & ("floor" | "wall"), value: string | number) => {
        startRoomData.value[type] = value
    }

    const updateDefaultData = <T extends keyof typeof keys>(type: T, value: TOptionItem | null
    ) => {
        const curOption = keys[type];
        const curPalitte = externalPalitteKeys[type];

        if (curOption) {
            // null при сбросе, undefined не допускаем
            startProjectParams.value[curOption] = value?.id ?? null;
            currentProjectParams.value[curOption] = value?.id ?? null;

            if (curPalitte) {
                // Сбрасываем palette всегда, а не только при truthy palitte
                startProjectParams.value[curPalitte] = value?.palitte ?? null;
                currentProjectParams.value[curPalitte] = value?.palitte ?? null;
            }
        }
    };

    const createNewProject = () => {
        const clone = JSON.parse(JSON.stringify(START_PROJECT_PARAMS))

        startProjectParams.value = JSON.parse(JSON.stringify(START_PROJECT_PARAMS))

        startRoomData.value = clone.rooms[0].params

        startCameraData.value = clone.camera

        startLightsDat.value = clone.lights

        startHeightClamp.value = clone.height_clamp

        startToneMapping.value = normalizeToneMapping(clone.tone_mapping)
        lightDirection.value = normalizeLightDirection(clone.lights?.keyLight)
        environmentRotation.value = normalizeAzimuth(clone.lights?.environmentRotation)

        currentProjectParams.value = clone

    }

    const loadProjectFromData = async (newProject: IProjectParams) => {

        // Клонируем входящие данные чтобы startProjectParams и currentProjectParams
        // не делили ссылки с внешним объектом и друг с другом
        const data = JSON.parse(JSON.stringify(newProject))

        startProjectParams.value = data
        currentProjectParams.value = JSON.parse(JSON.stringify(data))

        if (data.rooms?.length) {
            startRoomData.value = data.rooms[0].params
        }
        if (data.camera) startCameraData.value = data.camera
        if (data.lights) startLightsDat.value = data.lights
        if (data.height_clamp != null) startHeightClamp.value = data.height_clamp

        startToneMapping.value = normalizeToneMapping(data.tone_mapping)
        lightDirection.value = normalizeLightDirection(data.lights?.keyLight)
        environmentRotation.value = normalizeAzimuth(data.lights?.environmentRotation)

    }

    const getToneMapping = computed(() => startToneMapping.value ?? DEFAULT_TONE_MAPPING)

    const getStartProjectParams = computed(() => {
        return startProjectParams.value
    })

    const getStartRoomData = computed(() => {
        return startRoomData.value
    })

    const getStartCameraData = computed(() => {
        return startCameraData.value
    })

    const getStartLightsData = computed(() => {
        return startLightsDat.value
    })

    const getStartHeightClamp = computed(() => {
        const roomHeight = useWallHeightStore().wallHeightMm * 10
        if (!roomHeight) return startHeightClamp.value
        return Math.min(Number(startHeightClamp.value), roomHeight)
    })

    const getCurrentProjectParams = computed(() => {
        return currentProjectParams.value
    })

    const getShadowValue = computed(() => {
        return shadowValue.value
    })

    return {
        getStartProjectParams,
        getStartRoomData,
        getStartCameraData,
        getStartLightsData,
        getStartHeightClamp,
        getLightDirection,
        getEnvironmentRotation,
        getCurrentProjectParams,
        getShadowValue,
        getRefractionValue,
        getToneMapping,

        setLightDirection,
        setEnvironmentRotation,
        updateProjectParams,
        updateStartRoomData,
        updateDefaultData,
        setShadowValue,
        setRefractionValue,
        createNewProject,
        loadProjectFromData,
        setToneMapping
    };

});