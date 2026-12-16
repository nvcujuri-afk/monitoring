/**
 * Zero-Dependency Pure-SVG Interactive Nepal GIS Map Engine
 * Supports: 77 Districts & 753 Local Levels GeoJSON Choropleth, Immediate Coordinate Pin Fallback,
 * Search, Drag Pan & Zoom, Hover Tooltip, Click Drill-down, AI Area Analysis, CSV Export & Print
 */

import {
    PROVINCE, DISTRICTS, DISTRICT_COORDS, DISTRICT_NAME_MAP,
    resolveDistrictName, getVal, findProvinceIdByDistrict, parseSafeNumber
} from './metadata.js';
import { toNepaliDigits, getTodayNepaliFormatted } from './nepali-calendar.js';
import { appState, requestAppsScript } from './api.js';
import { escapeHtml, icon, showToast, showAlertModal } from './ui.js';

const DISTRICT_GEOJSON_URL = 'https://raw.githubusercontent.com/Acesmndr/nepal-geojson/master/generated-geojson/nepal-with-districts-acesmndr.geojson';
const LOCAL_GEOJSON_URL = 'https://raw.githubusercontent.com/younginnovations/nepal-locallevel-map/master/out/municipalities.simplified.geojson';

const BOUNDS = {
    minLon: 79.95,
    maxLon: 88.30,
    minLat: 26.25,
    maxLat: 30.52,
    svgW: 1000,
    svgH: 540,
    cosLat: Math.cos((28.3 * Math.PI) / 180)
};

const mapState = {
    level: 'district', // 'district' | 'local'
    districtGeo: null,
    localGeo: null,
    loadingDistricts: false,
    loadingLocals: false,
    zoom: 1,
    panX: 0,
    panY: 0,
    dragging: false,
    dragStartX: 0,
    dragStartY: 0,
    searchQuery: '',
    selectedKey: '',
    onFilterCallback: null
};

function projectPoint([lon, lat]) {
    const lonSpan = (BOUNDS.maxLon - BOUNDS.minLon) * BOUNDS.cosLat;
    const latSpan = BOUNDS.maxLat - BOUNDS.minLat;
    const scale = Math.min((BOUNDS.svgW - 40) / lonSpan, (BOUNDS.svgH - 40) / latSpan);
    const offsetX = (BOUNDS.svgW - lonSpan * scale) / 2;
    const offsetY = (BOUNDS.svgH - latSpan * scale) / 2;

    const x = offsetX + (lon - BOUNDS.minLon) * BOUNDS.cosLat * scale;
    const y = offsetY + (BOUNDS.maxLat - lat) * scale;
    return [Number(x.toFixed(2)), Number(y.toFixed(2))];
}

function ringToPath(ring) {
    if (!Array.isArray(ring) || !ring.length) return '';
    return ring.map((pt, idx) => {
        const [x, y] = projectPoint(pt);
        return `${idx === 0 ? 'M' : 'L'}${x},${y}`;
    }).join(' ') + ' Z';
}

function geometryToSvgPath(geometry) {
    if (!geometry) return '';
    if (geometry.type === 'Polygon') {
        return geometry.coordinates.map(ringToPath).join(' ');
    }
    if (geometry.type === 'MultiPolygon') {
        return geometry.coordinates.map(poly => poly.map(ringToPath).join(' ')).join(' ');
    }
    return '';
}

function getFeatureCentroid(geometry) {
    const pts = [];
    const collect = (coords, depth) => {
        if (!Array.isArray(coords)) return;
        if (depth === 0 && typeof coords[0] === 'number') {
            pts.push(projectPoint(coords));
        } else {
            coords.forEach(c => collect(c, depth - 1));
        }
    };
    if (geometry?.type === 'Polygon') collect(geometry.coordinates, 2);
    if (geometry?.type === 'MultiPolygon') collect(geometry.coordinates, 3);
    if (!pts.length) return [BOUNDS.svgW / 2, BOUNDS.svgH / 2];
    const sum = pts.reduce((a, b) => [a[0] + b[0], a[1] + b[1]], [0, 0]);
    return [sum[0] / pts.length, sum[1] / pts.length];
}

function getFeatureNames(props = {}) {
    const rawDist = props.DISTRICT || props.DIST_EN || props.district || props.name_en || props.name || '';
    const districtNp = resolveDistrictName(rawDist) || rawDist;
    const localName = props.Gaunpalika || props.Nagarpalika || props.local_name || props.name_ne || props.name_en || props.name || '';
    return { rawDist, districtNp, localName };
}

function computeRegionMetrics() {
    const view = appState.currentDashboardView || 'survey';
    const byDistrict = new Map();
    const byLocal = new Map();

    const ensureEntry = (map, key, label, district) => {
        if (!key) return null;
        if (!map.has(key)) {
            map.set(key, {
                key,
                label: label || key,
                district: district || key,
                province: PROVINCE[findProvinceIdByDistrict(district || key)] || '',
                count: 0,
                positive: 0,
                scoreSum: 0,
                vacantSum: 0,
                totalStaffSum: 0,
                progressSum: 0,
                budgetApproved: 0,
                budgetSpent: 0
            });
        }
        return map.get(key);
    };

    if (view === 'survey') {
        appState.filteredSubmissions.forEach(r => {
            const dist = resolveDistrictName(getVal(r, 'jilla', 'जिल्ला'));
            const local = String(getVal(r, 'sthaaniya_taha', 'स्थानीय तह') || '').trim();
            const isSat = getVal(r, 'satisfaction_flag', 'Satisfaction Flag') === 'सन्तुष्ट' || getVal(r, 'main_satisfaction', 'समग्र सन्तुष्टि') === 'सन्तुष्ट';
            [ensureEntry(byDistrict, dist, dist, dist), ensureEntry(byLocal, local, local, dist)].forEach(e => {
                if (!e) return;
                e.count++;
                if (isSat) e.positive++;
            });
        });
    } else if (view === 'monitoring') {
        appState.filteredMonitorings.forEach(r => {
            const dist = resolveDistrictName(getVal(r, 'm_jilla', 'जिल्ला'));
            const local = String(getVal(r, 'm_sthaaniya', 'स्थानीय तह') || '').trim();
            const score = computeMonitoringComplianceScore(r);
            [ensureEntry(byDistrict, dist, dist, dist), ensureEntry(byLocal, local, local, dist)].forEach(e => {
                if (!e) return;
                e.count++;
                e.scoreSum += score;
                e.totalStaffSum += Number(r.d_total || 0);
                e.vacantSum += Number(r.d_vacant || 0);
            });
        });
    } else if (view === 'attendance') {
        appState.filteredAttendance.forEach(r => {
            const dist = resolveDistrictName(getVal(r, 'jilla', 'जिल्ला'));
            const local = String(getVal(r, 'sthaaniya', 'स्थानीय तह') || '').trim();
            const total = parseSafeNumber(getVal(r, 'total_staff'));
            const working = parseSafeNumber(getVal(r, 'working_staff'));
            const vacantVal = parseSafeNumber(getVal(r, 'vacant_staff'), null);
            const vacant = vacantVal !== null ? vacantVal : Math.max(0, total - working);
            const rate = total > 0 ? Math.min(100, (working / total) * 100) : 75;
            [ensureEntry(byDistrict, dist, dist, dist), ensureEntry(byLocal, local, local, dist)].forEach(e => {
                if (!e) return;
                e.count++;
                e.scoreSum += rate;
                e.totalStaffSum += total;
                e.vacantSum += vacant;
            });
        });
    } else {
        appState.filteredProjects.forEach(r => {
            const dist = resolveDistrictName(getVal(r, 'pm_jilla', 'जिल्ला'));
            const local = String(getVal(r, 'pm_sthaaniya_taha', 'स्थानीय तह') || '').trim();
            const prog = Number(r.pm_physical_progress || 0);
            [ensureEntry(byDistrict, dist, dist, dist), ensureEntry(byLocal, local, local, dist)].forEach(e => {
                if (!e) return;
                e.count++;
                e.progressSum += prog;
                e.budgetApproved += Number(r.pm_approved_cost || 0);
                e.budgetSpent += Number(r.pm_spent_amount || 0);
            });
        });
    }

    const finalize = (map) => {
        map.forEach(e => {
            if (view === 'survey') {
                e.score = e.count ? Math.round((e.positive / e.count) * 100) : null;
            } else if (view === 'project-monitoring') {
                e.score = e.count ? Math.round(e.progressSum / e.count) : null;
            } else {
                e.score = e.count ? Math.round(e.scoreSum / e.count) : null;
            }
        });
        return map;
    };

    return {
        view,
        byDistrict: finalize(byDistrict),
        byLocal: finalize(byLocal)
    };
}

function computeMonitoringComplianceScore(r) {
    let pts = 0;
    let total = 0;
    const checks = [
        [r.m_q1, 'स्पष्ट बुझिने'],
        [r.m_q2, 'स्पष्ट उल्लेख भएको'],
        [r.m_q3, 'उल्लेख भएको'],
        [r.m_q4, 'भएको'],
        [r.m_q6, 'भएको'],
        [r.m_q7, 'गरेको'],
        [r.m_q8, 'भएको'],
        [r.m_q10, 'भेटियो'],
        [r.m_q11, 'भएको'],
        [r.m_q12, 'राम्रो']
    ];
    checks.forEach(([val, good]) => {
        if (!val) return;
        total++;
        if (val === good) pts += 100;
        else if (['आंशिक', 'सामान्य', 'ठीकै'].includes(val)) pts += 50;
    });
    return total ? Math.round(pts / total) : 0;
}

function getScoreColor(score, count, isDark) {
    if (!count || score === null || score === undefined) {
        return isDark ? '#1e293b' : '#e2e8f0';
    }
    if (score >= 80) return '#15803d';
    if (score >= 60) return '#0891b2';
    if (score >= 40) return '#d97706';
    return '#dc2626';
}

function getScoreLabel(score, view) {
    if (score === null || score === undefined) return 'डाटा नभएको';
    if (view === 'survey') return `सन्तुष्टि: ${toNepaliDigits(score)}%`;
    if (view === 'project-monitoring') return `औसत प्रगति: ${toNepaliDigits(score)}%`;
    if (view === 'attendance') return `कार्यरत दर: ${toNepaliDigits(score)}%`;
    return `अनुपालना स्कोर: ${toNepaliDigits(score)}%`;
}

async function ensureGeoJson(level) {
    if (level === 'district') {
        if (mapState.districtGeo || mapState.loadingDistricts) return;
        mapState.loadingDistricts = true;
        try {
            const res = await fetch(DISTRICT_GEOJSON_URL);
            if (res.ok) mapState.districtGeo = await res.json();
        } catch {
            // offline pin fallback works cleanly
        } finally {
            mapState.loadingDistricts = false;
            renderNepalMap();
        }
    } else {
        if (mapState.localGeo || mapState.loadingLocals) return;
        mapState.loadingLocals = true;
        try {
            const res = await fetch(LOCAL_GEOJSON_URL);
            if (res.ok) mapState.localGeo = await res.json();
        } catch {
            showToast('स्थानीय तहको नक्सा डाटा लोड हुन सकेन, जिल्ला तह देखाइएको छ।', 'warning');
        } finally {
            mapState.loadingLocals = false;
            renderNepalMap();
        }
    }
}

export function initNepalMap(onFilterCallback) {
    mapState.onFilterCallback = onFilterCallback;
    const container = document.getElementById('nepalMapCanvas');
    if (!container) return;

    const distBtn = document.getElementById('mapLevelDistrictBtn');
    const localBtn = document.getElementById('mapLevelLocalBtn');
    const searchInput = document.getElementById('mapSearchInput');
    const zoomInBtn = document.getElementById('mapZoomInBtn');
    const zoomOutBtn = document.getElementById('mapZoomOutBtn');
    const resetBtn = document.getElementById('mapResetBtn');
    const exportBtn = document.getElementById('mapExportCsvBtn');
    const printBtn = document.getElementById('mapPrintBtn');

    if (distBtn && !distBtn.dataset.bound) {
        distBtn.dataset.bound = '1';
        distBtn.onclick = () => {
            mapState.level = 'district';
            distBtn.classList.add('is-active');
            localBtn?.classList.remove('is-active');
            ensureGeoJson('district');
            renderNepalMap();
        };
    }

    if (localBtn && !localBtn.dataset.bound) {
        localBtn.dataset.bound = '1';
        localBtn.onclick = () => {
            mapState.level = 'local';
            localBtn.classList.add('is-active');
            distBtn?.classList.remove('is-active');
            ensureGeoJson('local');
            renderNepalMap();
        };
    }

    if (searchInput && !searchInput.dataset.bound) {
        searchInput.dataset.bound = '1';
        searchInput.addEventListener('input', () => {
            mapState.searchQuery = searchInput.value.trim().toLowerCase();
            renderNepalMap();
        });
    }

    if (zoomInBtn && !zoomInBtn.dataset.bound) {
        zoomInBtn.dataset.bound = '1';
        zoomInBtn.onclick = () => {
            mapState.zoom = Math.min(4.5, Number((mapState.zoom * 1.25).toFixed(2)));
            applyMapTransform();
        };
    }

    if (zoomOutBtn && !zoomOutBtn.dataset.bound) {
        zoomOutBtn.dataset.bound = '1';
        zoomOutBtn.onclick = () => {
            mapState.zoom = Math.max(1, Number((mapState.zoom / 1.25).toFixed(2)));
            if (mapState.zoom === 1) {
                mapState.panX = 0;
                mapState.panY = 0;
            }
            applyMapTransform();
        };
    }

    if (resetBtn && !resetBtn.dataset.bound) {
        resetBtn.dataset.bound = '1';
        resetBtn.onclick = () => {
            mapState.zoom = 1;
            mapState.panX = 0;
            mapState.panY = 0;
            mapState.selectedKey = '';
            if (searchInput) searchInput.value = '';
            mapState.searchQuery = '';
            renderNepalMap();
        };
    }

    if (exportBtn && !exportBtn.dataset.bound) {
        exportBtn.dataset.bound = '1';
        exportBtn.onclick = exportMapCsv;
    }

    if (printBtn && !printBtn.dataset.bound) {
        printBtn.dataset.bound = '1';
        printBtn.onclick = () => window.print();
    }

    ensureGeoJson('district');
    renderNepalMap();
}

function applyMapTransform() {
    const group = document.getElementById('nepalMapViewport');
    if (!group) return;
    const cx = BOUNDS.svgW / 2;
    const cy = BOUNDS.svgH / 2;
    group.setAttribute(
        'transform',
        `translate(${cx + mapState.panX} ${cy + mapState.panY}) scale(${mapState.zoom}) translate(${-cx} ${-cy})`
    );
}

export function renderNepalMap() {
    const container = document.getElementById('nepalMapCanvas');
    if (!container) return;

    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const strokeColor = isDark ? '#0f172a' : '#ffffff';
    const { view, byDistrict, byLocal } = computeRegionMetrics();
    const activeMetrics = mapState.level === 'local' && mapState.localGeo ? byLocal : byDistrict;

    const geo = mapState.level === 'local' ? (mapState.localGeo || mapState.districtGeo) : mapState.districtGeo;
    const useLocalPolys = mapState.level === 'local' && Boolean(mapState.localGeo);
    const search = mapState.searchQuery;

    let pathsHtml = '';
    if (geo && Array.isArray(geo.features)) {
        pathsHtml = geo.features.map((feat, idx) => {
            const { rawDist, districtNp, localName } = getFeatureNames(feat.properties);
            const regionKey = useLocalPolys ? String(localName).trim() : districtNp;
            const dAttr = geometryToSvgPath(feat.geometry);
            if (!dAttr) return '';

            let metric = activeMetrics.get(regionKey);
            if (!metric && useLocalPolys) {
                // Fuzzy match local name
                for (const [k, v] of activeMetrics.entries()) {
                    if (k && regionKey && (k.includes(regionKey) || regionKey.includes(k))) {
                        metric = v;
                        break;
                    }
                }
            }

            const count = metric ? metric.count : 0;
            const score = metric ? metric.score : null;
            const fill = getScoreColor(score, count, isDark);
            const matchesSearch = search && (
                String(regionKey).toLowerCase().includes(search) ||
                String(districtNp).toLowerCase().includes(search) ||
                String(rawDist).toLowerCase().includes(search)
            );
            const isSelected = mapState.selectedKey && mapState.selectedKey === regionKey;

            return `<path
                d="${dAttr}"
                class="map-region-path ${matchesSearch ? 'is-highlighted' : ''} ${isSelected ? 'is-selected' : ''}"
                data-key="${escapeHtml(regionKey)}"
                data-district="${escapeHtml(districtNp)}"
                data-score="${score ?? ''}"
                data-count="${count}"
                fill="${fill}"
                stroke="${matchesSearch || isSelected ? '#facc15' : strokeColor}"
                stroke-width="${matchesSearch || isSelected ? 1.8 / mapState.zoom : (useLocalPolys ? 0.35 : 0.75) / mapState.zoom}"
            />`;
        }).join('');
    } else {
        // Immediate clean coordinate pin map over Nepal outline box when offline / loading
        pathsHtml = Object.entries(DISTRICT_COORDS).map(([dist, [lat, lon]]) => {
            const [cx, cy] = projectPoint([lon, lat]);
            const metric = byDistrict.get(dist);
            const count = metric ? metric.count : 0;
            const score = metric ? metric.score : null;
            const fill = getScoreColor(score, count, isDark);
            const r = count > 0 ? Math.min(16, 6 + Math.sqrt(count) * 1.8) : 5;
            const matchesSearch = search && dist.toLowerCase().includes(search);
            return `<circle
                cx="${cx}" cy="${cy}" r="${r}"
                class="map-region-path ${matchesSearch ? 'is-highlighted' : ''}"
                data-key="${escapeHtml(dist)}"
                data-district="${escapeHtml(dist)}"
                data-score="${score ?? ''}"
                data-count="${count}"
                fill="${fill}"
                stroke="${matchesSearch ? '#facc15' : strokeColor}"
                stroke-width="1.4"
            />`;
        }).join('');
    }

    // Active indicator dots on districts with records when viewing District polygons
    let pinHtml = '';
    if (!useLocalPolys && geo) {
        byDistrict.forEach((metric, dist) => {
            const coords = DISTRICT_COORDS[dist];
            if (!coords || metric.count <= 0) return;
            const [cx, cy] = projectPoint([coords[1], coords[0]]);
            const r = Math.min(8, 3.2 + Math.log2(metric.count + 1));
            pinHtml += `<circle cx="${cx}" cy="${cy}" r="${r.toFixed(1)}" class="map-count-dot" pointer-events="none" />`;
        });
    }

    const totalRegionsWithData = activeMetrics.size;
    const statusBar = document.getElementById('mapStatusSummary');
    if (statusBar) {
        statusBar.textContent = `${useLocalPolys ? 'स्थानीय तह दृश्य' : '७७ जिल्ला दृश्य'} • तथ्याङ्क उपलब्ध क्षेत्र: ${toNepaliDigits(totalRegionsWithData)}`;
    }

    container.innerHTML = `
        <svg id="nepalSvgRoot" viewBox="0 0 ${BOUNDS.svgW} ${BOUNDS.svgH}" role="img" aria-label="नेपालको अन्तरक्रियात्मक नक्सा">
            <g id="nepalMapViewport">
                ${pathsHtml}
                ${pinHtml}
            </g>
        </svg>
        <div id="mapTooltipFloat" class="map-tooltip" style="display:none;"></div>
    `;

    applyMapTransform();
    bindSvgInteractions(container, activeMetrics, view);
    renderSelectedInfoCard(activeMetrics, view);
}

function bindSvgInteractions(container, activeMetrics, view) {
    const svg = container.querySelector('#nepalSvgRoot');
    const tooltip = container.querySelector('#mapTooltipFloat');
    if (!svg) return;

    svg.addEventListener('mousedown', (e) => {
        mapState.dragging = true;
        mapState.dragStartX = e.clientX - mapState.panX;
        mapState.dragStartY = e.clientY - mapState.panY;
    });

    window.addEventListener('mousemove', (e) => {
        if (!mapState.dragging) return;
        mapState.panX = e.clientX - mapState.dragStartX;
        mapState.panY = e.clientY - mapState.dragStartY;
        applyMapTransform();
    });

    window.addEventListener('mouseup', () => {
        mapState.dragging = false;
    });

    svg.querySelectorAll('.map-region-path').forEach(el => {
        el.addEventListener('mousemove', (e) => {
            if (!tooltip) return;
            const key = el.dataset.key;
            const district = el.dataset.district;
            const count = Number(el.dataset.count || 0);
            const score = el.dataset.score === '' ? null : Number(el.dataset.score);
            const rect = container.getBoundingClientRect();

            tooltip.innerHTML = `
                <div class="map-tt-title">${escapeHtml(key)}${key !== district ? ` <small>(${escapeHtml(district)})</small>` : ''}</div>
                <div class="map-tt-meta">रेकर्ड: <strong>${toNepaliDigits(count)}</strong> • ${getScoreLabel(score, view)}</div>
            `;
            tooltip.style.display = 'block';
            tooltip.style.left = `${Math.min(rect.width - 210, e.clientX - rect.left + 12)}px`;
            tooltip.style.top = `${Math.max(8, e.clientY - rect.top - 48)}px`;
        });

        el.addEventListener('mouseleave', () => {
            if (tooltip) tooltip.style.display = 'none';
        });

        el.addEventListener('click', (e) => {
            e.stopPropagation();
            mapState.selectedKey = el.dataset.key || '';
            renderNepalMap();
        });
    });
}

function renderSelectedInfoCard(activeMetrics, view) {
    const card = document.getElementById('mapRegionDetailCard');
    if (!card) return;
    if (!mapState.selectedKey) {
        card.innerHTML = `
            <div class="map-detail-empty">
                ${icon('map', 20)}
                <div>नक्सामा कुनै जिल्ला वा स्थानीय तहमा क्लिक गरी विस्तृत अवस्था र AI विश्लेषण हेर्नुहोस्।</div>
            </div>
        `;
        return;
    }

    const metric = activeMetrics.get(mapState.selectedKey) || {
        key: mapState.selectedKey,
        district: mapState.selectedKey,
        province: PROVINCE[findProvinceIdByDistrict(mapState.selectedKey)] || '',
        count: 0,
        score: null
    };

    card.innerHTML = `
        <div class="map-detail-header">
            <div>
                <h4>${escapeHtml(metric.key)}</h4>
                <span class="map-detail-sub">${escapeHtml(metric.province || metric.district || '')}</span>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" id="mapClearSelBtn">${icon('close', 14)}</button>
        </div>
        <div class="map-detail-metrics">
            <div><span class="lbl">कुल अभिलेख</span><strong>${toNepaliDigits(metric.count)}</strong></div>
            <div><span class="lbl">सूचकाङ्क</span><strong>${metric.score !== null && metric.score !== undefined ? `${toNepaliDigits(metric.score)}%` : '—'}</strong></div>
        </div>
        <div class="map-detail-actions">
            <button type="button" class="btn btn-secondary btn-sm" id="mapFilterAreaBtn">${icon('filter', 14)}<span>ड्यासबोर्ड फिल्टर</span></button>
            <button type="button" class="btn btn-primary btn-sm" id="mapAiAreaBtn">${icon('sparkles', 14)}<span>AI विश्लेषण</span></button>
        </div>
    `;

    card.querySelector('#mapClearSelBtn').onclick = () => {
        mapState.selectedKey = '';
        renderNepalMap();
    };
    card.querySelector('#mapFilterAreaBtn').onclick = () => {
        if (typeof mapState.onFilterCallback === 'function') {
            mapState.onFilterCallback(metric.district || metric.key, mapState.level === 'local' ? metric.key : '');
        }
    };
    card.querySelector('#mapAiAreaBtn').onclick = () => runMapAreaAiAnalysis(metric);
}

async function runMapAreaAiAnalysis(metric) {
    const areaName = metric.key || metric.district;
    const surveys = appState.filteredSubmissions.filter(r => resolveDistrictName(getVal(r, 'jilla')) === metric.district);
    const mons = appState.filteredMonitorings.filter(r => resolveDistrictName(getVal(r, 'm_jilla')) === metric.district);
    const atts = appState.filteredAttendance.filter(r => resolveDistrictName(getVal(r, 'jilla')) === metric.district);

    const satisfied = surveys.filter(r => getVal(r, 'satisfaction_flag') === 'सन्तुष्ट').length;
    const unsatisfied = surveys.length - satisfied;
    const charterClear = mons.filter(r => r.m_q1 === 'स्पष्ट बुझिने').length;
    const processClear = mons.filter(r => r.m_q2 === 'स्पष्ट उल्लेख भएको').length;
    const staffFound = mons.filter(r => r.m_q10 === 'भेटियो').length;
    const absentToday = atts.reduce((acc, r) => acc + (Array.isArray(r.rows) ? r.rows.length : 0), 0);

    showToast(`${areaName} को AI विश्लेषण तयार गरिँदैछ...`, 'info');
    try {
        const res = await requestAppsScript({
            action: 'analyze',
            data: {
                type: appState.currentDashboardView || 'monitoring',
                aggregates: {
                    location: areaName,
                    date: getTodayNepaliFormatted(),
                    surveys: surveys.length,
                    satisfied,
                    unsatisfied,
                    monitorings: mons.length,
                    charterClear,
                    processClear,
                    staffFound,
                    absentToday
                }
            }
        }, { timeoutMs: 35000 });

        const parsed = res?.parsed;
        const text = parsed
            ? `<p><strong>सारांश:</strong> ${escapeHtml(parsed.summary || '')}</p>` +
              (parsed.suggestions?.length ? `<ul>${parsed.suggestions.map(s => `<li>${escapeHtml(typeof s === 'object' ? (s.action || JSON.stringify(s)) : s)}</li>`).join('')}</ul>` : '')
            : `<p>${escapeHtml(res?.analysis || res?.raw || 'विश्लेषण उपलब्ध हुन सकेन।')}</p>`;

        showAlertModal({
            title: `${areaName} — AI विश्लेषण`,
            html: `<div class="ai-modal-body">${text}</div>`,
            type: 'info'
        });
    } catch {
        showToast('AI विश्लेषण अनुरोध असफल भयो।', 'error');
    }
}

function exportMapCsv() {
    const { view, byDistrict, byLocal } = computeRegionMetrics();
    const map = mapState.level === 'local' && byLocal.size ? byLocal : byDistrict;
    const rows = [['क्षेत्र', 'जिल्ला', 'प्रदेश', 'रेकर्ड संख्या', 'स्कोर (%)', 'प्रकार']];
    map.forEach(m => {
        rows.push([m.key, m.district, m.province, m.count, m.score ?? '', view]);
    });
    const csv = '\uFEFF' + rows.map(r => r.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `nvc_gis_map_${view}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
    showToast('GIS नक्सा तथ्याङ्क CSV डाउनलोड भयो।', 'success');
}
