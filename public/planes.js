// Plane types by their ICAO code, and the measurements (metres) their 3D shapes are built from.
// L length, S wingspan, r body radius, sweep, eng engine positions along the wing, er engine radius.
const wide = { sweep: .66, eng: [.32], er: 1.9, tip: 'curl' }, narrow = { sweep: .5, eng: [.33], er: 1.15, tip: 'up' };
const prop = { sweep: .03, high: true, straight: true, prop: 2, er: .55 }, grey = { grey: true, windows: false };
export const MODELS = {
  a350: { ...wide, L: 67, S: 65, r: 3 }, b787: { ...wide, L: 63, S: 60, r: 2.9, tip: 'rake' }, b777: { ...wide, L: 74, S: 65, r: 3.1, er: 2.3, tip: 'rake' },
  a330: { ...wide, L: 64, S: 60, r: 2.8, tip: 'up' }, b767: { ...wide, L: 55, S: 48, r: 2.5, er: 1.6, tip: 'rake' },
  a380: { ...wide, L: 73, S: 80, r: 3.7, eng: [.37, .64], er: 1.9, tip: 'fence', deck2: true }, b747: { ...wide, L: 71, S: 64, r: 3.2, eng: [.37, .66], er: 1.6, tip: 'up', hump: true, sweep: .75 }, a340: { ...wide, L: 64, S: 60, r: 2.8, eng: [.32, .64], er: 1.3, tip: 'up' },
  a320: { ...narrow, L: 37.6, S: 35.8, r: 2 }, b737: { ...narrow, L: 39.5, S: 35.8, r: 1.9 }, b757: { ...narrow, L: 47.3, S: 38, r: 1.9, er: 1.35 }, a220: { ...narrow, L: 38.7, S: 35, r: 1.75 }, ejet: { ...narrow, L: 36.2, S: 28.7, r: 1.5, er: .95 },
  crj: { L: 36, S: 25, r: 1.35, sweep: .5, eng: [], rear: true, er: .8, T: true, tip: 'up' }, md80: { L: 45, S: 32.9, r: 1.7, sweep: .45, eng: [], rear: true, er: 1, T: true, tip: 'none' }, biz: { L: 29, S: 28, r: 1.2, sweep: .55, eng: [], rear: true, er: .8, T: true, tip: 'up' },
  atr: { ...prop, L: 27.2, S: 27, r: 1.4, eng: [.3], T: true }, king: { ...prop, high: false, L: 14.2, S: 17.6, r: .75, eng: [.3], er: .38, prop: 1.35, T: true }, single: { ...prop, high: false, L: 14.4, S: 16.3, r: .8, eng: [], nose: true, prop: 1.35, T: true },
  c17: { ...grey, L: 53, S: 51.7, r: 3.4, sweep: .5, eng: [.31, .56], er: 1.4, high: true, T: true, tip: 'up' }, c5: { ...grey, L: 75, S: 68, r: 4, sweep: .5, eng: [.35, .58], er: 1.7, high: true, T: true, tip: 'none' },
  c130: { ...prop, ...grey, L: 29.8, S: 40.4, r: 2.1, eng: [.24, .49], er: .65, prop: 2.05 }, a400: { ...prop, ...grey, straight: false, L: 45, S: 42.4, r: 2.7, sweep: .32, eng: [.27, .54], er: .7, prop: 2.65, T: true }, c295: { ...prop, ...grey, L: 24.5, S: 25.8, r: 1.35, eng: [.28] },
  k135: { ...grey, L: 41.5, S: 39.9, r: 1.85, sweep: .66, eng: [.38, .64], er: 1.1, tip: 'none' }, awacs: { ...grey, L: 46.6, S: 44.4, r: 1.9, sweep: .66, eng: [.38, .64], er: 1.1, tip: 'none', dish: true }, b52: { ...grey, L: 48.5, S: 56.4, r: 1.6, sweep: .72, eng: [.35, .62], er: 1, pair: true, high: true, tip: 'none' },
  drone: { ...grey, L: 14.5, S: 38, r: .8, sweep: .08, straight: true, eng: [], tip: 'none' },
  jet1: { kind: 'fighter', L: 15.5, S: 10.5, fins: 1 }, jet2: { kind: 'fighter', L: 18.5, S: 13, fins: 2 }, heli: { kind: 'heli', L: 15, S: 16.4 },
};
const T = {}, add = (model, rows, mil = false) => { for (const [code, name, short, extra] of rows) T[code] = { code, name, short, model, mil, ...(extra && { extra }) }; };
add('a350', [['A359', 'Airbus A350-900', 'A350'], ['A35K', 'Airbus A350-1000', 'A350', { L: 74 }]]);
add('b787', [['B788', 'Boeing 787-8', '787', { L: 57 }], ['B789', 'Boeing 787-9', '787'], ['B78X', 'Boeing 787-10', '787', { L: 68 }]]);
add('b777', [['B772', 'Boeing 777-200', '777', { L: 64, S: 61 }], ['B77L', 'Boeing 777-200LR', '777', { L: 64 }], ['B773', 'Boeing 777-300', '777'], ['B77W', 'Boeing 777-300ER', '777'], ['B779', 'Boeing 777-9', '777X', { L: 77, S: 72 }]]);
add('a330', [['A332', 'Airbus A330-200', 'A330', { L: 59 }], ['A333', 'Airbus A330-300', 'A330'], ['A338', 'Airbus A330-800neo', 'A330', { L: 59, S: 64, tip: 'curl' }], ['A339', 'Airbus A330-900neo', 'A330', { S: 64, tip: 'curl' }]]);
add('b767', [['B762', 'Boeing 767-200', '767', { L: 48.5 }], ['B763', 'Boeing 767-300', '767'], ['B764', 'Boeing 767-400', '767', { L: 61, S: 52 }]]);
add('a380', [['A388', 'Airbus A380', 'A380']]);
add('b747', [['B744', 'Boeing 747-400', '747'], ['B748', 'Boeing 747-8', '747', { L: 76, S: 68, tip: 'rake' }]]);
add('a340', [['A342', 'Airbus A340-200', 'A340', { L: 59 }], ['IL96', 'Ilyushin Il-96', 'Il-96', { L: 55 }], ['A343', 'Airbus A340-300', 'A340'], ['A345', 'Airbus A340-500', 'A340', { L: 68, S: 63 }], ['A346', 'Airbus A340-600', 'A340', { L: 75, S: 63 }]]);
add('a320', [['A318', 'Airbus A318', 'A318', { L: 31.4 }], ['A319', 'Airbus A319', 'A319', { L: 33.8 }], ['A320', 'Airbus A320', 'A320'], ['A321', 'Airbus A321', 'A321', { L: 44.5 }], ['A19N', 'Airbus A319neo', 'A319neo', { L: 33.8, er: 1.3 }], ['A20N', 'Airbus A320neo', 'A320neo', { er: 1.3 }], ['A21N', 'Airbus A321neo', 'A321neo', { L: 44.5, er: 1.3 }]]);
add('b737', [['B736', 'Boeing 737-600', '737', { L: 31.2 }], ['B737', 'Boeing 737-700', '737', { L: 33.6 }], ['B738', 'Boeing 737-800', '737'], ['B739', 'Boeing 737-900', '737', { L: 42 }], ['B37M', 'Boeing 737 MAX 7', '737 MAX', { L: 35.6 }], ['B38M', 'Boeing 737 MAX 8', '737 MAX', { er: 1.25 }], ['B39M', 'Boeing 737 MAX 9', '737 MAX', { L: 42.2, er: 1.25 }], ['B734', 'Boeing 737-400', '737', { L: 36.4, S: 28.9, tip: 'none' }], ['B733', 'Boeing 737-300', '737', { L: 33.4, S: 28.9, tip: 'none' }]]);
add('b757', [['B752', 'Boeing 757-200', '757'], ['B753', 'Boeing 757-300', '757', { L: 54.4 }]]);
add('a220', [['BCS1', 'Airbus A220-100', 'A220', { L: 35 }], ['BCS3', 'Airbus A220-300', 'A220']]);
add('ejet', [['E170', 'Embraer 170', 'E170', { L: 29.9, S: 26 }], ['E75L', 'Embraer 175', 'E175', { L: 31.7 }], ['E75S', 'Embraer 175', 'E175', { L: 31.7, S: 26 }], ['E190', 'Embraer 190', 'E190'], ['E195', 'Embraer 195', 'E195', { L: 38.7 }], ['E290', 'Embraer E190-E2', 'E190', { S: 33.7 }], ['E295', 'Embraer E195-E2', 'E195', { L: 41.5, S: 35 }]]);
add('crj', [['CRJ2', 'Bombardier CRJ200', 'CRJ', { L: 26.8, S: 21.2 }], ['CRJ7', 'Bombardier CRJ700', 'CRJ', { L: 32.5, S: 23.2 }], ['CRJ9', 'Bombardier CRJ900', 'CRJ'], ['CRJX', 'Bombardier CRJ1000', 'CRJ', { L: 39 }], ['E135', 'Embraer ERJ-135', 'ERJ', { L: 26.3, S: 20 }], ['E145', 'Embraer ERJ-145', 'ERJ', { L: 29.9, S: 20 }]]);
add('md80', [['MD82', 'McDonnell Douglas MD-82', 'MD-80'], ['MD83', 'McDonnell Douglas MD-83', 'MD-80'], ['B712', 'Boeing 717', '717', { L: 37.8, S: 28.5 }], ['F100', 'Fokker 100', 'F100', { L: 35.5, S: 28 }]]);
add('atr', [['AT45', 'ATR 42', 'ATR 42', { L: 22.7, S: 24.6 }], ['AT72', 'ATR 72', 'ATR 72'], ['AT75', 'ATR 72', 'ATR 72'], ['AT76', 'ATR 72-600', 'ATR 72'], ['DH8D', 'Dash 8 Q400', 'Q400', { L: 32.8, S: 28.4 }], ['DH8C', 'Dash 8-300', 'Dash 8', { L: 25.7 }]]);
add('biz', [['GLF4', 'Gulfstream IV', 'G-IV', { L: 26.9, S: 23.7 }], ['GLF5', 'Gulfstream V', 'G-V'], ['GLF6', 'Gulfstream G650', 'G650', { L: 30.4, S: 30.4 }], ['GA6C', 'Gulfstream G600', 'G600'], ['FA50', 'Dassault Falcon 50', 'Falcon', { L: 18.5, S: 18.9 }], ['FA7X', 'Dassault Falcon 7X', 'Falcon', { L: 23.4, S: 26.2 }], ['CL60', 'Challenger 600', 'CL600', { L: 20.9, S: 19.6 }], ['GLEX', 'Global Express', 'Global'], ['C560', 'Cessna Citation', 'Citation', { L: 14.9, S: 15.9, r: .8, er: .5 }], ['LJ35', 'Learjet 35', 'Learjet', { L: 14.8, S: 12, r: .8, er: .5 }]]);
add('king', [['BE20', 'King Air 200', 'King Air'], ['B350', 'King Air 350', 'King Air']]);
add('single', [['PC12', 'Pilatus PC-12', 'PC-12']]);
add('c17', [['C17', 'C-17 Globemaster', 'C-17'], ['IL76', 'Ilyushin Il-76', 'Il-76', { L: 46.6, S: 50.5, tip: 'none' }], ['C2', 'Kawasaki C-2', 'C-2', { L: 43.9, S: 44.4, eng: [.32], er: 1.7 }], ['C390', 'Embraer C-390', 'C-390', { L: 35.2, S: 35, r: 2.2, eng: [.32], er: 1.1 }]], true);
add('c5', [['C5M', 'C-5 Galaxy', 'C-5'], ['C5', 'C-5 Galaxy', 'C-5'], ['A124', 'Antonov An-124', 'An-124', { S: 73, T: false }]], true);
add('c130', [['C130', 'C-130 Hercules', 'C-130'], ['C30J', 'C-130J Super Hercules', 'C-130J'], ['P3', 'P-3 Orion', 'P-3', { L: 35.6, S: 30.4, r: 1.8, high: false }]], true);
add('a400', [['A400', 'Airbus A400M Atlas', 'A400M']], true);
add('c295', [['C295', 'Airbus C295', 'C295'], ['CN35', 'CASA CN-235', 'CN-235', { L: 21.4 }], ['C27J', 'C-27J Spartan', 'C-27J', { L: 22.7, S: 28.7, r: 1.7 }], ['E2', 'E-2 Hawkeye', 'E-2', { L: 17.6, S: 24.6, dish: true }]], true);
add('k135', [['K35R', 'KC-135 Stratotanker', 'KC-135'], ['K35E', 'KC-135 Stratotanker', 'KC-135'], ['R135', 'RC-135', 'RC-135'], ['E6', 'E-6 Mercury', 'E-6', { L: 46, S: 45 }], ['E8', 'E-8 Joint STARS', 'E-8', { L: 46, S: 44 }]], true);
add('awacs', [['E3TF', 'E-3 Sentry', 'E-3'], ['E3CF', 'E-3 Sentry', 'E-3']], true);
add('b52', [['B52', 'B-52 Stratofortress', 'B-52']], true);
add('b737', [['P8', 'P-8 Poseidon', 'P-8', { grey: true, windows: false, tip: 'rake' }], ['E737', 'E-7 Wedgetail', 'E-7', { grey: true, windows: false }]], true);
add('b767', [['K46A', 'KC-46 Pegasus', 'KC-46', { L: 50.5, grey: true, windows: false }]], true);
add('drone', [['Q4', 'RQ-4 Global Hawk', 'RQ-4'], ['Q9', 'MQ-9 Reaper', 'MQ-9', { L: 11, S: 20, r: .5 }]], true);
add('jet1', [['F16', 'F-16 Fighting Falcon', 'F-16'], ['EUFI', 'Eurofighter Typhoon', 'Typhoon'], ['RFAL', 'Dassault Rafale', 'Rafale'], ['HAWK', 'BAE Hawk', 'Hawk', { L: 12.4, S: 10 }], ['T38', 'T-38 Talon', 'T-38', { L: 14.1, S: 7.7 }], ['GRIF', 'Saab Gripen', 'Gripen', { L: 14.1, S: 8.6 }], ['M346', 'Leonardo M-346', 'M-346', { L: 11.5, S: 9.7 }]], true);
add('jet2', [['F15', 'F-15 Eagle', 'F-15'], ['F18S', 'F/A-18 Super Hornet', 'F/A-18'], ['F18H', 'F/A-18 Hornet', 'F/A-18'], ['F35', 'F-35 Lightning II', 'F-35', { L: 15.7, S: 10.7, jets: 1 }], ['F22', 'F-22 Raptor', 'F-22']], true);
add('heli', [['H60', 'Black Hawk', 'UH-60'], ['H47', 'CH-47 Chinook', 'CH-47'], ['H64', 'AH-64 Apache', 'AH-64'], ['EC35', 'Airbus H135', 'H135', { L: 10, S: 10.4 }], ['EC45', 'Airbus H145', 'H145', { L: 11, S: 11 }], ['AS65', 'Airbus Dauphin', 'Dauphin', { L: 12, S: 11.9 }], ['A139', 'Leonardo AW139', 'AW139', { L: 13.5, S: 13.8 }], ['S92', 'Sikorsky S-92', 'S-92', { L: 17, S: 17.2 }], ['NH90', 'NHIndustries NH90', 'NH90'], ['EH10', 'Leonardo AW101', 'AW101', { L: 19, S: 18.6 }]], true);
export const TYPES = T;

// What to show for a type code. An unknown code still gets a plane, marked as not exact.
export function planeFor(code, military = false) {
  const t = T[code];
  if (t) return { ...t, exact: true, grey: military || t.mil, spec: { ...MODELS[t.model], ...t.extra } };
  return { code: code ?? null, name: code || 'Type not known', short: code || 'Not known', model: military ? 'biz' : 'a320', exact: false, grey: military, spec: MODELS[military ? 'biz' : 'a320'] };
}
