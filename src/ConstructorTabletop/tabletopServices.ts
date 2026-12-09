type ServiceId = string | number

type TabletopService = {
    ID: ServiceId
    NAME?: string
    CODE?: string
    LOGIC_GROUP?: string
    NEW_CONSTRUCTOR_GROUP?: string[]
    NEW_CONSTRUCTOR_CHOISEGROUP?: string[]
    separated?: string | number | null
    value?: boolean
    width?: string | number
    EURO_WIDTH?: string | number
    RADIUS?: string | number
    CORNER?: string | number
    CORNER_DEPTH?: string | number
    visible?: boolean
    show_props?: string[] | boolean
}

type TabletopProfile = Pick<TabletopService, 'ID' | 'value'>
type ProfileSettings = { PROFILE: ServiceId; SERVICE?: ServiceId[] }
type TabletopSection = { serviseData?: TabletopService[] }

export function getTabletopCutServiceId(
    serviceIds: readonly (ServiceId | null | undefined)[] | null | undefined,
    services: Record<ServiceId, { isseparate?: ServiceId } | undefined>,
): string {
    const id = serviceIds?.find(id => id != null && String(services[id]?.isseparate) === '1')
    return String(id ?? '98683')
}

export function isGlobalService(service?: TabletopService) {
    return parseInt(String(service?.separated), 10) === 0
}

export function getProfileServices<T extends TabletopService>(
    services: T[],
    activeProfileId: ServiceId | undefined,
    profileSettings: Record<string, ProfileSettings>,
) {
    if (activeProfileId == null) return null

    const settings = Object.values(profileSettings).find(
        ({ PROFILE }) => String(PROFILE) === String(activeProfileId),
    )
    if (!Array.isArray(settings?.SERVICE)) return null

    const allowedIds = new Set(settings.SERVICE.map(String))
    return services.filter(service => allowedIds.has(String(service.ID)))
}

export function createSectionService(
    definition: TabletopService,
    value: boolean,
    saved?: TabletopService,
): TabletopService {
    return {
        ID: definition.ID,
        NAME: definition.NAME,
        NEW_CONSTRUCTOR_GROUP: definition.NEW_CONSTRUCTOR_GROUP,
        NEW_CONSTRUCTOR_CHOISEGROUP: definition.NEW_CONSTRUCTOR_CHOISEGROUP,
        value,
        RADIUS: definition.RADIUS,
        EURO_WIDTH: definition.EURO_WIDTH ? saved?.EURO_WIDTH ?? definition.EURO_WIDTH : definition.EURO_WIDTH,
        CORNER: definition.CORNER,
        CORNER_DEPTH: definition.CORNER_DEPTH,
        CODE: definition.CODE,
        LOGIC_GROUP: definition.LOGIC_GROUP,
        separated: definition.separated,
        visible: definition.visible,
        show_props: definition.show_props,
        width: saved?.width ?? definition.width,
    }
}

export function syncTabletopServices(
    config: { USLUGI?: TabletopService[]; PROFILE?: TabletopProfile[] },
    grid: TabletopSection[][],
    currentServices: TabletopService[],
    profileSettings: Record<string, ProfileSettings>,
) {
    const activeProfileId = config.PROFILE?.find(profile => profile.value)?.ID
    const allowedServices = getProfileServices(currentServices, activeProfileId, profileSettings)
    const allowedIds = allowedServices && new Set(allowedServices.map(service => String(service.ID)))
    const savedServices = new Map((config.USLUGI ?? []).map(service => [String(service.ID), service]))
    const selectedSectionIds = new Set<string>()
    const sections = grid.flat().map(section => {
        const saved = new Map((section.serviseData ?? []).map(service => [String(service.ID), service]))
        for (const [id, service] of saved) {
            if (service.value) selectedSectionIds.add(id)
        }
        return { section, saved }
    })

    config.USLUGI = currentServices.map(definition => {
        const id = String(definition.ID)
        const previous = savedServices.get(id)
        const wasSelected = isGlobalService(previous) ? previous?.value : selectedSectionIds.has(id)
        return {
            ...definition,
            value: isGlobalService(definition) && (!allowedIds || allowedIds.has(id)) && Boolean(wasSelected),
        }
    })

    const sectionDefinitions = allowedIds
        ? config.USLUGI.filter(service => allowedIds.has(String(service.ID)))
        : config.USLUGI

    for (const { section, saved } of sections) {
        section.serviseData = sectionDefinitions.map(definition => {
            const id = String(definition.ID)
            const previous = savedServices.get(id)
            const savedInSection = saved.get(id)
            const previousSelection = isGlobalService(previous) ? previous?.value : savedInSection?.value
            const selected = isGlobalService(definition)
                ? definition.value
                : previousSelection
            return createSectionService(definition, Boolean(selected), savedInSection)
        })
    }
}
