import PptxGenJS from 'pptxgenjs';
import { appState, isCountableAttendanceEntry, normalizeAttendanceCategory, normalizeProvinceValue } from './api.js';
import { getVal, PROVINCE, resolveDistrictName } from './metadata.js';
import { toNepaliDigits } from './nepali-calendar.js';
import { MONITORING_FACILITIES, MONITORING_QUESTIONS, SURVEY_QUESTIONS } from './dashboard.js';
import { showToast } from './ui.js';

const W = 13.333;
const H = 7.5;
const FONT_FACE = 'Nirmala UI';
const COLORS = {
    navy: '12304A',
    blue: '176B87',
    red: '991B1B',
    green: '15803D',
    amber: 'D97706',
    ink: '172033',
    muted: '64748B',
    white: 'FFFFFF',
    pale: 'F2F6F9',
    canvas: 'F4F7FA',
    border: 'DCE5EC',
    accent: '0F766E'
};

async function fetchAsDataUrl(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Image load failed: ${url}`);
    const blob = await response.blob();
    return await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error(`Image encoding failed: ${url}`));
        reader.readAsDataURL(blob);
    });
}

async function fetchOptimizedPng(url, maxDimension) {
    const image = new Image();
    image.src = await fetchAsDataUrl(url);
    await image.decode();

    const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('प्रस्तुति Image तयार गर्न Canvas उपलब्ध भएन।');
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    return {
        data: canvas.toDataURL('image/png'),
        width: canvas.width,
        height: canvas.height
    };
}

async function fetchLightenedBackground(url, maxDimension = 1920) {
    const image = new Image();
    image.src = await fetchAsDataUrl(url);
    await image.decode();

    const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Presentation background could not be prepared.');
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    context.fillStyle = 'rgba(255, 255, 255, 0.4)';
    context.fillRect(0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.84);
}

function getContainedImageBox(image, x, y, w, h) {
    const scale = Math.min(w / image.width, h / image.height);
    const imageWidth = image.width * scale;
    const imageHeight = image.height * scale;
    return {
        x: x + (w - imageWidth) / 2,
        y: y + (h - imageHeight) / 2,
        w: imageWidth,
        h: imageHeight
    };
}

function addContainedImage(slide, image, x, y, w, h) {
    if (!image) return;
    slide.addImage({ data: image.data, ...getContainedImageBox(image, x, y, w, h) });
}

function selectedText(id) {
    const element = document.getElementById(id);
    if (!element) return '';
    if (element.tagName === 'SELECT') return element.options[element.selectedIndex]?.text || '';
    return element.value || '';
}

function getFilterContext() {
    return {
        fiscalYear: selectedText('filterFy'),
        fromDate: document.getElementById('filterFromDate')?.value || '',
        toDate: document.getElementById('filterToDate')?.value || '',
        province: selectedText('filterProvince'),
        district: selectedText('filterDistrict'),
        local: selectedText('filterLocal'),
        office: document.getElementById('filterOffice')?.value?.trim() || '',
        gender: selectedText('filterGender')
    };
}

function getGeographyText(context) {
    const province = context.province && !/^सबै/.test(context.province) ? context.province : 'नेपाल';
    const district = context.district && !/^सबै/.test(context.district) ? context.district : 'सबै जिल्ला';
    const local = context.local && !/^सबै/.test(context.local) ? context.local : 'सबै स्थानीय तह';
    return { province, district, local };
}

function getReportPeriod(context) {
    if (context.fiscalYear && !/^सबै/.test(context.fiscalYear)) {
        return `आ.व. ${context.fiscalYear}`;
    }
    if (context.fromDate || context.toDate) {
        return `अवधि: ${context.fromDate || 'सुरु'} – ${context.toDate || 'हालसम्म'}`;
    }
    return 'सबै उपलब्ध अवधि';
}

function getMapSvgDataUrl() {
    const svg = document.querySelector('#nepalMapCanvas svg');
    if (!svg) return null;
    const clone = svg.cloneNode(true);
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', '1000');
    clone.setAttribute('height', '540');
    const text = new XMLSerializer().serializeToString(clone);
    return `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(text)))}`;
}

function addThemeBackground(pptx, slide, backgroundDataUrl, crestImage, flagImage) {
    slide.background = { color: COLORS.canvas };
    slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: W, h: H, fill: { color: COLORS.canvas }, line: { color: COLORS.canvas, transparency: 100 } });
    if (backgroundDataUrl) {
        slide.addImage({ data: backgroundDataUrl, x: 0, y: 0, w: W, h: H, sizing: { type: 'cover', w: W, h: H } });
    }
    slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: W, h: 0.72, fill: { color: COLORS.white }, line: { color: COLORS.white, transparency: 100 } });
    slide.addShape(pptx.ShapeType.line, { x: 0, y: 0.72, w: W, h: 0, line: { color: COLORS.border, width: 0.8 } });
    addContainedImage(slide, crestImage, 0.28, 0.1, 0.48, 0.5);
    slide.addText('नेपाल सरकार', { x: 0.84, y: 0.1, w: 2.2, h: 0.22, fontFace: FONT_FACE, fontSize: 10, color: COLORS.navy, bold: true, margin: 0 });
    slide.addText('राष्ट्रिय सतर्कता केन्द्र', { x: 0.84, y: 0.31, w: 2.8, h: 0.25, fontFace: FONT_FACE, fontSize: 13, color: COLORS.navy, bold: true, margin: 0 });
    addContainedImage(slide, flagImage, 12.45, 0.1, 0.48, 0.5);
}

function addReadableTextPanel(pptx, slide, x, y, w, h) {
    slide.addShape(pptx.ShapeType.roundRect, {
        x, y, w, h,
        rectRadius: 0.06,
        fill: { color: COLORS.white },
        line: { color: COLORS.border, width: 0.7 }
    });
}

function addSlideTitle(pptx, slide, title, x = 0.68, y = 0.88, w = 12.0, h = 0.72, fontSize = 22) {
    addReadableTextPanel(pptx, slide, x, y, w, h);
    slide.addShape(pptx.ShapeType.rect, { x: x + 0.02, y: y + 0.13, w: 0.06, h: h - 0.26, fill: { color: COLORS.accent }, line: { color: COLORS.accent, transparency: 100 } });
    slide.addText(title, {
        x: x + 0.2, y: y + 0.04, w: w - 0.4, h: h - 0.08,
        fontFace: FONT_FACE, fontSize, bold: true, color: COLORS.navy,
        breakLine: false, valign: 'mid', fit: 'shrink', margin: 0
    });
}

function addFooter(pptx, slide, slideNumber, reportTitle, reportPeriod) {
    slide.addShape(pptx.ShapeType.line, { x: 0.3, y: 6.98, w: 12.73, h: 0, line: { color: COLORS.border, width: 0.7 } });
    slide.addText(reportTitle, { x: 0.34, y: 7.08, w: 4.4, h: 0.2, fontFace: FONT_FACE, fontSize: 9, bold: true, color: COLORS.navy, fit: 'shrink', margin: 0 });
    slide.addText(reportPeriod, { x: 7.5, y: 7.08, w: 4.4, h: 0.2, fontFace: FONT_FACE, fontSize: 8.5, color: COLORS.muted, align: 'right', fit: 'shrink', margin: 0 });
    slide.addText(String(slideNumber).padStart(2, '0'), { x: 12.48, y: 7.08, w: 0.48, h: 0.22, fontFace: FONT_FACE, fontSize: 9, bold: true, color: COLORS.accent, align: 'right', margin: 0 });
}

function addCoverSlide(pptx, slide, title, geography, backgroundDataUrl, crestImage, flagImage) {
    addThemeBackground(pptx, slide, backgroundDataUrl, crestImage, flagImage);
    addSlideTitle(pptx, slide, title, 0.62, 0.94, 12.08, 0.72, 24);
    slide.addShape(pptx.ShapeType.rect, { x: 0.72, y: 1.82, w: 11.9, h: 0.04, fill: { color: '93C5FD' }, line: { color: '93C5FD' } });

    addReadableTextPanel(pptx, slide, 0.65, 2.05, 3.45, 3.0);
    slide.addText('प्रदेश', { x: 0.78, y: 2.12, w: 1.4, h: 0.28, fontFace: FONT_FACE, fontSize: 12, bold: true, color: COLORS.muted, margin: 0 });
    slide.addText(geography.province, { x: 0.78, y: 2.42, w: 3.2, h: 0.46, fontFace: FONT_FACE, fontSize: 18, bold: true, color: COLORS.navy, fit: 'shrink', margin: 0 });
    slide.addText('जिल्ला', { x: 0.78, y: 3.05, w: 1.4, h: 0.28, fontFace: FONT_FACE, fontSize: 12, bold: true, color: COLORS.muted, margin: 0 });
    slide.addText(geography.district, { x: 0.78, y: 3.35, w: 3.2, h: 0.46, fontFace: FONT_FACE, fontSize: 18, bold: true, color: COLORS.navy, fit: 'shrink', margin: 0 });
    slide.addText('स्थानीय तह', { x: 0.78, y: 3.98, w: 1.6, h: 0.28, fontFace: FONT_FACE, fontSize: 12, bold: true, color: COLORS.muted, margin: 0 });
    slide.addText(geography.local, { x: 0.78, y: 4.28, w: 3.2, h: 0.52, fontFace: FONT_FACE, fontSize: 18, bold: true, color: COLORS.navy, fit: 'shrink', margin: 0 });

    const mapDataUrl = getMapSvgDataUrl();
    if (mapDataUrl) {
        slide.addShape(pptx.ShapeType.roundRect, { x: 4.3, y: 2.05, w: 8.25, h: 4.55, rectRadius: 0.12, fill: { color: 'FFFFFF', transparency: 4 }, line: { color: 'FFFFFF', transparency: 65 } });
        slide.addImage({ data: mapDataUrl, x: 4.55, y: 2.3, w: 7.75, h: 4.05, sizing: { type: 'contain', w: 7.75, h: 4.05 } });
    } else {
        slide.addText('नक्सा डाटा उपलब्ध छैन', { x: 5.1, y: 3.7, w: 6.6, h: 0.5, fontFace: FONT_FACE, fontSize: 18, color: COLORS.muted, align: 'center' });
    }
}

function makeChartItems(labels, values) {
    const total = values.reduce((sum, value) => sum + (Number(value) || 0), 0);
    return labels.map((label, index) => ({
        label,
        value: Number(values[index]) || 0,
        percent: total ? (Number(values[index]) / total) * 100 : 0
    }));
}

function addNativeChart(pptx, slide, title, labels, values, chartType = 'doughnut') {
    const items = makeChartItems(labels, values);
    const total = items.reduce((sum, item) => sum + item.value, 0);
    addSlideTitle(pptx, slide, title);

    if (!items.length || total === 0) {
        slide.addShape(pptx.ShapeType.roundRect, { x: 1.2, y: 2.15, w: 10.9, h: 2.1, rectRadius: 0.08, fill: { color: COLORS.white, transparency: 3 }, line: { color: 'CBD5E1' } });
        slide.addText('डाटा उपलब्ध छैन', { x: 2.0, y: 2.85, w: 9.3, h: 0.55, fontFace: FONT_FACE, fontSize: 24, bold: true, color: COLORS.muted, align: 'center', margin: 0 });
        return [];
    }

    slide.addShape(pptx.ShapeType.roundRect, { x: 0.68, y: 1.82, w: 12.0, h: 5.02, rectRadius: 0.08, fill: { color: COLORS.white, transparency: 2 }, line: { color: 'FFFFFF', transparency: 70 } });

    const chartLabels = items.map(item => item.label);
    const chartValues = items.map(item => item.value);
    const data = [{ name: title, labels: chartLabels, values: chartValues }];
    const chartOptions = {
        x: 0.95,
        y: 2.17,
        w: 7.2,
        h: 4.16,
        showTitle: false,
        showLegend: true,
        legendPos: 'b',
        showValue: true,
        showPercent: true,
        showCategoryName: true,
        dataLabelPosition: 'bestFit',
        fontFace: FONT_FACE,
        fontSize: 11,
        dataLabelColor: COLORS.ink,
        dataLabelFontFace: FONT_FACE,
        dataLabelFontSize: 10,
        catAxisLabelColor: COLORS.ink,
        valAxisLabelColor: COLORS.ink,
        legendColor: COLORS.ink,
        legendFontFace: FONT_FACE,
        legendFontSize: 10,
        chartArea: { fill: { color: COLORS.white }, roundedCorners: true },
        plotArea: { fill: { color: COLORS.white } },
        chartColors: ['1D4ED8', '16A34A', 'DC2626', 'D97706', '0891B2', '7C3AED', 'DB2777', '64748B']
    };

    if (chartType === 'doughnut') {
        slide.addChart(pptx.ChartType.doughnut, data, chartOptions);
    } else if (chartType === 'bar') {
        slide.addChart(pptx.ChartType.bar, data, { ...chartOptions, barDir: 'bar', showLegend: true, legendPos: 'r', catAxisLabelRotate: 0 });
    } else {
        slide.addChart(pptx.ChartType.pie, data, chartOptions);
    }

    let y = 2.17;
    slide.addText('विवरण', { x: 8.45, y, w: 3.7, h: 0.32, fontFace: FONT_FACE, fontSize: 14, bold: true, color: COLORS.ink, margin: 0 });
    y += 0.46;
    for (const item of items.slice(0, 10)) {
        slide.addText(item.label, {
            x: 8.45, y, w: 2.4, h: 0.35,
            fontFace: FONT_FACE, fontSize: 10, color: COLORS.ink,
            fit: 'shrink', valign: 'mid', margin: 0
        });
        slide.addText(`${toNepaliDigits(item.value)} (${item.percent.toFixed(1)}%)`, {
            x: 10.85, y, w: 1.32, h: 0.35,
            fontFace: FONT_FACE, fontSize: 10, bold: true, color: COLORS.ink,
            align: 'right', fit: 'shrink', valign: 'mid', margin: 0
        });
        y += 0.39;
    }
    return items.slice(10);
}

function addCategoryDetailSlides(pptx, items, title, backgroundDataUrl, crestImage, flagImage, reportTitle, reportPeriod, slideNumber) {
    const itemsPerSlide = 12;
    for (let start = 0; start < items.length; start += itemsPerSlide) {
        const slide = pptx.addSlide();
        addThemeBackground(pptx, slide, backgroundDataUrl, crestImage, flagImage);
        addSlideTitle(pptx, slide, `${title} — थप वर्गहरू`);
        slide.addShape(pptx.ShapeType.roundRect, {
            x: 0.68, y: 1.82, w: 12.0, h: 5.02,
            rectRadius: 0.08, fill: { color: COLORS.white, transparency: 2 },
            line: { color: 'FFFFFF', transparency: 70 }
        });

        items.slice(start, start + itemsPerSlide).forEach((item, index) => {
            const column = Math.floor(index / 6);
            const row = index % 6;
            const x = 0.96 + column * 5.72;
            const y = 1.98 + row * 0.76;
            slide.addText(item.label, {
                x, y, w: 3.95, h: 0.56,
                fontFace: FONT_FACE, fontSize: 11, color: COLORS.ink,
                fit: 'shrink', valign: 'mid', margin: 0
            });
            slide.addText(`${toNepaliDigits(item.value)} (${item.percent.toFixed(1)}%)`, {
                x: x + 4.0, y, w: 1.38, h: 0.56,
                fontFace: FONT_FACE, fontSize: 11, bold: true, color: COLORS.blue,
                align: 'right', fit: 'shrink', valign: 'mid', margin: 0
            });
            if (row < 5) {
                slide.addShape(pptx.ShapeType.line, {
                    x, y: y + 0.64, w: 5.38, h: 0,
                    line: { color: 'E2E8F0', width: 0.6 }
                });
            }
        });
        addFooter(pptx, slide, slideNumber++, reportTitle, reportPeriod);
    }
    return slideNumber;
}

function countField(data, field) {
    const counts = new Map();
    data.forEach(record => {
        const value = String(getVal(record, field) || '').trim() || 'उल्लेख नभएको';
        counts.set(value, (counts.get(value) || 0) + 1);
    });
    return { labels: Array.from(counts.keys()), values: Array.from(counts.values()) };
}

function countMonitoringField(data, field) {
    const counts = new Map();
    data.forEach(record => {
        const value = String(record[field] || '').trim() || 'उल्लेख नभएको';
        counts.set(value, (counts.get(value) || 0) + 1);
    });
    return { labels: Array.from(counts.keys()), values: Array.from(counts.values()) };
}

function getAttendanceKpis() {
    const cards = Array.from(document.querySelectorAll('#dashboardKpiGrid .kpi-card'));
    return cards.map(card => ({
        title: card.querySelector('.kpi-label')?.textContent?.trim() || '',
        value: card.querySelector('.kpi-value')?.textContent?.trim() || '',
        sub: card.querySelector('.kpi-sub')?.textContent?.trim() || ''
    })).filter(item => item.title);
}

function addKpiSlides(pptx, backgroundDataUrl, crestImage, flagImage) {
    const kpis = getAttendanceKpis();
    if (!kpis.length) {
        throw new Error('dashboardKpiGrid मा कुनै KPI तथ्याङ्क उपलब्ध छैन।');
    }
    const slides = [];
    for (let start = 0; start < kpis.length; start += 6) {
        const slide = pptx.addSlide();
        addThemeBackground(pptx, slide, backgroundDataUrl, crestImage, flagImage);
        addSlideTitle(pptx, slide, 'समय/पोशाक अनुगमन - KPI विवरण');
        const chunk = kpis.slice(start, start + 6);
        const firstColumnX = (W - (Math.min(chunk.length, 3) * 3.76 + (Math.min(chunk.length, 3) - 1) * 0.32)) / 2;
        chunk.forEach((kpi, index) => {
            const col = index % 3;
            const row = Math.floor(index / 3);
            const x = firstColumnX + col * 4.08;
            const y = 1.82 + row * 2.38;
            slide.addShape(pptx.ShapeType.roundRect, { x, y, w: 3.76, h: 1.92, rectRadius: 0.08, fill: { color: COLORS.white, transparency: 2 }, line: { color: 'CBD5E1' } });
            slide.addText(kpi.title, { x: x + 0.22, y: y + 0.22, w: 3.32, h: 0.45, fontFace: FONT_FACE, fontSize: 13, bold: true, color: COLORS.ink, fit: 'shrink', valign: 'mid', margin: 0 });
            slide.addText(kpi.value, { x: x + 0.22, y: y + 0.78, w: 3.32, h: 0.5, fontFace: FONT_FACE, fontSize: 25, bold: true, color: COLORS.blue, fit: 'shrink', valign: 'mid', margin: 0 });
            slide.addText(kpi.sub, { x: x + 0.22, y: y + 1.38, w: 3.32, h: 0.32, fontFace: FONT_FACE, fontSize: 10, color: COLORS.muted, fit: 'shrink', valign: 'mid', margin: 0 });
        });
        slides.push(slide);
    }
    return slides;
}

export async function initPptxReport() {
    const button = document.getElementById('pptxReportBtn');
    if (!button || button.dataset.bound) return;
    button.dataset.bound = '1';

    button.addEventListener('click', async () => {
        if (button.disabled) return;
        button.disabled = true;
        const originalText = button.textContent;
        button.textContent = 'तयार हुँदैछ...';

        try {
            await new Promise(resolve => requestAnimationFrame(resolve));
            await generateAndDownloadPptx();
        } catch (error) {
            console.error('PPTX generation failed', error);
            showToast(error?.message || 'PowerPoint Presentation तयार गर्न सकेन।', 'error');
        } finally {
            button.disabled = false;
            button.textContent = originalText;
        }
    });
}

async function generateAndDownloadPptx() {
    if (!document.getElementById('dashboard-tab')?.classList.contains('is-active')) {
        throw new Error('कृपया ड्यासबोर्ड पृष्ठ चयन गर्नुहोस्।');
    }

    const view = appState.currentDashboardView;
    if (!['survey', 'monitoring', 'attendance'].includes(view)) {
        throw new Error('आयोजना अनुगमनका लागि PPTX सुविधा अझै उपलब्ध छैन।');
    }

    const [backgroundDataUrl, crestImage, flagImage] = await Promise.all([
        fetchLightenedBackground('/assets/aistudio/homepage_33aa559d.jpg'),
        fetchOptimizedPng('/assets/aistudio/coa_0c66b786.png', 256),
        fetchOptimizedPng('/assets/aistudio/nepal-flag_1f6c54c3.gif', 256)
    ]);

    const pptx = new PptxGenJS();
    pptx.layout = 'LAYOUT_WIDE';
    pptx.author = 'राष्ट्रिय सतर्कता केन्द्र';
    pptx.subject = 'अनुगमन र सेवाग्राही सर्वेक्षण Presentation';
    pptx.title = 'राष्ट्रिय सतर्कता केन्द्र अनुगमन प्रस्तुति';
    pptx.company = 'नेपाल सरकार';
    pptx.lang = 'ne-NP';
    pptx.theme = {
        headFontFace: FONT_FACE,
        bodyFontFace: FONT_FACE,
        lang: 'ne-NP'
    };

    const context = getFilterContext();
    const geography = getGeographyText(context);
    const reportPeriod = getReportPeriod(context);
    const reportTitle = {
        survey: 'सेवाग्राही सर्वेक्षण',
        monitoring: 'कार्यालय अनुगमन',
        attendance: 'समय/पोशाक अनुगमन'
    }[view];
    let slideNumber = 1;
    let fileName = 'NVC_Monitoring';

    if (view === 'survey') {
        fileName = 'Citizen_Survey';
        const slide1 = pptx.addSlide();
        addCoverSlide(pptx, slide1, 'सेवाग्राही सर्वेक्षण: अनुगमन क्षेत्र तथा भौगोलिक विवरण', geography, backgroundDataUrl, crestImage, flagImage);
        addFooter(pptx, slide1, slideNumber++, reportTitle, reportPeriod);

        const slide2 = pptx.addSlide();
        addThemeBackground(pptx, slide2, backgroundDataUrl, crestImage, flagImage);
        addSlideTitle(pptx, slide2, 'सेवाग्राही सर्वेक्षणको समग्र विवरण');
        slide2.addShape(pptx.ShapeType.roundRect, { x: 0.68, y: 1.78, w: 3.15, h: 1.55, rectRadius: 0.08, fill: { color: COLORS.white, transparency: 2 }, line: { color: 'CBD5E1' } });
        slide2.addText('कुल सर्वेक्षण उत्तर', { x: 0.94, y: 2.08, w: 2.6, h: 0.36, fontFace: FONT_FACE, fontSize: 14, bold: true, color: COLORS.ink, fit: 'shrink', margin: 0 });
        slide2.addText(toNepaliDigits(appState.filteredSubmissions.length), { x: 0.94, y: 2.52, w: 2.6, h: 0.55, fontFace: FONT_FACE, fontSize: 30, bold: true, color: COLORS.blue, fit: 'shrink', margin: 0 });
        const genderLabels = ['पुरुष', 'महिला', 'अन्य'];
        const genderValues = genderLabels.map(gender => appState.filteredSubmissions.filter(record => getVal(record, 'gender') === gender).length);
        const genderItems = makeChartItems(genderLabels, genderValues);
        addSlideTitle(pptx, slide2, 'लिङ्ग अनुसार सहभागिता', 4.05, 1.78, 5.4, 0.5, 15);
        slide2.addChart(pptx.ChartType.doughnut, [{ name: 'लिङ्ग', labels: genderLabels, values: genderValues }], {
            x: 4.05, y: 2.42, w: 5.4, h: 4.02,
            showLegend: true, legendPos: 'b', showValue: true, showPercent: true,
            showCategoryName: true, fontFace: FONT_FACE, fontSize: 11,
            legendColor: COLORS.white, legendFontFace: FONT_FACE, legendFontSize: 13,
            chartColors: ['1D4ED8', 'DB2777', '64748B']
        });
        addReadableTextPanel(pptx, slide2, 9.65, 2.35, 2.8, 2.65);
        let genderY = 2.45;
        slide2.addText('विवरण', { x: 9.85, y: genderY, w: 2.55, h: 0.32, fontFace: FONT_FACE, fontSize: 15, bold: true, color: COLORS.navy, margin: 0 });
        genderY += 0.48;
        genderItems.forEach(item => {
            slide2.addText(`${item.label}: ${toNepaliDigits(item.value)} (${item.percent.toFixed(1)}%)`, {
                x: 9.85, y: genderY, w: 2.55, h: 0.42,
                fontFace: FONT_FACE, fontSize: 12, bold: true, color: COLORS.navy, fit: 'shrink', margin: 0
            });
            genderY += 0.52;
        });
        addFooter(pptx, slide2, slideNumber++, reportTitle, reportPeriod);

        for (const [field, title] of Object.entries(SURVEY_QUESTIONS)) {
            const data = countField(appState.filteredSubmissions, field);
            const slide = pptx.addSlide();
            addThemeBackground(pptx, slide, backgroundDataUrl, crestImage, flagImage);
            const extraItems = addNativeChart(pptx, slide, title, data.labels, data.values, data.labels.length <= 5 ? 'doughnut' : 'bar');
            addFooter(pptx, slide, slideNumber++, reportTitle, reportPeriod);
            slideNumber = addCategoryDetailSlides(pptx, extraItems, title, backgroundDataUrl, crestImage, flagImage, reportTitle, reportPeriod, slideNumber);
        }
    } else if (view === 'monitoring') {
        fileName = 'Office_Monitoring';
        const slide1 = pptx.addSlide();
        addCoverSlide(pptx, slide1, 'कार्यालय अनुगमन: अनुगमन क्षेत्र तथा भौगोलिक विवरण', geography, backgroundDataUrl, crestImage, flagImage);
        addFooter(pptx, slide1, slideNumber++, reportTitle, reportPeriod);

        const slide2 = pptx.addSlide();
        addThemeBackground(pptx, slide2, backgroundDataUrl, crestImage, flagImage);
        addSlideTitle(pptx, slide2, 'कुल अनुगमन संख्या');
        slide2.addShape(pptx.ShapeType.roundRect, { x: 3.42, y: 2.05, w: 6.5, h: 2.45, rectRadius: 0.12, fill: { color: COLORS.white, transparency: 2 }, line: { color: 'CBD5E1' } });
        slide2.addText(toNepaliDigits(appState.filteredMonitorings.length), { x: 3.9, y: 2.62, w: 5.55, h: 1.05, fontFace: FONT_FACE, fontSize: 48, bold: true, color: COLORS.blue, align: 'center', fit: 'shrink', margin: 0 });
        slide2.addText('कुल अनुगमन', { x: 3.9, y: 3.72, w: 5.55, h: 0.38, fontFace: FONT_FACE, fontSize: 15, bold: true, color: COLORS.ink, align: 'center', fit: 'shrink', margin: 0 });
        addFooter(pptx, slide2, slideNumber++, reportTitle, reportPeriod);

        for (const [field, title] of Object.entries(MONITORING_QUESTIONS)) {
            const data = countMonitoringField(appState.filteredMonitorings, field);
            const slide = pptx.addSlide();
            const slideTitle = `अनुगमन विषयगत विश्लेषण - ${title}`;
            addThemeBackground(pptx, slide, backgroundDataUrl, crestImage, flagImage);
            const extraItems = addNativeChart(pptx, slide, slideTitle, data.labels, data.values, data.labels.length <= 5 ? 'doughnut' : 'bar');
            addFooter(pptx, slide, slideNumber++, reportTitle, reportPeriod);
            slideNumber = addCategoryDetailSlides(pptx, extraItems, slideTitle, backgroundDataUrl, crestImage, flagImage, reportTitle, reportPeriod, slideNumber);
        }

        for (const [field, title] of Object.entries(MONITORING_FACILITIES)) {
            const options = field === 'f_10'
                ? ['अध्यावधिक', 'छैन', 'सामान्य']
                : ['छ', 'छैन', 'सामान्य'];
            const values = options.map(option => appState.filteredMonitorings.filter(record => String(record[field] || '').trim() === option).length);
            const slide = pptx.addSlide();
            addThemeBackground(pptx, slide, backgroundDataUrl, crestImage, flagImage);
            addNativeChart(pptx, slide, `कार्यालय सुविधा - ${title}`, options, values, 'bar');
            addFooter(pptx, slide, slideNumber++, reportTitle, reportPeriod);
        }
    } else if (view === 'attendance') {
        fileName = 'Time_Dress_Monitoring';
        const slide1 = pptx.addSlide();
        addCoverSlide(pptx, slide1, 'समय/पोशाक अनुगमन: अनुगमन क्षेत्र तथा भौगोलिक विवरण', geography, backgroundDataUrl, crestImage, flagImage);
        addFooter(pptx, slide1, slideNumber++, reportTitle, reportPeriod);

        const kpiSlides = addKpiSlides(pptx, backgroundDataUrl, crestImage, flagImage);
        kpiSlides.forEach(slide => addFooter(pptx, slide, slideNumber++, reportTitle, reportPeriod));
    }

    if (context.fiscalYear && !/^सबै/.test(context.fiscalYear)) {
        fileName += `_${context.fiscalYear.replace('/', '-')}`;
    } else {
        fileName += '_2083-84';
    }

    await pptx.writeFile({ fileName: `${fileName}.pptx` });
}
