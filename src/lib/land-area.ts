import Decimal from 'decimal.js';
import { asRows, row, type Row } from './types';

export const areaUnits = [
  ['marla', 'Marla'],
  ['kanal', 'Kanal'],
  ['sq ft', 'Square feet'],
  ['sq yd', 'Square yards'],
  ['sq m', 'Square metres'],
  ['acre', 'Acre'],
  ['hectare', 'Hectare'],
].map(([value, label]) => ({ value: value!, label: label! }));
export const marlaStandards = ['225', '250', '270', '272.25'];

function areaText(value: Decimal | null) {
  return value?.toFixed(Math.max(2, Math.min(4, value.decimalPlaces())));
}

const Area = Decimal.clone({ precision: 40 });
const squareMetresPerFoot = new Area('0.09290304');
const fixed = {
  'sq ft': squareMetresPerFoot,
  'sq yd': squareMetresPerFoot.times(9),
  'sq m': new Area(1),
  acre: squareMetresPerFoot.times(43560),
  hectare: new Area(10000),
};

export function formatLandArea(value: unknown, unit: unknown) {
  return value == null ? '—' : [String(value), unit].filter(Boolean).join(' ');
}

export function landPreview(values: Row, initial?: Row) {
  const total = String(values.purchasedArea ?? '').trim();
  const allocations = asRows(values.nonPlotAreas);
  if (!total && !allocations.length) return {};
  if (!/^[0-9]{1,12}(\.[0-9]{1,4})?$/.test(total) || new Area(total).lte(0))
    return { field: 'purchasedArea', error: 'Enter a total project area greater than zero.' };
  const target = String(values.plotAreaUnit ?? '');
  if (!areaUnits.some(({ value }) => value === target))
    return { field: 'plotAreaUnit', error: 'Choose the project area unit.' };
  const standard = String(values.marlaSquareFeet ?? '');
  const local = (unit: string) => unit === 'marla' || unit === 'kanal';
  const factor = (unit: string, localOnly: boolean) => {
    if (local(unit)) {
      const marlas = unit === 'kanal' ? 20 : 1;
      if (localOnly) return new Area(marlas);
      return /^(?:0|[1-9]\d{0,5})(?:\.\d{1,4})?$/.test(standard) && new Area(standard).gt(0)
        ? squareMetresPerFoot.times(standard).times(marlas)
        : null;
    }
    return Object.hasOwn(fixed, unit) ? fixed[unit as keyof typeof fixed] : null;
  };
  let wastage = new Area(0);
  for (const entry of allocations) {
    const area = String(entry.area ?? '').trim();
    if (!/^[0-9]{1,12}(\.[0-9]{1,4})?$/.test(area))
      return {
        field: 'nonPlotAreas',
        error: 'Enter a valid area of zero or more for each wastage entry.',
      };
    const unit = String(entry.unit ?? target);
    const localOnly = local(unit) && local(target);
    const source = factor(unit, localOnly);
    const divisor = factor(target, localOnly);
    if (!source || !divisor)
      return {
        field: 'nonPlotAreas',
        error: 'Select a Marla standard for conversions between Marla or Kanal and other units.',
      };
    wastage = wastage.plus(new Area(area).times(source).div(divisor));
  }
  const net = new Area(total).minus(wastage);
  if (net.lt(0))
    return { field: 'nonPlotAreas', error: 'Total wastage cannot exceed the total project area.' };
  const saved = row(initial?.landUse);
  const allocated =
    target === saved.areaUnit && standard === String(saved.marlaSquareFeet ?? '')
      ? saved.allocatedArea
      : null;
  const remaining = allocated == null ? null : net.minus(String(allocated));
  return {
    unit: target,
    wastage: areaText(wastage),
    net: areaText(net),
    percentage: wastage.div(total).times(100).toFixed(2),
    remaining: areaText(remaining),
  };
}
