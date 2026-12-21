//@ts-nocheck

import { defineStore } from 'pinia';
import { useSchemeTransition } from '../canvasMerge/schemeTransition';
import { computed, ref } from 'vue';
import * as THREEInterfases from "../../types/interfases"
import { TLightRange, TOptionsMap, TOptionItem } from '@/types/types';
import { IWallSizes, ICameraData, ILightDirection, IVisualSettings, IProjectParams } from '@/types/interfases';

import { START_PROJECT_PARAMS } from '@/Application/F-startData';
import { useRoomState } from './useRoomState';
import { useWallHeightStore } from '@/store/constructor2d/store/useWallHeightStore';
import { DEFAULT_TONE_MAPPING, normalizeToneMapping } from '@/Application/Core/toneMapping';
import { DEFAULT_ENVIRONMENT_INTENSITY, normalizeAzimuth, normalizeLightDirection } from '@/Application/Lights/lightDirection';

const normalizeEnvironmentIntensity = (value: unknown): number => {
    const intensity = typeof value === 'string' && value.trim() ? Number(value) : value
    return typeof intensity === 'number' && Number.isFinite(intensity)
        ? Math.min(2, Math.max(0, intensity))
        : DEFAULT_ENVIRONMENT_INTENSITY
}

export const useSceneState = defineStore('SceneState', () => {

    // const schemeTransition = useSchemeTransition()
    // const roomState = useRoomState()

    const startParamsClone = JSON.parse(JSON.stringify(START_PROJECT_PARAMS))

    const startProjectParams = ref(JSON.parse(JSON.stringify(START_PROJECT_PARAMS)))

    const startRoomData = ref<IWallSizes>(startParamsClone.rooms[0].params);

    const startCameraData = ref<ICameraData>(startParamsClone.camera);

    const startHeightClamp = ref<number>(startParamsClone.height_clamp);

    const currentProjectParams = ref<IProjectParams>(JSON.parse(JSON.stringify(startParamsClone)))
    const getStartLightsData = computed(() => currentProjectParams.value.lights ?? startParamsClone.lights)
    const getLightDirection = computed(() => normalizeLightDirection(getStartLightsData.value.keyLight))
    const getEnvironmentIntensity = computed(() => getStartLightsData.value.environmentIntensity ?? DEFAULT_ENVIRONMENT_INTENSITY)
    const getEnvironmentRotation = computed(() => normalizeAzimuth(getStartLightsData.value.environmentRotation))
    const getToneMapping = computed(() => normalizeToneMapping(currentProjectParams.value.tone_mapping))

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

    const getVisualSettings = computed<IVisualSettings>(() =>
        currentProjectParams.value.visualSettings ?? START_PROJECT_PARAMS.visualSettings
    )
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
        updateProjectParams({ tone_mapping: normalizeToneMapping(value) })
    }

    const setLightRange = (type: keyof TLightRange, value: number | string) => {
        const intensity = Number(value)
        if (!Number.isFinite(intensity) || intensity < 0) return
        const lights = getStartLightsData.value
        updateProjectParams({ lights: { ...lights, [type]: { ...lights[type], intensity } } })
    }

    const setLightDirection = (value: Partial<ILightDirection>) => {
        const keyLight = normalizeLightDirection({ ...getLightDirection.value, ...value })
        updateProjectParams({ lights: { ...getStartLightsData.value, keyLight } })
    }

    const setEnvironmentIntensity = (value: number) => {
        updateProjectParams({ lights: { ...getStartLightsData.value, environmentIntensity: normalizeEnvironmentIntensity(value) } })
    }

    const setEnvironmentRotation = (value: number) => {
        updateProjectParams({ lights: { ...getStartLightsData.value, environmentRotation: normalizeAzimuth(value) } })
    }

    const setVisualSettings = (changes: Partial<IVisualSettings>) => {
        updateProjectParams({ visualSettings: { ...getVisualSettings.value, ...changes } })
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

    const createNewProject = (template = START_PROJECT_PARAMS) => {
        applyProject({
            ...template,
            lights: getStartLightsData.value,
            tone_mapping: getToneMapping.value,
            visualSettings: getVisualSettings.value,
        })
    }

    const applyProject = (newProject: IProjectParams) => {

        // Клонируем входящие данные чтобы startProjectParams и currentProjectParams
        // не делили ссылки с внешним объектом и друг с другом
        const data = JSON.parse(JSON.stringify(newProject))

        // В старых проектах могут отсутствовать отдельные параметры освещения.
        const defaults = START_PROJECT_PARAMS.lights
        const lights = data.lights
        const normalizeLight = (type: keyof TLightRange) => {
            const value = lights?.[type]?.intensity
            const intensity = value == null || value === '' ? NaN : Number(value)
            return {
                ...defaults[type],
                ...lights?.[type],
                intensity: Number.isFinite(intensity) && intensity >= 0 ? intensity : defaults[type].intensity,
            }
        }
        data.lights = {
            ...lights,
            pointLight: normalizeLight('pointLight'),
            ambientLight: normalizeLight('ambientLight'),
            keyLight: normalizeLightDirection(lights?.keyLight),
            environmentIntensity: normalizeEnvironmentIntensity(lights?.environmentIntensity),
            environmentRotation: normalizeAzimuth(lights?.environmentRotation),
        }
        data.tone_mapping = normalizeToneMapping(data.tone_mapping ?? DEFAULT_TONE_MAPPING)

        const visual = data.visualSettings
        const base = START_PROJECT_PARAMS.visualSettings
        data.visualSettings = {
            quality: ['off', 'low', 'medium', 'hight'].includes(visual?.quality) ? visual.quality : base.quality,
            shadows: typeof visual?.shadows === 'boolean' ? visual.shadows : base.shadows,
            refraction: typeof visual?.refraction === 'boolean' ? visual.refraction : base.refraction,
            ambientOcclusion: typeof visual?.ambientOcclusion === 'boolean' ? visual.ambientOcclusion : base.ambientOcclusion,
            softShadows: typeof visual?.softShadows === 'boolean' ? visual.softShadows : base.softShadows,
        }

        startProjectParams.value = data
        currentProjectParams.value = JSON.parse(JSON.stringify(data))

        if (data.rooms?.length) {
            startRoomData.value = data.rooms[0].params
        }
        if (data.camera) startCameraData.value = data.camera
        if (data.height_clamp != null) startHeightClamp.value = data.height_clamp

    }

    const loadProjectFromData = async (newProject: IProjectParams) => applyProject(newProject)

    const getStartProjectParams = computed(() => {
        return startProjectParams.value
    })

    const getStartRoomData = computed(() => {
        return startRoomData.value
    })

    const getStartCameraData = computed(() => {
        return startCameraData.value
    })

    const getStartHeightClamp = computed(() => {
        const roomHeight = useWallHeightStore().wallHeightMm * 10
        if (!roomHeight) return startHeightClamp.value
        return Math.min(Number(startHeightClamp.value), roomHeight)
    })

    const getCurrentProjectParams = computed(() => {
        return currentProjectParams.value
    })


    return {
        getStartProjectParams,
        getStartRoomData,
        getStartCameraData,
        getStartLightsData,
        getStartHeightClamp,
        getLightDirection,
        getEnvironmentIntensity,
        getEnvironmentRotation,
        getCurrentProjectParams,
        getVisualSettings,
        getRefractionValue,
        getToneMapping,

        setLightRange,
        setLightDirection,
        setEnvironmentIntensity,
        setEnvironmentRotation,
        updateProjectParams,
        updateStartRoomData,
        updateDefaultData,
        setVisualSettings,
        setRefractionValue,
        createNewProject,
        loadProjectFromData,
        setToneMapping
    };

});