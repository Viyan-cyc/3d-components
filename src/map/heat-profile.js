// Derived verbatim from map-traffic-heatmap v1.26.0 strong-halo profile.
  const PROFILE = Object.freeze({
    version: 'v1.26.0-area-proportional-blur-1',
    referenceHtmlSha256: 'e46a534f477090140db45a8612c1e4e0ea972103e6401924a13861a1877a8d67',
    densityScaleMode: 'fixed-full-dataset',
    pointRadiusCssPx: 30,
    minZoom: 3,
    maxZoom: 20,
    blankThreshold: 0,
    intensity: 1,
    opacity: 1,
    radiusScale: 1,
    colors: Object.freeze(['#8DD25B', '#8DD25B', '#FCD72E', '#F69E39', '#E62D33']),
    opacities: Object.freeze([0.4, 0.75, 1, 1, 1]),
    blurCssPx: Object.freeze([48, 34, 24, 18, 14]),
    expansions: Object.freeze([1, 0.75, 0.5, 0.28, 0.07]),
    thresholds: Object.freeze([0.25, 0.5, 0.72, 0.93]),
    edgeRadiusShares: Object.freeze([0.85, 0.7, 0.55, 0.45, 0.35]),
    haloFractions: Object.freeze([0.9, 0.86, 0.8, 0.72]),
    outwardTransitionShare: 0.72,
    inwardTransitionShare: 0.28,
    minimumPlateauShare: 0.08,
    innerAvailableShare: 0.92,
    paddingFactor: 0.9,
    surfaceAreaScaleMode: 'sqrt-css-surface-area',
    referenceSurfaceCssPx: Object.freeze([642, 698]),
    minimumSurfaceAreaScale: 0.25,
    maximumSurfaceAreaScale: 8,
    referenceTargetBounds: Object.freeze([[120.82, 30.55], [122.18, 31.82]])
  });

  const clamp = (value, min, max) => Math.max(min, Math.min(max, Number(value)));

  function hexToRgb(hex) {
    let value = String(hex || '#000000').replace('#', '');
    if (value.length === 3) value = value.split('').map((character) => character + character).join('');
    return [0, 2, 4].map((index) => {
      const channel = parseInt(value.slice(index, index + 2), 16);
      return Number.isFinite(channel) ? channel : 0;
    });
  }

  function colorWithAlpha(hex, alpha) {
    const [red, green, blue] = hexToRgb(hex);
    const safeAlpha = Math.round(clamp(alpha, 0, 1) * 10000) / 10000;
    return `rgba(${red},${green},${blue},${safeAlpha})`;
  }

  function compositeColor(colors, opacities, outerIndex, innerIndex, strength) {
    const outer = hexToRgb(colors[outerIndex]);
    const inner = hexToRgb(colors[innerIndex]);
    const outerAlpha = opacities[outerIndex];
    const innerAlpha = opacities[innerIndex] * clamp(strength, 0, 1);
    const alpha = innerAlpha + outerAlpha * (1 - innerAlpha);
    const channels = outer.map((channel, index) => alpha <= 0.000001 ? 0 : Math.round(
      (inner[index] * innerAlpha + channel * outerAlpha * (1 - innerAlpha)) / alpha
    ));
    return `rgba(${channels[0]},${channels[1]},${channels[2]},${Math.round(alpha * 10000) / 10000})`;
  }

  function readOptions(options) {
    const input = options || {};
    const colors = PROFILE.colors.map((fallback, index) => input.colors?.[index] || fallback);
    const opacities = PROFILE.opacities.map((fallback, index) => {
      const value = Number(input.opacities?.[index]);
      return Number.isFinite(value) ? clamp(value, 0, 1) : fallback;
    });
    const blurMultipliers = PROFILE.blurCssPx.map((unused, index) => {
      const value = Number(input.blurMultipliers?.[index]);
      return Number.isFinite(value) ? clamp(value, 0, 2) : 1;
    });
    const thresholds = PROFILE.thresholds.map((fallback, index) => {
      const value = Number(input.thresholds?.[index]);
      return Number.isFinite(value) ? clamp(value, 0, 1) : fallback;
    });
    const blankThreshold = Number.isFinite(Number(input.blankThreshold))
      ? clamp(input.blankThreshold, 0, 0.35)
      : PROFILE.blankThreshold;
    return { colors, opacities, blurMultipliers, thresholds, blankThreshold };
  }

  function buildColorExpression(options) {
    const { colors, opacities, blurMultipliers, thresholds, blankThreshold } = readOptions(options);
    const [band1End, band2End, band3End, band4End] = thresholds;
    const widths = [
      band1End - blankThreshold,
      band2End - band1End,
      band3End - band2End,
      band4End - band3End,
      1 - band4End
    ];
    if (widths.some((width) => !Number.isFinite(width) || width <= 0)) {
      throw new Error('Strong-halo thresholds must be strictly increasing and above blankThreshold.');
    }

    const bandColors = colors.map((color, index) => colorWithAlpha(color, opacities[index]));
    const expression = ['interpolate', ['linear'], ['heatmap-density']];
    let lastStop = -1;
    const pushStop = (rawStop, color) => {
      const stop = clamp(rawStop, 0, 1);
      if (stop <= lastStop + 0.000001) return;
      expression.push(stop, color);
      lastStop = stop;
    };

    const fillGlobalLow = blankThreshold <= 0.0001;
    const transparentLow = colorWithAlpha(colors[0], 0);
    if (fillGlobalLow) {
      pushStop(0, bandColors[0]);
    } else {
      const outerSpan = widths[0] * Math.min(0.92, 0.78 * blurMultipliers[0]);
      const outerStart = Math.max(0, blankThreshold - outerSpan * 0.68);
      const outerEnd = Math.min(band1End, blankThreshold + outerSpan * 0.32);
      pushStop(0, transparentLow);
      pushStop(outerStart, transparentLow);
      pushStop(outerStart + (outerEnd - outerStart) * 0.22, colorWithAlpha(colors[0], opacities[0] * 0.1));
      pushStop(outerStart + (outerEnd - outerStart) * 0.5, colorWithAlpha(colors[0], opacities[0] * 0.34));
      pushStop(outerStart + (outerEnd - outerStart) * 0.76, colorWithAlpha(colors[0], opacities[0] * 0.68));
      pushStop(outerEnd, bandColors[0]);
    }

    const boundaries = [band1End, band2End, band3End, band4End];
    let previousTransitionEnd = fillGlobalLow ? 0 : lastStop;
    boundaries.forEach((boundary, index) => {
      const fraction = Math.min(0.9, PROFILE.haloFractions[index] * blurMultipliers[index + 1]);
      const desiredSpan = widths[index] * fraction;
      const minimumPlateau = widths[index] * PROFILE.minimumPlateauShare;
      const maxFromOuterPlateau = Math.max(
        0,
        (boundary - previousTransitionEnd - minimumPlateau) / PROFILE.outwardTransitionShare
      );
      const maxFromInnerPlateau = Math.max(
        0,
        widths[index + 1] * PROFILE.innerAvailableShare / PROFILE.inwardTransitionShare
      );
      const span = Math.min(desiredSpan, maxFromOuterPlateau, maxFromInnerPlateau);
      if (span <= 0.0004) {
        pushStop(boundary - 0.0002, bandColors[index]);
        pushStop(boundary, bandColors[index + 1]);
        previousTransitionEnd = boundary;
        return;
      }

      const start = boundary - span * PROFILE.outwardTransitionShare;
      const end = boundary + span * PROFILE.inwardTransitionShare;
      pushStop(start, bandColors[index]);
      pushStop(start + span * 0.18, compositeColor(colors, opacities, index, index + 1, 0.03));
      pushStop(start + span * 0.52, compositeColor(colors, opacities, index, index + 1, 0.1));
      pushStop(start + span * 0.72, compositeColor(colors, opacities, index, index + 1, 0.34));
      pushStop(start + span * 0.88, compositeColor(colors, opacities, index, index + 1, 0.68));
      pushStop(end, bandColors[index + 1]);
      previousTransitionEnd = end;
    });
    pushStop(1, bandColors[4]);
    return expression;
  }

  function influenceRadiusCssPx(level, options) {
    const input = options || {};
    const index = clamp(level, 1, 5) - 1;
    const radiusScale = Number.isFinite(Number(input.radiusScale))
      ? clamp(input.radiusScale, 0.4, 4)
      : PROFILE.radiusScale;
    return PROFILE.pointRadiusCssPx * radiusScale
      + scaledBlurCssPx(level, input) * PROFILE.edgeRadiusShares[index];
  }

  function readSurfaceSize(options) {
    const input = options || {};
    const explicitArea = Number(input.surfaceAreaCssPx2);
    if (Number.isFinite(explicitArea) && explicitArea > 0) return { area: explicitArea };

    const explicitWidth = Number(input.surfaceCssWidth);
    const explicitHeight = Number(input.surfaceCssHeight);
    if (Number.isFinite(explicitWidth) && explicitWidth > 0
      && Number.isFinite(explicitHeight) && explicitHeight > 0) {
      return { width: explicitWidth, height: explicitHeight, area: explicitWidth * explicitHeight };
    }

    const container = input.container;
    if (container) {
      const rect = typeof container.getBoundingClientRect === 'function'
        ? container.getBoundingClientRect()
        : null;
      const width = Number(rect?.width || container.clientWidth);
      const height = Number(rect?.height || container.clientHeight);
      if (Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0) {
        return { width, height, area: width * height };
      }
    }
    return null;
  }

  function surfaceAreaScale(options) {
    const input = options || {};
    if (input.scaleBlurWithSurfaceArea === false) return 1;
    const actual = readSurfaceSize(input);
    if (!actual) return 1;

    const referenceWidth = Number(input.referenceSurfaceCssWidth) || PROFILE.referenceSurfaceCssPx[0];
    const referenceHeight = Number(input.referenceSurfaceCssHeight) || PROFILE.referenceSurfaceCssPx[1];
    const explicitReferenceArea = Number(input.referenceSurfaceAreaCssPx2);
    const referenceArea = Number.isFinite(explicitReferenceArea) && explicitReferenceArea > 0
      ? explicitReferenceArea
      : referenceWidth * referenceHeight;
    if (!Number.isFinite(referenceArea) || referenceArea <= 0) return 1;

    const minimum = Number.isFinite(Number(input.minimumSurfaceAreaScale))
      ? Math.max(0.01, Number(input.minimumSurfaceAreaScale))
      : PROFILE.minimumSurfaceAreaScale;
    const maximum = Number.isFinite(Number(input.maximumSurfaceAreaScale))
      ? Math.max(minimum, Number(input.maximumSurfaceAreaScale))
      : PROFILE.maximumSurfaceAreaScale;
    return clamp(Math.sqrt(actual.area / referenceArea), minimum, maximum);
  }

  function scaledBlurCssPx(level, options) {
    const input = options || {};
    const index = clamp(level, 1, 5) - 1;
    const blurMultiplier = Number.isFinite(Number(input.blurMultipliers?.[index]))
      ? clamp(input.blurMultipliers[index], 0, 2)
      : 1;
    return PROFILE.blurCssPx[index] * blurMultiplier * surfaceAreaScale(input);
  }

  function buildRadiusExpression(options) {
    return ['*', influenceRadiusCssPx(1, options), ['to-number', ['get', 'radiusFactor'], 1]];
  }

  function buildPaint(options) {
    const input = options || {};
    const intensity = Number.isFinite(Number(input.intensity)) ? clamp(input.intensity, 0.2, 2) : PROFILE.intensity;
    const opacity = Number.isFinite(Number(input.opacity)) ? clamp(input.opacity, 0, 1) : PROFILE.opacity;
    return {
      'heatmap-weight': ['interpolate', ['linear'], ['to-number', ['get', 'traffic'], 0], 0, 0, 1, 1],
      'heatmap-intensity': intensity,
      'heatmap-radius': buildRadiusExpression(input),
      'heatmap-color': buildColorExpression(input),
      'heatmap-opacity': opacity
    };
  }

  function buildLayer(sourceId, options) {
    const input = options || {};
    return {
      id: input.layerId || 'traffic-heatmap-strong-halo',
      type: 'heatmap',
      source: sourceId,
      minzoom: Number.isFinite(Number(input.minZoom)) ? Number(input.minZoom) : PROFILE.minZoom,
      maxzoom: Number.isFinite(Number(input.maxZoom)) ? Number(input.maxZoom) : PROFILE.maxZoom,
      paint: buildPaint(input)
    };
  }


export { PROFILE, buildColorExpression, buildPaint, buildLayer, influenceRadiusCssPx, surfaceAreaScale };
