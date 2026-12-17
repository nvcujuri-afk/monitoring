import PptxGenJS from 'pptxgenjs';
import JSZip from 'jszip';
import { appState } from './api.js';
import { getVal, resolveDistrictName } from './metadata.js';
import { toNepaliDigits } from './nepali-calendar.js';
import { MONITORING_FACILITIES, MONITORING_QUESTIONS, SURVEY_QUESTIONS } from './dashboard.js';
import { showToast } from './ui.js';

const W = 13.333;
const H = 7.5;
const FONT_FACE = 'Nirmala UI';
const COLORS = {
    navy: '12304A',
    navyDark: '0B1F33',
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
    accent: '0F766E',
    accentLight: 'CCFBF1'
};

const CHART_PALETTE = ['1D4ED8', '0F766E', 'D97706', '16A34A', '7C3AED', 'DC2626', '0891B2', '64748B'];

const CONDITIONAL_SURVEY_SUBQUESTIONS = {
    kaam_bhayeko: [
        {
            type: 'multi_fields',
            triggerValue: 'भएन',
            title: '४.४ भएन भने कारण:',
            fields: [
                { field: 'karan_kagajat', label: 'तोकिएको कागजात पेश नगरेकोले' },
                { field: 'karan_karmachari', label: 'सम्बन्धित कर्मचारी नभएकोले' },
                { field: 'karan_na', label: 'कर्मचारी भएपनि काम नगरेकोले' },
                { field: 'karan_ghus', label: 'अतिरिक्त रकम नदिएकोले' }
            ]
        }
    ],
    sahayog_parera: [
        {
            type: 'multi_select',
            triggerValue: 'पर्‍यो',
            subField: 'helper_type',
            title: '५.१ लिनुपर्‍यो भने कसको सहयोग लिनुभयो ?',
            options: [
                'लेखापढी व्यवसायी',
                'कानुन व्यवसायी',
                'राजनीतिक दलका कार्यकर्ता',
                'चिनजानका कर्मचारी',
                'अन्य'
            ]
        }
    ],
    ghus_parera: [
        {
            type: 'multi_select',
            triggerValue: 'पर्‍यो',
            subField: 'ghus_diye_kaslai',
            title: '६.१ कसलाई दिनुभयो ?',
            options: [
                'सम्बन्धित कर्मचारीलाई सोझै',
                'लेखापढी व्यवसायीमार्फत',
                'अन्य मध्यस्थकर्तामार्फत'
            ]
        }
    ],
    main_satisfaction: [
        {
            type: 'multi_select',
            triggerValue: 'सन्तुष्ट',
            subField: 'santushti_positive',
            title: 'सन्तुष्ट भए कारण:',
            options: [
                'समयमै काम भएको',
                'सेवा शुल्क उचित भएको',
                'सेवा गुणस्तरीय भएको',
                'प्रक्रिया सहज भएको',
                'कर्मचारीको व्यवहार राम्रो रहेको',
                'अन्य'
            ]
        },
        {
            type: 'multi_select',
            triggerValue: 'असन्तुष्ट',
            subField: 'santushti_negative',
            title: 'असन्तुष्ट भए कारण:',
            options: [
                'समयमा काम नभएको',
                'सेवा शुल्क बढी भएको',
                'सेवा गुणस्तरीय नभएको',
                'प्रक्रिया झन्झटिलो भएको',
                'कर्मचारीको व्यवहार राम्रो नरहेको',
                'अतिरिक्त रकम दिनुपरेकोले',
                'अन्य'
            ]
        }
    ],
    yojana_santushti: [
        {
            type: 'multi_select',
            triggerValue: 'असन्तुष्ट',
            subField: 'asantushti_karan_yojana',
            otherField: 'asantushti_karan_other',
            title: '१९. योजना असन्तुष्टिको कारण:',
            options: [
                'तोकिएको समयमा सम्पन्न नभएकोले',
                'गुणस्तर कमजोर भएकोले',
                'मापदण्ड विपरीत भएकोले',
                'अन्य'
            ],
            aliases: {
                'तोकिएको समयमा योजना सम्पन्न नभएकोले': 'तोकिएको समयमा सम्पन्न नभएकोले'
            }
        }
    ]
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

async function fetchTintedBackground(url, overlayColor, maxDimension = 1920) {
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
    context.fillStyle = overlayColor;
    context.fillRect(0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.86);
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
    const province = context.province && !/^सबै/.test(context.province) ? context.province : 'नेपाल (सबै प्रदेश)';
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

async function getMapImageDataUrl() {
    const svg = document.querySelector('#nepalMapCanvas svg');
    if (!svg) return null;
    const clone = svg.cloneNode(true);
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', '1400');
    clone.setAttribute('height', '756');
    const text = new XMLSerializer().serializeToString(clone);
    const svgDataUrl = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(text)))}`;

    try {
        const img = new Image();
        img.src = svgDataUrl;
        await img.decode();
        const canvas = document.createElement('canvas');
        canvas.width = 1400;
        canvas.height = 756;
        const ctx = canvas.getContext('2d');
        if (!ctx) return svgDataUrl;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL('image/png');
    } catch {
        return svgDataUrl;
    }
}

function registerSlideMasters(pptx, coverBgDataUrl, contentBgDataUrl, crestImage, flagImage, reportTitle, reportPeriod) {
    pptx._themeContext = {
        coverBgDataUrl,
        contentBgDataUrl,
        crestImage,
        flagImage,
        crestBox: crestImage ? getContainedImageBox(crestImage, 0.3, 0.1, 0.46, 0.48) : null,
        flagBox: flagImage ? getContainedImageBox(flagImage, 12.52, 0.1, 0.46, 0.48) : null,
        reportTitle,
        reportPeriod
    };
    pptx._slideNumCounter = 1;
}

function addContentSlide(pptx) {
    pptx._slideNumCounter = (pptx._slideNumCounter || 1) + 1;
    const ctx = pptx._themeContext || {};
    const slide = pptx.addSlide();
    slide.background = { color: COLORS.canvas };
    if (ctx.contentBgDataUrl) {
        slide.addImage({ data: ctx.contentBgDataUrl, x: 0, y: 0, w: W, h: H, sizing: { type: 'cover', w: W, h: H } });
    }
    slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: W, h: 0.05, fill: { color: COLORS.accent }, line: { color: COLORS.accent, transparency: 100 } });
    slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0.05, w: W, h: 0.65, fill: { color: COLORS.white }, line: { color: COLORS.white, transparency: 100 } });
    slide.addShape(pptx.ShapeType.line, { x: 0, y: 0.7, w: W, h: 0, line: { color: COLORS.border, width: 0.8 } });
    slide.addText('नेपाल सरकार', { x: 0.86, y: 0.11, w: 2.5, h: 0.22, fontFace: FONT_FACE, fontSize: 9.5, color: COLORS.muted, bold: true, margin: 0 });
    slide.addText('राष्ट्रिय सतर्कता केन्द्र', { x: 0.86, y: 0.31, w: 3.4, h: 0.28, fontFace: FONT_FACE, fontSize: 12.5, color: COLORS.navy, bold: true, margin: 0 });
    if (ctx.crestImage && ctx.crestBox) {
        slide.addImage({ data: ctx.crestImage.data, ...ctx.crestBox });
    }
    if (ctx.flagImage && ctx.flagBox) {
        slide.addImage({ data: ctx.flagImage.data, ...ctx.flagBox });
    }
    slide.addShape(pptx.ShapeType.rect, { x: 0, y: 7.0, w: W, h: 0.5, fill: { color: COLORS.white, transparency: 10 }, line: { color: COLORS.white, transparency: 100 } });
    slide.addShape(pptx.ShapeType.line, { x: 0.32, y: 7.0, w: 12.69, h: 0, line: { color: COLORS.border, width: 0.7 } });
    slide.addText(ctx.reportTitle || '', { x: 0.34, y: 7.08, w: 4.5, h: 0.24, fontFace: FONT_FACE, fontSize: 9, bold: true, color: COLORS.navy, fit: 'shrink', margin: 0 });
    slide.addText(ctx.reportPeriod || '', { x: 7.3, y: 7.08, w: 4.85, h: 0.24, fontFace: FONT_FACE, fontSize: 8.5, color: COLORS.muted, align: 'right', fit: 'shrink', margin: 0 });
    slide.addShape(pptx.ShapeType.rect, { x: 12.42, y: 7.07, w: 0.58, h: 0.26, fill: { color: COLORS.pale }, line: { color: COLORS.border, width: 0.5 } });
    slide.addText(String(pptx._slideNumCounter).padStart(2, '0'), {
        x: 12.42,
        y: 7.07,
        w: 0.58,
        h: 0.26,
        fontFace: FONT_FACE,
        fontSize: 9,
        bold: true,
        color: COLORS.accent,
        align: 'center',
        valign: 'mid',
        margin: 0
    });
    return slide;
}

function addReadableTextPanel(pptx, slide, x, y, w, h, fillColor = COLORS.white) {
    slide.addShape(pptx.ShapeType.roundRect, {
        x, y, w, h,
        rectRadius: 0.08,
        fill: { color: fillColor },
        line: { color: COLORS.border, width: 0.75 }
    });
}

function addSlideTitle(pptx, slide, title, x = 0.68, y = 0.84, w = 12.0, h = 0.66, fontSize = 20) {
    addReadableTextPanel(pptx, slide, x, y, w, h);
    slide.addShape(pptx.ShapeType.rect, {
        x: x + 0.02, y: y + 0.12, w: 0.07, h: h - 0.24,
        fill: { color: COLORS.accent },
        line: { color: COLORS.accent, transparency: 100 }
    });
    slide.addText(title, {
        x: x + 0.22, y: y + 0.04, w: w - 0.42, h: h - 0.08,
        fontFace: FONT_FACE, fontSize, bold: true, color: COLORS.navy,
        breakLine: false, valign: 'mid', fit: 'shrink', margin: 0
    });
}

function addKpiCard(pptx, slide, { x, y, w, h, label, value, sub = '', accentColor = COLORS.blue }) {
    addReadableTextPanel(pptx, slide, x, y, w, h);
    slide.addShape(pptx.ShapeType.rect, {
        x, y: y + 0.14, w: 0.07, h: h - 0.28,
        fill: { color: accentColor },
        line: { color: accentColor, transparency: 100 }
    });
    slide.addText(label, {
        x: x + 0.24, y: y + 0.18, w: w - 0.4, h: 0.38,
        fontFace: FONT_FACE, fontSize: 12, bold: true, color: COLORS.muted,
        fit: 'shrink', valign: 'mid', margin: 0
    });
    slide.addText(String(value), {
        x: x + 0.24, y: y + 0.62, w: w - 0.4, h: 0.54,
        fontFace: FONT_FACE, fontSize: 28, bold: true, color: COLORS.navy,
        fit: 'shrink', valign: 'mid', margin: 0
    });
    if (sub) {
        slide.addText(sub, {
            x: x + 0.24, y: y + 1.22, w: w - 0.4, h: 0.3,
            fontFace: FONT_FACE, fontSize: 10, color: COLORS.muted,
            fit: 'shrink', valign: 'mid', margin: 0
        });
    }
}

function addExecutiveCoverSlide(pptx, reportTitle, subtitle, geography, reportPeriod, context) {
    const ctx = pptx._themeContext || {};
    const slide = pptx.addSlide();
    slide.background = { color: COLORS.navyDark };
    if (ctx.coverBgDataUrl) {
        slide.addImage({ data: ctx.coverBgDataUrl, x: 0, y: 0, w: W, h: H, sizing: { type: 'cover', w: W, h: H } });
    }
    slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 0.16, h: H, fill: { color: COLORS.accent }, line: { color: COLORS.accent, transparency: 100 } });
    slide.addShape(pptx.ShapeType.rect, { x: 0, y: 7.22, w: W, h: 0.28, fill: { color: COLORS.navy }, line: { color: COLORS.navy, transparency: 100 } });
    if (ctx.crestImage && ctx.crestBox) {
        slide.addImage({ data: ctx.crestImage.data, ...ctx.crestBox });
    }
    if (ctx.flagImage && ctx.flagBox) {
        slide.addImage({ data: ctx.flagImage.data, ...ctx.flagBox });
    }

    slide.addText('नेपाल सरकार  •  राष्ट्रिय सतर्कता केन्द्र', {
        x: 0.86, y: 0.22, w: 7.5, h: 0.34,
        fontFace: FONT_FACE, fontSize: 13, bold: true, color: COLORS.white, margin: 0
    });

    slide.addShape(pptx.ShapeType.roundRect, {
        x: 0.86, y: 1.35, w: 3.1, h: 0.42,
        rectRadius: 0.2,
        fill: { color: COLORS.accent },
        line: { color: COLORS.accent, transparency: 100 }
    });
    slide.addText(reportTitle, {
        x: 0.96, y: 1.37, w: 2.9, h: 0.38,
        fontFace: FONT_FACE, fontSize: 12.5, bold: true, color: COLORS.white,
        align: 'center', valign: 'mid', fit: 'shrink', margin: 0
    });

    slide.addText(subtitle, {
        x: 0.86, y: 2.0, w: 11.4, h: 1.35,
        fontFace: FONT_FACE, fontSize: 32, bold: true, color: COLORS.white,
        valign: 'top', fit: 'shrink', margin: 0
    });

    slide.addShape(pptx.ShapeType.rect, {
        x: 0.86, y: 3.55, w: 2.4, h: 0.06,
        fill: { color: '38BDF8' },
        line: { color: '38BDF8', transparency: 100 }
    });

    const metaCards = [
        { label: 'प्रदेश / क्षेत्र', value: geography.province },
        { label: 'जिल्ला / स्थानीय तह', value: `${geography.district} • ${geography.local}` },
        { label: 'प्रतिवेदन अवधि', value: reportPeriod },
        { label: 'कार्यालय फिल्टर', value: context.office || 'सबै कार्यालय' }
    ];

    metaCards.forEach((item, index) => {
        const col = index % 2;
        const row = Math.floor(index / 2);
        const x = 0.86 + col * 5.85;
        const y = 4.05 + row * 1.25;
        slide.addShape(pptx.ShapeType.roundRect, {
            x, y, w: 5.55, h: 1.02,
            rectRadius: 0.08,
            fill: { color: COLORS.navy, transparency: 22 },
            line: { color: '334155', width: 0.75 }
        });
        slide.addText(item.label, {
            x: x + 0.22, y: y + 0.14, w: 5.1, h: 0.26,
            fontFace: FONT_FACE, fontSize: 10.5, bold: true, color: '94A3B8', margin: 0
        });
        slide.addText(item.value, {
            x: x + 0.22, y: y + 0.44, w: 5.1, h: 0.42,
            fontFace: FONT_FACE, fontSize: 15, bold: true, color: COLORS.white,
            fit: 'shrink', valign: 'mid', margin: 0
        });
    });

    const generatedDate = new Date().toLocaleDateString('ne-NP', { year: 'numeric', month: 'long', day: 'numeric' });
    slide.addText(`प्रस्तुति तयार मिति: ${generatedDate}`, {
        x: 0.86, y: 6.72, w: 6.0, h: 0.3,
        fontFace: FONT_FACE, fontSize: 10.5, color: 'CBD5E1', margin: 0
    });
}

async function addGeographyMapSlide(pptx, title, geography) {
    const slide = addContentSlide(pptx);
    addSlideTitle(pptx, slide, title);

    const geoRows = [
        { label: 'प्रदेश', value: geography.province, accent: COLORS.accent },
        { label: 'जिल्ला', value: geography.district, accent: COLORS.blue },
        { label: 'स्थानीय तह', value: geography.local, accent: COLORS.navy }
    ];

    geoRows.forEach((row, idx) => {
        const y = 1.78 + idx * 1.62;
        addReadableTextPanel(pptx, slide, 0.68, y, 3.5, 1.4);
        slide.addShape(pptx.ShapeType.rect, {
            x: 0.68, y: y + 0.18, w: 0.07, h: 1.04,
            fill: { color: row.accent },
            line: { color: row.accent, transparency: 100 }
        });
        slide.addText(row.label, {
            x: 0.92, y: y + 0.22, w: 3.05, h: 0.3,
            fontFace: FONT_FACE, fontSize: 11.5, bold: true, color: COLORS.muted, margin: 0
        });
        slide.addText(row.value, {
            x: 0.92, y: y + 0.58, w: 3.05, h: 0.55,
            fontFace: FONT_FACE, fontSize: 17, bold: true, color: COLORS.navy,
            fit: 'shrink', valign: 'mid', margin: 0
        });
    });

    const mapDataUrl = await getMapImageDataUrl();
    addReadableTextPanel(pptx, slide, 4.42, 1.78, 8.26, 4.92);
    if (mapDataUrl) {
        slide.addImage({ data: mapDataUrl, x: 4.65, y: 2.02, w: 7.8, h: 4.44, sizing: { type: 'contain', w: 7.8, h: 4.44 } });
    } else {
        slide.addText('नक्सा डाटा उपलब्ध छैन', {
            x: 4.8, y: 3.9, w: 7.5, h: 0.5,
            fontFace: FONT_FACE, fontSize: 18, color: COLORS.muted, align: 'center'
        });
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

function buildBreakdownTableRows(items, headerLabel = 'विवरण') {
    const rows = [
        [
            { text: headerLabel, options: { fill: { color: COLORS.navy }, color: COLORS.white, bold: true, fontFace: FONT_FACE, fontSize: 10, align: 'left', valign: 'middle' } },
            { text: 'संख्या', options: { fill: { color: COLORS.navy }, color: COLORS.white, bold: true, fontFace: FONT_FACE, fontSize: 10, align: 'right', valign: 'middle' } },
            { text: 'प्रतिशत', options: { fill: { color: COLORS.navy }, color: COLORS.white, bold: true, fontFace: FONT_FACE, fontSize: 10, align: 'right', valign: 'middle' } }
        ]
    ];

    items.forEach((item, index) => {
        const rowFill = index % 2 === 0 ? COLORS.white : COLORS.pale;
        rows.push([
            { text: item.label, options: { fill: { color: rowFill }, color: COLORS.ink, fontFace: FONT_FACE, fontSize: 9.5, align: 'left', valign: 'middle' } },
            { text: toNepaliDigits(item.value), options: { fill: { color: rowFill }, color: COLORS.navy, bold: true, fontFace: FONT_FACE, fontSize: 9.5, align: 'right', valign: 'middle' } },
            { text: `${item.percent.toFixed(1)}%`, options: { fill: { color: rowFill }, color: COLORS.blue, bold: true, fontFace: FONT_FACE, fontSize: 9.5, align: 'right', valign: 'middle' } }
        ]);
    });
    return rows;
}

function addNativeChart(pptx, slide, title, labels, values, chartType = 'doughnut') {
    const items = makeChartItems(labels, values);
    const total = items.reduce((sum, item) => sum + item.value, 0);
    addSlideTitle(pptx, slide, title);

    if (!items.length || total === 0) {
        addReadableTextPanel(pptx, slide, 1.2, 2.2, 10.9, 2.2);
        slide.addText('डाटा उपलब्ध छैन', {
            x: 2.0, y: 2.95, w: 9.3, h: 0.55,
            fontFace: FONT_FACE, fontSize: 22, bold: true, color: COLORS.muted, align: 'center', margin: 0
        });
        return [];
    }

    addReadableTextPanel(pptx, slide, 0.68, 1.72, 12.0, 5.1);

    // Group tiny tail categories into 'अन्य' for chart clarity if > 8 categories
    let chartItems = items;
    if (items.length > 8) {
        const topItems = items.slice(0, 7);
        const rest = items.slice(7);
        const otherValue = rest.reduce((sum, item) => sum + item.value, 0);
        const otherPercent = rest.reduce((sum, item) => sum + item.percent, 0);
        chartItems = [...topItems, { label: 'अन्य (बाँकी वर्ग)', value: otherValue, percent: otherPercent }];
    }

    const chartLabels = chartItems.map(item => item.label);
    const chartValues = chartItems.map(item => item.value);
    const data = [{ name: title, labels: chartLabels, values: chartValues }];

    const baseChartOptions = {
        x: 0.9,
        y: 1.95,
        w: 6.75,
        h: 4.6,
        showTitle: false,
        fontFace: FONT_FACE,
        fontSize: 10.5,
        dataLabelColor: COLORS.ink,
        dataLabelFontFace: FONT_FACE,
        dataLabelFontSize: 10,
        catAxisLabelColor: COLORS.ink,
        valAxisLabelColor: COLORS.muted,
        legendColor: COLORS.ink,
        legendFontFace: FONT_FACE,
        legendFontSize: 9.5,
        chartArea: { fill: { color: COLORS.white } },
        plotArea: { fill: { color: COLORS.white } },
        chartColors: CHART_PALETTE
    };

    // Subtle sample-size pill on the top-right of the content panel
    slide.addShape(pptx.ShapeType.roundRect, {
        x: 10.65, y: 1.84, w: 1.82, h: 0.3,
        rectRadius: 0.14,
        fill: { color: COLORS.pale },
        line: { color: COLORS.border, width: 0.6 }
    });
    slide.addText(`कुल उत्तर: ${toNepaliDigits(total)}`, {
        x: 10.72, y: 1.85, w: 1.68, h: 0.28,
        fontFace: FONT_FACE, fontSize: 9.5, bold: true, color: COLORS.navy,
        align: 'center', valign: 'mid', fit: 'shrink', margin: 0
    });

    if (chartType === 'doughnut') {
        slide.addChart(pptx.ChartType.doughnut, data, {
            ...baseChartOptions,
            holeSize: 58,
            showLegend: true,
            legendPos: 'b',
            showValue: false,
            showPercent: true,
            showCategoryName: false,
            dataLabelColor: COLORS.white,
            dataLabelFontBold: true,
            dataLabelFontSize: 10.5,
            dataLabelPosition: 'bestFit'
        });
    } else if (chartType === 'bar') {
        // Horizontal bar charts plot index 0 at the bottom; reverse so top-to-bottom matches the table
        const maxChartVal = Math.max(1, ...chartValues);
        const barData = [{
            name: title,
            labels: [...chartLabels].reverse(),
            values: [...chartValues].reverse()
        }];
        slide.addChart(pptx.ChartType.bar, barData, {
            ...baseChartOptions,
            barDir: 'bar',
            barGapWidthPct: 45,
            showLegend: false,
            showValue: true,
            showPercent: false,
            showCategoryName: false,
            dataLabelPosition: 'outEnd',
            catAxisLabelRotate: 0,
            valAxisMinVal: 0,
            valAxisMaxVal: Math.ceil(maxChartVal * 1.15),
            valGridLine: { color: 'E2E8F0', size: 0.5 },
            catGridLine: { style: 'none' }
        });
    } else {
        slide.addChart(pptx.ChartType.pie, data, {
            ...baseChartOptions,
            showLegend: true,
            legendPos: 'b',
            showValue: false,
            showPercent: true,
            showCategoryName: false
        });
    }

    // Native PowerPoint Table on the right
    const tableItems = items.slice(0, 9);
    slide.addTable(buildBreakdownTableRows(tableItems, 'वर्ग / उत्तर'), {
        x: 7.85,
        y: 2.22,
        w: 4.55,
        colW: [2.55, 0.95, 1.05],
        rowH: tableItems.length <= 6 ? 0.48 : 0.39,
        border: { type: 'solid', color: COLORS.border, pt: 0.6 },
        margin: [0.05, 0.08, 0.05, 0.08]
    });

    return items.slice(9);
}

function addCategoryDetailSlides(pptx, items, title) {
    const itemsPerSlide = 16;
    for (let start = 0; start < items.length; start += itemsPerSlide) {
        const slide = addContentSlide(pptx);
        addSlideTitle(pptx, slide, `${title} — थप वर्गहरू`);
        addReadableTextPanel(pptx, slide, 0.68, 1.72, 12.0, 5.1);

        const chunk = items.slice(start, start + itemsPerSlide);
        const leftItems = chunk.slice(0, 8);
        const rightItems = chunk.slice(8, 16);

        slide.addTable(buildBreakdownTableRows(leftItems, 'वर्ग / उत्तर'), {
            x: 0.92,
            y: 1.94,
            w: 5.55,
            colW: [3.35, 1.05, 1.15],
            rowH: 0.44,
            border: { type: 'solid', color: COLORS.border, pt: 0.6 },
            margin: [0.04, 0.08, 0.04, 0.08]
        });

        if (rightItems.length) {
            slide.addTable(buildBreakdownTableRows(rightItems, 'वर्ग / उत्तर'), {
                x: 6.82,
                y: 1.94,
                w: 5.55,
                colW: [3.35, 1.05, 1.15],
                rowH: 0.44,
                border: { type: 'solid', color: COLORS.border, pt: 0.6 },
                margin: [0.04, 0.08, 0.04, 0.08]
            });
        }
    }
}

function addFacilitySummarySlides(pptx, records) {
    const entries = Object.entries(MONITORING_FACILITIES);
    const totalRecords = records.length;
    const chunkSize = 5;

    for (let start = 0; start < entries.length; start += chunkSize) {
        const chunk = entries.slice(start, start + chunkSize);
        const slide = addContentSlide(pptx);
        const partLabel = entries.length > chunkSize ? ` (${Math.floor(start / chunkSize) + 1}/${Math.ceil(entries.length / chunkSize)})` : '';
        addSlideTitle(pptx, slide, `कार्यालय सुविधाको अवस्था — तुलनात्मक विश्लेषण${partLabel}`);
        addReadableTextPanel(pptx, slide, 0.68, 1.72, 12.0, 5.1);

        const labels = [];
        const availableCounts = [];
        const normalCounts = [];
        const missingCounts = [];
        const tableRows = [
            [
                { text: 'सुविधा', options: { fill: { color: COLORS.navy }, color: COLORS.white, bold: true, fontFace: FONT_FACE, fontSize: 9.5, align: 'left', valign: 'middle' } },
                { text: 'छ/अध्या.', options: { fill: { color: COLORS.navy }, color: COLORS.white, bold: true, fontFace: FONT_FACE, fontSize: 9, align: 'right', valign: 'middle' } },
                { text: 'सामान्य', options: { fill: { color: COLORS.navy }, color: COLORS.white, bold: true, fontFace: FONT_FACE, fontSize: 9, align: 'right', valign: 'middle' } },
                { text: 'छैन', options: { fill: { color: COLORS.navy }, color: COLORS.white, bold: true, fontFace: FONT_FACE, fontSize: 9, align: 'right', valign: 'middle' } },
                { text: 'उपलब्ध %', options: { fill: { color: COLORS.navy }, color: COLORS.white, bold: true, fontFace: FONT_FACE, fontSize: 9, align: 'right', valign: 'middle' } }
            ]
        ];

        chunk.forEach(([field, label], idx) => {
            const positiveLabel = field === 'f_10' ? 'अध्यावधिक' : 'छ';
            let pos = 0;
            let norm = 0;
            let neg = 0;
            records.forEach(record => {
                const val = String(record[field] || '').trim();
                if (val === positiveLabel) pos++;
                else if (val === 'सामान्य') norm++;
                else if (val === 'छैन') neg++;
            });
            const pct = totalRecords ? ((pos / totalRecords) * 100).toFixed(1) : '0.0';
            labels.push(label);
            availableCounts.push(pos);
            normalCounts.push(norm);
            missingCounts.push(neg);

            const rowFill = idx % 2 === 0 ? COLORS.white : COLORS.pale;
            tableRows.push([
                { text: label, options: { fill: { color: rowFill }, color: COLORS.ink, fontFace: FONT_FACE, fontSize: 9, align: 'left', valign: 'middle' } },
                { text: toNepaliDigits(pos), options: { fill: { color: rowFill }, color: COLORS.green, bold: true, fontFace: FONT_FACE, fontSize: 9, align: 'right', valign: 'middle' } },
                { text: toNepaliDigits(norm), options: { fill: { color: rowFill }, color: COLORS.amber, bold: true, fontFace: FONT_FACE, fontSize: 9, align: 'right', valign: 'middle' } },
                { text: toNepaliDigits(neg), options: { fill: { color: rowFill }, color: COLORS.red, bold: true, fontFace: FONT_FACE, fontSize: 9, align: 'right', valign: 'middle' } },
                { text: `${pct}%`, options: { fill: { color: rowFill }, color: COLORS.navy, bold: true, fontFace: FONT_FACE, fontSize: 9, align: 'right', valign: 'middle' } }
            ]);
        });

        const maxStack = Math.max(1, ...labels.map((_, i) => availableCounts[i] + normalCounts[i] + missingCounts[i]));

        // Horizontal bar charts plot index 0 at the bottom; reverse arrays so top-to-bottom matches the table
        const chartLabels = [...labels].reverse();
        const chartAvailable = [...availableCounts].reverse();
        const chartNormal = [...normalCounts].reverse();
        const chartMissing = [...missingCounts].reverse();

        const chartData = [
            { name: 'छ / अध्यावधिक', labels: chartLabels, values: chartAvailable },
            { name: 'सामान्य', labels: chartLabels, values: chartNormal },
            { name: 'छैन', labels: chartLabels, values: chartMissing }
        ];

        slide.addChart(pptx.ChartType.bar, chartData, {
            x: 0.85,
            y: 1.92,
            w: 6.25,
            h: 4.62,
            barDir: 'bar',
            barGrouping: 'stacked',
            showTitle: false,
            showLegend: true,
            legendPos: 'b',
            showValue: true,
            dataLabelColor: COLORS.white,
            dataLabelFontFace: FONT_FACE,
            dataLabelFontSize: 8.5,
            fontFace: FONT_FACE,
            fontSize: 9,
            catAxisLabelColor: COLORS.ink,
            catAxisLabelFontSize: 8.5,
            valAxisLabelColor: COLORS.muted,
            valAxisLabelFontSize: 8.5,
            valAxisMinVal: 0,
            valAxisMaxVal: Math.ceil(maxStack * 1.08),
            legendColor: COLORS.ink,
            legendFontFace: FONT_FACE,
            legendFontSize: 9.5,
            valGridLine: { color: 'E2E8F0', size: 0.5 },
            catGridLine: { style: 'none' },
            chartArea: { fill: { color: COLORS.white } },
            plotArea: { fill: { color: COLORS.white } },
            chartColors: [COLORS.green, COLORS.amber, COLORS.red]
        });

        slide.addTable(tableRows, {
            x: 7.32,
            y: 2.15,
            w: 5.14,
            colW: [2.22, 0.72, 0.72, 0.66, 0.82],
            rowH: 0.52,
            border: { type: 'solid', color: COLORS.border, pt: 0.6 },
            margin: [0.04, 0.06, 0.04, 0.06]
        });
    }
}

function addMonitoringTextSlides(pptx, records, field, slideTitle, colHeader) {
    const entries = records
        .map(record => ({
            office: String(getVal(record, 'm_office') || '').trim() || 'अज्ञात कार्यालय',
            district: resolveDistrictName(getVal(record, 'm_jilla') || ''),
            text: String(getVal(record, field) || '').trim()
        }))
        .filter(item => item.text);

    if (!entries.length) {
        const slide = addContentSlide(pptx);
        addSlideTitle(pptx, slide, slideTitle);
        addReadableTextPanel(pptx, slide, 1.2, 2.2, 10.9, 2.2);
        slide.addText('डाटा उपलब्ध छैन', {
            x: 2.0, y: 2.95, w: 9.3, h: 0.55,
            fontFace: FONT_FACE, fontSize: 22, bold: true, color: COLORS.muted, align: 'center', margin: 0
        });
        return;
    }

    const perSlide = 6;
    const totalSlides = Math.ceil(entries.length / perSlide);
    for (let start = 0; start < entries.length; start += perSlide) {
        const slide = addContentSlide(pptx);
        const pageSuffix = totalSlides > 1 ? ` (${Math.floor(start / perSlide) + 1}/${totalSlides})` : '';
        addSlideTitle(pptx, slide, `${slideTitle}${pageSuffix}`);
        addReadableTextPanel(pptx, slide, 0.68, 1.72, 12.0, 5.1);

        slide.addText(`कुल उल्लेख संख्या: ${toNepaliDigits(entries.length)}`, {
            x: 0.92, y: 1.84, w: 4.5, h: 0.3,
            fontFace: FONT_FACE, fontSize: 10.5, bold: true, color: COLORS.accent, margin: 0
        });

        const chunk = entries.slice(start, start + perSlide);
        const rows = [
            [
                { text: 'क्र.सं.', options: { fill: { color: COLORS.navy }, color: COLORS.white, bold: true, fontFace: FONT_FACE, fontSize: 9.5, align: 'center', valign: 'middle' } },
                { text: 'कार्यालय / जिल्ला', options: { fill: { color: COLORS.navy }, color: COLORS.white, bold: true, fontFace: FONT_FACE, fontSize: 9.5, align: 'left', valign: 'middle' } },
                { text: colHeader, options: { fill: { color: COLORS.navy }, color: COLORS.white, bold: true, fontFace: FONT_FACE, fontSize: 9.5, align: 'left', valign: 'middle' } }
            ]
        ];

        chunk.forEach((item, idx) => {
            const rowFill = idx % 2 === 0 ? COLORS.white : COLORS.pale;
            const officeLabel = item.district ? `${item.office}\n(${item.district})` : item.office;
            const textFontSize = item.text.length > 140 ? 8.2 : 9;
            rows.push([
                { text: toNepaliDigits(start + idx + 1), options: { fill: { color: rowFill }, color: COLORS.navy, bold: true, fontFace: FONT_FACE, fontSize: 9, align: 'center', valign: 'middle' } },
                { text: officeLabel, options: { fill: { color: rowFill }, color: COLORS.ink, bold: true, fontFace: FONT_FACE, fontSize: 9, align: 'left', valign: 'middle' } },
                { text: item.text, options: { fill: { color: rowFill }, color: COLORS.ink, fontFace: FONT_FACE, fontSize: textFontSize, align: 'left', valign: 'middle' } }
            ]);
        });

        slide.addTable(rows, {
            x: 0.92,
            y: 2.2,
            w: 11.52,
            colW: [0.75, 3.25, 7.52],
            rowH: 0.65,
            border: { type: 'solid', color: COLORS.border, pt: 0.6 },
            margin: [0.04, 0.08, 0.04, 0.08]
        });
    }
}

function parseStaffNumber(value) {
    const raw = String(value ?? '').trim();
    if (!raw) return null;
    const ascii = raw.replace(/[०-९]/g, ch => String(ch.charCodeAt(0) - 0x0966));
    const parsed = Number(ascii);
    return Number.isFinite(parsed) ? parsed : null;
}

function aggregateStaffingMetrics(records) {
    const seenTimestamps = new Set();
    const distinctRecords = records.filter(record => {
        const ts = String(getVal(record, 'timestamp') || '').trim();
        if (!ts) return true;
        if (seenTimestamps.has(ts)) return false;
        seenTimestamps.add(ts);
        return true;
    });

    const metrics = [
        { no: '१', field: 'd_total', label: 'कुल दरबन्दी' },
        { no: '२', field: 'd_working', label: 'कार्यरत संख्या' },
        { no: '३', field: 'd_vacant', label: 'रिक्त' },
        { no: '४', field: 'd_pending', label: 'रमाना लिन बाँकी' },
        { no: '५', field: 'd_excess', label: 'पदभन्दा बढी कर्मचारी' }
    ];

    return metrics.map(metric => {
        let sum = 0;
        let hasValue = false;
        distinctRecords.forEach(record => {
            const num = parseStaffNumber(getVal(record, metric.field));
            if (num !== null) {
                sum += num;
                hasValue = true;
            }
        });
        return {
            no: metric.no,
            label: metric.label,
            displayValue: hasValue ? toNepaliDigits(sum) : '—'
        };
    });
}

function addStaffingSlides(pptx, records) {
    const title = 'समग्र कार्यालयहरूको कर्मचारी दरबन्दी तथा पदपूर्तिको अवस्था';
    if (!records.length) {
        const slide = addContentSlide(pptx);
        addSlideTitle(pptx, slide, title);
        addReadableTextPanel(pptx, slide, 1.2, 2.2, 10.9, 2.2);
        slide.addText('डाटा उपलब्ध छैन', {
            x: 2.0, y: 2.95, w: 9.3, h: 0.55,
            fontFace: FONT_FACE, fontSize: 22, bold: true, color: COLORS.muted, align: 'center', margin: 0
        });
        return;
    }

    const slide = addContentSlide(pptx);
    addSlideTitle(pptx, slide, title);
    addReadableTextPanel(pptx, slide, 0.68, 1.72, 12.0, 5.1);

    const uniqueOffices = countUniqueValues(records, r => getVal(r, 'm_office') || getVal(r, 'office'));
    slide.addText(`अनुगमन गरिएका कार्यालय: ${toNepaliDigits(uniqueOffices)}  •  कुल अनुगमन रेकर्ड: ${toNepaliDigits(records.length)}`, {
        x: 1.4, y: 1.96, w: 10.5, h: 0.36,
        fontFace: FONT_FACE, fontSize: 12, bold: true, color: COLORS.accent, align: 'center', fit: 'shrink', margin: 0
    });

    const summaryItems = aggregateStaffingMetrics(records);
    const rows = [
        [
            { text: 'क्र.सं.', options: { fill: { color: COLORS.navy }, color: COLORS.white, bold: true, fontFace: FONT_FACE, fontSize: 11, align: 'center', valign: 'middle' } },
            { text: 'विवरण', options: { fill: { color: COLORS.navy }, color: COLORS.white, bold: true, fontFace: FONT_FACE, fontSize: 11, align: 'left', valign: 'middle' } },
            { text: 'समग्र संख्या', options: { fill: { color: COLORS.navy }, color: COLORS.white, bold: true, fontFace: FONT_FACE, fontSize: 11, align: 'right', valign: 'middle' } }
        ]
    ];

    summaryItems.forEach((item, idx) => {
        const rowFill = idx % 2 === 0 ? COLORS.white : COLORS.pale;
        rows.push([
            { text: item.no, options: { fill: { color: rowFill }, color: COLORS.navy, bold: true, fontFace: FONT_FACE, fontSize: 11, align: 'center', valign: 'middle' } },
            { text: item.label, options: { fill: { color: rowFill }, color: COLORS.ink, bold: true, fontFace: FONT_FACE, fontSize: 11, align: 'left', valign: 'middle' } },
            { text: item.displayValue, options: { fill: { color: rowFill }, color: COLORS.blue, bold: true, fontFace: FONT_FACE, fontSize: 12.5, align: 'right', valign: 'middle' } }
        ]);
    });

    slide.addTable(rows, {
        x: 1.95,
        y: 2.52,
        w: 9.4,
        colW: [1.15, 5.75, 2.5],
        rowH: 0.65,
        border: { type: 'solid', color: COLORS.border, pt: 0.7 },
        margin: [0.06, 0.12, 0.06, 0.12]
    });
}

function sortCountsDescending(counts) {
    const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
    return {
        labels: sorted.map(([label]) => label),
        values: sorted.map(([, value]) => value)
    };
}

function countField(data, field, includeEmptyAsMissing = true) {
    const counts = new Map();
    data.forEach(record => {
        const raw = String(getVal(record, field) || '').trim();
        if (!raw && !includeEmptyAsMissing) return;
        const value = raw || 'उल्लेख नभएको';
        counts.set(value, (counts.get(value) || 0) + 1);
    });
    return sortCountsDescending(counts);
}

function normalizeMultiSelectToken(token, config) {
    const trimmed = token.trim().replace(/\s*मार्फत$/u, 'मार्फत');
    if (!trimmed) return '';
    if (config.aliases && config.aliases[trimmed]) return config.aliases[trimmed];
    if (/^अन्य(?:\s*[:(]|$)/u.test(trimmed)) return 'अन्य';
    return trimmed;
}

function countConditionalQuestion(data, parentField, config) {
    const matched = data.filter(record => String(getVal(record, parentField) || '').trim() === config.triggerValue);
    if (!matched.length) return null;

    if (config.type === 'multi_fields') {
        const counts = new Map(config.fields.map(item => [item.label, 0]));
        matched.forEach(record => {
            config.fields.forEach(({ field, label }) => {
                const raw = String(getVal(record, field) || '').trim();
                if (raw && !['छैन', '0', 'false', 'no'].includes(raw.toLowerCase())) {
                    counts.set(label, (counts.get(label) || 0) + 1);
                }
            });
        });
        return sortCountsDescending(counts);
    }

    const counts = new Map(config.options.map(option => [option, 0]));
    matched.forEach(record => {
        const seen = new Set();
        const raw = String(getVal(record, config.subField) || '').trim();
        if (raw) {
            raw.split(',').forEach(part => {
                const normalized = normalizeMultiSelectToken(part, config);
                if (normalized) seen.add(normalized);
            });
        }
        if (config.otherField && String(getVal(record, config.otherField) || '').trim()) {
            seen.add('अन्य');
        }
        seen.forEach(token => {
            counts.set(token, (counts.get(token) || 0) + 1);
        });
    });

    return sortCountsDescending(counts);
}

function addTextSuggestionsSlides(pptx, records, field, title) {
    const suggestions = records
        .map(record => String(getVal(record, field) || '').trim())
        .filter(Boolean);

    if (!suggestions.length) {
        const slide = addContentSlide(pptx);
        addSlideTitle(pptx, slide, title);
        addReadableTextPanel(pptx, slide, 1.2, 2.2, 10.9, 2.2);
        slide.addText('डाटा उपलब्ध छैन', {
            x: 2.0, y: 2.95, w: 9.3, h: 0.55,
            fontFace: FONT_FACE, fontSize: 22, bold: true, color: COLORS.muted, align: 'center', margin: 0
        });
        return;
    }

    const perSlide = 8;
    const totalSlides = Math.ceil(suggestions.length / perSlide);
    for (let start = 0; start < suggestions.length; start += perSlide) {
        const slide = addContentSlide(pptx);
        const pageSuffix = totalSlides > 1 ? ` (${Math.floor(start / perSlide) + 1}/${totalSlides})` : '';
        addSlideTitle(pptx, slide, `${title}${pageSuffix}`);
        addReadableTextPanel(pptx, slide, 0.68, 1.72, 12.0, 5.1);

        slide.addText(`कुल प्राप्त सुझाव: ${toNepaliDigits(suggestions.length)}`, {
            x: 0.92, y: 1.84, w: 4.5, h: 0.3,
            fontFace: FONT_FACE, fontSize: 10.5, bold: true, color: COLORS.accent, margin: 0
        });

        const chunk = suggestions.slice(start, start + perSlide);
        const rows = [
            [
                { text: 'क्र.सं.', options: { fill: { color: COLORS.navy }, color: COLORS.white, bold: true, fontFace: FONT_FACE, fontSize: 10, align: 'center', valign: 'middle' } },
                { text: 'सेवाग्राहीको सुझाव', options: { fill: { color: COLORS.navy }, color: COLORS.white, bold: true, fontFace: FONT_FACE, fontSize: 10, align: 'left', valign: 'middle' } }
            ]
        ];
        chunk.forEach((text, idx) => {
            const rowFill = idx % 2 === 0 ? COLORS.white : COLORS.pale;
            rows.push([
                { text: toNepaliDigits(start + idx + 1), options: { fill: { color: rowFill }, color: COLORS.navy, bold: true, fontFace: FONT_FACE, fontSize: 9.5, align: 'center', valign: 'middle' } },
                { text, options: { fill: { color: rowFill }, color: COLORS.ink, fontFace: FONT_FACE, fontSize: 9.5, align: 'left', valign: 'middle' } }
            ]);
        });

        slide.addTable(rows, {
            x: 0.92,
            y: 2.22,
            w: 11.52,
            colW: [0.95, 10.57],
            rowH: 0.5,
            border: { type: 'solid', color: COLORS.border, pt: 0.6 },
            margin: [0.04, 0.08, 0.04, 0.08]
        });
    }
}

function countMonitoringField(data, field) {
    const counts = new Map();
    data.forEach(record => {
        const value = String(record[field] || '').trim() || 'उल्लेख नभएको';
        counts.set(value, (counts.get(value) || 0) + 1);
    });
    return sortCountsDescending(counts);
}

function countUniqueValues(records, getter) {
    const set = new Set();
    records.forEach(record => {
        const val = String(getter(record) || '').trim();
        if (val) set.add(val);
    });
    return set.size;
}

function getAttendanceKpis() {
    const cards = Array.from(document.querySelectorAll('#dashboardKpiGrid .kpi-card'));
    return cards.map(card => ({
        title: card.querySelector('.kpi-label')?.textContent?.trim() || '',
        value: card.querySelector('.kpi-value')?.textContent?.trim() || '',
        sub: card.querySelector('.kpi-sub')?.textContent?.trim() || ''
    })).filter(item => item.title);
}

function addKpiSlides(pptx) {
    const kpis = getAttendanceKpis();
    if (!kpis.length) {
        throw new Error('dashboardKpiGrid मा कुनै KPI तथ्याङ्क उपलब्ध छैन।');
    }
    for (let start = 0; start < kpis.length; start += 6) {
        const slide = addContentSlide(pptx);
        addSlideTitle(pptx, slide, 'समय/पोशाक अनुगमन — मुख्य सूचक (KPI) विवरण');
        const chunk = kpis.slice(start, start + 6);
        const cols = Math.min(chunk.length, 3);
        const firstColumnX = (W - (cols * 3.76 + (cols - 1) * 0.32)) / 2;
        chunk.forEach((kpi, index) => {
            const col = index % 3;
            const row = Math.floor(index / 3);
            addKpiCard(pptx, slide, {
                x: firstColumnX + col * 4.08,
                y: 1.78 + row * 2.42,
                w: 3.76,
                h: 2.02,
                label: kpi.title,
                value: kpi.value,
                sub: kpi.sub,
                accentColor: CHART_PALETTE[index % CHART_PALETTE.length]
            });
        });
    }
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

    const [coverBgDataUrl, contentBgDataUrl, crestImage, flagImage] = await Promise.all([
        fetchTintedBackground('/assets/aistudio/homepage_33aa559d.jpg', 'rgba(11, 31, 51, 0.38)'),
        fetchTintedBackground('/assets/aistudio/homepage_33aa559d.jpg', 'rgba(244, 247, 250, 0.60)'),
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

    registerSlideMasters(pptx, coverBgDataUrl, contentBgDataUrl, crestImage, flagImage, reportTitle, reportPeriod);

    let fileName = 'NVC_Monitoring';

    if (view === 'survey') {
        fileName = 'Citizen_Survey';
        addExecutiveCoverSlide(pptx, reportTitle, 'सेवाग्राही सर्वेक्षण: अनुगमन तथा सन्तुष्टि विश्लेषण प्रतिवेदन', geography, reportPeriod, context);
        await addGeographyMapSlide(pptx, 'सेवाग्राही सर्वेक्षण: अनुगमन क्षेत्र तथा भौगोलिक विवरण', geography);

        // Slide 3: Executive Summary + Gender Breakdown
        const summarySlide = addContentSlide(pptx);
        addSlideTitle(pptx, summarySlide, 'सेवाग्राही सर्वेक्षणको समग्र विवरण');

        const totalResponses = appState.filteredSubmissions.length;
        const uniqueDistricts = countUniqueValues(appState.filteredSubmissions, r => resolveDistrictName(getVal(r, 'jilla') || getVal(r, 'district')));
        const uniqueOffices = countUniqueValues(appState.filteredSubmissions, r => getVal(r, 'mukhya_karyalay') || getVal(r, 'office'));

        addKpiCard(pptx, summarySlide, {
            x: 0.68, y: 1.72, w: 3.4, h: 1.56,
            label: 'कुल सर्वेक्षण उत्तर',
            value: toNepaliDigits(totalResponses),
            sub: 'संकलित सेवाग्राही प्रतिक्रिया',
            accentColor: COLORS.blue
        });
        addKpiCard(pptx, summarySlide, {
            x: 0.68, y: 3.46, w: 3.4, h: 1.56,
            label: 'समेटिएका जिल्ला',
            value: toNepaliDigits(uniqueDistricts),
            sub: 'भौगोलिक पहुँच',
            accentColor: COLORS.accent
        });
        addKpiCard(pptx, summarySlide, {
            x: 0.68, y: 5.2, w: 3.4, h: 1.56,
            label: 'समेटिएका कार्यालय',
            value: toNepaliDigits(uniqueOffices),
            sub: 'सेवा प्रदायक निकाय',
            accentColor: COLORS.navy
        });

        const genderLabels = ['पुरुष', 'महिला', 'अन्य'];
        const genderValues = genderLabels.map(gender => appState.filteredSubmissions.filter(record => getVal(record, 'gender') === gender).length);
        const genderItems = makeChartItems(genderLabels, genderValues);

        addReadableTextPanel(pptx, summarySlide, 4.3, 1.72, 8.38, 5.04);
        summarySlide.addText('लिङ्ग अनुसार सहभागिता', {
            x: 4.55, y: 1.9, w: 4.5, h: 0.38,
            fontFace: FONT_FACE, fontSize: 15, bold: true, color: COLORS.navy, margin: 0
        });
        summarySlide.addChart(pptx.ChartType.doughnut, [{ name: 'लिङ्ग', labels: genderLabels, values: genderValues }], {
            x: 4.5, y: 2.38, w: 4.5, h: 4.1,
            holeSize: 55,
            showLegend: true, legendPos: 'b',
            showValue: false, showPercent: true, showCategoryName: false,
            fontFace: FONT_FACE, fontSize: 10.5,
            dataLabelColor: COLORS.white, dataLabelFontFace: FONT_FACE, dataLabelFontSize: 10.5, dataLabelFontBold: true,
            dataLabelPosition: 'bestFit',
            legendColor: COLORS.ink, legendFontFace: FONT_FACE, legendFontSize: 10.5,
            chartArea: { fill: { color: COLORS.white } },
            plotArea: { fill: { color: COLORS.white } },
            chartColors: ['1D4ED8', 'DB2777', '64748B']
        });

        summarySlide.addTable(buildBreakdownTableRows(genderItems, 'लिङ्ग'), {
            x: 9.2, y: 2.55, w: 3.22,
            colW: [1.32, 0.9, 1.0],
            rowH: 0.45,
            border: { type: 'solid', color: COLORS.border, pt: 0.6 },
            margin: [0.04, 0.08, 0.04, 0.08]
        });

        for (const [field, title] of Object.entries(SURVEY_QUESTIONS)) {
            const data = countField(appState.filteredSubmissions, field);
            const slide = addContentSlide(pptx);
            const extraItems = addNativeChart(pptx, slide, title, data.labels, data.values, data.labels.length <= 5 ? 'doughnut' : 'bar');
            addCategoryDetailSlides(pptx, extraItems, title);

            const subConfigs = CONDITIONAL_SURVEY_SUBQUESTIONS[field] || [];
            for (const subConfig of subConfigs) {
                const subData = countConditionalQuestion(appState.filteredSubmissions, field, subConfig);
                if (subData) {
                    const subSlide = addContentSlide(pptx);
                    const subExtra = addNativeChart(
                        pptx,
                        subSlide,
                        subConfig.title,
                        subData.labels,
                        subData.values,
                        subData.labels.length <= 5 ? 'doughnut' : 'bar'
                    );
                    addCategoryDetailSlides(pptx, subExtra, subConfig.title);
                }
            }

            if (field === 'main_satisfaction') {
                addTextSuggestionsSlides(pptx, appState.filteredSubmissions, 'sujhaw', '८. सुधारका लागि सुझाव');

                const goodOffices = countField(appState.filteredSubmissions, 'ramro_karyalay', false);
                const goodSlide = addContentSlide(pptx);
                const goodExtra = addNativeChart(pptx, goodSlide, '९. राम्रो सेवा प्रवाह गर्ने कार्यालय', goodOffices.labels, goodOffices.values, 'bar');
                addCategoryDetailSlides(pptx, goodExtra, '९. राम्रो सेवा प्रवाह गर्ने कार्यालय');

                const weakOffices = countField(appState.filteredSubmissions, 'weak_karyalay', false);
                const weakSlide = addContentSlide(pptx);
                const weakExtra = addNativeChart(pptx, weakSlide, '१०. सेवा प्रवाह कमजोर कार्यालय', weakOffices.labels, weakOffices.values, 'bar');
                addCategoryDetailSlides(pptx, weakExtra, '१०. सेवा प्रवाह कमजोर कार्यालय');
            }
        }
    } else if (view === 'monitoring') {
        fileName = 'Office_Monitoring';
        addExecutiveCoverSlide(pptx, reportTitle, 'कार्यालय अनुगमन: सेवा प्रवाह तथा भौतिक सुविधा मूल्याङ्कन', geography, reportPeriod, context);
        await addGeographyMapSlide(pptx, 'कार्यालय अनुगमन: अनुगमन क्षेत्र तथा भौगोलिक विवरण', geography);

        // Slide 3: Executive Summary Dashboard
        const summarySlide = addContentSlide(pptx);
        addSlideTitle(pptx, summarySlide, 'कार्यालय अनुगमन — कार्यकारी सारांश');

        const records = appState.filteredMonitorings;
        const totalMon = records.length;
        const uniqueDistricts = countUniqueValues(records, r => resolveDistrictName(getVal(r, 'm_jilla') || getVal(r, 'district')));
        const uniqueOffices = countUniqueValues(records, r => getVal(r, 'm_office') || getVal(r, 'office') || getVal(r, 'office_name'));

        let facilityPositives = 0;
        let facilityChecks = 0;
        Object.keys(MONITORING_FACILITIES).forEach(field => {
            const posLabel = field === 'f_10' ? 'अध्यावधिक' : 'छ';
            records.forEach(record => {
                facilityChecks++;
                if (String(record[field] || '').trim() === posLabel) facilityPositives++;
            });
        });
        const avgFacilityRate = facilityChecks ? `${((facilityPositives / facilityChecks) * 100).toFixed(1)}%` : '0.0%';

        addKpiCard(pptx, summarySlide, {
            x: 0.68, y: 1.72, w: 2.82, h: 1.68,
            label: 'कुल अनुगमन संख्या',
            value: toNepaliDigits(totalMon),
            sub: 'सम्पन्न कार्यालय अनुगमन',
            accentColor: COLORS.blue
        });
        addKpiCard(pptx, summarySlide, {
            x: 3.74, y: 1.72, w: 2.82, h: 1.68,
            label: 'समेटिएका जिल्ला',
            value: toNepaliDigits(uniqueDistricts),
            sub: 'भौगोलिक विस्तार',
            accentColor: COLORS.accent
        });
        addKpiCard(pptx, summarySlide, {
            x: 6.8, y: 1.72, w: 2.82, h: 1.68,
            label: 'अनुगमन गरिएका कार्यालय',
            value: toNepaliDigits(uniqueOffices),
            sub: 'विभिन्न सेवा निकाय',
            accentColor: COLORS.navy
        });
        addKpiCard(pptx, summarySlide, {
            x: 9.86, y: 1.72, w: 2.82, h: 1.68,
            label: 'औसत सुविधा उपलब्धता',
            value: avgFacilityRate,
            sub: '१० आधारभूत सुविधामा',
            accentColor: COLORS.green
        });

        // Summary table of top/bottom facilities on the lower half of Slide 3
        const facilityRates = Object.entries(MONITORING_FACILITIES).map(([field, label]) => {
            const posLabel = field === 'f_10' ? 'अध्यावधिक' : 'छ';
            const posCount = records.filter(r => String(r[field] || '').trim() === posLabel).length;
            const pct = totalMon ? (posCount / totalMon) * 100 : 0;
            return { label, value: posCount, percent: pct };
        }).sort((a, b) => b.percent - a.percent);

        addReadableTextPanel(pptx, summarySlide, 0.68, 3.64, 12.0, 3.12);
        summarySlide.addText('आधारभूत सुविधाहरूको उपलब्धता स्थिति (उच्चदेखि न्यून)', {
            x: 0.92, y: 3.78, w: 11.5, h: 0.34,
            fontFace: FONT_FACE, fontSize: 13, bold: true, color: COLORS.navy, margin: 0
        });

        summarySlide.addTable(buildBreakdownTableRows(facilityRates.slice(0, 5), 'शीर्ष ५ उपलब्ध सुविधा'), {
            x: 0.92, y: 4.2, w: 5.55,
            colW: [3.35, 1.0, 1.2],
            rowH: 0.4,
            border: { type: 'solid', color: COLORS.border, pt: 0.6 },
            margin: [0.03, 0.06, 0.03, 0.06]
        });

        summarySlide.addTable(buildBreakdownTableRows(facilityRates.slice(5, 10), 'सुधार आवश्यक ५ सुविधा'), {
            x: 6.85, y: 4.2, w: 5.55,
            colW: [3.35, 1.0, 1.2],
            rowH: 0.4,
            border: { type: 'solid', color: COLORS.border, pt: 0.6 },
            margin: [0.03, 0.06, 0.03, 0.06]
        });

        for (const [field, title] of Object.entries(MONITORING_QUESTIONS)) {
            const data = countMonitoringField(records, field);
            const slide = addContentSlide(pptx);
            const slideTitle = `अनुगमन विषयगत विश्लेषण — ${title}`;
            const extraItems = addNativeChart(pptx, slide, slideTitle, data.labels, data.values, data.labels.length <= 5 ? 'doughnut' : 'bar');
            addCategoryDetailSlides(pptx, extraItems, slideTitle);
        }

        addFacilitySummarySlides(pptx, records);
        addMonitoringTextSlides(pptx, records, 'm_problems', '१५. मूलभूत समस्या/अनियमितता', 'मूलभूत समस्या / अनियमितता');
        addMonitoringTextSlides(pptx, records, 'm_measures', '१६. अपनाएका सुधारका उपायहरू', 'अपनाएका सुधारका उपायहरू');
        addStaffingSlides(pptx, records);
    } else if (view === 'attendance') {
        fileName = 'Time_Dress_Monitoring';
        addExecutiveCoverSlide(pptx, reportTitle, 'समय तथा पोशाक अनुगमन: कर्मचारी अनुशासन प्रतिवेदन', geography, reportPeriod, context);
        await addGeographyMapSlide(pptx, 'समय/पोशाक अनुगमन: अनुगमन क्षेत्र तथा भौगोलिक विवरण', geography);
        addKpiSlides(pptx);
    }

    if (context.fiscalYear && !/^सबै/.test(context.fiscalYear)) {
        fileName += `_${context.fiscalYear.replace('/', '-')}`;
    } else {
        fileName += '_2083-84';
    }

    const rawBuffer = await pptx.write({ outputType: 'arraybuffer' });
    const validatedBlob = await repairAndValidatePptx(rawBuffer);
    triggerPptxDownload(validatedBlob, `${fileName}.pptx`);
}

function stripInvalidXmlChars(xml) {
    return xml.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
}

function renumberShapeIds(xml) {
    let nextId = 1;
    return xml.replace(/(<p:cNvPr\b[^>]*\bid=")(\d+)(")/g, (_, prefix, _oldId, suffix) => `${prefix}${nextId++}${suffix}`);
}

function fixChartAxisIds(xml) {
    if (xml.includes('<c:serAx>')) return xml;
    return xml.replace(/<c:axId\b[^>]*val="2094734556"[^>]*\/>/g, '');
}

function resolveZipTarget(relsPath, target) {
    const cleanTarget = target.split('#')[0];
    if (!cleanTarget || /^[a-z]+:/i.test(cleanTarget)) return null;
    if (cleanTarget.startsWith('/')) return cleanTarget.slice(1);
    // relsPath is e.g. "ppt/slides/_rels/slide1.xml.rels" -> base dir is "ppt/slides"
    const baseParts = relsPath.split('/');
    baseParts.pop(); // remove filename
    if (baseParts[baseParts.length - 1] === '_rels') baseParts.pop();
    const resolved = [...baseParts];
    for (const seg of cleanTarget.split('/')) {
        if (!seg || seg === '.') continue;
        if (seg === '..') resolved.pop();
        else resolved.push(seg);
    }
    return resolved.join('/');
}

async function repairAndValidatePptx(rawBuffer) {
    const zip = await JSZip.loadAsync(rawBuffer);

    // 1. Strip invalid XML control characters & fix duplicate p:cNvPr IDs in slides/layouts/masters
    const xmlPaths = Object.keys(zip.files).filter(name => !zip.files[name].dir && (name.endsWith('.xml') || name.endsWith('.rels')));
    for (const path of xmlPaths) {
        let xml = stripInvalidXmlChars(await zip.files[path].async('string'));
        if (/^ppt\/(slides\/slide|slideLayouts\/slideLayout|slideMasters\/slideMaster)\d+\.xml$/i.test(path)) {
            xml = renumberShapeIds(xml);
        } else if (/^ppt\/charts\/chart\d+\.xml$/i.test(path)) {
            xml = fixChartAxisIds(xml);
        }
        zip.file(path, xml);
    }

    // 2. Remove broken Override entries from [Content_Types].xml (e.g. non-existent slideMaster2..N)
    if (zip.files['[Content_Types].xml']) {
        let ctXml = await zip.files['[Content_Types].xml'].async('string');
        ctXml = ctXml.replace(/<Override\b[^>]*PartName="([^"]+)"[^>]*\/>/g, (tag, partName) => {
            const zipPath = partName.replace(/^\//, '');
            return zip.files[zipPath] ? tag : '';
        });
        zip.file('[Content_Types].xml', ctXml);
    }

    // 2b. Repair embedded chart Excel workbooks (empty <v></v> cells and dangling table1.xml refs)
    const xlsxPaths = Object.keys(zip.files).filter(name => /^ppt\/embeddings\/.*\.xlsx$/i.test(name));
    for (const xlsxPath of xlsxPaths) {
        const xlsxBuf = await zip.files[xlsxPath].async('arraybuffer');
        const xZip = await JSZip.loadAsync(xlsxBuf);
        if (xZip.files['xl/worksheets/sheet1.xml']) {
            let sheetXml = await xZip.files['xl/worksheets/sheet1.xml'].async('string');
            sheetXml = sheetXml.replace(/<v><\/v>/g, '<v>0</v>');
            xZip.file('xl/worksheets/sheet1.xml', sheetXml);
        }
        if (xZip.files['xl/worksheets/_rels/sheet1.xml.rels'] && !xZip.files['xl/tables/table1.xml']) {
            let sRels = await xZip.files['xl/worksheets/_rels/sheet1.xml.rels'].async('string');
            sRels = sRels.replace(/<Relationship\b[^>]*Target="\.\.\/tables\/table1\.xml"[^>]*\/>/g, '');
            xZip.file('xl/worksheets/_rels/sheet1.xml.rels', sRels);
        }
        if (xZip.files['[Content_Types].xml'] && !xZip.files['xl/tables/table1.xml']) {
            let xCt = await xZip.files['[Content_Types].xml'].async('string');
            xCt = xCt.replace(/<Override\b[^>]*PartName="\/xl\/tables\/table1\.xml"[^>]*\/>/g, '');
            xZip.file('[Content_Types].xml', xCt);
        }
        const fixedXlsx = await xZip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
        zip.file(xlsxPath, fixedXlsx);
    }

    // 3. Automatic Pre-Download OOXML Validation
    const requiredCoreFiles = [
        '[Content_Types].xml',
        '_rels/.rels',
        'ppt/presentation.xml',
        'ppt/_rels/presentation.xml.rels',
        'ppt/slideMasters/slideMaster1.xml'
    ];
    for (const req of requiredCoreFiles) {
        if (!zip.files[req]) {
            throw new Error(`PPTX संरचना त्रुटि: आवश्यक फाइल (${req}) फेला परेन।`);
        }
    }

    const parser = typeof DOMParser !== 'undefined' ? new DOMParser() : null;
    for (const path of xmlPaths) {
        const xml = await zip.files[path].async('string');
        if (parser) {
            const doc = parser.parseFromString(xml, 'application/xml');
            if (doc.querySelector('parsererror')) {
                throw new Error(`PPTX XML त्रुटि: ${path} अमान्य XML छ।`);
            }
        }
        if (/^ppt\/(slides\/slide|slideLayouts\/slideLayout|slideMasters\/slideMaster)\d+\.xml$/i.test(path)) {
            const ids = [...xml.matchAll(/<p:cNvPr\b[^>]*\bid="(\d+)"/g)].map(m => m[1]);
            if (new Set(ids).size !== ids.length) {
                throw new Error(`PPTX ID त्रुटि: ${path} मा दोहोरिएको Shape ID भेटियो।`);
            }
        }
        if (path.endsWith('.rels')) {
            const relIds = [...xml.matchAll(/<Relationship\b[^>]*\bId="([^"]+)"/g)].map(m => m[1]);
            if (new Set(relIds).size !== relIds.length) {
                throw new Error(`PPTX Relationship त्रुटि: ${path} मा दोहोरिएको rId भेटियो।`);
            }
            for (const match of xml.matchAll(/<Relationship\b[^>]*Target="([^"]+)"[^>]*>/g)) {
                if (/TargetMode="External"/i.test(match[0])) continue;
                const resolved = resolveZipTarget(path, match[1]);
                if (resolved && !zip.files[resolved]) {
                    throw new Error(`PPTX Relationship त्रुटि: ${path} को लक्ष्य (${resolved}) फेला परेन।`);
                }
            }
        }
        if (/^ppt\/charts\/chart\d+\.xml$/i.test(path) && !xml.includes('<c:serAx>')) {
            const barChartMatch = xml.match(/<c:barChart>([\s\S]*?)<\/c:barChart>/);
            if (barChartMatch) {
                const axIds = [...barChartMatch[1].matchAll(/<c:axId\b[^>]*val="([^"]+)"/g)].map(m => m[1]);
                if (axIds.length > 2) {
                    throw new Error(`PPTX Chart त्रुटि: ${path} मा अतिरिक्त axId भेटियो।`);
                }
            }
        }
    }

    const ctCheck = await zip.files['[Content_Types].xml'].async('string');
    for (const match of ctCheck.matchAll(/PartName="([^"]+)"/g)) {
        const zipPath = match[1].replace(/^\//, '');
        if (!zip.files[zipPath]) {
            throw new Error(`PPTX Content-Type त्रुटि: ${zipPath} फाइल अस्तित्वमा छैन।`);
        }
    }

    const blob = await zip.generateAsync({
        type: 'blob',
        mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 }
    });
    if (!blob || blob.size === 0) {
        throw new Error('PPTX फाइल खाली (0 bytes) तयार भयो।');
    }
    return blob;
}

function triggerPptxDownload(blob, fileName) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
        link.remove();
        URL.revokeObjectURL(url);
    }, 10000);
}
