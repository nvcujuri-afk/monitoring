/**
 * NVC Dashboard Controller (Survey, Office Monitoring, Time/Dress Attendance, Project Monitoring)
 * Multi-Filter Bar, GGI Formula, High-Vacancy Alerts, Dynamic Analyzers, AI Summary,
 * Status Summary, Paginated Table, View/Edit/Delete & UTF-8 CSV/Print Exports
 */

import {
    PROVINCE, TAG_CONFIG, getVal, resolveDistrictName, parseSafeNumber,
    populateProvinceSelect, updateDistrictSelect, updateMunicipalitySelect,
    findProvinceIdByDistrict, findProvinceIdByNameOrId
} from './metadata.js';
import {
    toNepaliDigits, getFiscalYearRange, parseNepaliDateString, getFormattedNepaliDate
} from './nepali-calendar.js';
import {
    appState, STORAGE_KEYS, requestAppsScript, shouldShowRecordForCurrentUser,
    isCountableAttendanceEntry, normalizeAttendanceCategory, normalizeProvinceValue
} from './api.js';
import {
    renderChart, rerenderAllCharts, cycleChartType
} from './charts.js';
import { initNepalMap, renderNepalMap } from './map.js';
import { editRecord, deleteRecord } from './forms.js';
import {
    appSettings, saveAppSettings, icon, escapeHtml, showToast,
    showLoading, hideLoading, openModal, closeModal, animateCounter
} from './ui.js';

export const SURVEY_QUESTIONS = {
    janakari_chha: '४.१ नागरिक वडापत्रको जानकारी',
    samay_janakari: '४.२ समय र दस्तूरको जानकारी',
    kaam_bhayeko: '४.३ तोकिएको समयमा काम भयो?',
    sahayog_parera: '५. बाहिरी व्यक्तिको सहयोग',
    ghus_parera: '६. अतिरिक्त रकम (घुस)',
    main_satisfaction: '७. समग्र सेवा सन्तुष्टि',
    suchana_hak: '११. सूचनाको हक जानकारी',
    ujuri_gareko: '१२. गुनासो/उजुरी अवस्था',
    sunuwai_sahabhagi: '१३. सार्वजनिक सुनुवाई सहभागिता',
    bikas_janakari: '१४. विकास निर्माणको जानकारी',
    bikas_sahabhagi: '१५. विकास निर्माणमा सहभागिता',
    gunastar: '१६. विकास निर्माणको गुणस्तर',
    suchana_pati: '१७. आयोजनास्थलमा सूचना पाटी',
    yojana_santushti: '१८. योजनाबाट सन्तुष्टि'
};

export const MONITORING_QUESTIONS = {
    m_q1: '१. नागरिक बडापत्र (डिजिटल/अडियो)',
    m_q2: '२. सेवा प्रक्रिया, कागजात, लागत र समय',
    m_q3: '३. शाखागत व्यवस्था, कोठा नं. र नामावली',
    m_q4: '४. नागरिक बडापत्रमा क्षतिपूर्ति व्यवस्था',
    m_q5: '५. मध्यस्थकर्ताको प्रवेश',
    m_q6: '६. बडापत्र वेबसाइटमा upload र update',
    m_q7: '७. सूचनाको हक स्वतः प्रकाशन (३/३ महिनामा)',
    m_q8: '८. स्वतः जानकारी पाउने माध्यमको अवलम्बन',
    m_q9: '९. हाजिरीको अवस्था',
    m_q10: '१०. कर्मचारीहरू कार्यकक्षमा रहेको',
    m_q11: '११. सूचना पाटी',
    m_q12: '१२. कार्यालयको सरसफाइको अवस्था'
};

export const MONITORING_FACILITIES = {
    f_1: 'सेवाग्राही सहायता कक्ष (Help Desk)',
    f_2: 'अपाङ्गमैत्री कार्यस्थल',
    f_3: 'प्रतिक्षालय',
    f_4: 'शौचालय (महिला/पुरुष)',
    f_5: 'खानेपानीको उचित व्यवस्था',
    f_6: 'स्तनपान कक्ष/स्थान',
    f_7: 'धुम्रपान निषेध संकेत',
    f_8: 'चमेना गृह',
    f_9: 'उजुरी पेटिका',
    f_10: 'Website, Social Media'
};

export function initDashboard() {
    initFilterBar();
    initViewSwitcher();
    initControlsAndExports();
    initNepalMap((district, local) => {
        const pId = findProvinceIdByDistrict(district);
        const fProv = document.getElementById('filterProvince');
        const fDist = document.getElementById('filterDistrict');
        const fLoc = document.getElementById('filterLocal');
        if (fProv && pId) {
            fProv.value = pId;
            updateDistrictSelect(fProv, fDist, fLoc, 'सबै जिल्ला', 'सबै स्थानीय तह');
        }
        if (fDist && district) {
            fDist.value = district;
            updateMunicipalitySelect(fProv, fDist, fLoc, 'सबै स्थानीय तह');
        }
        if (fLoc && local) {
            fLoc.value = local;
        }
        applyDashboardFilters();
        showToast(`${local || district} अनुसार तथ्याङ्क फिल्टर गरियो।`, 'info');
    });
}

function initFilterBar() {
    const fProv = document.getElementById('filterProvince');
    const fDist = document.getElementById('filterDistrict');
    const fLoc = document.getElementById('filterLocal');
    const fFy = document.getElementById('filterFy');
    const fFrom = document.getElementById('filterFromDate');
    const fTo = document.getElementById('filterToDate');

    populateProvinceSelect(fProv, 'सबै प्रदेश');
    fProv?.addEventListener('change', () => {
        updateDistrictSelect(fProv, fDist, fLoc, 'सबै जिल्ला', 'सबै स्थानीय तह');
        applyDashboardFilters();
    });
    fDist?.addEventListener('change', () => {
        updateMunicipalitySelect(fProv, fDist, fLoc, 'सबै स्थानीय तह');
        applyDashboardFilters();
    });
    fLoc?.addEventListener('change', applyDashboardFilters);

    fFy?.addEventListener('change', () => {
        const range = getFiscalYearRange(fFy.value);
        if (range) {
            if (fFrom) fFrom.value = range.fromNp;
            if (fTo) fTo.value = range.toNp;
        } else {
            if (fFrom) fFrom.value = '';
            if (fTo) fTo.value = '';
        }
        applyDashboardFilters();
    });

    ['filterFromDate', 'filterToDate', 'filterOffice', 'filterGender', 'filterMonitor', 'filterAttendanceCategory', 'filterAttendanceEmployeeName', 'filterProjectProgress'].forEach(id => {
        const el = document.getElementById(id);
        el?.addEventListener('change', applyDashboardFilters);
        el?.addEventListener('input', applyDashboardFilters);
    });

    document.getElementById('clearFiltersBtn')?.addEventListener('click', () => {
        ['filterFy', 'filterFromDate', 'filterToDate', 'filterProvince', 'filterDistrict', 'filterLocal', 'filterOffice', 'filterGender', 'filterMonitor', 'filterAttendanceCategory', 'filterAttendanceEmployeeName', 'filterProjectProgress'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.value = '';
        });
        updateDistrictSelect(fProv, fDist, fLoc, 'सबै जिल्ला', 'सबै स्थानीय तह');
        appState.activeTagFilter = '';
        applyDashboardFilters();
        showToast('सबै फिल्टरहरू हटाइयो।', 'info');
    });

    const toggleBtn = document.getElementById('toggleFiltersBtn');
    const filterBody = document.getElementById('dashboardFilterBody');
    if (toggleBtn && filterBody) {
        toggleBtn.addEventListener('click', () => {
            const expanded = filterBody.style.display === 'none';
            filterBody.style.display = expanded ? '' : 'none';
            toggleBtn.classList.toggle('is-active', expanded);
            toggleBtn.setAttribute('aria-expanded', String(expanded));
            toggleBtn.textContent = expanded ? 'फिल्टर लुकाउनुहोस्' : 'फिल्टर देखाउनुहोस्';
        });
    }
}

function initViewSwitcher() {
    document.querySelectorAll('.dash-view-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const view = btn.dataset.view;
            if (!view) return;
            appState.currentDashboardView = view;
            appState.currentPage = 1;
            appState.activeTagFilter = '';

            document.querySelectorAll('.dash-view-btn').forEach(b => b.classList.toggle('is-active', b === btn));
            renderActiveDashboardView();
        });
    });
}

function initControlsAndExports() {
    const themeSel = document.getElementById('themeSelector');
    themeSel?.addEventListener('change', () => {
        appSettings.theme = themeSel.value;
        saveAppSettings(false);
        rerenderAllCharts();
    });

    const modeBtn = document.getElementById('chartDisplayModeBtn');
    modeBtn?.addEventListener('click', () => {
        appState.chartDisplayMode = appState.chartDisplayMode === 'count' ? 'percent' : 'count';
        modeBtn.textContent = appState.chartDisplayMode === 'count' ? '# संख्या' : '% प्रतिशत';
        renderActiveDashboardView();
    });

    const chartTypeSel = document.getElementById('chartTypeSelector');
    chartTypeSel?.addEventListener('change', () => {
        appState.globalChartType = chartTypeSel.value;
        renderActiveDashboardView();
    });

    document.querySelectorAll('[data-cycle-chart]').forEach(btn => {
        btn.addEventListener('click', () => cycleChartType(btn.dataset.cycleChart));
    });

    const dynSelect = document.getElementById('dynamicAnalysisField');
    if (dynSelect) {
        dynSelect.innerHTML = Object.entries(SURVEY_QUESTIONS)
            .map(([k, lbl]) => `<option value="${k}">${lbl}</option>`).join('');
        dynSelect.addEventListener('change', renderDynamicSurveyChart);
    }

    const monSelect = document.getElementById('monitoringFieldSelector');
    if (monSelect) {
        monSelect.innerHTML = Object.entries(MONITORING_QUESTIONS)
            .map(([k, lbl]) => `<option value="${k}">${lbl}</option>`).join('');
        monSelect.addEventListener('change', () => {
            appState.monitoringSelectedField = monSelect.value;
            renderMonitoringCharts();
        });
    }

    const facilitySelect = document.getElementById('monitoringFacilitySelector');
    if (facilitySelect) {
        facilitySelect.innerHTML = Object.entries(MONITORING_FACILITIES)
            .map(([key, label]) => `<option value="${key}">${label}</option>`).join('');
        facilitySelect.addEventListener('change', renderMonitoringCharts);
    }

    document.getElementById('tableSearchInput')?.addEventListener('input', () => {
        appState.currentPage = 1;
        renderDataTable();
    });

    document.getElementById('exportCsvBtn')?.addEventListener('click', exportCurrentTableCsv);
    document.getElementById('printReportBtn')?.addEventListener('click', () => window.print());

    document.getElementById('openStatusSummaryBtn')?.addEventListener('click', openStatusSummaryModal);
    document.getElementById('openAiSummaryBtn')?.addEventListener('click', () => openAiSummaryModal(appState.currentDashboardView));
    document.getElementById('ggiAiSummaryBtn')?.addEventListener('click', () => openAiSummaryModal('survey'));
    document.getElementById('saveAiSummaryBtn')?.addEventListener('click', saveCurrentAiSummary);
    document.getElementById('closeAiSummaryBtn')?.addEventListener('click', () => closeModal('aiSummaryModal'));
    document.getElementById('closeStatusSummaryBtn')?.addEventListener('click', () => closeModal('statusSummaryModal'));
    document.getElementById('closeViewDetailBtn')?.addEventListener('click', () => closeModal('viewDetailModal'));
    document.getElementById('closeDetailModalBtn')?.addEventListener('click', () => closeModal('detailedTableModal'));
}

function dateNumFromString(str) {
    const p = parseNepaliDateString(str);
    if (!p) return null;
    return p.year * 10000 + p.month * 100 + p.day;
}

function matchesCommonFilters(rec, type) {
    if (!shouldShowRecordForCurrentUser(rec, type)) return false;

    const fProv = document.getElementById('filterProvince')?.value || '';
    const fDist = document.getElementById('filterDistrict')?.value || '';
    const fLoc = document.getElementById('filterLocal')?.value || '';
    const fOffice = (document.getElementById('filterOffice')?.value || '').trim().toLowerCase();
    const fFromNum = dateNumFromString(document.getElementById('filterFromDate')?.value || '');
    const fToNum = dateNumFromString(document.getElementById('filterToDate')?.value || '');

    let p = '', d = '', l = '', office = '', dateStr = '';
    if (type === 'survey') {
        p = getVal(rec, 'pradesh');
        d = resolveDistrictName(getVal(rec, 'jilla'));
        l = getVal(rec, 'sthaaniya_taha');
        office = getVal(rec, 'mukhya_karyalay');
        dateStr = getVal(rec, 'survey_date');
    } else if (type === 'monitoring') {
        p = getVal(rec, 'm_pradesh');
        d = resolveDistrictName(getVal(rec, 'm_jilla'));
        l = getVal(rec, 'm_sthaaniya');
        office = getVal(rec, 'm_office');
        dateStr = getVal(rec, 'm_date');
    } else if (type === 'attendance') {
        p = getVal(rec, 'pradesh');
        d = resolveDistrictName(getVal(rec, 'jilla'));
        l = getVal(rec, 'sthaaniya');
        office = getVal(rec, 'office');
        dateStr = getVal(rec, 'date');
    } else {
        p = getVal(rec, 'pm_pradesh');
        d = resolveDistrictName(getVal(rec, 'pm_jilla'));
        l = getVal(rec, 'pm_sthaaniya_taha');
        office = getVal(rec, 'pm_project_name');
        dateStr = getVal(rec, 'pm_monitoring_date');
    }

    if (fProv) {
        const expectedProv = PROVINCE[fProv] || fProv;
        if (normalizeProvinceValue(p) !== expectedProv && String(findProvinceIdByNameOrId(p)) !== String(fProv)) return false;
    }
    if (fDist && d !== fDist) return false;
    if (fLoc && String(l).trim() !== fLoc) return false;
    if (fOffice && !String(office || '').toLowerCase().includes(fOffice)) return false;

    if (fFromNum || fToNum) {
        const recNum = dateNumFromString(dateStr);
        if (!recNum) return false;
        if (fFromNum && recNum < fFromNum) return false;
        if (fToNum && recNum > fToNum) return false;
    }

    // View-specific filters
    if (type === 'survey') {
        const fGender = document.getElementById('filterGender')?.value || '';
        if (fGender && getVal(rec, 'gender') !== fGender) return false;
    }
    if (type === 'monitoring') {
        const fMon = (document.getElementById('filterMonitor')?.value || '').trim().toLowerCase();
        if (fMon && !String(rec.monitor_name || '').toLowerCase().includes(fMon)) return false;
    }
    if (type === 'attendance') {
        const fCat = document.getElementById('filterAttendanceCategory')?.value || '';
        if (fCat) {
            const rows = Array.isArray(rec.rows) ? rec.rows : [];
            if (!rows.some(r => normalizeAttendanceCategory(r.category) === fCat)) return false;
        }
        const fEmployeeName = (document.getElementById('filterAttendanceEmployeeName')?.value || '').trim().toLowerCase();
        if (fEmployeeName) {
            const rows = Array.isArray(rec.rows) ? rec.rows : [];
            if (!rows.some(r => String(r.name || '').toLowerCase().includes(fEmployeeName))) return false;
        }
    }
    if (type === 'project-monitoring') {
        const fProg = document.getElementById('filterProjectProgress')?.value || '';
        const prog = Number(rec.pm_physical_progress || 0);
        if (fProg === 'high' && prog < 75) return false;
        if (fProg === 'mid' && (prog < 40 || prog >= 75)) return false;
        if (fProg === 'low' && prog >= 40) return false;
    }

    return true;
}

export function applyDashboardFilters() {
    appState.filteredSubmissions = appState.allSubmissions.filter(r => matchesCommonFilters(r, 'survey'));
    appState.filteredMonitorings = appState.allMonitorings.filter(r => matchesCommonFilters(r, 'monitoring'));
    appState.filteredAttendance = appState.allAttendance.filter(r => matchesCommonFilters(r, 'attendance'));
    appState.filteredProjects = appState.allProjects.filter(r => matchesCommonFilters(r, 'project-monitoring'));

    populateMonitorDatalist();
    appState.currentPage = 1;
    renderActiveDashboardView();
}

function populateMonitorDatalist() {
    const dl = document.getElementById('monitorNamesList');
    if (!dl) return;
    const names = [...new Set(appState.allMonitorings.map(m => m.monitor_name).filter(Boolean))];
    dl.innerHTML = names.map(n => `<option value="${escapeHtml(n)}">`).join('');
}

export function renderActiveDashboardView() {
    const view = appState.currentDashboardView;

    // Show/hide view-specific sections & filters
    document.querySelectorAll('.dash-domain-section').forEach(sec => {
        sec.style.display = sec.dataset.domain === view ? 'block' : 'none';
    });
    document.querySelectorAll('.filter-domain-only').forEach(el => {
        el.style.display = el.dataset.domain === view ? '' : 'none';
    });

    if (view === 'survey') renderSurveyDashboard();
    else if (view === 'monitoring') renderMonitoringDashboard();
    else if (view === 'attendance') renderAttendanceDashboard();
    else if (view === 'project-monitoring') renderProjectDashboard();

    renderDataTable();
    renderNepalMap();
}

/* ==================== 1. SURVEY DASHBOARD ==================== */
function renderSurveyDashboard() {
    const data = appState.filteredSubmissions;
    const total = data.length;
    const satisfied = data.filter(r => getVal(r, 'satisfaction_flag') === 'सन्तुष्ट' || getVal(r, 'main_satisfaction') === 'सन्तुष्ट').length;
    const satPct = total ? Math.round((satisfied / total) * 100) : 0;
    const charterKnown = data.filter(r => getVal(r, 'janakari_chha') === 'छ').length;
    const charterPct = total ? Math.round((charterKnown / total) * 100) : 0;
    const onTime = data.filter(r => getVal(r, 'kaam_bhayeko') === 'भयो').length;
    const onTimePct = total ? Math.round((onTime / total) * 100) : 0;
    const bribeCount = data.filter(r => getVal(r, 'ghus_parera') === 'पर्‍यो').length;

    const kpiContainer = document.getElementById('dashboardKpiGrid');
    if (kpiContainer) {
        kpiContainer.innerHTML = `
            <div class="kpi-card" data-drill="all">
                <div class="kpi-label">कुल सर्वेक्षण उत्तर</div>
                <div class="kpi-value mono-num" data-count="${total}">${toNepaliDigits(total)}</div>
                <div class="kpi-sub">विस्तृत सूची हेर्नुहोस्</div>
            </div>
            <div class="kpi-card kpi-success" data-drill="satisfied">
                <div class="kpi-label">समग्र सेवा सन्तुष्टि</div>
                <div class="kpi-value mono-num">${toNepaliDigits(satPct)}%</div>
                <div class="kpi-sub">${toNepaliDigits(satisfied)} जना सन्तुष्ट</div>
            </div>
            <div class="kpi-card kpi-info" data-drill="charter">
                <div class="kpi-label">नागरिक वडापत्र जानकारी</div>
                <div class="kpi-value mono-num">${toNepaliDigits(charterPct)}%</div>
                <div class="kpi-sub">${toNepaliDigits(charterKnown)} जनालाई जानकारी</div>
            </div>
            <div class="kpi-card" data-drill="ontime">
                <div class="kpi-label">तोकिएको समयमा काम</div>
                <div class="kpi-value mono-num">${toNepaliDigits(onTimePct)}%</div>
                <div class="kpi-sub">${toNepaliDigits(onTime)} सेवाग्राहीको समयमै काम</div>
            </div>
            <div class="kpi-card ${bribeCount > 0 ? 'kpi-danger' : ''}" data-drill="bribe">
                <div class="kpi-label">अतिरिक्त रकम (घुस) गुनासो</div>
                <div class="kpi-value mono-num">${toNepaliDigits(bribeCount)}</div>
                <div class="kpi-sub">${total ? `${toNepaliDigits(((bribeCount / total) * 100).toFixed(1))}%` : '०%'} घटना</div>
            </div>
        `;
        kpiContainer.querySelectorAll('.kpi-card').forEach(c => {
            c.onclick = () => {
                const mode = c.dataset.drill;
                let subset = data;
                let title = 'कुल सर्वेक्षण विवरण';
                if (mode === 'satisfied') {
                    subset = data.filter(r => getVal(r, 'satisfaction_flag') === 'सन्तुष्ट' || getVal(r, 'main_satisfaction') === 'सन्तुष्ट');
                    title = 'सन्तुष्ट सेवाग्राही विवरण';
                } else if (mode === 'charter') {
                    subset = data.filter(r => getVal(r, 'janakari_chha') === 'छ');
                    title = 'नागरिक वडापत्र जानकारी भएका उत्तरदाता';
                } else if (mode === 'ontime') {
                    subset = data.filter(r => getVal(r, 'kaam_bhayeko') === 'भयो');
                    title = 'समयमै सेवा प्राप्त गरेका उत्तरदाता';
                } else if (mode === 'bribe') {
                    subset = data.filter(r => getVal(r, 'ghus_parera') === 'पर्‍यो');
                    title = 'अतिरिक्त रकम (घुस) परेका विवरण';
                }
                showDetailedTableModal(title, subset, 'survey');
            };
        });
    }

    renderGgiWidget();
    renderTopOfficesCards(data);
    renderSurveyCharts(data);
    renderDynamicSurveyChart();
}

function mapScore(val, goodList) {
    if (!val) return 0;
    const s = String(val).trim();
    if (goodList.includes(s)) return 100;
    if (['आंशिक', 'सामान्य', 'ठीकै'].includes(s)) return 50;
    return 0;
}

function renderGgiWidget() {
    const mons = appState.filteredMonitorings;
    const surveys = appState.filteredSubmissions;

    let transSum = 0, transN = 0, delivSum = 0, delivN = 0;
    mons.forEach(m => {
        const t = [
            mapScore(m.m_q6, ['भएको']),
            mapScore(m.m_q7, ['गरेको']),
            mapScore(m.m_q8, ['भएको']),
            mapScore(m.m_q11, ['भएको'])
        ];
        if (m.m_q6 || m.m_q7 || m.m_q8 || m.m_q11) {
            transSum += t.reduce((a, b) => a + b, 0) / 4;
            transN++;
        }
        const d = [
            mapScore(m.m_q1, ['स्पष्ट बुझिने']),
            mapScore(m.m_q2, ['स्पष्ट उल्लेख भएको']),
            mapScore(m.m_q10, ['भेटियो']),
            mapScore(m.m_q12, ['राम्रो'])
        ];
        if (m.m_q1 || m.m_q2 || m.m_q10 || m.m_q12) {
            delivSum += d.reduce((a, b) => a + b, 0) / 4;
            delivN++;
        }
    });

    const transparency = transN ? Math.round(transSum / transN) : 0;
    const delivery = delivN ? Math.round(delivSum / delivN) : 0;
    const satCount = surveys.filter(r => getVal(r, 'satisfaction_flag') === 'सन्तुष्ट' || getVal(r, 'main_satisfaction') === 'सन्तुष्ट').length;
    const satisfaction = surveys.length ? Math.round((satCount / surveys.length) * 100) : 0;
    const ggi = Math.round(transparency * 0.3 + delivery * 0.4 + satisfaction * 0.3);

    const scoreEl = document.getElementById('ggiScoreValue');
    if (scoreEl) scoreEl.textContent = `${toNepaliDigits(ggi)}%`;

    const setBar = (id, val) => {
        const txt = document.getElementById(`${id}Val`);
        const fill = document.getElementById(`${id}Bar`);
        if (txt) txt.textContent = `${toNepaliDigits(val)}%`;
        if (fill) fill.style.width = `${Math.min(100, val)}%`;
    };
    setBar('ggiTrans', transparency);
    setBar('ggiDeliv', delivery);
    setBar('ggiSat', satisfaction);
}

function renderTopOfficesCards(data) {
    const counts = new Map();
    data.forEach(r => {
        const office = String(getVal(r, 'mukhya_karyalay') || '').trim();
        if (!office) return;
        if (!counts.has(office)) counts.set(office, { name: office, total: 0, sat: 0, unsat: 0 });
        const o = counts.get(office);
        o.total++;
        const isSat = getVal(r, 'satisfaction_flag') === 'सन्तुष्ट' || getVal(r, 'main_satisfaction') === 'सन्तुष्ट';
        if (isSat) o.sat++; else o.unsat++;
    });

    const list = Array.from(counts.values());
    const topSat = [...list].filter(o => o.sat > 0).sort((a, b) => b.sat - a.sat).slice(0, 3);
    const topUnsat = [...list].filter(o => o.unsat > 0).sort((a, b) => b.unsat - a.unsat).slice(0, 3);

    const renderList = (elId, items, mode) => {
        const el = document.getElementById(elId);
        if (!el) return;
        if (!items.length) {
            el.innerHTML = `<div class="muted-text">तथ्याङ्क उपलब्ध छैन</div>`;
            return;
        }
        el.innerHTML = items.map((o, i) => `
            <div class="rank-row">
                <span class="rank-num">${toNepaliDigits(i + 1)}</span>
                <span class="rank-name">${escapeHtml(o.name)}</span>
                <span class="rank-val mono-num">${toNepaliDigits(mode === 'sat' ? o.sat : o.unsat)} / ${toNepaliDigits(o.total)}</span>
            </div>
        `).join('');
    };
    renderList('topSatisfiedOffices', topSat, 'sat');
    renderList('topUnsatisfiedOffices', topUnsat, 'unsat');
}

function getForcedType(defaultType) {
    return appState.globalChartType === 'auto' ? defaultType : appState.globalChartType;
}

function renderSurveyCharts(data) {
    const mode = appState.chartDisplayMode;

    // 1. Satisfaction Doughnut
    const sat = data.filter(r => getVal(r, 'satisfaction_flag') === 'सन्तुष्ट' || getVal(r, 'main_satisfaction') === 'सन्तुष्ट').length;
    const unsat = Math.max(0, data.length - sat);
    renderChart('surveySatisfactionChart', {
        type: getForcedType('doughnut'),
        labels: ['सन्तुष्ट', 'असन्तुष्ट'],
        datasets: [{ data: [sat, unsat], colors: ['#16a34a', '#dc2626'] }],
        displayMode: mode
    });

    // 2. Province-wise stacked satisfaction
    const provNames = Object.values(PROVINCE);
    const provSat = provNames.map(p => data.filter(r => normalizeProvinceValue(getVal(r, 'pradesh')) === p && (getVal(r, 'satisfaction_flag') === 'सन्तुष्ट' || getVal(r, 'main_satisfaction') === 'सन्तुष्ट')).length);
    const provUnsat = provNames.map(p => data.filter(r => normalizeProvinceValue(getVal(r, 'pradesh')) === p && !(getVal(r, 'satisfaction_flag') === 'सन्तुष्ट' || getVal(r, 'main_satisfaction') === 'सन्तुष्ट')).length);
    renderChart('surveyProvinceChart', {
        type: appState.globalChartType === 'auto' ? 'bar' : getForcedType('bar'),
        labels: provNames.map(p => p.replace(' प्रदेश', '')),
        stacked: true,
        datasets: [
            { label: 'सन्तुष्ट', data: provSat, color: '#16a34a' },
            { label: 'असन्तुष्ट', data: provUnsat, color: '#dc2626' }
        ],
        displayMode: mode
    });

    // 3. Gender breakdown
    const genders = ['पुरुष', 'महिला', 'अन्य'];
    renderChart('surveyGenderChart', {
        type: getForcedType('pie'),
        labels: genders,
        datasets: [{ data: genders.map(g => data.filter(r => getVal(r, 'gender') === g).length) }],
        displayMode: mode
    });
}

function renderDynamicSurveyChart() {
    const field = document.getElementById('dynamicAnalysisField')?.value || 'janakari_chha';
    const data = appState.filteredSubmissions;
    const counts = new Map();
    data.forEach(r => {
        const val = String(getVal(r, field) || '').trim() || 'उल्लेख नभएको';
        counts.set(val, (counts.get(val) || 0) + 1);
    });
    const labels = Array.from(counts.keys());
    const vals = Array.from(counts.values());

    renderChart('surveyDynamicChart', {
        type: getForcedType('horizontalBar'),
        labels,
        datasets: [{ label: SURVEY_QUESTIONS[field] || field, data: vals }],
        displayMode: appState.chartDisplayMode
    });
}

/* ==================== 2. MONITORING DASHBOARD ==================== */
function renderMonitoringDashboard() {
    const data = appState.filteredMonitorings;
    const total = data.length;
    const offices = new Set(data.map(r => String(r.m_office || '').trim()).filter(Boolean)).size;
    const charterOk = data.filter(r => r.m_q1 === 'स्पष्ट बुझिने').length;
    const staffPresent = data.filter(r => r.m_q10 === 'भेटियो').length;

    const totalVac = data.reduce((acc, r) => acc + Number(r.d_vacant || 0), 0);
    const totalDarbandi = data.reduce((acc, r) => acc + Number(r.d_total || 0), 0);
    const vacPct = totalDarbandi ? ((totalVac / totalDarbandi) * 100).toFixed(1) : '0';

    const kpiContainer = document.getElementById('dashboardKpiGrid');
    if (kpiContainer) {
        kpiContainer.innerHTML = `
            <div class="kpi-card">
                <div class="kpi-label">कुल अनुगमन संख्या</div>
                <div class="kpi-value mono-num">${toNepaliDigits(total)}</div>
                <div class="kpi-sub">${toNepaliDigits(offices)} छुट्टाछुट्टै कार्यालय</div>
            </div>
            <div class="kpi-card kpi-success">
                <div class="kpi-label">स्पष्ट नागरिक वडापत्र</div>
                <div class="kpi-value mono-num">${total ? toNepaliDigits(Math.round((charterOk / total) * 100)) : '०'}%</div>
                <div class="kpi-sub">${toNepaliDigits(charterOk)} कार्यालयमा स्पष्ट</div>
            </div>
            <div class="kpi-card kpi-info">
                <div class="kpi-label">कार्यकक्षमा कर्मचारी</div>
                <div class="kpi-value mono-num">${total ? toNepaliDigits(Math.round((staffPresent / total) * 100)) : '०'}%</div>
                <div class="kpi-sub">${toNepaliDigits(staffPresent)} कार्यालयमा उपस्थित</div>
            </div>
            <div class="kpi-card ${Number(vacPct) > 20 ? 'kpi-danger' : ''}">
                <div class="kpi-label">कुल रिक्त दरबन्दी</div>
                <div class="kpi-value mono-num">${toNepaliDigits(totalVac)} / ${toNepaliDigits(totalDarbandi)}</div>
                <div class="kpi-sub">${toNepaliDigits(vacPct)}% रिक्त दर</div>
            </div>
        `;
    }

    updateVacancyAlerts(data);
    renderMonitoringCharts();
    renderMonitoringDetailCards(data);
}

function getDismissedAlerts() {
    try {
        return JSON.parse(localStorage.getItem(STORAGE_KEYS.DISMISSED_ALERTS) || '[]');
    } catch {
        return [];
    }
}

function updateVacancyAlerts(data) {
    const box = document.getElementById('vacancyAlertsContainer');
    if (!box) return;

    const dismissed = new Set(getDismissedAlerts());
    const alerts = [];
    data.forEach(r => {
        const tot = Number(r.d_total || 0);
        const vac = Number(r.d_vacant || 0);
        if (tot <= 0 || vac <= 0) return;
        const pct = (vac / tot) * 100;
        if (pct > 20) {
            const id = `${r.m_office}_${r.m_jilla}`;
            if (!dismissed.has(id)) {
                alerts.push({
                    id,
                    office: r.m_office || 'अज्ञात कार्यालय',
                    district: r.m_jilla || '',
                    total: tot,
                    vacant: vac,
                    pct: pct.toFixed(1),
                    critical: pct > 30
                });
            }
        }
    });

    alerts.sort((a, b) => Number(b.pct) - Number(a.pct));
    if (!alerts.length && dismissed.size === 0) {
        box.innerHTML = '';
        box.style.display = 'none';
        return;
    }

    box.style.display = 'block';
    const shown = appState.showAllVacancyAlerts ? alerts : alerts.slice(0, 4);
    box.innerHTML = `
        <div class="alert-panel">
            <div class="alert-panel-header">
                <div class="alert-panel-title">${icon('alert', 16)} <span>उच्च दरबन्दी रिक्तता चेतावनी (>२०%) — ${toNepaliDigits(alerts.length)} कार्यालय</span></div>
                <div class="alert-panel-actions">
                    ${alerts.length > 4 ? `<button type="button" class="btn btn-secondary btn-sm" id="toggleAllAlertsBtn">${appState.showAllVacancyAlerts ? 'थोरै देखाउनुहोस्' : `सबै (${toNepaliDigits(alerts.length)})`}</button>` : ''}
                    ${dismissed.size > 0 ? `<button type="button" class="btn btn-secondary btn-sm" id="restoreAlertsBtn">हटाइएका (${toNepaliDigits(dismissed.size)})</button>` : ''}
                </div>
            </div>
            ${alerts.length ? `<div class="alert-grid">${shown.map(a => `
                <div class="alert-item ${a.critical ? 'is-critical' : 'is-warning'}">
                    <div>
                        <strong>${escapeHtml(a.office)}</strong> <span class="muted-text">(${escapeHtml(a.district)})</span>
                        <div class="cell-sub">रिक्त: <span class="mono-num">${toNepaliDigits(a.vacant)} / ${toNepaliDigits(a.total)} (${toNepaliDigits(a.pct)}%)</span></div>
                    </div>
                    <button type="button" class="btn-icon-sm dismiss-alert-btn" data-id="${escapeHtml(a.id)}" title="हटाउनुहोस्">${icon('close', 13)}</button>
                </div>
            `).join('')}</div>` : '<div class="muted-text">सबै चेतावनीहरू खारेज गरिएका छन्।</div>'}
        </div>
    `;

    box.querySelectorAll('.dismiss-alert-btn').forEach(btn => {
        btn.onclick = () => {
            const list = getDismissedAlerts();
            list.push(btn.dataset.id);
            localStorage.setItem(STORAGE_KEYS.DISMISSED_ALERTS, JSON.stringify([...new Set(list)]));
            updateVacancyAlerts(data);
        };
    });
    box.querySelector('#toggleAllAlertsBtn')?.addEventListener('click', () => {
        appState.showAllVacancyAlerts = !appState.showAllVacancyAlerts;
        updateVacancyAlerts(data);
    });
    box.querySelector('#restoreAlertsBtn')?.addEventListener('click', () => {
        localStorage.removeItem(STORAGE_KEYS.DISMISSED_ALERTS);
        updateVacancyAlerts(data);
    });
}

function renderMonitoringCharts() {
    const data = appState.filteredMonitorings;
    const field = appState.monitoringSelectedField || 'm_q1';
    const counts = new Map();
    data.forEach(r => {
        const v = String(r[field] || '').trim() || 'उल्लेख नभएको';
        counts.set(v, (counts.get(v) || 0) + 1);
    });

    renderChart('monitoringFieldChart', {
        type: getForcedType('doughnut'),
        labels: Array.from(counts.keys()),
        datasets: [{ label: MONITORING_QUESTIONS[field] || field, data: Array.from(counts.values()) }],
        displayMode: appState.chartDisplayMode
    });

    // Facilities positive ratio
    const facilityField = document.getElementById('monitoringFacilitySelector')?.value || 'f_1';
    const facilityName = MONITORING_FACILITIES[facilityField] || MONITORING_FACILITIES.f_1;
    const facilityOptions = facilityField === 'f_10'
        ? ['अध्यावधिक', 'छैन', 'सामान्य']
        : ['छ', 'छैन', 'सामान्य'];
    const facilityCounts = facilityOptions.map(option =>
        data.filter(record => String(record[facilityField] || '').trim() === option).length
    );

    renderChart('monitoringFacilitiesChart', {
        type: appState.globalChartType === 'auto' ? 'bar' : getForcedType('bar'),
        labels: facilityOptions,
        datasets: [{ label: facilityName, data: facilityCounts }],
        displayMode: appState.chartDisplayMode
    });
}

function analyzeSentiment(text) {
    const t = String(text || '');
    if (!t) return { label: 'तटस्थ', cls: 'badge-neutral' };
    const negWords = ['नभएको', 'समस्या', 'ढिला', 'अभाव', 'अनुपस्थित', 'फोहोर', 'बिचौलिया', 'घुस', 'नराम्रो', 'कमजोर'];
    const posWords = ['राम्रो', 'सुधार', 'नियमित', 'सन्तोषजनक', 'उचित', 'स्पष्ट'];
    const negHits = negWords.filter(w => t.includes(w)).length;
    const posHits = posWords.filter(w => t.includes(w)).length;
    if (negHits > posHits) return { label: 'सुधार आवश्यक', cls: 'badge-danger' };
    if (posHits > negHits) return { label: 'सकारात्मक', cls: 'badge-success' };
    return { label: 'सामान्य', cls: 'badge-info' };
}

function extractTagsForMonitoring(r) {
    const hay = `${r.m_problems || ''} ${r.m_comment || ''} ${r.m_measures || ''}`;
    return TAG_CONFIG.filter(tag => tag.keywords.some(kw => hay.includes(kw)));
}

function renderMonitoringDetailCards(data) {
    const container = document.getElementById('monitoringDetailCards');
    if (!container) return;

    const withText = data.filter(r => r.m_problems || r.m_measures || r.m_comment || r.m_main_services);
    const activeTag = appState.activeTagFilter;
    const filtered = activeTag
        ? withText.filter(r => extractTagsForMonitoring(r).some(t => t.id === activeTag))
        : withText;

    const tagBar = document.getElementById('monitoringTagFilterBar');
    if (tagBar) {
        tagBar.innerHTML = TAG_CONFIG.map(tag => `
            <button type="button" class="tag-filter-btn ${activeTag === tag.id ? 'is-active' : ''}" data-tag="${tag.id}" style="--tag-color:${tag.color}">
                ${escapeHtml(tag.label)}
            </button>
        `).join('') + (activeTag ? `<button type="button" class="btn btn-secondary btn-sm" id="clearTagFilterBtn">फिल्टर हटाउनुहोस्</button>` : '');

        tagBar.querySelectorAll('.tag-filter-btn').forEach(btn => {
            btn.onclick = () => {
                appState.activeTagFilter = appState.activeTagFilter === btn.dataset.tag ? '' : btn.dataset.tag;
                renderMonitoringDetailCards(data);
            };
        });
        tagBar.querySelector('#clearTagFilterBtn')?.addEventListener('click', () => {
            appState.activeTagFilter = '';
            renderMonitoringDetailCards(data);
        });
    }

    if (!filtered.length) {
        container.innerHTML = `<div class="muted-text">विवरणात्मक अनुगमन टिप्पणी उपलब्ध छैन।</div>`;
        return;
    }

    container.innerHTML = filtered.slice(0, 9).map(r => {
        const sent = analyzeSentiment(`${r.m_problems} ${r.m_comment}`);
        const tags = extractTagsForMonitoring(r);
        return `
            <div class="detail-note-card">
                <div class="detail-note-head">
                    <div>
                        <strong>${escapeHtml(r.m_office || 'कार्यालय')}</strong>
                        <div class="cell-sub">${escapeHtml(r.m_jilla || '')} • ${escapeHtml(toNepaliDigits(r.m_date || ''))}</div>
                    </div>
                    <span class="status-badge ${sent.cls}">${sent.label}</span>
                </div>
                ${r.m_problems ? `<p class="detail-note-line"><strong>समस्या:</strong> ${escapeHtml(r.m_problems)}</p>` : ''}
                ${r.m_measures ? `<p class="detail-note-line"><strong>सुधार:</strong> ${escapeHtml(r.m_measures)}</p>` : ''}
                ${r.m_comment ? `<p class="detail-note-line"><strong>टिप्पणी:</strong> ${escapeHtml(r.m_comment)}</p>` : ''}
                ${tags.length ? `<div class="detail-note-tags">${tags.map(t => `<span class="tag-chip" style="--tag-color:${t.color}">${escapeHtml(t.label)}</span>`).join('')}</div>` : ''}
            </div>
        `;
    }).join('');
}

/* ==================== 3. ATTENDANCE DASHBOARD ==================== */
function renderAttendanceDashboard() {
    const data = appState.filteredAttendance;
    const total = data.length;
    const totalStaff = data.reduce((acc, r) => acc + parseSafeNumber(getVal(r, 'total_staff')), 0);
    const workingStaff = data.reduce((acc, r) => acc + parseSafeNumber(getVal(r, 'working_staff')), 0);
    const vacantStaff = data.reduce((acc, r) => {
        const rawVacant = parseSafeNumber(getVal(r, 'vacant_staff'), null);
        if (rawVacant !== null) return acc + rawVacant;
        return acc + Math.max(0, parseSafeNumber(getVal(r, 'total_staff')) - parseSafeNumber(getVal(r, 'working_staff')));
    }, 0);

    const categoryCounts = {
        'अनुपस्थित/ढिला': 0,
        'अघिल्लो मितिमा अनुपस्थित': 0,
        'कार्यकक्षमा नभेटिएको': 0,
        'तोकिएको पोशाक नलगाएको': 0
    };
    let totalFlagged = 0;
    data.forEach(r => {
        const rows = Array.isArray(r.rows) ? r.rows.filter(isCountableAttendanceEntry) : [];
        rows.forEach(row => {
            totalFlagged++;
            const cat = row.category ? normalizeAttendanceCategory(row.category) : 'अनुपस्थित/ढिला';
            if (Object.prototype.hasOwnProperty.call(categoryCounts, cat)) categoryCounts[cat]++;
        });
    });

    const kpiContainer = document.getElementById('dashboardKpiGrid');
    if (kpiContainer) {
        kpiContainer.innerHTML = `
            <div class="kpi-card">
                <div class="kpi-label">कुल छड्के अनुगमन</div>
                <div class="kpi-value mono-num">${toNepaliDigits(total)}</div>
                <div class="kpi-sub">कार्यालय भ्रमण संख्या</div>
            </div>
            <div class="kpi-card kpi-info">
                <div class="kpi-label">कार्यरत / कुल दरबन्दी</div>
                <div class="kpi-value mono-num">${toNepaliDigits(workingStaff)} / ${toNepaliDigits(totalStaff)}</div>
                <div class="kpi-sub">रिक्त संख्या: ${toNepaliDigits(vacantStaff)}</div>
            </div>
            <div class="kpi-card ${totalFlagged > 0 ? 'kpi-danger' : 'kpi-success'}">
                <div class="kpi-label">कुल अपरिपालना कर्मचारी</div>
                <div class="kpi-value mono-num">${toNepaliDigits(totalFlagged)}</div>
                <div class="kpi-sub">सबै प्रकारका अपरिपालना</div>
            </div>
            <div class="kpi-card">
                <div class="kpi-label">अनुपस्थित/ढिला</div>
                <div class="kpi-value mono-num">${toNepaliDigits(categoryCounts['अनुपस्थित/ढिला'])}</div>
                <div class="kpi-sub">अनुगमन मितिमा अनुपस्थित/ढिला आउने</div>
            </div>
            <div class="kpi-card">
                <div class="kpi-label">अघिल्लो मितिमा अनुपस्थित</div>
                <div class="kpi-value mono-num">${toNepaliDigits(categoryCounts['अघिल्लो मितिमा अनुपस्थित'])}</div>
                <div class="kpi-sub">अघिल्लो मितिमा अनुपस्थित/ढिला</div>
            </div>
            <div class="kpi-card">
                <div class="kpi-label">कार्यकक्षमा नभेटिएको</div>
                <div class="kpi-value mono-num">${toNepaliDigits(categoryCounts['कार्यकक्षमा नभेटिएको'])}</div>
                <div class="kpi-sub">हाजिर भई कार्यकक्षमा नभेटिएको</div>
            </div>
            <div class="kpi-card">
                <div class="kpi-label">तोकिएको पोशाक नलगाएको</div>
                <div class="kpi-value mono-num">${toNepaliDigits(categoryCounts['तोकिएको पोशाक नलगाएको'])}</div>
                <div class="kpi-sub">तोकिएको पोशाक नलगाएको</div>
            </div>
        `;
    }

    renderChart('attendanceCategoryChart', {
        type: getForcedType('doughnut'),
        labels: Object.keys(categoryCounts),
        datasets: [{ data: Object.values(categoryCounts) }],
        displayMode: appState.chartDisplayMode
    });

    const provNames = Object.values(PROVINCE);
    const provFlagged = provNames.map(p => data.filter(r => normalizeProvinceValue(getVal(r, 'pradesh')) === p)
        .reduce((acc, r) => acc + (Array.isArray(r.rows) ? r.rows.filter(isCountableAttendanceEntry).length : 0), 0));

    renderChart('attendanceProvinceChart', {
        type: appState.globalChartType === 'auto' ? 'bar' : getForcedType('bar'),
        labels: provNames.map(p => p.replace(' प्रदेश', '')),
        datasets: [{ label: 'अनुपस्थित / कैफियत कर्मचारी', data: provFlagged }],
        displayMode: appState.chartDisplayMode
    });
}

/* ==================== 4. PROJECT MONITORING DASHBOARD ==================== */
function renderProjectDashboard() {
    const data = appState.filteredProjects;
    const total = data.length;
    const totalCost = data.reduce((acc, r) => acc + Number(r.pm_approved_cost || 0), 0);
    const totalSpent = data.reduce((acc, r) => acc + Number(r.pm_spent_amount || 0), 0);
    const finPct = totalCost > 0 ? ((totalSpent / totalCost) * 100).toFixed(1) : '0';
    const avgPhys = total > 0 ? (data.reduce((acc, r) => acc + Number(r.pm_physical_progress || 0), 0) / total).toFixed(1) : '0';

    const kpiContainer = document.getElementById('dashboardKpiGrid');
    if (kpiContainer) {
        kpiContainer.innerHTML = `
            <div class="kpi-card">
                <div class="kpi-label">कुल अनुगमन आयोजना</div>
                <div class="kpi-value mono-num">${toNepaliDigits(total)}</div>
                <div class="kpi-sub">विकास निर्माण आयोजना</div>
            </div>
            <div class="kpi-card kpi-info">
                <div class="kpi-label">स्वीकृत कुल लागत (लाखमा)</div>
                <div class="kpi-value mono-num">रु. ${toNepaliDigits(totalCost.toFixed(1))}</div>
                <div class="kpi-sub">खर्च: रु. ${toNepaliDigits(totalSpent.toFixed(1))} लाख</div>
            </div>
            <div class="kpi-card kpi-success">
                <div class="kpi-label">औसत भौतिक प्रगति</div>
                <div class="kpi-value mono-num">${toNepaliDigits(avgPhys)}%</div>
                <div class="kpi-sub">वित्तीय प्रगति: ${toNepaliDigits(finPct)}%</div>
            </div>
            <div class="kpi-card ${data.filter(r => r.pm_economic_4 === 'छ').length > 0 ? 'kpi-danger' : ''}">
                <div class="kpi-label">म्याद थप / लागत वृद्धि</div>
                <div class="kpi-value mono-num">${toNepaliDigits(data.filter(r => r.pm_economic_4 === 'छ').length)}</div>
                <div class="kpi-sub">योजनाहरूमा म्याद थप वा भेरिएसन</div>
            </div>
        `;
    }

    // Compliance brackets across quality(1-4), economic(1-4), procurement(1-3)
    const compKeys = ['pm_quality_1', 'pm_quality_2', 'pm_quality_3', 'pm_quality_4', 'pm_economic_1', 'pm_economic_2', 'pm_economic_3', 'pm_economic_4', 'pm_procurement_1', 'pm_procurement_2', 'pm_procurement_3'];
    const brackets = { '८०-१००%': 0, '६०-७९%': 0, '४०-५९%': 0, '<४०%': 0 };
    data.forEach(r => {
        const yesCount = compKeys.filter(k => r[k] === 'छ').length;
        const pct = (yesCount / compKeys.length) * 100;
        if (pct >= 80) brackets['८०-१००%']++;
        else if (pct >= 60) brackets['६०-७९%']++;
        else if (pct >= 40) brackets['४०-५९%']++;
        else brackets['<४०%']++;
    });

    renderChart('projectComplianceChart', {
        type: getForcedType('bar'),
        labels: Object.keys(brackets),
        datasets: [{ label: 'आयोजना संख्या', data: Object.values(brackets), colors: ['#16a34a', '#0891b2', '#d97706', '#dc2626'] }],
        displayMode: appState.chartDisplayMode
    });

    const timeOverrun = data.filter(r => r.pm_economic_4 === 'छ').length;
    const onSchedule = data.filter(r => r.pm_economic_4 === 'छैन').length;
    const costOverrun = data.filter(r => r.pm_economic_3 === 'छैन').length;

    renderChart('projectRiskChart', {
        type: getForcedType('doughnut'),
        labels: ['म्याद थप / भेरिएसन', 'समयमै सम्पन्न हुने', 'लागत वृद्धि जोखिम'],
        datasets: [{ data: [timeOverrun, onSchedule, costOverrun], colors: ['#d97706', '#16a34a', '#dc2626'] }],
        displayMode: appState.chartDisplayMode
    });
}

/* ==================== PAGINATED DATA TABLE & EXPORTS ==================== */
function renderDataTable() {
    const view = appState.currentDashboardView;
    const search = (document.getElementById('tableSearchInput')?.value || '').trim().toLowerCase();

    let rows = [];
    let headers = [];
    if (view === 'survey') {
        rows = appState.filteredSubmissions;
        headers = ['सर्वेक्षण मिति', 'जिल्ला / स्थानीय तह', 'कार्यालय', 'लिङ्ग', 'सन्तुष्टि', 'कार्य'];
    } else if (view === 'monitoring') {
        rows = appState.filteredMonitorings;
        headers = ['अनुगमन मिति', 'जिल्ला / स्थानीय तह', 'कार्यालय', 'दरबन्दी (कुल/रिक्त)', 'अनुगमनकर्ता', 'कार्य'];
    } else if (view === 'attendance') {
        rows = appState.filteredAttendance;
        headers = ['अनुगमन मिति', 'जिल्ला / स्थानीय तह', 'कार्यालय', 'दरबन्दी / कार्यरत', 'कैफियत संख्या', 'कार्य'];
    } else {
        rows = appState.filteredProjects;
        headers = ['अनुगमन मिति', 'आयोजनाको नाम', 'जिल्ला / निकाय', 'लागत / खर्च (लाख)', 'भौतिक प्रगति', 'कार्य'];
    }

    if (search) {
        rows = rows.filter(r => JSON.stringify(r).toLowerCase().includes(search));
    }

    appState.currentTableData = rows;
    appState.currentTableType = view;

    const totalPages = Math.max(1, Math.ceil(rows.length / appState.itemsPerPage));
    if (appState.currentPage > totalPages) appState.currentPage = totalPages;
    const startIdx = (appState.currentPage - 1) * appState.itemsPerPage;
    const pageRows = rows.slice(startIdx, startIdx + appState.itemsPerPage);

    const thead = document.getElementById('dashboardTableHead');
    const tbody = document.getElementById('dashboardTableBody');
    const countEl = document.getElementById('tableTotalBadge');
    if (countEl) countEl.textContent = `${toNepaliDigits(rows.length)} अभिलेख`;

    if (thead) {
        thead.innerHTML = `<tr>${headers.map(h => `<th>${escapeHtml(h)}</th>`).join('')}</tr>`;
    }

    if (tbody) {
        if (!pageRows.length) {
            tbody.innerHTML = `<tr><td colspan="${headers.length}" class="text-center muted-text">कुनै तथ्याङ्क फेला परेन।</td></tr>`;
        } else {
            tbody.innerHTML = pageRows.map(r => buildTableRowHtml(r, view)).join('');
            tbody.querySelectorAll('.row-view-btn').forEach(btn => {
                btn.onclick = () => openRecordDetailModal(btn.dataset.ts, view);
            });
            tbody.querySelectorAll('.row-edit-btn').forEach(btn => {
                btn.onclick = () => editRecord(btn.dataset.ts, view);
            });
            tbody.querySelectorAll('.row-delete-btn').forEach(btn => {
                btn.onclick = () => deleteRecord(btn.dataset.ts, view);
            });
        }
    }

    renderPaginationUI(totalPages);
}

function buildTableRowHtml(r, view) {
    const ts = escapeHtml(String(r.timestamp || ''));
    const actions = `
        <div class="row-actions">
            <button type="button" class="btn-icon-sm row-view-btn" data-ts="${ts}" title="विस्तृत हेर्नुहोस्">${icon('eye', 14)}</button>
            <button type="button" class="btn-icon-sm row-edit-btn" data-ts="${ts}" title="सम्पादन">${icon('edit', 14)}</button>
            <button type="button" class="btn-icon-sm btn-danger-ghost row-delete-btn" data-ts="${ts}" title="हटाउनुहोस्">${icon('trash', 14)}</button>
        </div>
    `;

    if (view === 'survey') {
        const sat = getVal(r, 'satisfaction_flag') || getVal(r, 'main_satisfaction') || '—';
        return `
            <tr>
                <td class="mono-num">${escapeHtml(toNepaliDigits(getFormattedNepaliDate(getVal(r, 'survey_date')) || '—'))}</td>
                <td>${escapeHtml([getVal(r, 'jilla'), getVal(r, 'sthaaniya_taha')].filter(Boolean).join(', ') || '—')}</td>
                <td><strong>${escapeHtml(getVal(r, 'mukhya_karyalay') || '—')}</strong></td>
                <td>${escapeHtml(getVal(r, 'gender') || '—')}</td>
                <td><span class="status-badge ${sat === 'सन्तुष्ट' ? 'badge-success' : 'badge-danger'}">${escapeHtml(sat)}</span></td>
                <td>${actions}</td>
            </tr>
        `;
    }
    if (view === 'monitoring') {
        return `
            <tr>
                <td class="mono-num">${escapeHtml(toNepaliDigits(getFormattedNepaliDate(r.m_date) || '—'))}</td>
                <td>${escapeHtml([r.m_jilla, r.m_sthaaniya].filter(Boolean).join(', ') || '—')}</td>
                <td><strong>${escapeHtml(r.m_office || '—')}</strong></td>
                <td class="mono-num">${toNepaliDigits(r.d_total || 0)} / ${toNepaliDigits(r.d_vacant || 0)}</td>
                <td>${escapeHtml(r.monitor_name || '—')}</td>
                <td>${actions}</td>
            </tr>
        `;
    }
    if (view === 'attendance') {
        const flagged = Array.isArray(r.rows) ? r.rows.filter(isCountableAttendanceEntry).length : 0;
        return `
            <tr>
                <td class="mono-num">${escapeHtml(toNepaliDigits(getFormattedNepaliDate(r.date) || '—'))}</td>
                <td>${escapeHtml([r.jilla, r.sthaaniya].filter(Boolean).join(', ') || '—')}</td>
                <td><strong>${escapeHtml(r.office || '—')}</strong></td>
                <td class="mono-num">${toNepaliDigits(parseSafeNumber(getVal(r, 'total_staff')))} / ${toNepaliDigits(parseSafeNumber(getVal(r, 'working_staff')))}</td>
                <td><span class="status-badge ${flagged > 0 ? 'badge-danger' : 'badge-success'}">${toNepaliDigits(flagged)} जना</span></td>
                <td>${actions}</td>
            </tr>
        `;
    }
    const prog = Number(r.pm_physical_progress || 0);
    return `
        <tr>
            <td class="mono-num">${escapeHtml(toNepaliDigits(getFormattedNepaliDate(r.pm_monitoring_date) || '—'))}</td>
            <td><strong>${escapeHtml(r.pm_project_name || '—')}</strong></td>
            <td>${escapeHtml(r.pm_jilla || '—')}<div class="cell-sub">${escapeHtml(r.pm_implementing_agency || '')}</div></td>
            <td class="mono-num">रु. ${toNepaliDigits(r.pm_approved_cost || 0)} / ${toNepaliDigits(r.pm_spent_amount || 0)}</td>
            <td><span class="status-badge ${prog >= 75 ? 'badge-success' : prog >= 40 ? 'badge-warning' : 'badge-danger'} mono-num">${toNepaliDigits(prog)}%</span></td>
            <td>${actions}</td>
        </tr>
    `;
}

function renderPaginationUI(totalPages) {
    const el = document.getElementById('tablePagination');
    if (!el) return;
    if (totalPages <= 1) {
        el.innerHTML = '';
        return;
    }

    const cur = appState.currentPage;
    el.innerHTML = `
        <button type="button" class="btn btn-secondary btn-sm" id="pgPrev" ${cur <= 1 ? 'disabled' : ''}>अघिल्लो</button>
        <span class="mono-num">पृष्ठ ${toNepaliDigits(cur)} / ${toNepaliDigits(totalPages)}</span>
        <button type="button" class="btn btn-secondary btn-sm" id="pgNext" ${cur >= totalPages ? 'disabled' : ''}>अर्को</button>
    `;
    el.querySelector('#pgPrev')?.addEventListener('click', () => {
        if (appState.currentPage > 1) {
            appState.currentPage--;
            renderDataTable();
        }
    });
    el.querySelector('#pgNext')?.addEventListener('click', () => {
        if (appState.currentPage < totalPages) {
            appState.currentPage++;
            renderDataTable();
        }
    });
}

function openRecordDetailModal(timestamp, type) {
    let record = null;
    if (type === 'survey') record = appState.allSubmissions.find(r => String(r.timestamp) === String(timestamp));
    if (type === 'monitoring') record = appState.allMonitorings.find(r => String(r.timestamp) === String(timestamp));
    if (type === 'attendance') record = appState.allAttendance.find(r => String(r.timestamp) === String(timestamp));
    if (type === 'project-monitoring') record = appState.allProjects.find(r => String(r.timestamp) === String(timestamp));
    if (!record) return;

    const body = document.getElementById('viewDetailBody');
    if (body) {
        const entries = Object.entries(record)
            .filter(([k, v]) => v !== '' && v !== null && v !== undefined && k !== 'rows')
            .map(([k, v]) => `<tr><th>${escapeHtml(k)}</th><td>${escapeHtml(String(v))}</td></tr>`)
            .join('');

        let attRowsHtml = '';
        if (type === 'attendance' && Array.isArray(record.rows) && record.rows.length) {
            attRowsHtml = `
                <h4 style="margin:14px 0 8px;">कर्मचारी विवरण</h4>
                <table class="data-table">
                    <thead><tr><th>प्रकार</th><th>पद</th><th>संकेत नं.</th><th>नाम</th><th>कैफियत</th></tr></thead>
                    <tbody>
                        ${record.rows.map(r => `<tr><td>${escapeHtml(normalizeAttendanceCategory(r.category) || '—')}</td><td>${escapeHtml(r.rank)}</td><td>${escapeHtml(r.symbol)}</td><td>${escapeHtml(r.name)}</td><td>${escapeHtml(r.extra)}</td></tr>`).join('')}
                    </tbody>
                </table>
            `;
        }
        body.innerHTML = `<div class="table-scroll"><table class="data-table detail-kv-table"><tbody>${entries}</tbody></table>${attRowsHtml}</div>`;
    }
    openModal('viewDetailModal');
}

function showDetailedTableModal(title, subset, type) {
    const titleEl = document.getElementById('detailedModalTitle');
    const bodyEl = document.getElementById('detailedModalBody');
    if (titleEl) titleEl.textContent = `${title} (${toNepaliDigits(subset.length)})`;
    if (bodyEl) {
        if (!subset.length) {
            bodyEl.innerHTML = '<div class="muted-text">कुनै रेकर्ड छैन।</div>';
        } else {
            bodyEl.innerHTML = `
                <div class="table-scroll">
                    <table class="data-table">
                        <thead><tr><th>मिति</th><th>जिल्ला / स्थानीय तह</th><th>कार्यालय / आयोजना</th><th>विवरण</th></tr></thead>
                        <tbody>
                            ${subset.slice(0, 100).map(r => `
                                <tr>
                                    <td class="mono-num">${escapeHtml(toNepaliDigits(r.survey_date || r.m_date || r.date || r.pm_monitoring_date || '—'))}</td>
                                    <td>${escapeHtml(r.jilla || r.m_jilla || r.pm_jilla || '—')}</td>
                                    <td>${escapeHtml(r.mukhya_karyalay || r.m_office || r.office || r.pm_project_name || '—')}</td>
                                    <td>${escapeHtml(r.satisfaction_flag || r.monitor_name || (r.pm_physical_progress ? `${r.pm_physical_progress}%` : '—'))}</td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            `;
        }
    }
    openModal('detailedTableModal');
}

function exportCurrentTableCsv() {
    const rows = appState.currentTableData;
    if (!rows.length) {
        showToast('निर्यात गर्नका लागि कुनै तथ्याङ्क छैन।', 'warning');
        return;
    }
    const keys = Array.from(new Set(rows.flatMap(r => Object.keys(r).filter(k => k !== 'rows'))));
    const lines = [
        keys.join(','),
        ...rows.map(r => keys.map(k => `"${String(r[k] ?? '').replace(/"/g, '""')}"`).join(','))
    ];
    const csv = '\uFEFF' + lines.join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `nvc_${appState.currentDashboardView}_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
    showToast('CSV / Excel फाइल सफलतापूर्वक डाउनलोड भयो।', 'success');
}

/* ==================== STATUS SUMMARY & AI MODALS ==================== */
function openStatusSummaryModal() {
    const view = appState.currentDashboardView;
    const body = document.getElementById('statusSummaryBody');
    if (!body) return;

    const s = appState.filteredSubmissions;
    const m = appState.filteredMonitorings;
    const a = appState.filteredAttendance;
    const p = appState.filteredProjects;

    const sSat = s.filter(r => getVal(r, 'satisfaction_flag') === 'सन्तुष्ट').length;
    const mCharter = m.filter(r => r.m_q1 === 'स्पष्ट बुझिने').length;
    const aAbsent = a.reduce((acc, r) => acc + (Array.isArray(r.rows) ? r.rows.filter(isCountableAttendanceEntry).length : 0), 0);
    const pAvg = p.length ? (p.reduce((acc, r) => acc + Number(r.pm_physical_progress || 0), 0) / p.length).toFixed(1) : '0';

    body.innerHTML = `
        <div class="summary-grid">
            <div class="summary-box">
                <h4>सेवाग्राही सर्वेक्षण</h4>
                <p>कुल उत्तर: <strong>${toNepaliDigits(s.length)}</strong></p>
                <p>सन्तुष्ट: <strong>${toNepaliDigits(sSat)} (${s.length ? toNepaliDigits(Math.round((sSat / s.length) * 100)) : '०'}%)</strong></p>
            </div>
            <div class="summary-box">
                <h4>कार्यालय अनुगमन</h4>
                <p>कुल अनुगमन: <strong>${toNepaliDigits(m.length)}</strong></p>
                <p>स्पष्ट वडापत्र: <strong>${toNepaliDigits(mCharter)} (${m.length ? toNepaliDigits(Math.round((mCharter / m.length) * 100)) : '०'}%)</strong></p>
            </div>
            <div class="summary-box">
                <h4>समय र पोशाक अनुगमन</h4>
                <p>अनुगमन कार्यालय: <strong>${toNepaliDigits(a.length)}</strong></p>
                <p>अनुपस्थित/कैफियत: <strong>${toNepaliDigits(aAbsent)}</strong></p>
            </div>
            <div class="summary-box">
                <h4>आयोजना अनुगमन</h4>
                <p>कुल आयोजना: <strong>${toNepaliDigits(p.length)}</strong></p>
                <p>औसत भौतिक प्रगति: <strong>${toNepaliDigits(pAvg)}%</strong></p>
            </div>
        </div>
        <div style="margin-top:14px; text-align:right;">
            <button type="button" class="btn btn-primary btn-sm" id="statusToAiBtn">${icon('sparkles', 14)}<span>वर्तमान दृश्यको AI सारांश तयार गर्नुहोस्</span></button>
        </div>
    `;
    body.querySelector('#statusToAiBtn').onclick = () => {
        closeModal('statusSummaryModal');
        openAiSummaryModal(view);
    };
    openModal('statusSummaryModal');
}

async function openAiSummaryModal(type = 'survey') {
    const content = document.getElementById('aiSummaryContent');
    const title = document.getElementById('aiSummaryTitle');
    if (title) title.textContent = `AI विश्लेषण र सुधार सुझाव (${type})`;
    if (content) content.innerHTML = '<div class="loading-inline">AI विश्लेषण तयार गरिँदैछ, कृपया प्रतीक्षा गर्नुहोस्...</div>';
    openModal('aiSummaryModal');

    let aggregates = {};
    let extra = {};
    if (type === 'survey') {
        const d = appState.filteredSubmissions;
        const sat = d.filter(r => getVal(r, 'satisfaction_flag') === 'सन्तुष्ट').length;
        aggregates = {
            total: d.length,
            satisfied: sat,
            unsatisfied: d.length - sat,
            bribeReports: d.filter(r => getVal(r, 'ghus_parera') === 'पर्‍यो').length,
            onTime: d.filter(r => getVal(r, 'kaam_bhayeko') === 'भयो').length
        };
    } else if (type === 'monitoring') {
        const d = appState.filteredMonitorings;
        aggregates = {
            total: d.length,
            charterClear: d.filter(r => r.m_q1 === 'स्पष्ट बुझिने').length,
            staffPresent: d.filter(r => r.m_q10 === 'भेटियो').length,
            brokersObserved: d.filter(r => r.m_q5 === 'देखियो').length
        };
    } else if (type === 'attendance') {
        const d = appState.filteredAttendance;
        aggregates = {
            visits: d.length,
            totalStaff: d.reduce((a, r) => a + parseSafeNumber(getVal(r, 'total_staff')), 0),
            workingStaff: d.reduce((a, r) => a + parseSafeNumber(getVal(r, 'working_staff')), 0),
            flaggedStaff: d.reduce((a, r) => a + (Array.isArray(r.rows) ? r.rows.filter(isCountableAttendanceEntry).length : 0), 0)
        };
    } else {
        const d = appState.filteredProjects;
        aggregates = {
            totalProjects: d.length,
            approvedCost: d.reduce((a, r) => a + Number(r.pm_approved_cost || 0), 0),
            spentAmount: d.reduce((a, r) => a + Number(r.pm_spent_amount || 0), 0),
            avgPhysicalProgress: d.length ? (d.reduce((a, r) => a + Number(r.pm_physical_progress || 0), 0) / d.length).toFixed(1) : 0
        };
        extra.stalled = d.filter(r => Number(r.pm_physical_progress || 0) < 40).slice(0, 5).map(r => r.pm_project_name);
    }

    const requestPayload = { type, aggregates, ...extra };
    try {
        const res = await requestAppsScript({ action: 'analyze', data: requestPayload }, { timeoutMs: 35000 });
        appState.lastAiSummaryPayload = {
            type,
            data: {
                requestPayload,
                parsed: res?.parsed || { summary: res?.raw || '', suggestions: [], kpis: [] },
                raw: res?.raw || '',
                created_at: new Date().toISOString()
            }
        };

        const p = res?.parsed;
        if (content) {
            if (p) {
                content.innerHTML = `
                    <div class="ai-section">
                        <h4>मुख्य निष्कर्ष</h4>
                        <p>${escapeHtml(p.summary || 'सारांश उपलब्ध छैन।')}</p>
                    </div>
                    ${p.suggestions?.length ? `
                        <div class="ai-section">
                            <h4>सुधारका कार्ययोजना र सुझावहरू</h4>
                            <ul>${p.suggestions.map(s => {
                                if (typeof s === 'object' && s !== null) {
                                    return `<li><strong>${escapeHtml(s.action || '')}</strong> ${escapeHtml(s.details || '')} ${s.who ? `(${escapeHtml(s.who)})` : ''}</li>`;
                                }
                                return `<li>${escapeHtml(String(s))}</li>`;
                            }).join('')}</ul>
                        </div>
                    ` : ''}
                    ${p.kpis?.length ? `
                        <div class="ai-section">
                            <h4>प्रमुख अनुगमन सूचकहरू (KPIs)</h4>
                            <ul>${p.kpis.map(k => `<li>${escapeHtml(String(k))}</li>`).join('')}</ul>
                        </div>
                    ` : ''}
                `;
            } else {
                content.innerHTML = `<p>${escapeHtml(res?.error || res?.raw || 'AI प्रतिक्रिया प्राप्त हुन सकेन।')}</p>`;
            }
        }
    } catch {
        if (content) content.innerHTML = `<p class="error-text">AI विश्लेषण अनुरोध असफल भयो। कृपया इन्टरनेट वा Apps Script जाँच गर्नुहोस्।</p>`;
    }
}

async function saveCurrentAiSummary() {
    if (!appState.lastAiSummaryPayload) {
        showToast('सुरक्षित गर्न पहिले AI सारांश तयार गर्नुहोस्।', 'warning');
        return;
    }
    showLoading('AI सारांश सुरक्षित गरिँदैछ...');
    try {
        await requestAppsScript({
            action: 'save_ai_summary',
            type: appState.lastAiSummaryPayload.type,
            data: appState.lastAiSummaryPayload.data
        });
        showToast('AI सारांश Google Sheet मा सुरक्षित गरियो।', 'success');
    } catch {
        showToast('AI सारांश सुरक्षित गर्न सकिएन।', 'error');
    } finally {
        hideLoading();
    }
}
