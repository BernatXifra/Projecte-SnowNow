// Coordenades en format GeoJSON: [longitud, latitud], com les guarda MongoDB
export type LngLat = [number, number];

// Distància en metres entre dos punts (fórmula del haversine)
export function distanceMeters([lng1, lat1]: LngLat, [lng2, lat2]: LngLat) {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(a));
}

// "350 m" o "2,4 km"
export function formatDistance(meters: number) {
  return meters < 1000 ? `${Math.round(meters)} m` : `${(meters / 1000).toFixed(1).replace('.', ',')} km`;
}
