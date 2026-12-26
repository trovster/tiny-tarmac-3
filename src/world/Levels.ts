export type Mood = 'summer' | 'autumn' | 'pines' | 'night' | 'christmas'
/** What stands at a delivery. */
export type Place = 'farm' | 'barn' | 'stables' | 'windmill' | 'fuel' | 'inn' | 'chapel' | 'honey' | 'sawmill' | 'ranger' | 'camp' | 'treehouse' | 'cabin' | 'lodge' | 'workshop'
/** Landmarks out in the woods and fields, to steer by. */
export type Mark = 'hill' | 'lake' | 'lookout' | 'watertower' | 'windpump' | 'mast' | 'plane' | 'bus' | 'cars' | 'wagons' | 'ruins' | 'stones' | 'toadstools' | 'picnic' | 'tractor' | 'bales' | 'logs' | 'tents' | 'graves' | 'xmastree' | 'igloo' | 'snowmen' | 'pond'
/** How a dead end is shut. */
export type End = 'roadblock' | 'rockfall' | 'logs' | 'fallen'
/** What grows in a field. You can drive through all of it, but the farmer sends a bill. */
export type Crop = 'wheat' | 'corn' | 'lavender' | 'sunflowers' | 'pumpkins' | 'cabbages' | 'firs'
type XZ = [x: number, z: number]

/**
 * A level is drawn by hand: north is -z, east is +x, in metres. Everything along the road is a share of its length (0 to 1).
 * tests/sim.test.mjs checks that nothing overlaps, every shortcut is worth it, and every dead end is shut. tests/map.mjs draws them all.
 */
export interface LevelDef {
  id: string; name: string; mood: Mood
  /** Where the woods, the loose rocks and the plants fall. */
  seed: number
  /** The main road from the gate of the depot, heading east. */
  road: XZ[]
  /** Five deliveries, in order: where the loop leaves the road, which side (1 is the driver's left) and what is there. */
  stops: [at: number, side: 1 | -1, place: Place][]
  /** Shortcuts: where they leave the road and join it again, and how far they bow out (m). */
  cuts: [from: number, to: number, bow: number][]
  /** Dead ends: where they leave, the turn off (degrees, positive is left), length (m), how much they curl (degrees), how they are shut, and which shortcut they fork from, if not the road. */
  spurs: [at: number, turn: number, length: number, curl: number, end: End, cut?: number][]
  /** Fields of crops: the middle, the size (m) and the turn (degrees). Tracks and rivers run through them. */
  fields: [crop: Crop, x: number, z: number, wide: number, deep: number, turn?: number][]
  sites: [mark: Mark, x: number, z: number, turn?: number, size?: number][]
  river?: XZ[]
  rail?: XZ[]
  /** How many other vehicles drive the main road, the other way. */
  traffic: number
  /** Telegraph poles along the road. */
  poles?: boolean
  rocks: number
  /** 0 to 1: how much of the map is woodland. The rest is open meadow, with a tree here and there. */
  woods: number
  /** 0 to 1: how much of the grip snow takes away. */
  snow: number
  /** The bot's time (s) on the main road, checked by tests/play.mjs. Beat it for the second star. */
  par: number
}

export const LEVELS: LevelDef[] = [
  { // Three long legs through farmland, with the railway and the river across them. The fields between the legs are the way to win.
    traffic: 2, id: 'meadow', name: 'Meadow Lane', mood: 'summer', seed: 7,
    road: [[-280, 40], [-215, 62], [-130, 120], [-20, 152], [85, 130], [128, 60], [60, -5], [-40, -10], [-110, -58], [-95, -145], [10, -178], [115, -145], [205, -95], [275, -30], [325, 40]],
    stops: [[0.05, 1, 'farm'], [0.125, -1, 'stables'], [0.435, 1, 'windmill'], [0.535, 1, 'fuel'], [0.84, -1, 'barn']],
    cuts: [[0.18, 0.42, 6], [0.6, 0.79, 8]],
    spurs: [[0.1, -70, 80, -30, 'roadblock'], [0.27, -80, 70, 40, 'logs'], [0.34, -70, 48, 0, 'fallen'], [0.66, 80, 95, 40, 'roadblock'], [0.72, 75, 50, 0, 'rockfall'], [0.92, 80, 65, -20, 'logs'], [0.95, -80, 75, 30, 'fallen']],
    fields: [['wheat', 45, 92, 95, 44, 36], ['lavender', -55, -118, 62, 36, 28], ['sunflowers', 80, -62, 76, 58, 0], ['corn', 235, 95, 74, 56, -40], ['cabbages', -205, 212, 72, 38, 0], ['wheat', -215, -70, 86, 62, 10], ['wheat', 225, -185, 84, 54, -20]],
    sites: [['windpump', -262, 5], ['watertower', 118, -8], ['wagons', 151, -62, 0], ['lake', 285, 175, 0, 32], ['hill', -165, -195, 0, 26], ['hill', 320, -170, 0, 26], ['hill', -300, -150, 0, 24], ['stones', -205, -140], ['toadstools', 118, 185], ['picnic', 60, 215, 20], ['ruins', -160, -30, 15], ['bales', -60, 70, 30], ['tractor', 88, 92, 50], ['tents', 262, -140, 30], ['bales', 250, 20, 0], ['tractor', -186, -22, 200], ['logs', -115, 215, 20]],
    river: [[-10, -250], [2, -178], [8, -110], [-12, -55], [-8, -5], [-18, 45], [-22, 95], [-42, 148], [-62, 200], [-50, 250]],
    rail: [[172, -250], [158, -185], [150, -127], [150, -40], [165, 50], [190, 140], [210, 250]],
    poles: true, rocks: 60, woods: 0.3, snow: 0, par: 143,
  },
  { // In and out of the hills, under trees the colour of the truck.
    traffic: 2, id: 'amber', name: 'Amber Woods', mood: 'autumn', seed: 19,
    road: [[-280, 150], [-210, 162], [-150, 90], [-178, 0], [-150, -110], [-60, -165], [20, -110], [0, -10], [-40, 80], [20, 165], [120, 160], [165, 80], [130, -20], [170, -120], [260, -150], [315, -80], [300, 20]],
    stops: [[0.05, 1, 'inn'], [0.2, 1, 'chapel'], [0.42, -1, 'honey'], [0.62, 1, 'ranger'], [0.86, -1, 'treehouse']],
    cuts: [[0.25, 0.4, 8], [0.47, 0.61, 7]],
    spurs: [[0.11, -70, 58, -30, 'fallen'], [0.15, 80, 70, 30, 'logs'], [0.3, 80, 55, 30, 'rockfall'], [0.385, 80, 58, 10, 'logs'], [0.5, -90, 48, 0, 'rockfall', 0], [0.5, -80, 62, -20, 'fallen'], [0.7, -75, 90, 40, 'logs'], [0.8, 75, 50, 0, 'roadblock'], [0.93, -80, 70, -40, 'fallen']],
    fields: [['pumpkins', -72, 12, 70, 38, 10], ['corn', 88, 45, 60, 66, 8], ['pumpkins', 262, 52, 60, 54, -10], ['wheat', -245, -165, 80, 60, 0], ['cabbages', -70, 212, 90, 40, 0], ['corn', 300, 120, 70, 60, 10]],
    sites: [['hill', 78, -46, 0, 22], ['hill', -255, 40, 0, 22], ['hill', 225, 165, 0, 28], ['hill', 160, -212, 0, 26], ['hill', -150, -206, 0, 26], ['lake', 62, -192, 0, 28], ['graves', -250, -70, 10], ['ruins', 130, 215, 20], ['stones', -95, 150], ['toadstools', -28, 20], ['picnic', 20, 218, 20], ['bus', 335, 45, 20], ['tents', -240, 215, 40], ['logs', 60, 100, 30], ['tractor', 222, 88, 60], ['lookout', 250, -28], ['bales', -200, -215, 0], ['cars', -40, -135, 30], ['logs', 0, -215, 80]],
    rocks: 90, woods: 0.5, snow: 0, par: 160,
  },
  { // Switchbacks up to the sawmills, and over the river three times.
    traffic: 3, id: 'pines', name: 'Pine Pass', mood: 'pines', seed: 31,
    road: [[-280, -20], [-225, -58], [-190, -150], [-110, -192], [-20, -168], [40, -105], [-40, -58], [-130, -20], [-150, 60], [-90, 125], [0, 112], [60, 42], [130, -20], [200, -92], [280, -70], [292, 20], [220, 80], [152, 130], [200, 190], [300, 182]],
    stops: [[0.07, 1, 'cabin'], [0.2, 1, 'sawmill'], [0.38, 1, 'camp'], [0.62, 1, 'sawmill'], [0.85, 1, 'ranger']],
    cuts: [[0.43, 0.6, 10], [0.67, 0.83, -8]],
    spurs: [[0.05, -80, 70, -20, 'logs'], [0.135, 70, 45, 0, 'fallen'], [0.14, -75, 50, -30, 'rockfall'], [0.27, 70, 52, -30, 'roadblock'], [0.36, -70, 55, 0, 'logs'], [0.48, -70, 62, -20, 'fallen'], [0.56, -75, 58, 40, 'logs'], [0.7, 75, 60, 0, 'rockfall'], [0.93, -80, 48, -30, 'logs']],
    fields: [['firs', 232, -22, 72, 46, 0], ['firs', 262, 135, 60, 40, -30], ['wheat', 30, -12, 56, 46, -30], ['lavender', -245, 130, 76, 56, 0], ['firs', 60, -195, 70, 46, 10]],
    sites: [['hill', 135, -195, 0, 25], ['hill', -262, -205, 0, 26], ['hill', -262, 205, 0, 26], ['hill', 325, -195, 0, 28], ['lake', -215, 55, 0, 26], ['hill', -95, -100, 0, 13], ['lookout', -12, 62], ['lookout', 262, -165], ['logs', 112, -82, 20], ['logs', -65, -215, 70], ['plane', 40, 205, 60], ['tents', -10, 165, 30], ['mast', 325, 100], ['picnic', -40, 205, 0], ['toadstools', 150, 40], ['stones', -300, 80], ['cars', 180, 215, 60], ['ruins', 90, 90, 15], ['tractor', 277, -36, 10]],
    river: [[-112, -250], [-92, -190], [-68, -120], [-58, -53], [-38, 5], [-48, 60], [-38, 122], [-72, 180], [-80, 250]],
    rocks: 130, woods: 0.6, snow: 0, par: 173,
  },
  { // Round the lake by moonlight and back across your own road.
    traffic: 3, id: 'night', name: 'Owl Hollow', mood: 'night', seed: 43,
    road: [[-280, 80], [-200, 112], [-110, 152], [0, 132], [55, 40], [50, -70], [120, -150], [230, -132], [282, -30], [220, 55], [120, 20], [0, -20], [-80, -62], [-150, -140], [-235, -165], [-300, -110]],
    stops: [[0.05, 1, 'inn'], [0.1, 1, 'treehouse'], [0.34, 1, 'fuel'], [0.42, 1, 'lodge'], [0.86, -1, 'honey']],
    cuts: [[0.14, 0.295, 6], [0.47, 0.68, -8]],
    spurs: [[0.115, -80, 50, 0, 'logs'], [0.21, -70, 85, 30, 'rockfall'], [0.4, 80, 55, 20, 'fallen'], [0.55, 75, 42, 10, 'roadblock'], [0.63, 75, 80, 30, 'logs'], [0.82, 70, 85, -30, 'fallen'], [0.93, 80, 55, -20, 'logs']],
    fields: [['corn', -95, 48, 64, 44, 0], ['wheat', 145, 206, 92, 54, 8], ['pumpkins', -215, -70, 66, 50, 0], ['cabbages', 305, 70, 64, 50, 0], ['lavender', -165, -205, 70, 40, 0]],
    sites: [['lake', 122, -58, 0, 34], ['lookout', 20, 205], ['toadstools', -150, -60], ['ruins', -5, 35, 15], ['stones', 243, -62], ['mast', -75, -205], ['bus', 105, 75, 50], ['graves', -255, 5, 10], ['tents', 255, 180, 20], ['hill', 325, -205, 0, 26], ['hill', -185, 210, 0, 26], ['hill', 330, 200, 0, 26], ['picnic', 40, -205, 0], ['watertower', -200, 0], ['logs', -70, -120, 40], ['cars', 170, 95, 20], ['tractor', -250, -40, 30]],
    river: [[-20, -250], [-35, -180], [-38, -100], [-38, -34], [-48, 40], [-28, 98], [-32, 146], [-60, 200], [-65, 250]],
    poles: true, rocks: 70, woods: 0.45, snow: 0, par: 160,
  },
  { // A long way round the white fields, to the workshop in the trees.
    traffic: 4, id: 'christmas', name: 'Christmas Eve', mood: 'christmas', seed: 25,
    road: [[-280, -160], [-205, -132], [-130, -55], [-165, 50], [-110, 145], [0, 168], [72, 92], [30, 0], [48, -105], [140, -170], [242, -142], [255, -40], [180, 32], [190, 125], [285, 160]],
    stops: [[0.05, 1, 'cabin'], [0.22, 1, 'farm'], [0.48, 1, 'chapel'], [0.76, 1, 'lodge'], [0.9, 1, 'workshop']],
    cuts: [[0.265, 0.47, 9], [0.535, 0.74, -10]],
    spurs: [[0.1, -75, 65, 20, 'logs'], [0.14, 80, 52, -20, 'fallen'], [0.19, -80, 55, 0, 'roadblock'], [0.32, -75, 55, 20, 'logs'], [0.39, -70, 55, 30, 'rockfall'], [0.6, 75, 62, -20, 'logs'], [0.82, -60, 60, 40, 'fallen'], [0.95, -80, 50, 0, 'roadblock']],
    fields: [['firs', 112, -60, 70, 46, 20], ['cabbages', -50, 128, 74, 34, 8], ['firs', -235, 60, 74, 56, 0], ['firs', 134, 204, 66, 46, 0]],
    sites: [['xmastree', 262, 118], ['pond', -80, 15, 0, 26], ['pond', 110, 45, 0, 22], ['igloo', -45, -190, 20, 5], ['snowmen', 160, 95, 10], ['snowmen', -110, -100, 30], ['snowmen', 90, -200, 0], ['hill', -300, 200, 0, 28], ['hill', 325, -190, 0, 28], ['hill', 325, 60, 0, 24], ['hill', -120, -215, 0, 24], ['lookout', -5, -60], ['logs', 95, 0, 30], ['wagons', -44, -62, 2], ['ruins', 200, -205, 20], ['igloo', 20, 215, 0, 5], ['stones', -180, 205], ['cars', 300, 205, 80]],
    rail: [[-32, -250], [-42, -150], [-44, -50], [-24, 60], [-30, 168], [-20, 250]],
    rocks: 50, woods: 0.45, snow: 0.45, par: 162,
  },
]
