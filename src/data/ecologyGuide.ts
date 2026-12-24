import { PlantType, TerrainType } from '../sim/types';

export interface EcologyComparison {
  id: string;
  title: string;
  subtitle: string;
  simplifiedModel: string;
  realEcology: string;
}

export const ECOLOGY_COMPARISONS: EcologyComparison[] = [
  {
    id: 'hydrology',
    title: 'Flood Pulses & Side Channels',
    subtitle: 'Water availability, swales, and floodplain connectivity',
    simplifiedModel:
      'River stage rises in Spring snowmelt and Monsoon storms, seeping laterally across nearby grid cells. Digging swales extends water reach, and triggering a Water Pulse simulates an overbank flood on demand.',
    realEcology:
      'Middle Rio Grande hydrology is governed by mountain snowpack, Cochiti and Elephant Butte reservoirs, levees, irrigation diversions (acequias), and shallow alluvial aquifers. Historically, unconstrained spring floods scoured sandbars and recharged groundwater across a wide braided floodplain.',
  },
  {
    id: 'cottonwood',
    title: 'Rio Grande Cottonwood',
    subtitle: 'Populus deltoides ssp. wislizeni',
    simplifiedModel:
      'Seedlings establish on moist, open soil and mature within 2–3 game years. Mature trees cast cooling shade on neighboring cells, drop autumn leaf litter, and release spring fluff that can naturally sprout nearby.',
    realEcology:
      'Cottonwoods are flood-dependent pioneers: their tiny seeds stay viable for only a few weeks in late spring and must land on freshly scoured, slowly receding wet sandbars. Real trees take 15–30 years to form full canopy and live 80–120+ years; without overbank floods, aging stands fail to regenerate.',
  },
  {
    id: 'willow',
    title: 'Coyote Willow',
    subtitle: 'Salix exigua',
    simplifiedModel:
      'Thrives along wet riverbanks and swales, slows moisture loss in adjacent soil, spreads vegetatively to wet neighbors, and provides early-spring pollen plus dense low-story bird cover.',
    realEcology:
      'Coyote willow forms clonal root networks that armor riverbanks against erosion and trap fine sediment. Its early-spring catkins are a critical food source for emerging native bees, and dense willow thickets over wet ground form prime nesting habitat for endangered Southwestern willow flycatchers.',
  },
  {
    id: 'grasses',
    title: 'Native Grasses & Wildflowers',
    subtitle: 'Alkali sacaton, Indian ricegrass, globemallow & asters',
    simplifiedModel:
      'Tolerate moderate-to-low moisture, slow surface evaporation, resist saltcedar colonization, and bloom in Spring and Summer. Pollinator visits increase their natural spread to adjacent bare tiles.',
    realEcology:
      'Riparian meadows include dozens of bunchgrasses, sedges, and forbs adapted to alkaline soils and seasonal drought. Deep fibrous roots build soil organic matter and infiltration, while staggered bloom times sustain hundreds of native solitary bee and butterfly species.',
  },
  {
    id: 'pollinators',
    title: 'Native Pollinators',
    subtitle: 'Solitary bees, bumblebees & riparian butterflies',
    simplifiedModel:
      'Pollinator agents emerge when willow catkins or native wildflowers bloom, fly between flowering tiles, and directly boost plant spread rates before going dormant in Winter.',
    realEcology:
      'New Mexico hosts over 1,000 native bee species alongside monarchs, swallowtails, and hoverflies. Their populations depend not only on floral diversity across seasons, but also on undisturbed bare soil or pithy stems for nesting and freedom from pesticide drift.',
  },
  {
    id: 'birds',
    title: 'Riparian Birds',
    subtitle: 'Flycatchers, yellow-billed cuckoos, blackbirds & kingfishers',
    simplifiedModel:
      'Birds arrive when multi-layered habitat develops (mature cottonwood canopy + willow understory + insect/pollinator food). They perch in trees, forage along water, and occasionally disperse native seeds.',
    realEcology:
      'The Rio Grande is a vital flyway for over 250 bird species. Specialists like the Southwestern willow flycatcher and western yellow-billed cuckoo require large, contiguous tracts of multi-story riparian woodland with humid microclimates—far larger than a single small stretch.',
  },
  {
    id: 'saltcedar',
    title: 'Invasive Saltcedar',
    subtitle: 'Tamarix ramosissima',
    simplifiedModel:
      'Occasionally colonizes bare, dry, unshaded soil, draws down local soil moisture faster than natives, and reduces pollinator and bird habitat quality until cleared or shaded out.',
    realEcology:
      'Introduced in the 1800s for erosion control, saltcedar thrives where dams have altered natural flooding and increased soil salinity. Real management is nuanced: while dense monocultures degrade native diversity and raise wildfire risk, saltcedar can temporarily provide nesting structure for birds if cleared without restoring native willow first.',
  },
  {
    id: 'timescales',
    title: 'Seasons & Timescales',
    subtitle: 'Accelerated ecological time',
    simplifiedModel:
      'One full year passes in about 72 seconds at 1x speed, compressing multi-decade forest succession and population dynamics into a relaxing 5–10 minute play session.',
    realEcology:
      'Real bosque restoration unfolds over decades. Hydrological reconnection, soil recovery, canopy closure, and wildlife recolonization require long-term stewardship, adaptive water management, and watershed-scale coordination.',
  },
];

export interface SpeciesQuickInfo {
  name: string;
  scientific: string;
  role: string;
  modelNote: string;
  realityNote: string;
}

export const PLANT_INFO: Record<PlantType, SpeciesQuickInfo> = {
  none: {
    name: 'Open Soil',
    scientific: 'Alluvial sand & silt',
    role: 'Bare floodplain ground. Ready for planting or natural seed recruitment when moist.',
    modelNote: 'Dry, unshaded bare tiles can be colonized by invasive saltcedar.',
    realityNote: 'Moist bare sandbars after spring floods are the exact nursery sites cottonwoods need.',
  },
  cottonwood: {
    name: 'Rio Grande Cottonwood',
    scientific: 'Populus deltoides ssp. wislizeni',
    role: 'Keystone canopy tree. Cools soil with shade, enriches organic matter, and hosts nesting birds.',
    modelNote: 'Reaches mature canopy in ~2–3 game years and seeds nearby wet sandbars in Spring.',
    realityNote: 'Real cottonwoods take 15–30+ years to mature and rely on natural spring overbank floods.',
  },
  willow: {
    name: 'Coyote Willow',
    scientific: 'Salix exigua',
    role: 'Bank-stabilizing shrub. Retains bank moisture, blooms early for pollinators, and shelters birds.',
    modelNote: 'Boosts moisture retention in adjacent tiles and spreads along wet channels.',
    realityNote: 'Clonal roots bind erodible riverbanks and create dense nesting cover for flycatchers.',
  },
  grass: {
    name: 'Native Grasses & Forbs',
    scientific: 'Sporobolus airoides & native wildflowers',
    role: 'Drought-resilient meadow cover. Slows evaporation, resists invasives, and feeds pollinators.',
    modelNote: 'Blooms in Spring/Summer; pollinator visits accelerate spread to neighboring tiles.',
    realityNote: 'Dozens of native bunchgrasses and wildflowers build soil carbon and sustain native bees.',
  },
  saltcedar: {
    name: 'Saltcedar (Invasive)',
    scientific: 'Tamarix ramosissima',
    role: 'Non-native shrub that draws extra moisture and crowds out native understory.',
    modelNote: 'Drains nearby soil moisture and offers minimal value to native pollinators here.',
    realityNote: 'Real restoration clears saltcedar gradually while replanting natives so birds keep shelter.',
  },
};

export const TERRAIN_INFO: Record<TerrainType, { label: string; note: string }> = {
  river: {
    label: 'Rio Grande Channel',
    note: 'Main flowing channel. Seasonal snowmelt and monsoons raise water levels and recharge banks.',
  },
  swale: {
    label: 'Side Channel / Swale',
    note: 'Restored shallow depression that carries seasonal floodwater deeper into the floodplain.',
  },
  sandbar: {
    label: 'River Sandbar',
    note: 'Low, moist alluvial bar ideal for willow thickets and cottonwood seedling recruitment.',
  },
  floodplain: {
    label: 'Bosque Floodplain',
    note: 'Mid-elevation terrace suited for cottonwood groves and diverse native meadows.',
  },
  terrace: {
    label: 'Upper Terrace',
    note: 'Higher, drier bench where drought-tolerant native grasses thrive unless water is channeled nearby.',
  },
};
