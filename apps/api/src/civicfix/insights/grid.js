// Geographic grid math for hotspots clustering. Pure functions with boundary tests.
// Cell size 250m with consistent lat/lng calculations. Coordinate order: [longitude, latitude] GeoJSON.

const EARTH_RADIUS_M = 111320; // Earth mean radius in meters at equator
const CELL_SIZE_M = 250;
const D_LAT = CELL_SIZE_M / EARTH_RADIUS_M; // ~0.00224 degrees

/**
 * Compute grid cell ID and position from a point.
 * @param {number} lat - latitude in degrees [-90, 90]
 * @param {number} lng - longitude in degrees [-180, 180]
 * @returns {{row: number, col: number, cellId: string}} grid cell coordinates
 */
export function cellFor(lat, lng) {
  const row = Math.floor(lat / D_LAT);
  // Adjust longitude grid spacing for latitude (fewer degrees of lng near poles)
  const rowCenterLat = (row + 0.5) * D_LAT;
  const rowCenterLatRadians = (rowCenterLat * Math.PI) / 180;
  const dLng = CELL_SIZE_M / (EARTH_RADIUS_M * Math.cos(rowCenterLatRadians));
  const col = Math.floor(lng / dLng);
  const cellId = `${row}:${col}`;
  return { row, col, cellId };
}

/**
 * Compute latitude and longitude of a cell's center point.
 * @param {number} row - grid row (from cellFor)
 * @param {number} col - grid column (from cellFor)
 * @returns {{lat: number, lng: number}} center coordinates
 */
export function cellCenter(row, col) {
  const lat = (row + 0.5) * D_LAT;
  const rowCenterLatRadians = (lat * Math.PI) / 180;
  const dLng = CELL_SIZE_M / (EARTH_RADIUS_M * Math.cos(rowCenterLatRadians));
  const lng = (col + 0.5) * dLng;
  return { lat, lng };
}
