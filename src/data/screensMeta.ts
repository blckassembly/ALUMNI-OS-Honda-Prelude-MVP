export type NavRailId =
  | 'OVERVIEW'
  | 'SERVICE'
  | 'PRIVACY'
  | 'SECURITY'
  | 'DRIVE'
  | 'SETTINGS'
  | 'IDENTITY'
  | 'ACCESS'
  | 'RECOVERY'
  | 'SHARING'
  | 'FLEET';

export interface NavRailItem {
  id: NavRailId;
  label: string;
  targetScreen: number;
  screens: number[];
}

export const NAV_RAIL_ITEMS: NavRailItem[] = [
  { id: 'DRIVE', label: 'DRIVE', targetScreen: 16, screens: [16, 17, 18, 19, 20, 21] },
  { id: 'SETTINGS', label: 'SETTINGS', targetScreen: 12, screens: [12, 13, 14, 15] },
];

export interface ScreenMeta {
  num: number;
  code: string;
  title: string;
  breadcrumb: string;
  headerActions: string[];
  nextScreen: number;
  nextLabel: string;
  navId: NavRailId;
  isSimulationScreen: boolean;
  isPlaceholderScreen: boolean;
}

export const SCREENS_META: Record<number, ScreenMeta> = {
  1: {
    num: 1,
    code: '01',
    title: 'VEHICLE OVERVIEW (RESERVED)',
    breadcrumb: 'ALUMNI OS / ECOSYSTEM 01 · VEHICLE OVERVIEW / 01 OVERVIEW',
    headerActions: ['DRIVE READY'],
    nextScreen: 6,
    nextLabel: 'SERVICE STATUS › 06',
    navId: 'OVERVIEW',
    isSimulationScreen: false,
    isPlaceholderScreen: true,
  },
  6: {
    num: 6,
    code: '06',
    title: 'SERVICE STATUS',
    breadcrumb: 'ALUMNI OS / OWNERSHIP & SERVICE / 06 SERVICE STATUS',
    headerActions: ['SCHEDULE', 'HISTORY'],
    nextScreen: 7,
    nextLabel: 'DIAGNOSTICS › 07',
    navId: 'SERVICE',
    isSimulationScreen: false,
    isPlaceholderScreen: true,
  },
  7: {
    num: 7,
    code: '07',
    title: 'DIAGNOSTICS',
    breadcrumb: 'ALUMNI OS / OWNERSHIP & SERVICE / 07 DIAGNOSTICS',
    headerActions: ['RUN SCAN', 'EXPORT'],
    nextScreen: 8,
    nextLabel: 'MAINTENANCE HISTORY › 08',
    navId: 'SERVICE',
    isSimulationScreen: false,
    isPlaceholderScreen: true,
  },
  8: {
    num: 8,
    code: '08',
    title: 'MAINTENANCE HISTORY',
    breadcrumb: 'ALUMNI OS / OWNERSHIP & SERVICE / 08 MAINTENANCE HISTORY',
    headerActions: ['FILTER', 'ADD RECORD'],
    nextScreen: 10,
    nextLabel: 'SERVICE BOOKING › 10',
    navId: 'SERVICE',
    isSimulationScreen: false,
    isPlaceholderScreen: true,
  },
  10: {
    num: 10,
    code: '10',
    title: 'SERVICE BOOKING',
    breadcrumb: 'ALUMNI OS / OWNERSHIP & SERVICE / 10 SERVICE BOOKING',
    headerActions: ['MY BOOKINGS'],
    nextScreen: 12,
    nextLabel: 'SETTINGS & MUSE API › 12',
    navId: 'SERVICE',
    isSimulationScreen: false,
    isPlaceholderScreen: true,
  },
  12: {
    num: 12,
    code: '12',
    title: 'SETTINGS & MUSE API',
    breadcrumb: 'ALUMNI OS / SETTINGS & MUSE API / 12 MUSE CONNECTION',
    headerActions: ['GATEWAY', 'OFFLINE MODE'],
    nextScreen: 13,
    nextLabel: 'YOUR VEHICLE. YOUR DATA. › 13',
    navId: 'SETTINGS',
    isSimulationScreen: true,
    isPlaceholderScreen: false,
  },
  13: {
    num: 13,
    code: '13',
    title: 'YOUR VEHICLE. YOUR DATA.',
    breadcrumb: 'ALUMNI OS / ECOSYSTEM 03 · CONNECTIVITY, PRIVACY & TRUST / 13 PRIVACY & BUDGET',
    headerActions: ['CONSENT', 'MUSE BUDGET'],
    nextScreen: 14,
    nextLabel: 'DATA ACCESS LOG › 14',
    navId: 'PRIVACY',
    isSimulationScreen: true,
    isPlaceholderScreen: false,
  },
  14: {
    num: 14,
    code: '14',
    title: 'DATA ACCESS LOG',
    breadcrumb: 'ALUMNI OS / ECOSYSTEM 03 · CONNECTIVITY, PRIVACY & TRUST / 14 DATA ACCESS LOG',
    headerActions: ['ACCESS LOG', 'MODEL TRACE', 'EVENTS'],
    nextScreen: 15,
    nextLabel: 'SECURITY + SOFTWARE › 15',
    navId: 'PRIVACY',
    isSimulationScreen: true,
    isPlaceholderScreen: false,
  },
  15: {
    num: 15,
    code: '15',
    title: 'SECURITY + SOFTWARE',
    breadcrumb: 'ALUMNI OS / ECOSYSTEM 03 · CONNECTIVITY, PRIVACY & TRUST / 15 SECURITY + SOFTWARE',
    headerActions: ['VERIFY MANIFEST', 'MUSE ADAPTER'],
    nextScreen: 16,
    nextLabel: 'DRIVE READY › 16',
    navId: 'SECURITY',
    isSimulationScreen: true,
    isPlaceholderScreen: false,
  },
  16: {
    num: 16,
    code: '16',
    title: 'DRIVE READY',
    breadcrumb: 'ALUMNI OS / ECOSYSTEM 04 · IN-CAR DRIVING EXPERIENCE / 16 DRIVE COCKPIT / DRIVE READY',
    headerActions: ['DRIVE MODE', 'MEDIA', 'CLIMATE'],
    nextScreen: 17,
    nextLabel: 'DRIVING VISUALIZATION › 17',
    navId: 'DRIVE',
    isSimulationScreen: true,
    isPlaceholderScreen: false,
  },
  17: {
    num: 17,
    code: '17',
    title: 'DRIVING VISUALIZATION',
    breadcrumb: 'ALUMNI OS / ECOSYSTEM 04 · IN-CAR DRIVING EXPERIENCE / 17 DRIVING VISUALIZATION',
    headerActions: ['VIEW', 'ASSIST SETTINGS'],
    nextScreen: 18,
    nextLabel: 'ROUTE / NAVIGATION › 18',
    navId: 'DRIVE',
    isSimulationScreen: true,
    isPlaceholderScreen: false,
  },
  18: {
    num: 18,
    code: '18',
    title: 'ROUTE / NAVIGATION',
    breadcrumb: 'ALUMNI OS / ECOSYSTEM 04 · IN-CAR DRIVING EXPERIENCE / 18 ROUTE / NAVIGATION',
    headerActions: ['SEARCH', 'ROUTE OPTIONS', 'SAVED'],
    nextScreen: 19,
    nextLabel: 'PARKING › 19',
    navId: 'DRIVE',
    isSimulationScreen: true,
    isPlaceholderScreen: false,
  },
  19: {
    num: 19,
    code: '19',
    title: 'PARKING',
    breadcrumb: 'ALUMNI OS / ECOSYSTEM 04 · IN-CAR DRIVING EXPERIENCE / 19 PARKING',
    headerActions: ['FRONT', 'REAR', '360°'],
    nextScreen: 20,
    nextLabel: 'CABIN › 20',
    navId: 'DRIVE',
    isSimulationScreen: true,
    isPlaceholderScreen: false,
  },
  20: {
    num: 20,
    code: '20',
    title: 'CABIN',
    breadcrumb: 'ALUMNI OS / ECOSYSTEM 04 · IN-CAR DRIVING EXPERIENCE / 20 CABIN',
    headerActions: ['CLIMATE', 'AUDIO', 'LIGHTING'],
    nextScreen: 21,
    nextLabel: 'BATTERY STATUS › 21',
    navId: 'DRIVE',
    isSimulationScreen: true,
    isPlaceholderScreen: false,
  },
  21: {
    num: 21,
    code: '21',
    title: 'BATTERY STATUS',
    breadcrumb: 'ALUMNI OS / ECOSYSTEM 04 · IN-CAR DRIVING EXPERIENCE / 21 BATTERY STATUS',
    headerActions: ['CHARGE LIMIT', 'ECO MODE'],
    nextScreen: 16,
    nextLabel: 'DRIVE READY › 16',
    navId: 'DRIVE',
    isSimulationScreen: true,
    isPlaceholderScreen: false,
  },
  22: {
    num: 22,
    code: '22',
    title: 'BIOMETRIC SETUP',
    breadcrumb: 'ALUMNI OS / ECOSYSTEM 05 · IDENTITY & ACCESS / 22 BIOMETRIC SETUP',
    headerActions: ['ENROLL', 'FALLBACK'],
    nextScreen: 23,
    nextLabel: 'VEHICLE ACCESS › 23',
    navId: 'IDENTITY',
    isSimulationScreen: false,
    isPlaceholderScreen: false,
  },
  23: {
    num: 23,
    code: '23',
    title: 'VEHICLE ACCESS',
    breadcrumb: 'ALUMNI OS / ECOSYSTEM 05 · IDENTITY & ACCESS / 23 VEHICLE ACCESS',
    headerActions: ['KEYS', 'PROXIMITY'],
    nextScreen: 24,
    nextLabel: 'DIGITAL KEY › 24',
    navId: 'ACCESS',
    isSimulationScreen: false,
    isPlaceholderScreen: false,
  },
  24: {
    num: 24,
    code: '24',
    title: 'DIGITAL KEY',
    breadcrumb: 'ALUMNI OS / ECOSYSTEM 05 · IDENTITY & ACCESS / 24 DIGITAL KEY',
    headerActions: ['SHARE KEY', 'REVOKE'],
    nextScreen: 25,
    nextLabel: 'GUEST ACCESS › 25',
    navId: 'ACCESS',
    isSimulationScreen: false,
    isPlaceholderScreen: false,
  },
  25: {
    num: 25,
    code: '25',
    title: 'GUEST ACCESS',
    breadcrumb: 'ALUMNI OS / ECOSYSTEM 05 · IDENTITY & ACCESS / 25 GUEST ACCESS',
    headerActions: ['INVITE', 'LIMITS'],
    nextScreen: 26,
    nextLabel: 'EMERGENCY RECOVERY › 26',
    navId: 'ACCESS',
    isSimulationScreen: false,
    isPlaceholderScreen: false,
  },
  26: {
    num: 26,
    code: '26',
    title: 'EMERGENCY RECOVERY',
    breadcrumb: 'ALUMNI OS / ECOSYSTEM 06 · RECOVERY, SHARING & FLEET / 26 EMERGENCY RECOVERY',
    headerActions: ['CONTACTS', 'LOCKDOWN'],
    nextScreen: 27,
    nextLabel: 'DRIVER SHARING › 27',
    navId: 'RECOVERY',
    isSimulationScreen: false,
    isPlaceholderScreen: true,
  },
  27: {
    num: 27,
    code: '27',
    title: 'DRIVER SHARING',
    breadcrumb: 'ALUMNI OS / ECOSYSTEM 06 · RECOVERY, SHARING & FLEET / 27 DRIVER SHARING',
    headerActions: ['DRIVERS', 'RULES'],
    nextScreen: 28,
    nextLabel: 'PERMISSIONS MATRIX › 28',
    navId: 'SHARING',
    isSimulationScreen: false,
    isPlaceholderScreen: true,
  },
  28: {
    num: 28,
    code: '28',
    title: 'PERMISSIONS MATRIX',
    breadcrumb: 'ALUMNI OS / ECOSYSTEM 06 · RECOVERY, SHARING & FLEET / 28 PERMISSIONS MATRIX',
    headerActions: ['ROLES', 'AUDIT'],
    nextScreen: 29,
    nextLabel: 'FLEET MANAGEMENT › 29',
    navId: 'SHARING',
    isSimulationScreen: false,
    isPlaceholderScreen: true,
  },
  29: {
    num: 29,
    code: '29',
    title: 'FLEET MANAGEMENT',
    breadcrumb: 'ALUMNI OS / ECOSYSTEM 06 · RECOVERY, SHARING & FLEET / 29 FLEET MANAGEMENT',
    headerActions: ['VEHICLES', 'DISPATCH'],
    nextScreen: 16,
    nextLabel: 'DRIVE READY › 16',
    navId: 'FLEET',
    isSimulationScreen: false,
    isPlaceholderScreen: true,
  },
};

export function getScreenMeta(screenNum: number): ScreenMeta {
  if (screenNum >= 1 && screenNum <= 5) {
    return {
      ...SCREENS_META[1],
      num: screenNum,
      code: String(screenNum).padStart(2, '0'),
    };
  }
  return SCREENS_META[screenNum] ?? SCREENS_META[16];
}
