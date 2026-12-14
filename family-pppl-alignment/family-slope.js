"use strict";

// Ordinary least-squares slope with an intercept, using one point per model.
function fittedFamilySlope(points, name) {
  const meanX = points.reduce((total, p) => total + p.x, 0) / points.length;
  const meanY = points.reduce((total, p) => total + p.y, 0) / points.length;
  const xVariation = points.reduce((total, p) => total + (p.x - meanX) ** 2, 0);
  if (xVariation === 0) throw new Error("Undefined slope for " + name);
  return points.reduce((total, p) => total + (p.x - meanX) * (p.y - meanY), 0) / xVariation;
}
