import { RentalCategory, RentalItem } from '../api/rentals';

export const categoryOrder: RentalCategory[] = ['skis', 'snowboard', 'boots', 'helmet'];

export const categoryLabels: Record<RentalCategory, string> = {
  skis: 'Esquís',
  snowboard: 'Snowboard',
  boots: 'Botes',
  helmet: 'Casc',
};

// La mida que demana el backend per a cada categoria, explicada a l'usuari
export const measurementInfo: Record<RentalCategory, { question: string; short: string; unit: string }> = {
  skis: { question: 'La teva alçada', short: 'alçada', unit: 'cm' },
  snowboard: { question: 'El teu pes', short: 'pes', unit: 'kg' },
  boots: { question: 'La llargada del teu peu', short: 'peu', unit: 'cm' },
  helmet: { question: 'El perímetre del teu cap', short: 'cap', unit: 'cm' },
};

// "Rossignol Experience" si hi ha marca i model; si no, el nom de la peça
export function itemTitle(item: RentalItem) {
  const { brand, model } = item.attributes;
  return [brand, model].filter(Boolean).join(' ') || item.name;
}

// L'atribut propi de cada categoria: "160 cm", "Talla 42", "Talla M"
export function itemDetail(item: RentalItem) {
  const { lengthCm, sizeEU, size } = item.attributes;
  if (typeof lengthCm === 'number') return `${lengthCm} cm`;
  if (typeof sizeEU === 'number') return `Talla ${sizeEU}`;
  if (typeof size === 'string') return `Talla ${size}`;
  return undefined;
}

// "Per a alçada de 150 a 180 cm"
export function fitLabel(item: RentalItem) {
  const info = measurementInfo[item.category];
  return `Per a ${info.short} de ${item.fit.min} a ${item.fit.max} ${info.unit}`;
}
