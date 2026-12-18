// Static option lists and the sample closet shown to brand-new accounts.

export const SEGMENTS = [
  {
    key: 'ready_to_pass_on',
    label: 'Ready to pass on',
    match: item => item.usage_level === 'not_anymore'
  },
  {
    key: 'needs_care',
    label: 'Needs care',
    match: item => item.condition === 'needs_care'
  },
  {
    key: 'rarely_worn',
    label: 'Rarely worn',
    match: item => item.usage_level === 'rarely'
  },
  {
    key: 'in_rotation',
    label: 'In rotation',
    match: item => ['often', 'sometimes'].includes(item.usage_level)
  },
  {
    key: 'not_reviewed',
    label: 'Not reviewed yet',
    match: item => !item.usage_level
  }
];

export const CATEGORIES = ['tops', 'bottoms', 'dresses', 'outerwear', 'shoes', 'accessories', 'other'];
export const FABRICS = ['cotton', 'wool', 'denim', 'linen', 'synthetic', 'leather', 'silk', 'other'];
export const SAMPLE_ITEMS = [
  {
    id: 'item-1',
    name: 'Soft knit cardigan',
    category: 'tops',
    fabric: 'cotton',
    colors: ['#d9c2a6'],
    seasons: ['autumn', 'winter'],
    activities: ['everyday'],
    brand: 'MNT',
    size_label: 'M',
    year_acquired: 2022,
    source: 'gifted',
    condition: 'good',
    fit_feedback: 'fits_well',
    usage_level: 'often',
    last_asked_at: '2024-09-10',
    snoozed_until: null,
    note: 'The sleeves loosened after a wash.',
    import_state: 'described',
    status: 'active',
    left_reason: null,
    left_on: null,
    created_at: '2022-10-17T10:00:00.000Z',
    photo: '',
    worn_on: ['2024-09-20', '2024-08-11', '2024-06-02']
  },
  {
    id: 'item-2',
    name: 'Canvas tote',
    category: 'accessories',
    fabric: 'linen',
    colors: ['#8aa784'],
    seasons: ['spring', 'summer'],
    activities: ['outdoor'],
    brand: 'Threefold',
    size_label: 'One size',
    year_acquired: 2021,
    source: 'secondhand',
    condition: 'good',
    fit_feedback: 'fits_well',
    usage_level: 'sometimes',
    last_asked_at: '2024-05-18',
    snoozed_until: null,
    note: 'Good for market days.',
    import_state: 'described',
    status: 'active',
    left_reason: null,
    left_on: null,
    created_at: '2021-02-05T09:00:00.000Z',
    photo: '',
    worn_on: ['2024-07-02', '2024-05-18']
  },
  {
    id: 'item-3',
    name: 'Wide-leg trousers',
    category: 'bottoms',
    fabric: 'wool',
    colors: ['#a39fb0'],
    seasons: ['autumn', 'winter'],
    activities: ['work'],
    brand: 'Field & Form',
    size_label: '10',
    year_acquired: 2019,
    source: 'new',
    condition: 'needs_care',
    fit_feedback: 'runs_large',
    usage_level: 'rarely',
    last_asked_at: '2023-08-11',
    snoozed_until: null,
    note: 'Hem is catching in the back.',
    import_state: 'described',
    status: 'active',
    left_reason: null,
    left_on: null,
    created_at: '2019-09-22T12:00:00.000Z',
    photo: '',
    worn_on: ['2023-12-01']
  },
  {
    id: 'item-4',
    name: 'Utility shirt',
    category: 'tops',
    fabric: 'cotton',
    colors: ['#8ea0c7'],
    seasons: ['spring', 'summer'],
    activities: ['work', 'everyday'],
    brand: 'Stitch & Co',
    size_label: 'L',
    year_acquired: 2024,
    source: 'swapped',
    condition: 'good',
    fit_feedback: 'fits_well',
    usage_level: null,
    last_asked_at: null,
    snoozed_until: null,
    note: '',
    import_state: 'photographed',
    status: 'active',
    left_reason: null,
    left_on: null,
    created_at: '2024-07-03T14:00:00.000Z',
    photo: '',
    worn_on: []
  },
  {
    id: 'item-5',
    name: 'Leather boots',
    category: 'shoes',
    fabric: 'leather',
    colors: ['#4d3d35'],
    seasons: ['autumn', 'winter'],
    activities: ['outdoor', 'formal'],
    brand: 'North Trail',
    size_label: '39',
    year_acquired: 2018,
    source: 'inherited',
    condition: 'good',
    fit_feedback: 'fits_well',
    usage_level: 'not_anymore',
    last_asked_at: '2024-01-03',
    snoozed_until: null,
    note: 'Still hold up, but they have been waiting for a while.',
    import_state: 'described',
    status: 'active',
    left_reason: null,
    left_on: null,
    created_at: '2018-10-15T08:00:00.000Z',
    photo: '',
    worn_on: ['2024-02-14', '2023-11-22']
  },
  {
    id: 'item-6',
    name: 'Wool blazer',
    category: 'outerwear',
    fabric: 'wool',
    colors: ['#d9c8ab'],
    seasons: ['autumn', 'winter'],
    activities: ['formal', 'work'],
    brand: 'Lark & Pine',
    size_label: '8',
    year_acquired: 2017,
    source: 'new',
    condition: 'good',
    fit_feedback: 'runs_small',
    usage_level: 'often',
    last_asked_at: '2024-10-21',
    snoozed_until: null,
    note: 'Feels better with a little more room underneath.',
    import_state: 'described',
    status: 'active',
    left_reason: null,
    left_on: null,
    created_at: '2017-03-07T11:00:00.000Z',
    photo: '',
    worn_on: ['2024-10-21', '2024-09-02', '2024-08-08']
  }
];

export const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
export const ACTIVITIES = ['everyday', 'work', 'sport', 'outdoor', 'formal', 'other'];
export const SOURCES = ['new', 'secondhand', 'gifted', 'swapped', 'inherited'];
export const OUTFIT_ORDER = ['tops', 'dresses', 'bottoms', 'outerwear', 'shoes', 'accessories', 'other'];
export const DEFAULT_COLOR = '#d8f04f';
