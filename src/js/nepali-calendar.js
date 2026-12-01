/**
 * Bikram Sambat (BS) Nepali Calendar Utilities & Accessible Date Picker (2080-2090 BS)
 */

export const NEPALI_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];
export const BS_MONTHS = ["बैशाख", "जेठ", "असार", "श्रावण", "भाद्र", "आश्विन", "कार्तिक", "मंसिर", "पौष", "माघ", "फाल्गुन", "चैत्र"];
export const BS_DAYS_NP = ["आइतबार", "सोमबार", "मङ्गलबार", "बुधबार", "बिहीबार", "शुक्रबार", "शनिबार"];
export const NEPALI_PICKER_YEAR_RANGE = { start: 2080, end: 2090 };

export const NEPALI_CALENDAR = {
    daysInMonth: {
        2080: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30],
        2081: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
        2082: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
        2083: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
        2084: [31, 31, 32, 31, 31, 30, 30, 30, 29, 30, 30, 30],
        2085: [31, 32, 31, 32, 30, 31, 30, 30, 29, 30, 30, 30],
        2086: [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30],
        2087: [31, 31, 32, 31, 31, 31, 30, 30, 30, 30, 30, 30],
        2088: [30, 31, 32, 32, 30, 31, 30, 30, 29, 30, 30, 30],
        2089: [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30],
        2090: [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30]
    }
};

export function toNepaliDigits(value) {
    if (value === null || value === undefined) return '';
    return String(value).split('').map(ch => (ch >= '0' && ch <= '9' ? NEPALI_DIGITS[Number(ch)] : ch)).join('');
}

export function fromNepaliDigits(text) {
    if (text === null || text === undefined) return '';
    return String(text).split('').map(ch => {
        const idx = NEPALI_DIGITS.indexOf(ch);
        return idx >= 0 ? String(idx) : ch;
    }).join('');
}

export function getDaysInNepaliMonth(monthIndex, year) {
    if (year && NEPALI_CALENDAR.daysInMonth[year]) {
        return NEPALI_CALENDAR.daysInMonth[year][monthIndex] || 30;
    }
    return 30;
}

export function formatNepaliDateParts(year, month, day) {
    return `${toNepaliDigits(year)} ${BS_MONTHS[month - 1] || BS_MONTHS[0]} ${toNepaliDigits(day)}`;
}

export function parseNepaliDateString(nepStr) {
    if (!nepStr || typeof nepStr !== 'string') return null;
    const trimmed = nepStr.trim();

    // Support ISO YYYY-MM-DD or YYYY/MM/DD (English or Nepali digits)
    const normalizedDigits = fromNepaliDigits(trimmed);
    const isoMatch = normalizedDigits.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
    if (isoMatch) {
        return {
            year: Number(isoMatch[1]),
            month: Number(isoMatch[2]),
            day: Number(isoMatch[3])
        };
    }

    const pieces = trimmed.split(/\s+/);
    if (pieces.length < 3) return null;
    const dayText = pieces.pop();
    const monthName = pieces.pop();
    const yearText = pieces.join(' ');
    const year = Number(fromNepaliDigits(yearText));
    const day = Number(fromNepaliDigits(dayText));
    const month = BS_MONTHS.indexOf(monthName) + 1;
    if (!year || !month || !day) return null;
    return { year, month, day };
}

export function getFormattedNepaliDate(dateStr) {
    if (!dateStr) return '';
    const parsed = parseNepaliDateString(String(dateStr));
    if (!parsed) return String(dateStr);
    return formatNepaliDateParts(parsed.year, parsed.month, parsed.day);
}

export function getStandardDate(nepStr) {
    if (!nepStr) return '';
    const str = String(nepStr).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
    const parsed = parseNepaliDateString(str);
    if (!parsed) return str;
    return `${parsed.year}-${String(parsed.month).padStart(2, '0')}-${String(parsed.day).padStart(2, '0')}`;
}

export function estimateCurrentBsDate(dateObj = new Date()) {
    const anchorAD = new Date(2023, 3, 14); // 2023-04-14 == 2080-01-01 BS
    const msPerDay = 24 * 60 * 60 * 1000;
    const d1 = new Date(dateObj);
    d1.setHours(0, 0, 0, 0);
    anchorAD.setHours(0, 0, 0, 0);
    let remaining = Math.round((d1.getTime() - anchorAD.getTime()) / msPerDay);

    let y = 2080;
    let m = 1;
    let d = 1;

    if (remaining >= 0) {
        while (remaining > 0) {
            const daysInMonth = getDaysInNepaliMonth(m - 1, y);
            if (remaining >= daysInMonth) {
                remaining -= daysInMonth;
                m++;
                if (m > 12) {
                    m = 1;
                    y++;
                }
            } else {
                d += remaining;
                remaining = 0;
            }
        }
    }
    return { year: y, month: m, day: d };
}

export function getTodayNepaliFormatted() {
    const bs = estimateCurrentBsDate();
    return formatNepaliDateParts(bs.year, bs.month, bs.day);
}

export function getFiscalYearRange(fyCode) {
    // e.g. '081/82' -> Shrawan 1, 2081 to Ashadh end, 2082
    const map = {
        '080/81': { from: '2080-04-01', to: '2081-03-31', fromNp: formatNepaliDateParts(2080, 4, 1), toNp: formatNepaliDateParts(2081, 3, getDaysInNepaliMonth(2, 2081)) },
        '081/82': { from: '2081-04-01', to: '2082-03-32', fromNp: formatNepaliDateParts(2081, 4, 1), toNp: formatNepaliDateParts(2082, 3, getDaysInNepaliMonth(2, 2082)) },
        '082/83': { from: '2082-04-01', to: '2083-03-32', fromNp: formatNepaliDateParts(2082, 4, 1), toNp: formatNepaliDateParts(2083, 3, getDaysInNepaliMonth(2, 2083)) },
        '083/84': { from: '2083-04-01', to: '2084-03-32', fromNp: formatNepaliDateParts(2083, 4, 1), toNp: formatNepaliDateParts(2084, 3, getDaysInNepaliMonth(2, 2084)) }
    };
    return map[fyCode] || null;
}

// Shared Nepali BS Date Picker Popover
let currentPickerInput = null;

function ensurePickerEl() {
    let overlay = document.getElementById('nepaliPickerOverlay');
    if (overlay) return overlay;

    overlay = document.createElement('div');
    overlay.id = 'nepaliPickerOverlay';
    overlay.className = 'nepali-picker-popover';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-label', 'नेपाली मिति छान्नुहोस्');
    overlay.style.display = 'none';
    overlay.innerHTML = `
        <div class="nepali-picker-header">
            <span>नेपाली मिति छान्नुहोस् (वि.सं.)</span>
            <button type="button" class="btn-icon-sm" id="nepaliPickerTodayBtn" title="आजको मिति">आज</button>
        </div>
        <div class="nepali-picker-selects">
            <select id="nepaliPickerYear" aria-label="वर्ष"></select>
            <select id="nepaliPickerMonth" aria-label="महिना"></select>
            <select id="nepaliPickerDay" aria-label="गते"></select>
        </div>
        <div class="nepali-picker-actions">
            <button type="button" class="btn btn-secondary btn-sm" id="nepaliPickerClear">खाली</button>
            <button type="button" class="btn btn-secondary btn-sm" id="nepaliPickerCancel">रद्द</button>
            <button type="button" class="btn btn-primary btn-sm" id="nepaliPickerApply">छान्नुहोस्</button>
        </div>
    `;
    overlay.addEventListener('click', e => e.stopPropagation());
    document.body.appendChild(overlay);
    return overlay;
}

function updateDaySelect(overlay, preferredDay = null) {
    const year = Number(overlay.querySelector('#nepaliPickerYear').value);
    const month = Number(overlay.querySelector('#nepaliPickerMonth').value);
    const daySelect = overlay.querySelector('#nepaliPickerDay');
    const prevDay = preferredDay ?? (Number(daySelect.value) || 1);
    const maxDays = getDaysInNepaliMonth(month - 1, year);

    daySelect.innerHTML = '';
    for (let d = 1; d <= maxDays; d++) {
        const opt = document.createElement('option');
        opt.value = String(d);
        opt.textContent = toNepaliDigits(d);
        daySelect.appendChild(opt);
    }
    daySelect.value = String(Math.min(prevDay, maxDays));
}

export function hideNepaliDatePicker() {
    const overlay = document.getElementById('nepaliPickerOverlay');
    if (overlay) overlay.style.display = 'none';
    currentPickerInput = null;
}

export function showNepaliDatePicker(input) {
    if (!input) return;
    currentPickerInput = input;
    const overlay = ensurePickerEl();

    const yearSelect = overlay.querySelector('#nepaliPickerYear');
    const monthSelect = overlay.querySelector('#nepaliPickerMonth');

    if (!yearSelect.options.length) {
        for (let y = NEPALI_PICKER_YEAR_RANGE.start; y <= NEPALI_PICKER_YEAR_RANGE.end; y++) {
            const opt = document.createElement('option');
            opt.value = String(y);
            opt.textContent = toNepaliDigits(y);
            yearSelect.appendChild(opt);
        }
    }
    if (!monthSelect.options.length) {
        BS_MONTHS.forEach((name, idx) => {
            const opt = document.createElement('option');
            opt.value = String(idx + 1);
            opt.textContent = name;
            monthSelect.appendChild(opt);
        });
    }

    const current = parseNepaliDateString(input.value) || estimateCurrentBsDate();
    const clampedYear = Math.min(NEPALI_PICKER_YEAR_RANGE.end, Math.max(NEPALI_PICKER_YEAR_RANGE.start, current.year));
    yearSelect.value = String(clampedYear);
    monthSelect.value = String(current.month);
    updateDaySelect(overlay, current.day);

    yearSelect.onchange = () => updateDaySelect(overlay);
    monthSelect.onchange = () => updateDaySelect(overlay);

    overlay.querySelector('#nepaliPickerTodayBtn').onclick = () => {
        const t = estimateCurrentBsDate();
        yearSelect.value = String(Math.min(NEPALI_PICKER_YEAR_RANGE.end, Math.max(NEPALI_PICKER_YEAR_RANGE.start, t.year)));
        monthSelect.value = String(t.month);
        updateDaySelect(overlay, t.day);
    };

    overlay.querySelector('#nepaliPickerApply').onclick = () => {
        if (!currentPickerInput) return;
        const y = Number(yearSelect.value);
        const m = Number(monthSelect.value);
        const d = Number(overlay.querySelector('#nepaliPickerDay').value);
        currentPickerInput.value = formatNepaliDateParts(y, m, d);
        currentPickerInput.dispatchEvent(new Event('change', { bubbles: true }));
        currentPickerInput.dispatchEvent(new Event('input', { bubbles: true }));
        hideNepaliDatePicker();
    };

    overlay.querySelector('#nepaliPickerClear').onclick = () => {
        if (!currentPickerInput) return;
        currentPickerInput.value = '';
        currentPickerInput.dispatchEvent(new Event('change', { bubbles: true }));
        currentPickerInput.dispatchEvent(new Event('input', { bubbles: true }));
        hideNepaliDatePicker();
    };

    overlay.querySelector('#nepaliPickerCancel').onclick = hideNepaliDatePicker;

    // Position safely inside viewport
    overlay.style.display = 'block';
    const rect = input.getBoundingClientRect();
    const popRect = overlay.getBoundingClientRect();
    let top = rect.bottom + 6;
    let left = rect.left;
    if (top + popRect.height > window.innerHeight - 12) {
        top = Math.max(12, rect.top - popRect.height - 6);
    }
    if (left + popRect.width > window.innerWidth - 12) {
        left = Math.max(12, window.innerWidth - popRect.width - 12);
    }
    overlay.style.top = `${top}px`;
    overlay.style.left = `${left}px`;
}

let pickerGlobalListenerBound = false;
export function initNepaliDatePickers(root = document) {
    const inputs = root.querySelectorAll('.nepali-date-input');
    inputs.forEach(input => {
        if (input.dataset.bsPickerBound) return;
        input.dataset.bsPickerBound = '1';
        input.addEventListener('focus', () => showNepaliDatePicker(input));
        input.addEventListener('click', (e) => {
            e.stopPropagation();
            showNepaliDatePicker(input);
        });
    });

    if (!pickerGlobalListenerBound) {
        pickerGlobalListenerBound = true;
        document.addEventListener('click', (e) => {
            const overlay = document.getElementById('nepaliPickerOverlay');
            if (!overlay || overlay.style.display === 'none') return;
            if (currentPickerInput && (e.target === currentPickerInput || currentPickerInput.contains(e.target))) return;
            if (overlay.contains(e.target)) return;
            hideNepaliDatePicker();
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') hideNepaliDatePicker();
        });
    }
}
