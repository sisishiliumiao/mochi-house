/* ==========================================================================
   CATLOFT · 场景目录
   所有可选项集中在这里：时段、窗形、窗框、家具、绿植、地毯、猫咪、导出规格。
   场景画幅保持原型比例：1200 × 300（4:1 宽画幅）。
   ========================================================================== */
'use strict';

const WORLD = Object.freeze({ width: 1200, height: 300, floorY: 247, baseY: 282, cycle: 10 });
const FURNITURE_SCALE = 0.75;
const PLANT_SCALE = 0.75;
const RUG_CENTER_Y = 271;
const WALL_DECOR_Y = 98;
const MAX_FURNITURE = 3;

const SLOT_ORDER = ['left', 'center', 'right'];
const SLOT_LABELS = { left: '靠左', center: '居中', right: '靠右' };
const SLOT_SHORT = { left: '左', center: '中', right: '右' };

const THEME_ORDER = ['day', 'sunset', 'night', 'rain', 'dawn'];

const THEMES = {
  day: {
    id: 'day', name: '晴天', en: 'SUNNY NOON', clock: '10:20', icon: 'sun',
    tagline: '日光懒洋洋地铺满木地板', night: false, rain: false,
    wall: '#E8DCC6', wallAlt: '#E0D2BA', wallLine: '#D3C2A6', wainscot: '#CFC0A7', trim: '#F6EDDC',
    baseboard: '#A88A68', floor: '#A97955', floorAlt: '#9B6C4B', floorLine: '#83593E', floorLight: '#BD8C63',
    shadow: '#5D3E2B', curtain: '#B95F49', curtainDark: '#974634', curtainLight: '#D57B62', rod: '#6B4734',
    sky: ['#4C92C2', '#6AAFD2', '#8EC6DD', '#BFDDE2', '#E9EEDD'], sun: '#FFF2BE', sunGlow: '#FFE59A',
    hills: ['#7CA07A', '#4F7E62'], silhouette: '#456F58', cloud: '#FFFDF4', cloudShade: '#D3E3E1',
    dust: '#FFEDB8', ray: '#FFF1BE', vignette: '.2',
    bunting: ['#D7674F', '#E9B55A', '#5E8C7B', '#F0E2CA', '#8B6E9A'],
  },
  sunset: {
    id: 'sunset', name: '夕阳', en: 'GOLDEN HOUR', clock: '18:40', icon: 'sunset',
    tagline: '橘色晚霞慢悠悠地漫过窗台', night: false, rain: false,
    wall: '#D49A84', wallAlt: '#C88D78', wallLine: '#B47A67', wainscot: '#B67A66', trim: '#F1C5A0',
    baseboard: '#7F4F40', floor: '#774F41', floorAlt: '#684438', floorLine: '#55362C', floorLight: '#95654F',
    shadow: '#3C241D', curtain: '#8E4C52', curtainDark: '#713A42', curtainLight: '#AD6660', rod: '#492D29',
    sky: ['#514780', '#8B5789', '#D7746D', '#F0A06F', '#F8CF8E'], sun: '#FFE19C', sunGlow: '#FFB76D',
    hills: ['#6B5674', '#493C5C'], silhouette: '#3C304D', cloud: '#F2A986', cloudShade: '#D48972',
    dust: '#FFD3A2', ray: '#FFB36A', vignette: '.18',
    bunting: ['#F4C276', '#D6735D', '#76628A', '#F3DEC0', '#C48A73'],
  },
  night: {
    id: 'night', name: '夜晚', en: 'QUIET NIGHT', clock: '22:30', icon: 'moon',
    tagline: '月亮和星星都醒了，猫也开始巡夜', night: true, rain: false,
    wall: '#1B2F4B', wallAlt: '#172A43', wallLine: '#122238', wainscot: '#14253B', trim: '#345172',
    baseboard: '#0B1728', floor: '#253851', floorAlt: '#1D2E45', floorLine: '#132135', floorLight: '#344C67',
    shadow: '#08121F', curtain: '#335177', curtainDark: '#243E60', curtainLight: '#45678F', rod: '#0B1728',
    sky: ['#071226', '#0B1B36', '#12294A', '#1C3B60', '#2B5175'], sun: '#F6EBC7', sunGlow: '#BFD5FF',
    hills: ['#10243E', '#0A192E'], silhouette: '#081426', cloud: '#2A4568', cloudShade: '#1C3554',
    dust: '#F6E2A5', ray: '#B7D1FF', vignette: '.32',
    bunting: ['#F0C576', '#DC855D', '#7BA2B6', '#EADDC2', '#B18AA0'],
  },
  rain: {
    id: 'rain', name: '雨天', en: 'RAINY DAY', clock: '15:20', icon: 'rain',
    tagline: '雨点敲着窗，最适合窝在家里', night: false, rain: true,
    wall: '#A7BABA', wallAlt: '#9CAFB0', wallLine: '#8FA3A4', wainscot: '#8EA3A3', trim: '#D8E3DE',
    baseboard: '#5F7776', floor: '#6F7D78', floorAlt: '#64726D', floorLine: '#4F5E5A', floorLight: '#83908A',
    shadow: '#374743', curtain: '#57767D', curtainDark: '#405E66', curtainLight: '#6E8C91', rod: '#374B4D',
    sky: ['#3E5663', '#526D79', '#708992', '#91A7AC', '#B7C7C8'], sun: '#DFE8E5', sunGlow: '#CBDADB',
    hills: ['#5C7779', '#435E62'], silhouette: '#3A5055', cloud: '#B9C9CA', cloudShade: '#8BA1A4',
    dust: '#D6E3E0', ray: '#BFD5D7', vignette: '.24',
    bunting: ['#C88468', '#DEBF8B', '#6F8F8C', '#D3CDBE', '#8F7B8B'],
  },
  dawn: {
    id: 'dawn', name: '清晨', en: 'SOFT DAWN', clock: '06:10', icon: 'dawn',
    tagline: '薄雾和第一缕光一起醒来', night: false, rain: false,
    wall: '#E7D2BC', wallAlt: '#DEC6AE', wallLine: '#D1B69A', wainscot: '#D1B59B', trim: '#F6E7D7',
    baseboard: '#AD8262', floor: '#9B7056', floorAlt: '#8D634B', floorLine: '#744E3C', floorLight: '#AF8164',
    shadow: '#5D4034', curtain: '#C68F80', curtainDark: '#A67165', curtainLight: '#DBA99A', rod: '#5E4235',
    sky: ['#6F98B0', '#9CB7C3', '#D6C6B9', '#F0CFB3', '#F8DFBC'], sun: '#FFE3AB', sunGlow: '#FFD09A',
    hills: ['#7F9A8C', '#5C7C70'], silhouette: '#4E6C62', cloud: '#F3DDCC', cloudShade: '#DCC1B0',
    dust: '#FFE5C8', ray: '#FFE2C1', vignette: '.16',
    bunting: ['#D28265', '#E4B57C', '#76968D', '#D4BEA3', '#F1DFCB'],
  },
};

const WINDOW_SLOTS = { left: 220, center: 600, right: 980 };

const WINDOW_SHAPES = [
  { id: 'square', name: '方窗', en: 'SQUARE', note: '经典格子窗', w: 154, h: 124, top: 34 },
  { id: 'round', name: '圆窗', en: 'ROUND', note: '把月亮装进画框', w: 144, h: 144, top: 28 },
  { id: 'arch', name: '拱窗', en: 'ARCH', note: '带一点旧时光的弧度', w: 136, h: 148, top: 26 },
  { id: 'wide', name: '宽景窗', en: 'PANORAMA', note: '把整片天空搬进房间', w: 228, h: 108, top: 40 },
];

const WINDOW_FRAMES = [
  { id: 'walnut', name: '胡桃木', base: '#6B4A36', light: '#9A7154', dark: '#493123' },
  { id: 'cream', name: '奶油白', base: '#D9C7AE', light: '#F4E6D2', dark: '#AE987C' },
  { id: 'sage', name: '鼠尾草', base: '#56736A', light: '#86A095', dark: '#3B554E' },
  { id: 'ink', name: '墨蓝', base: '#283B52', light: '#4B6584', dark: '#18263A' },
];

const FURNITURE_PALETTES = [
  { id: 'terracotta', name: '陶土', main: '#C96A4B', dark: '#9A4A35', light: '#E38D6B', accent: '#F0C07A', ink: '#5D3427' },
  { id: 'sage', name: '鼠尾草', main: '#5F7F71', dark: '#435F54', light: '#86A392', accent: '#E6BD80', ink: '#2F453C' },
  { id: 'fog', name: '雾蓝', main: '#5E7891', dark: '#415970', light: '#86A0B6', accent: '#EBC17E', ink: '#2C3E50' },
  { id: 'honey', name: '蜂蜜', main: '#C49755', dark: '#98703B', light: '#E4BC7B', accent: '#526F63', ink: '#5A4224' },
];

const FURNITURE = [
  { id: 'sofa', name: '云朵沙发', en: 'CLOUD SOFA', hint: '陷进去就不想起来', bounds: { x: -124, y: -108, w: 248, h: 118 } },
  { id: 'bookshelf', name: '故事书架', en: 'STORY SHELF', hint: '每一格都藏着一场冒险', bounds: { x: -92, y: -176, w: 184, h: 186 } },
  { id: 'cabinet', name: '唱片边柜', en: 'VINYL CABINET', hint: '放一张慢慢转的老唱片', bounds: { x: -106, y: -136, w: 212, h: 144 } },
  { id: 'armchair', name: '阅读摇椅', en: 'READING CHAIR', hint: '留给一本好书和一杯热茶', bounds: { x: -86, y: -132, w: 172, h: 140 } },
  { id: 'cattree', name: '猫爬架', en: 'CAT TREE', hint: '三层高低，够它巡视一整天', bounds: { x: -84, y: -188, w: 168, h: 198 } },
];

const PLANT_PALETTES = [
  { id: 'terracotta', name: '陶土', pot: '#B66A4B', potDark: '#894A35', potLight: '#D98966' },
  { id: 'ivory', name: '奶白', pot: '#D7C5A8', potDark: '#AE9B7D', potLight: '#ECDCC2' },
  { id: 'fog', name: '雾蓝', pot: '#647E91', potDark: '#455E72', potLight: '#8AA4B5' },
  { id: 'mustard', name: '芥末黄', pot: '#C4934F', potDark: '#966D36', potLight: '#E2B573' },
];

const PLANTS = [
  { id: 'monstera', name: '龟背竹', en: 'MONSTERA', hint: '叶片比手掌还大的热带朋友', bounds: { x: -68, y: -150, w: 136, h: 156 } },
  { id: 'cactus', name: '仙人掌', en: 'CACTUS', hint: '不用太操心，它很会照顾自己', bounds: { x: -44, y: -142, w: 88, h: 148 } },
  { id: 'fiddle', name: '琴叶榕', en: 'FIDDLE FIG', hint: '把客厅住成了一座小森林', bounds: { x: -50, y: -162, w: 100, h: 168 } },
  { id: 'snake', name: '虎尾兰', en: 'SNAKE PLANT', hint: '利落笔直，夜里也精神', bounds: { x: -38, y: -118, w: 76, h: 124 } },
  { id: 'daisy', name: '小雏菊', en: 'DAISIES', hint: '小小一束，把心情也点亮', bounds: { x: -42, y: -138, w: 84, h: 144 } },
];

const RUG_PALETTES = [
  { id: 'terracotta', name: '陶土晚霞', main: '#C66B52', alt: '#A5543F', trim: '#F0C17A', cream: '#F3E2C8', ink: '#66392C' },
  { id: 'lagoon', name: '夜湖蓝', main: '#4F788C', alt: '#3B6074', trim: '#EAC587', cream: '#ECE4D4', ink: '#293F4C' },
  { id: 'moss', name: '苔藓绿', main: '#5E7E69', alt: '#486755', trim: '#E6BC7F', cream: '#F0E5CE', ink: '#2F4838' },
  { id: 'plum', name: '暮色紫', main: '#766485', alt: '#5E4E6D', trim: '#ECC187', cream: '#ECDED2', ink: '#3B2E47' },
];

const RUG_OPTIONS = [
  { id: 'woven', name: '织纹地毯', en: 'WOVEN RUG', hint: '菱形织纹和流苏，百搭又耐看', bounds: { x: -182, y: -22, w: 364, h: 54 } },
  { id: 'oval', name: '圆绒地毯', en: 'SOFT OVAL', hint: '软乎乎的椭圆边，适合窝着打盹', bounds: { x: -158, y: -26, w: 316, h: 54 } },
  { id: 'runner', name: '长条地毯', en: 'LONG RUNNER', hint: '窄长一条，把宽画幅衬得更舒展', bounds: { x: -198, y: -20, w: 396, h: 42 } },
  { id: 'patchwork', name: '拼布地毯', en: 'PATCHWORK', hint: '像拼贴画一样，把颜色铺在地上', bounds: { x: -182, y: -26, w: 364, h: 54 } },
  { id: 'starlight', name: '星月地毯', en: 'STARLIGHT', hint: '把月亮和星星踩在脚下', bounds: { x: -175, y: -26, w: 350, h: 54 } },
];

const DECOR_PALETTES = [
  { id: 'walnut', name: '胡桃木', frame: '#6B4A36', frameLight: '#9B7050', frameDark: '#473023', paper: '#F2E6CF', accent: '#C96A4B', thread: '#EADCC1' },
  { id: 'cream', name: '奶油白', frame: '#D8C4A6', frameLight: '#F4E6D0', frameDark: '#B29A78', paper: '#FBF3E4', accent: '#6B8D84', thread: '#F2E9D8' },
  { id: 'sage', name: '鼠尾草', frame: '#5A776A', frameLight: '#88A595', frameDark: '#3E5A4E', paper: '#EEF0E3', accent: '#D28B62', thread: '#E9DDC3' },
  { id: 'ink', name: '墨蓝', frame: '#2D3E56', frameLight: '#516B89', frameDark: '#19273C', paper: '#EEE9DB', accent: '#E0B269', thread: '#DED5C2' },
];

const WALL_DECORS = [
  { id: 'portrait', name: '猫咪画像', en: 'CAT PORTRAIT', hint: '和当前猫咪同色的肖像画', bounds: { x: -48, y: -52, w: 96, h: 94 } },
  { id: 'calligraphy', name: '书法横幅', en: 'CALLIGRAPHY', hint: '猫肥家润，四个字把福气挂上墙', bounds: { x: -122, y: -54, w: 244, h: 96 } },
  { id: 'nightscape', name: '月夜山景', en: 'MOONLIT HILLS', hint: '把一小片有月亮的夜空装进画框', bounds: { x: -56, y: -50, w: 112, h: 90 } },
  { id: 'wallclock', name: '复古挂钟', en: 'WALL CLOCK', hint: '会跟着时段走的指针和小摆锤', bounds: { x: -44, y: -46, w: 88, h: 110 } },
  { id: 'shelf', name: '壁挂搁板', en: 'WALL SHELF', hint: '几本小书、一盆垂下来的绿意', bounds: { x: -56, y: -26, w: 112, h: 78 } },
  { id: 'tapestry', name: '编织挂毯', en: 'WOVEN TAPESTRY', hint: '木杆和流苏，把墙变得软乎乎的', bounds: { x: -46, y: -74, w: 92, h: 128 } },
];

const MAX_DECORS = WALL_DECORS.length;
const STAGE_EDGE = 8;
const WALL_TOP = 20;
const WALL_BOTTOM = 200;

const COATS = [
  {
    id: 'orange', name: '橘猫', en: 'GINGER', note: '好奇又贪吃的巡夜队长',
    base: '#E99545', light: '#F5B35F', shade: '#C87432', stripe: '#AE5728', patch2: '#B65E2B',
    cream: '#F9EAD4', eye: '#17334D', nose: '#A9523A', ear: '#DB947C',
  },
  {
    id: 'orangeWhite', name: '橘白', en: 'ORANGE & WHITE', note: '披着橘色小披风的白手套',
    base: '#EE9D4A', light: '#F8BC6E', shade: '#CF7C36', stripe: '#BC632B', patch2: '#C66B31',
    cream: '#FFF7EA', eye: '#3C745B', nose: '#D58B7E', ear: '#E3A18D',
  },
  {
    id: 'tuxedo', name: '奶牛猫', en: 'TUXEDO', note: '穿着燕尾服的小绅士',
    base: '#343B46', light: '#4B5563', shade: '#20252E', stripe: '#1D222B', patch2: '#1D222B',
    cream: '#F7F2E7', eye: '#F1BD52', nose: '#D68D86', ear: '#B9847F',
  },
  {
    id: 'calico', name: '三花猫', en: 'CALICO', note: '把三种好运都穿在身上',
    base: '#F2E4CF', light: '#FFF8EC', shade: '#D5C0A4', stripe: '#D37A3E', patch2: '#4A3B37',
    cream: '#FFFAF1', eye: '#3F7061', nose: '#CC8179', ear: '#DEA391',
  },
  {
    id: 'white', name: '白猫', en: 'SNOW WHITE', note: '像一团会走路的云朵',
    base: '#F4F1EC', light: '#FFFFFF', shade: '#D4CCBF', stripe: '#E3DDD3', patch2: '#E0D9CF',
    cream: '#FFFFFF', eye: '#5C9CC0', nose: '#E2A4A0', ear: '#F0BDB7',
  },
  {
    id: 'black', name: '黑猫', en: 'BLACK CAT', note: '夜里只看得见一双金眼睛',
    base: '#303642', light: '#6A7587', shade: '#191E26', stripe: '#232A35', patch2: '#202631',
    cream: '#576274', eye: '#F7C75C', nose: '#806A70', ear: '#8A6E78',
  },
  {
    id: 'blue', name: '蓝猫', en: 'BRITISH BLUE', note: '圆滚滚的蓝灰色小煤球',
    base: '#7B8CA0', light: '#9FB1C4', shade: '#5C6E83', stripe: '#6A7C91', patch2: '#718398',
    cream: '#B3C1D1', eye: '#DF9B4D', nose: '#8B7988', ear: '#A8929B',
  },
  {
    id: 'grey', name: '银灰猫', en: 'SILVER TABBY', note: '穿条纹毛衣的安静家伙',
    base: '#A4ADB6', light: '#CCD3DA', shade: '#7E8994', stripe: '#6E7A86', patch2: '#77838F',
    cream: '#EEF1F3', eye: '#4F816B', nose: '#8D8B93', ear: '#B9A6A8',
  },
  {
    id: 'cream', name: '奶油猫', en: 'CREAM', note: '像一块刚出炉的舒芙蕾',
    base: '#E8CFA9', light: '#F7E5C7', shade: '#CAAF87', stripe: '#C19F73', patch2: '#C19F73',
    cream: '#FFF4E0', eye: '#557261', nose: '#C58F7D', ear: '#DDB49C',
  },
  {
    id: 'tabby', name: '狸花猫', en: 'TABBY', note: '自带眼线的街头冒险家',
    base: '#B58A5E', light: '#D4AC7C', shade: '#8D6745', stripe: '#6F4F37', patch2: '#7B583D',
    cream: '#F0E1CB', eye: '#6A8B50', nose: '#B77E6C', ear: '#D3A18B',
  },
];

const POSES = [
  { id: 'walk', name: '慢慢散步', en: 'WALK', note: '从房间这头逛到那头' },
  { id: 'nap', name: '地毯打盹', en: 'NAP', note: '在软乎乎的地毯上做个好梦' },
];

/* ------------------------- free-position helpers ------------------------- */

function finiteOr(value, fallback) {
  if (value === null || value === undefined || value === '') return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function visualBounds(part, id) {
  if (part === 'furniture') {
    const b = byId(FURNITURE, id).bounds;
    return { x: b.x * FURNITURE_SCALE, y: b.y * FURNITURE_SCALE, w: b.w * FURNITURE_SCALE, h: b.h * FURNITURE_SCALE };
  }
  if (part === 'plant') {
    const b = byId(PLANTS, id).bounds;
    return { x: b.x * PLANT_SCALE, y: b.y * PLANT_SCALE, w: b.w * PLANT_SCALE, h: b.h * PLANT_SCALE };
  }
  return (part === 'rug' ? byId(RUG_OPTIONS, id) : byId(WALL_DECORS, id)).bounds;
}

function partVisualBox(part, id, x, y) {
  const b = visualBounds(part, id);
  return { x: x + b.x, y: y + b.y, w: b.w, h: b.h };
}

function windowPlacementBox(windowSpec) {
  const spec = windowSpec && typeof windowSpec === 'object' ? windowSpec : {};
  const shape = byId(WINDOW_SHAPES, spec.shape);
  const cx = WINDOW_SLOTS[spec.slot] ?? WINDOW_SLOTS.center;
  return { x: cx - shape.w / 2 - 34, y: shape.top - 18, w: shape.w + 68, h: shape.h + 42 };
}

function boxesOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function clampPartX(part, id, x) {
  const b = visualBounds(part, id);
  const min = STAGE_EDGE - b.x;
  const max = WORLD.width - STAGE_EDGE - (b.x + b.w);
  return Math.min(max, Math.max(min, finiteOr(x, (min + max) / 2)));
}

/** Furniture keeps its feet on the floor; only its horizontal position is free. */
function constrainFurniturePosition(id, x) {
  return { x: Math.round(clampPartX('furniture', id, x)), y: WORLD.baseY };
}

function constrainRugPosition(id, x) {
  return { x: Math.round(clampPartX('rug', id, x)), y: RUG_CENTER_Y };
}

/** Wall decor can move in two dimensions, but stays on the wall and never covers the window. */
function constrainDecorPosition(id, x, y, windowSpec) {
  const b = visualBounds('decor', id);
  const xMin = STAGE_EDGE - b.x;
  const xMax = WORLD.width - STAGE_EDGE - (b.x + b.w);
  const yMin = WALL_TOP - b.y;
  const yMax = WALL_BOTTOM - (b.y + b.h);
  let cx = Math.min(xMax, Math.max(xMin, finiteOr(x, (xMin + xMax) / 2)));
  let cy = Math.min(yMax, Math.max(yMin, finiteOr(y, WALL_DECOR_Y)));
  const win = windowPlacementBox(windowSpec);
  const boxAt = (tx, ty) => ({ x: tx + b.x, y: ty + b.y, w: b.w, h: b.h });
  if (!boxesOverlap(boxAt(cx, cy), win)) return { x: Math.round(cx), y: Math.round(cy) };
  const gap = 6;
  const leftMax = win.x - gap - (b.x + b.w);
  const rightMin = win.x + win.w + gap - b.x;
  const xOptions = [];
  if (leftMax >= xMin) xOptions.push(Math.min(leftMax, xMax));
  if (rightMin <= xMax) xOptions.push(Math.max(rightMin, xMin));
  if (xOptions.length) {
    let best = xOptions[0];
    for (const candidate of xOptions) if (Math.abs(candidate - cx) < Math.abs(best - cx)) best = candidate;
    return { x: Math.round(best), y: Math.round(cy) };
  }
  const aboveMax = win.y - gap - (b.y + b.h);
  const belowMin = win.y + win.h + gap - b.y;
  const yOptions = [];
  if (aboveMax >= yMin) yOptions.push(Math.min(aboveMax, yMax));
  if (belowMin <= yMax) yOptions.push(Math.max(belowMin, yMin));
  if (yOptions.length) {
    let best = yOptions[0];
    for (const candidate of yOptions) if (Math.abs(candidate - cy) < Math.abs(best - cy)) best = candidate;
    return { x: Math.round(cx), y: Math.round(best) };
  }
  return { x: Math.round(xOptions[0] ?? xMin), y: Math.round(cy) };
}

function nextFurniturePosition(items, id) {
  const candidates = [600, 240, 960].map((x) => constrainFurniturePosition(id, x));
  if (!items.length) return candidates[0];
  let best = candidates[0];
  let score = -Infinity;
  for (const candidate of candidates) {
    const distance = Math.min(...items.map((item) => Math.abs(candidate.x - item.x)));
    if (distance > score) { score = distance; best = candidate; }
  }
  return best;
}

function nextDecorPosition(items, id, windowSpec) {
  const candidates = [];
  const seen = new Set();
  for (const x of [220, 980, 130, 1070, 400, 800, 600]) {
    for (const y of [WALL_DECOR_Y, 74, 124, 154]) {
      const candidate = constrainDecorPosition(id, x, y, windowSpec);
      const key = `${candidate.x},${candidate.y}`;
      if (!seen.has(key)) { seen.add(key); candidates.push(candidate); }
    }
  }
  if (!items.length) return candidates[0];
  let best = candidates[0];
  let score = -Infinity;
  for (const candidate of candidates) {
    const distance = Math.min(...items.map((item) => Math.hypot(candidate.x - item.x, (candidate.y - item.y) * 1.25)));
    if (distance > score) { score = distance; best = candidate; }
  }
  return best;
}

const GIF_SIZES = [
  { id: 'small', label: '小', width: 600, height: 150, hint: '轻巧分享' },
  { id: 'medium', label: '中', width: 800, height: 200, hint: '刚刚好' },
  { id: 'large', label: '大', width: 1200, height: 300, hint: '高清收藏' },
];

const GIF_RATES = [
  { id: 'light', label: '轻量', frames: 50, fps: 5, delay: 200, hint: '50 帧 · 5 fps' },
  { id: 'standard', label: '标准', frames: 100, fps: 10, delay: 100, hint: '100 帧 · 10 fps' },
  { id: 'silky', label: '丝滑', frames: 125, fps: 12.5, delay: 80, hint: '125 帧 · 12.5 fps' },
];

const DEFAULT_STATE = Object.freeze({
  theme: 'night',
  window: Object.freeze({ shape: 'round', frame: 'walnut', slot: 'center' }),
  furniture: Object.freeze([
    Object.freeze({ id: 'sofa', palette: 'fog', x: 600, y: 282 }),
    Object.freeze({ id: 'bookshelf', palette: 'honey', x: 220, y: 282 }),
  ]),
  plant: Object.freeze({ id: 'monstera', palette: 'terracotta', slot: 'right' }),
  rug: Object.freeze({ id: 'woven', palette: 'lagoon', x: 600, y: 271 }),
  decor: Object.freeze([Object.freeze({ id: 'portrait', palette: 'walnut', x: 220, y: 98 })]),
  cat: Object.freeze({ coat: 'orange', pose: 'walk' }),
});

const PRESETS = [
  {
    id: 'night-watch', name: '夜巡', note: '圆窗 · 沙发与书架 · 橘猫',
    state: {
      theme: 'night', window: { shape: 'round', frame: 'walnut', slot: 'center' },
      furniture: [{ id: 'sofa', palette: 'fog', x: 600, y: 282 }, { id: 'bookshelf', palette: 'honey', x: 220, y: 282 }],
      plant: { id: 'monstera', palette: 'terracotta', slot: 'right' }, rug: { id: 'woven', palette: 'lagoon', x: 600, y: 271 },
      decor: [{ id: 'portrait', palette: 'walnut', x: 220, y: 98 }],
      cat: { coat: 'orange', pose: 'walk' },
    },
  },
  {
    id: 'sunny-study', name: '晴日书房', note: '宽景窗 · 书架与摇椅 · 狸花猫',
    state: {
      theme: 'day', window: { shape: 'wide', frame: 'sage', slot: 'right' },
      furniture: [{ id: 'bookshelf', palette: 'fog', x: 220, y: 282 }, { id: 'armchair', palette: 'honey', x: 600, y: 282 }],
      plant: { id: 'fiddle', palette: 'ivory', slot: 'right' }, rug: { id: 'oval', palette: 'moss', x: 600, y: 271 },
      decor: [{ id: 'calligraphy', palette: 'cream', x: 560, y: 98 }, { id: 'portrait', palette: 'sage', x: 220, y: 112 }],
      cat: { coat: 'tabby', pose: 'walk' },
    },
  },
  {
    id: 'rainy-nap', name: '雨天窝着', note: '方窗 · 沙发与边柜 · 奶牛猫打盹',
    state: {
      theme: 'rain', window: { shape: 'square', frame: 'ink', slot: 'right' },
      furniture: [{ id: 'sofa', palette: 'terracotta', x: 600, y: 282 }, { id: 'cabinet', palette: 'fog', x: 220, y: 282 }],
      plant: { id: 'snake', palette: 'fog', slot: 'right' }, rug: { id: 'woven', palette: 'plum', x: 600, y: 271 },
      decor: [{ id: 'tapestry', palette: 'walnut', x: 220, y: 98 }],
      cat: { coat: 'tuxedo', pose: 'nap' },
    },
  },
  {
    id: 'golden-dusk', name: '橘色傍晚', note: '拱窗 · 摇椅与书架 · 三花猫',
    state: {
      theme: 'sunset', window: { shape: 'arch', frame: 'walnut', slot: 'center' },
      furniture: [{ id: 'armchair', palette: 'terracotta', x: 220, y: 282 }, { id: 'bookshelf', palette: 'honey', x: 980, y: 282 }],
      plant: { id: 'cactus', palette: 'terracotta', slot: 'center' }, rug: { id: 'starlight', palette: 'plum', x: 600, y: 271 },
      decor: [{ id: 'wallclock', palette: 'ink', x: 220, y: 98 }, { id: 'portrait', palette: 'walnut', x: 900, y: 98 }],
      cat: { coat: 'calico', pose: 'walk' },
    },
  },
];

/** 兼容旧存档或外部写入：补齐新位置，自由摆放，并让墙饰避开新窗口。 */
function normalizeState(input) {
  const value = input && typeof input === 'object' ? input : {};
  const pick = (candidate, allowed, fallback) => (allowed.includes(candidate) ? candidate : fallback);
  const ids = (items) => items.map((item) => item.id);
  const furnitureIds = ids(FURNITURE);
  const paletteIds = ids(FURNITURE_PALETTES);

  const rawFurniture = Array.isArray(value.furniture)
    ? value.furniture
    : value.furniture && typeof value.furniture === 'object'
      ? [value.furniture]
      : [];
  const furniture = [];
  const usedIds = new Set();
  for (const raw of rawFurniture) {
    if (furniture.length >= MAX_FURNITURE) break;
    if (!raw || typeof raw !== 'object' || !furnitureIds.includes(raw.id) || usedIds.has(raw.id)) continue;
    const palette = pick(raw.palette, paletteIds, DEFAULT_STATE.furniture[0].palette);
    const hasX = raw.x !== null && raw.x !== undefined && raw.x !== '' && Number.isFinite(Number(raw.x));
    let position;
    if (hasX) position = constrainFurniturePosition(raw.id, Number(raw.x));
    else if (SLOT_ORDER.includes(raw.slot)) position = constrainFurniturePosition(raw.id, WINDOW_SLOTS[raw.slot]);
    else position = nextFurniturePosition(furniture, raw.id);
    usedIds.add(raw.id);
    furniture.push({ id: raw.id, palette, ...position });
  }
  if (!furniture.length) furniture.push({ ...DEFAULT_STATE.furniture[0] });

  const rugIds = ids(RUG_OPTIONS);
  const rugPaletteIds = ids(RUG_PALETTES);
  const rugId = pick(value.rug && value.rug.id, rugIds, DEFAULT_STATE.rug.id);
  const rugX = finiteOr(value.rug && value.rug.x, SLOT_ORDER.includes(value.rug && value.rug.slot)
    ? WINDOW_SLOTS[value.rug.slot]
    : DEFAULT_STATE.rug.x);
  const rugPosition = constrainRugPosition(rugId, rugX);
  const windowShape = pick(value.window && value.window.shape, ids(WINDOW_SHAPES), DEFAULT_STATE.window.shape);
  const windowSlot = pick(value.window && value.window.slot, SLOT_ORDER, DEFAULT_STATE.window.slot);
  const window = {
    shape: windowShape,
    frame: pick(value.window && value.window.frame, ids(WINDOW_FRAMES), DEFAULT_STATE.window.frame),
    slot: windowSlot,
  };
  const rawDecor = Array.isArray(value.decor)
    ? value.decor
    : value.decor && typeof value.decor === 'object'
      ? [value.decor]
      : [];
  const decor = [];
  const usedDecorIds = new Set();
  for (const raw of rawDecor) {
    if (decor.length >= MAX_DECORS) break;
    if (!raw || typeof raw !== 'object' || !ids(WALL_DECORS).includes(raw.id) || usedDecorIds.has(raw.id)) continue;
    const palette = pick(raw.palette, ids(DECOR_PALETTES), DEFAULT_STATE.decor[0].palette);
    const rawX = finiteOr(raw.x, SLOT_ORDER.includes(raw.slot) ? WINDOW_SLOTS[raw.slot] : DEFAULT_STATE.decor[0].x);
    const rawY = finiteOr(raw.y, WALL_DECOR_Y);
    const position = constrainDecorPosition(raw.id, rawX, rawY, window);
    usedDecorIds.add(raw.id);
    decor.push({ id: raw.id, palette, ...position });
  }
  if (!decor.length) {
    const fallback = DEFAULT_STATE.decor[0];
    const position = constrainDecorPosition(fallback.id, fallback.x, fallback.y, window);
    decor.push({ id: fallback.id, palette: fallback.palette, ...position });
  }
  return {
    theme: pick(value.theme, THEME_ORDER, DEFAULT_STATE.theme),
    window,
    furniture,
    plant: {
      id: pick(value.plant && value.plant.id, ids(PLANTS), DEFAULT_STATE.plant.id),
      palette: pick(value.plant && value.plant.palette, ids(PLANT_PALETTES), DEFAULT_STATE.plant.palette),
      slot: pick(value.plant && value.plant.slot, SLOT_ORDER, DEFAULT_STATE.plant.slot),
    },
    rug: {
      id: rugId,
      palette: pick(value.rug && value.rug.palette, rugPaletteIds, DEFAULT_STATE.rug.palette),
      ...rugPosition,
    },
    decor,
    cat: {
      coat: pick(value.cat && value.cat.coat, ids(COATS), DEFAULT_STATE.cat.coat),
      pose: pick(value.cat && value.cat.pose, ids(POSES), DEFAULT_STATE.cat.pose),
    },
  };
}

const byId = (items, id) => (Array.isArray(items)
  ? (items.find((item) => item.id === id) || items[0])
  : (items[id] || items[Object.keys(items)[0]]));
const cloneState = (state) => JSON.parse(JSON.stringify(state));
