/**
 * Zero-Dependency Pure HTML5 Canvas Interactive Chart Engine
 * Supports: bar, horizontalBar, stackedBar, pie, doughnut, line
 * Features: High-DPI scaling, Dark Mode adaptive tokens, #/% value labels,
 * Hover highlight + floating tooltip, Interactive legend, Click drill-down
 */

import { toNepaliDigits } from './nepali-calendar.js';
import { getThemeColors, resolveDistrictName } from './metadata.js';
import { appSettings } from './ui.js';

const chartRegistry = new Map();
let activeTooltipEl = null;

function ensureTooltipEl() {
    if (activeTooltipEl) return activeTooltipEl;
    activeTooltipEl = document.createElement('div');
    activeTooltipEl.id = 'nvcChartTooltip';
    activeTooltipEl.className = 'chart-tooltip';
    activeTooltipEl.style.display = 'none';
    document.body.appendChild(activeTooltipEl);
    return activeTooltipEl;
}

function getThemeTokens() {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    return {
        isDark,
        text: isDark ? '#cbd5e1' : '#334155',
        muted: isDark ? '#94a3b8' : '#64748b',
        grid: isDark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.08)',
        surface: isDark ? '#1e293b' : '#ffffff',
        accentLine: isDark ? '#38bdf8' : '#1d4ed8'
    };
}

function wrapLabel(text, maxChars = 16) {
    const str = String(text || '');
    if (str.length <= maxChars) return [str];
    const words = str.split(/\s+/);
    const lines = [];
    let current = '';
    for (const w of words) {
        if ((current + ' ' + w).trim().length <= maxChars) {
            current = (current + ' ' + w).trim();
        } else {
            if (current) lines.push(current);
            current = w.length > maxChars ? w.slice(0, maxChars - 1) + '…' : w;
        }
    }
    if (current) lines.push(current);
    return lines.slice(0, 2);
}

function formatVal(val, total, displayMode = 'count') {
    if (displayMode === 'percent' && total > 0) {
        const pct = ((val / total) * 100).toFixed(1);
        return `${toNepaliDigits(pct)}%`;
    }
    return toNepaliDigits(val);
}

export function getPaletteForChart(count, customColors) {
    if (Array.isArray(customColors) && customColors.length) {
        return Array.from({ length: count }, (_, i) => customColors[i % customColors.length]);
    }
    const base = getThemeColors(appSettings.theme || 'default');
    return Array.from({ length: count }, (_, i) => base[i % base.length]);
}

export function destroyChart(canvasId) {
    const entry = chartRegistry.get(canvasId);
    if (entry && entry.resizeObserver) {
        entry.resizeObserver.disconnect();
    }
    chartRegistry.delete(canvasId);
}

export function rerenderAllCharts() {
    chartRegistry.forEach((entry, canvasId) => {
        if (document.getElementById(canvasId)) {
            drawChartInstance(entry);
        }
    });
}

export function cycleChartType(canvasId, nextType) {
    const entry = chartRegistry.get(canvasId);
    if (!entry) return;
    const types = ['bar', 'horizontalBar', 'doughnut', 'pie', 'line'];
    if (nextType) {
        entry.config.type = nextType;
    } else {
        const idx = types.indexOf(entry.config.type);
        entry.config.type = types[(idx + 1) % types.length];
    }
    drawChartInstance(entry);
}

export function renderChart(canvasId, config) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return null;

    const existing = chartRegistry.get(canvasId);
    if (existing && existing.resizeObserver) {
        existing.resizeObserver.disconnect();
    }

    const entry = {
        canvasId,
        canvas,
        config: {
            type: 'bar',
            labels: [],
            datasets: [],
            displayMode: 'count',
            stacked: false,
            showLegend: true,
            onClick: null,
            ...config
        },
        hitBoxes: [],
        hoverIdx: -1,
        hoverDsIdx: -1,
        hiddenSeries: new Set(),
        resizeObserver: null
    };

    if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
        let rafId = null;
        entry.resizeObserver = new ResizeObserver(() => {
            if (rafId) cancelAnimationFrame(rafId);
            rafId = requestAnimationFrame(() => drawChartInstance(entry));
        });
        entry.resizeObserver.observe(canvas.parentElement);
    }

    bindCanvasEvents(entry);
    chartRegistry.set(canvasId, entry);
    drawChartInstance(entry);
    return entry;
}

function bindCanvasEvents(entry) {
    const canvas = entry.canvas;
    if (canvas.dataset.chartEventsBound) return;
    canvas.dataset.chartEventsBound = '1';

    canvas.addEventListener('mousemove', (e) => {
        const current = chartRegistry.get(entry.canvasId);
        if (!current) return;
        const rect = canvas.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;

        const hit = findHit(current, mx, my);
        const tooltip = ensureTooltipEl();
        if (hit) {
            canvas.style.cursor = current.config.onClick ? 'pointer' : 'default';
            if (current.hoverIdx !== hit.index || current.hoverDsIdx !== hit.datasetIndex) {
                current.hoverIdx = hit.index;
                current.hoverDsIdx = hit.datasetIndex;
                drawChartInstance(current);
            }
            tooltip.innerHTML = hit.tooltipHtml;
            tooltip.style.display = 'block';
            const left = Math.min(window.innerWidth - 220, e.clientX + 12);
            const top = Math.max(12, e.clientY - 36);
            tooltip.style.left = `${left}px`;
            tooltip.style.top = `${top}px`;
        } else {
            canvas.style.cursor = 'default';
            if (current.hoverIdx !== -1) {
                current.hoverIdx = -1;
                current.hoverDsIdx = -1;
                drawChartInstance(current);
            }
            tooltip.style.display = 'none';
        }
    });

    canvas.addEventListener('mouseleave', () => {
        const current = chartRegistry.get(entry.canvasId);
        if (current && current.hoverIdx !== -1) {
            current.hoverIdx = -1;
            current.hoverDsIdx = -1;
            drawChartInstance(current);
        }
        if (activeTooltipEl) activeTooltipEl.style.display = 'none';
    });

    canvas.addEventListener('click', (e) => {
        const current = chartRegistry.get(entry.canvasId);
        if (!current || !current.config.onClick) return;
        const rect = canvas.getBoundingClientRect();
        const hit = findHit(current, e.clientX - rect.left, e.clientY - rect.top);
        if (hit) {
            current.config.onClick({
                index: hit.index,
                datasetIndex: hit.datasetIndex,
                label: hit.label,
                value: hit.value
            });
        }
    });
}

function findHit(entry, mx, my) {
    for (let i = entry.hitBoxes.length - 1; i >= 0; i--) {
        const h = entry.hitBoxes[i];
        if (h.shape === 'rect') {
            if (mx >= h.x && mx <= h.x + h.w && my >= h.y && my <= h.y + h.h) return h;
        } else if (h.shape === 'arc') {
            const dx = mx - h.cx;
            const dy = my - h.cy;
            const dist = Math.hypot(dx, dy);
            if (dist >= h.innerR && dist <= h.outerR) {
                let angle = Math.atan2(dy, dx);
                if (angle < -Math.PI / 2) angle += Math.PI * 2;
                if (angle >= h.start && angle <= h.end) return h;
            }
        } else if (h.shape === 'point') {
            if (Math.hypot(mx - h.x, my - h.y) <= 14) return h;
        }
    }
    return null;
}

function drawChartInstance(entry) {
    const { canvas, config } = entry;
    const parent = canvas.parentElement;
    const width = Math.max(240, parent ? parent.clientWidth : 420);
    const height = Math.max(200, config.height || (parent && parent.clientHeight > 140 ? parent.clientHeight : 270));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const tokens = getThemeTokens();
    entry.hitBoxes = [];

    const labels = config.labels || [];
    const datasets = (config.datasets || []).filter((_, i) => !entry.hiddenSeries.has(i));

    if (!labels.length || !datasets.length || datasets.every(ds => (ds.data || []).every(v => Number(v || 0) === 0))) {
        ctx.fillStyle = tokens.muted;
        ctx.font = '500 13px Mukta, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('कुनै तथ्याङ्क उपलब्ध छैन', width / 2, height / 2);
        return;
    }

    const type = config.type || 'bar';
    if (type === 'pie' || type === 'doughnut') {
        drawCircularChart(ctx, entry, width, height, tokens, type === 'doughnut');
    } else if (type === 'horizontalBar') {
        drawHorizontalBarChart(ctx, entry, width, height, tokens);
    } else if (type === 'line') {
        drawLineChart(ctx, entry, width, height, tokens);
    } else {
        drawVerticalBarChart(ctx, entry, width, height, tokens);
    }
}

function drawVerticalBarChart(ctx, entry, width, height, tokens) {
    const { config } = entry;
    const labels = config.labels;
    const datasets = config.datasets;
    const isMulti = datasets.length > 1;
    const stacked = Boolean(config.stacked && isMulti);
    const displayMode = config.displayMode || 'count';

    const legendH = isMulti && config.showLegend ? 26 : 0;
    const pad = { top: 26 + legendH, right: 16, bottom: 50, left: 46 };
    const plotW = Math.max(80, width - pad.left - pad.right);
    const plotH = Math.max(80, height - pad.top - pad.bottom);

    let maxVal = 0;
    const totalsPerCat = labels.map((_, ci) => datasets.reduce((acc, ds) => acc + Number(ds.data[ci] || 0), 0));
    const grandTotal = totalsPerCat.reduce((a, b) => a + b, 0);

    if (stacked) {
        maxVal = Math.max(...totalsPerCat, 1);
    } else {
        datasets.forEach(ds => {
            ds.data.forEach(v => { if (Number(v || 0) > maxVal) maxVal = Number(v || 0); });
        });
    }
    maxVal = Math.max(1, maxVal * 1.15);

    if (isMulti && config.showLegend) {
        drawLegend(ctx, datasets, width, 12, tokens);
    }

    // Y Gridlines & labels
    const ticks = 4;
    ctx.font = '500 11px "JetBrains Mono", Mukta, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let t = 0; t <= ticks; t++) {
        const ratio = t / ticks;
        const y = pad.top + plotH - ratio * plotH;
        const val = Math.round(maxVal * ratio);
        ctx.strokeStyle = tokens.grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(pad.left, y);
        ctx.lineTo(pad.left + plotW, y);
        ctx.stroke();
        ctx.fillStyle = tokens.muted;
        ctx.fillText(toNepaliDigits(val), pad.left - 8, y);
    }

    const catWidth = plotW / labels.length;
    const singleColors = getPaletteForChart(labels.length, datasets[0]?.colors);
    const dsColors = getPaletteForChart(datasets.length, datasets.map(d => d.color).filter(Boolean));

    labels.forEach((label, ci) => {
        const groupW = Math.min(catWidth * 0.72, stacked || !isMulti ? 46 : 64);
        const groupX = pad.left + ci * catWidth + (catWidth - groupW) / 2;

        if (stacked) {
            let yCursor = pad.top + plotH;
            datasets.forEach((ds, di) => {
                const v = Number(ds.data[ci] || 0);
                if (v <= 0) return;
                const h = (v / maxVal) * plotH;
                const y = yCursor - h;
                const isHover = entry.hoverIdx === ci && entry.hoverDsIdx === di;
                ctx.fillStyle = ds.color || dsColors[di];
                ctx.globalAlpha = entry.hoverIdx !== -1 && !isHover ? 0.72 : 1;
                drawRoundedTopRect(ctx, groupX, y, groupW, h, di === datasets.length - 1 ? 4 : 0);
                ctx.globalAlpha = 1;
                entry.hitBoxes.push({
                    shape: 'rect', x: groupX, y, w: groupW, h,
                    index: ci, datasetIndex: di, label, value: v,
                    tooltipHtml: `<strong>${label}</strong><br>${ds.label || ''}: ${formatVal(v, totalsPerCat[ci], displayMode)} (${toNepaliDigits(v)})`
                });
                yCursor = y;
            });
        } else {
            const barW = Math.max(6, (groupW - (datasets.length - 1) * 4) / datasets.length);
            datasets.forEach((ds, di) => {
                const v = Number(ds.data[ci] || 0);
                const h = Math.max(v > 0 ? 3 : 0, (v / maxVal) * plotH);
                const x = groupX + di * (barW + 4);
                const y = pad.top + plotH - h;
                const color = isMulti ? (ds.color || dsColors[di]) : (Array.isArray(ds.colors) ? ds.colors[ci % ds.colors.length] : (ds.color || singleColors[ci]));
                const isHover = entry.hoverIdx === ci && entry.hoverDsIdx === di;

                ctx.fillStyle = color;
                ctx.globalAlpha = entry.hoverIdx !== -1 && !isHover ? 0.68 : 1;
                drawRoundedTopRect(ctx, x, y, barW, h, 4);
                ctx.globalAlpha = 1;

                if (v > 0 && labels.length <= 16) {
                    ctx.fillStyle = tokens.text;
                    ctx.font = '600 10px "JetBrains Mono", Mukta, sans-serif';
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'bottom';
                    ctx.fillText(formatVal(v, grandTotal, displayMode), x + barW / 2, y - 3);
                }

                entry.hitBoxes.push({
                    shape: 'rect', x, y, w: barW, h: Math.max(h, 10),
                    index: ci, datasetIndex: di, label, value: v,
                    tooltipHtml: `<strong>${label}</strong>${ds.label ? `<br>${ds.label}` : ''}: ${toNepaliDigits(v)}${grandTotal ? ` (${toNepaliDigits(((v / grandTotal) * 100).toFixed(1))}%)` : ''}`
                });
            });
        }

        // X Axis Label
        ctx.fillStyle = tokens.text;
        ctx.font = '500 11px Mukta, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        const lines = wrapLabel(label, labels.length > 8 ? 10 : 14);
        lines.forEach((ln, li) => {
            ctx.fillText(ln, pad.left + ci * catWidth + catWidth / 2, pad.top + plotH + 7 + li * 13);
        });
    });
}

function drawHorizontalBarChart(ctx, entry, width, height, tokens) {
    const { config } = entry;
    const labels = config.labels;
    const ds = config.datasets[0] || { data: [] };
    const values = ds.data.map(v => Number(v || 0));
    const total = values.reduce((a, b) => a + b, 0);
    const maxVal = Math.max(1, ...values) * 1.15;
    const displayMode = config.displayMode || 'count';
    const colors = getPaletteForChart(labels.length, ds.colors);

    const pad = { top: 14, right: 54, bottom: 20, left: Math.min(155, width * 0.36) };
    const plotW = Math.max(80, width - pad.left - pad.right);
    const plotH = Math.max(80, height - pad.top - pad.bottom);
    const rowH = plotH / labels.length;
    const barH = Math.min(24, rowH * 0.62);

    labels.forEach((label, i) => {
        const v = values[i] || 0;
        const w = (v / maxVal) * plotW;
        const y = pad.top + i * rowH + (rowH - barH) / 2;
        const isHover = entry.hoverIdx === i;

        // Label
        ctx.fillStyle = tokens.text;
        ctx.font = '500 11px Mukta, sans-serif';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        const shortLbl = label.length > 22 ? label.slice(0, 21) + '…' : label;
        ctx.fillText(shortLbl, pad.left - 8, y + barH / 2);

        // Track
        ctx.fillStyle = tokens.grid;
        drawRoundedRightRect(ctx, pad.left, y, plotW, barH, 4);

        // Bar
        ctx.fillStyle = ds.color || colors[i];
        ctx.globalAlpha = entry.hoverIdx !== -1 && !isHover ? 0.65 : 1;
        drawRoundedRightRect(ctx, pad.left, y, Math.max(v > 0 ? 4 : 0, w), barH, 4);
        ctx.globalAlpha = 1;

        // Value label
        ctx.fillStyle = tokens.text;
        ctx.font = '600 11px "JetBrains Mono", Mukta, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(formatVal(v, total, displayMode), pad.left + w + 6, y + barH / 2);

        entry.hitBoxes.push({
            shape: 'rect', x: pad.left, y, w: plotW, h: barH,
            index: i, datasetIndex: 0, label, value: v,
            tooltipHtml: `<strong>${label}</strong><br>${toNepaliDigits(v)} (${total ? toNepaliDigits(((v / total) * 100).toFixed(1)) : '०'}%)`
        });
    });
}

function drawLineChart(ctx, entry, width, height, tokens) {
    const { config } = entry;
    const labels = config.labels;
    const datasets = config.datasets;
    const isMulti = datasets.length > 1;
    const legendH = isMulti && config.showLegend ? 24 : 0;
    const pad = { top: 24 + legendH, right: 20, bottom: 44, left: 46 };
    const plotW = Math.max(80, width - pad.left - pad.right);
    const plotH = Math.max(80, height - pad.top - pad.bottom);

    let maxVal = 1;
    datasets.forEach(ds => ds.data.forEach(v => { if (Number(v || 0) > maxVal) maxVal = Number(v || 0); }));
    maxVal *= 1.15;

    if (isMulti && config.showLegend) drawLegend(ctx, datasets, width, 12, tokens);

    // Grid
    for (let t = 0; t <= 4; t++) {
        const ratio = t / 4;
        const y = pad.top + plotH - ratio * plotH;
        ctx.strokeStyle = tokens.grid;
        ctx.beginPath();
        ctx.moveTo(pad.left, y);
        ctx.lineTo(pad.left + plotW, y);
        ctx.stroke();
        ctx.fillStyle = tokens.muted;
        ctx.font = '500 11px "JetBrains Mono", Mukta, sans-serif';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(toNepaliDigits(Math.round(maxVal * ratio)), pad.left - 8, y);
    }

    const dsColors = getPaletteForChart(datasets.length, datasets.map(d => d.color).filter(Boolean));
    const stepX = labels.length > 1 ? plotW / (labels.length - 1) : plotW / 2;

    datasets.forEach((ds, di) => {
        const color = ds.color || dsColors[di];
        const pts = labels.map((_, ci) => {
            const v = Number(ds.data[ci] || 0);
            const x = labels.length > 1 ? pad.left + ci * stepX : pad.left + plotW / 2;
            const y = pad.top + plotH - (v / maxVal) * plotH;
            return { x, y, v };
        });

        // Area fill
        if (!isMulti && pts.length > 1) {
            const grad = ctx.createLinearGradient(0, pad.top, 0, pad.top + plotH);
            grad.addColorStop(0, `${color}33`);
            grad.addColorStop(1, `${color}02`);
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.moveTo(pts[0].x, pad.top + plotH);
            pts.forEach(p => ctx.lineTo(p.x, p.y));
            ctx.lineTo(pts[pts.length - 1].x, pad.top + plotH);
            ctx.closePath();
            ctx.fill();
        }

        // Line
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.stroke();

        // Points
        pts.forEach((p, ci) => {
            const isHover = entry.hoverIdx === ci && entry.hoverDsIdx === di;
            ctx.fillStyle = tokens.surface;
            ctx.strokeStyle = color;
            ctx.lineWidth = isHover ? 3 : 2;
            ctx.beginPath();
            ctx.arc(p.x, p.y, isHover ? 6 : 4, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            entry.hitBoxes.push({
                shape: 'point', x: p.x, y: p.y,
                index: ci, datasetIndex: di, label: labels[ci], value: p.v,
                tooltipHtml: `<strong>${labels[ci]}</strong>${ds.label ? `<br>${ds.label}` : ''}: ${toNepaliDigits(p.v)}`
            });
        });
    });

    // X labels (skip some if dense)
    const skip = Math.max(1, Math.ceil(labels.length / 8));
    labels.forEach((lbl, ci) => {
        if (ci % skip !== 0 && ci !== labels.length - 1) return;
        const x = labels.length > 1 ? pad.left + ci * stepX : pad.left + plotW / 2;
        ctx.fillStyle = tokens.text;
        ctx.font = '500 10.5px Mukta, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(lbl.length > 12 ? lbl.slice(0, 11) + '…' : lbl, x, pad.top + plotH + 8);
    });
}

function drawCircularChart(ctx, entry, width, height, tokens, isDoughnut) {
    const { config } = entry;
    const labels = config.labels;
    const ds = config.datasets[0] || { data: [] };
    const values = ds.data.map(v => Math.max(0, Number(v || 0)));
    const total = values.reduce((a, b) => a + b, 0);
    const colors = getPaletteForChart(labels.length, ds.colors);
    const displayMode = config.displayMode || 'count';

    const legendSide = width >= 360;
    const cx = legendSide ? width * 0.34 : width * 0.5;
    const cy = legendSide ? height * 0.5 : height * 0.42;
    const outerR = Math.max(46, Math.min(legendSide ? width * 0.27 : width * 0.34, height * 0.38));
    const innerR = isDoughnut ? outerR * 0.56 : 0;

    let startAngle = -Math.PI / 2;
    values.forEach((v, i) => {
        if (v <= 0) return;
        const slice = (v / total) * Math.PI * 2;
        const endAngle = startAngle + slice;
        const isHover = entry.hoverIdx === i;
        const rOut = isHover ? outerR + 5 : outerR;

        ctx.fillStyle = colors[i];
        ctx.globalAlpha = entry.hoverIdx !== -1 && !isHover ? 0.72 : 1;
        ctx.beginPath();
        ctx.arc(cx, cy, rOut, startAngle, endAngle);
        if (innerR > 0) {
            ctx.arc(cx, cy, innerR, endAngle, startAngle, true);
        } else {
            ctx.lineTo(cx, cy);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = tokens.surface;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.globalAlpha = 1;

        entry.hitBoxes.push({
            shape: 'arc', cx, cy, innerR, outerR: rOut, start: startAngle, end: endAngle,
            index: i, datasetIndex: 0, label: labels[i], value: v,
            tooltipHtml: `<strong>${labels[i]}</strong><br>${toNepaliDigits(v)} (${toNepaliDigits(((v / total) * 100).toFixed(1))}%)`
        });

        startAngle = endAngle;
    });

    if (isDoughnut) {
        ctx.fillStyle = tokens.text;
        ctx.font = '700 15px "JetBrains Mono", Mukta, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(toNepaliDigits(total), cx, cy - 6);
        ctx.fillStyle = tokens.muted;
        ctx.font = '500 10.5px Mukta, sans-serif';
        ctx.fillText('जम्मा', cx, cy + 11);
    }

    // Side or bottom legend
    const startX = legendSide ? width * 0.63 : 14;
    let ly = legendSide ? Math.max(18, cy - (Math.min(labels.length, 7) * 20) / 2) : height * 0.82;
    ctx.font = '500 11.5px Mukta, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    labels.slice(0, 7).forEach((lbl, i) => {
        const v = values[i] || 0;
        const pct = total ? ((v / total) * 100).toFixed(0) : '0';
        ctx.fillStyle = colors[i];
        ctx.fillRect(startX, ly - 4, 9, 9);
        ctx.fillStyle = tokens.text;
        const short = lbl.length > 16 ? lbl.slice(0, 15) + '…' : lbl;
        const text = displayMode === 'percent' ? `${short} (${toNepaliDigits(pct)}%)` : `${short} (${toNepaliDigits(v)})`;
        ctx.fillText(text, startX + 14, ly);
        ly += 20;
    });
}

function drawLegend(ctx, datasets, width, y, tokens) {
    const colors = getPaletteForChart(datasets.length, datasets.map(d => d.color).filter(Boolean));
    ctx.font = '500 11px Mukta, sans-serif';
    ctx.textBaseline = 'middle';
    let totalW = 0;
    const items = datasets.map((ds, i) => {
        const label = ds.label || `Series ${i + 1}`;
        const w = ctx.measureText(label).width + 24;
        totalW += w;
        return { label, color: ds.color || colors[i], w };
    });
    let x = Math.max(16, (width - totalW) / 2);
    items.forEach(item => {
        ctx.fillStyle = item.color;
        ctx.fillRect(x, y - 4, 10, 8);
        ctx.fillStyle = tokens.text;
        ctx.textAlign = 'left';
        ctx.fillText(item.label, x + 14, y);
        x += item.w;
    });
}

function drawRoundedTopRect(ctx, x, y, w, h, r) {
    if (h <= 0 || w <= 0) return;
    const radius = Math.min(r, w / 2, h);
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
    ctx.fill();
}

function drawRoundedRightRect(ctx, x, y, w, h, r) {
    if (h <= 0 || w <= 0) return;
    const radius = Math.min(r, w, h / 2);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x, y + h);
    ctx.closePath();
    ctx.fill();
}

export function normalizeChartDistrictLabel(name) {
    return resolveDistrictName(name) || name;
}
