// =========================================================================
// 🤖 VAIMUP AUTONOMOUS AGENT v3.6 - MULTI-PROVIDER HIGH-SPEED ENGINE
// Supporto Nativo: GROQ (LPU <0.8s) | GOOGLE (Flash-Lite) | OPENROUTER
// =========================================================================

if (!window._aiChatHistory) {
    window._aiChatHistory = [];
}

if (!window._aiAgentContext) {
    window._aiAgentContext = {
        lastCustomer: null,
        lastCustomerId: null,
        lastAppointmentId: null,
        lastAppointment: null,
        pendingAction: null
    };
}

if (!window._aiBlockedModels) window._aiBlockedModels = new Set();
if (!window._aiShortCache) window._aiShortCache = new Map();
const AI_READ_CACHE_TTL_MS = 20000;
const AI_FETCH_TIMEOUT_MS = 8000; // 8s timeout massimo

function invalidateAiReadCache() {
    if (window._aiShortCache) window._aiShortCache.clear();
}

async function cachedGetAll(table) {
    const now = Date.now();
    const cached = window._aiShortCache.get(table);
    if (cached && (now - cached.ts) < AI_READ_CACHE_TTL_MS) {
        return cached.data;
    }
    const data = await window.universalQuery({ action: 'GET_ALL', table }) || [];
    window._aiShortCache.set(table, { ts: now, data });
    return data;
}

// -------------------------------------------------------------------------
// 1. KNOWLEDGE BASE OPERATIVA & GUIDE PROCEDURALI
// -------------------------------------------------------------------------
window.VAIMUP_APP_MANUAL = `FUNZIONALITÀ VAIMUP (PERCORSI):
- Storno vendita: "📈 Report Vendite" -> pulsante rosso "Storna" (ripristina FIFO e consumabili; non eseguibile da chat).
- Carico FIFO: "📦 Magazzino Prodotti" -> "⚡ Scan & Carico" (barcode/camera) o icona "📦" su riga prodotto.
- Prezzi e consumabili: listini storici in price_history (inventory non ha colonna price su cloud); icona "📦" su "✂️ Listino Servizi".
- Pacchetti/Carnet: "🎁 Pacchetti & Carnet" -> vendita/rate in Cassa POS -> riscatto seduta a €0.00 in Agenda.
- Spazi Coworking: "🏢 Spazi & Coworking" (blocco atomico anti-overbooking, privacy GDPR).
- Stampa & Social: "🖨️ Stampa & Listini" (A4/A5/A3/50x70, QR) e "📱 Social Content Studio".
- Booking Online 24/7: "⚙️ Configurazione" -> "🌐 Booking & Broadcast" (?book=SALON_ID, senza app).
- Migrazione & Turni: "🚀 Migrazione Dati" (CSV/Excel/Treatwell/Fresha) e "🕒 Orari & Turni Staff".`;

function getDeterministicAppGuide(query) {
    const q = (query || '').toLowerCase().trim();
    const isHowTo = q.startsWith('come ') || q.includes('come si') || q.includes('come faccio') || q.includes('dove ') || q.includes('guida');
    if (!isHowTo) return null;

    if (q.includes('storn') || (q.includes('annulla') && q.includes('vendit')) || (q.includes('cancella') && q.includes('scontrin'))) {
        return `🛒 <b>Guida Ufficiale: Come Effettuare uno Storno di Cassa</b><br><br>` +
            `1. Nel menu laterale apri <b>"📈 Report Vendite"</b>.<br>` +
            `2. Filtra la vendita (Data, Cliente o Prodotto).<br>` +
            `3. Clicca su <b>"Storna"</b> a destra e conferma.<br><br>` +
            `✨ Ripristina automaticamente giacenze, lotti FIFO e ricalcola il bilancio.`;
    }

    if (q.includes('carico') && (q.includes('magazzino') || q.includes('merce') || q.includes('fifo') || q.includes('prodotto'))) {
        return `📦 <b>Guida Ufficiale: Carico Merce con Lotti FIFO</b><br><br>` +
            `1. Apri <b>"📦 Magazzino Prodotti"</b>.<br>` +
            `2. Clicca <b>"⚡ Scan & Carico"</b> oppure l'icona <b>"📦"</b> sulla riga del prodotto.<br>` +
            `3. Inserisci quantità e costo totale e conferma.<br><br>` +
            `✨ Registra il lotto FIFO storico e la spesa a bilancio.`;
    }

    return null;
}
window.getDeterministicAppGuide = getDeterministicAppGuide;

// -------------------------------------------------------------------------
// 2. UTILITY TEMPORALI, FORMATTAZIONE E CONTESTO
// -------------------------------------------------------------------------
const ITALIAN_DAYS = ["Domenica", "Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato"];

function getActiveSalonId() {
    if (typeof currentUser !== 'undefined' && currentUser && currentUser.salon_id) {
        return String(currentUser.salon_id).trim();
    }
    return 'SALON_001';
}

function getTodayYmd() {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function resolveNaturalDate(dateInput) {
    if (!dateInput) return getTodayYmd();
    const clean = String(dateInput).toLowerCase().trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;

    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const toYmd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

    if (clean.includes('dopodomani') || clean.includes('dopo domani')) {
        const d = new Date(now);
        d.setDate(d.getDate() + 2);
        return toYmd(d);
    }
    if (clean.includes('domani')) {
        const d = new Date(now);
        d.setDate(d.getDate() + 1);
        return toYmd(d);
    }
    if (clean.includes('ieri')) {
        const d = new Date(now);
        d.setDate(d.getDate() - 1);
        return toYmd(d);
    }
    if (clean.includes('oggi') || clean.includes('stasera')) {
        return toYmd(now);
    }

    const slashMatch = clean.match(/^(\d{1,2})[\/\-\.](\d{1,2})(?:[\/\-\.](\d{2,4}))?$/);
    if (slashMatch) {
        const day = parseInt(slashMatch[1], 10);
        const month = parseInt(slashMatch[2], 10);
        let year = slashMatch[3] ? parseInt(slashMatch[3], 10) : now.getFullYear();
        if (year < 100) year += 2000;
        return `${year}-${pad(month)}-${pad(day)}`;
    }
    return clean;
}
window.resolveNaturalDate = resolveNaturalDate;

function resolveNaturalTime(timeInput) {
    if (!timeInput) return null;
    const clean = String(timeInput).trim();
    if (/^\d{1,2}$/.test(clean)) {
        const h = Math.min(Math.max(parseInt(clean, 10), 0), 23);
        return `${String(h).padStart(2, '0')}:00`;
    }
    const match = clean.match(/([0-1]?[0-9]|2[0-3])[:.]([0-5][0-9])/);
    if (match) {
        return `${String(parseInt(match[1], 10)).padStart(2, '0')}:${match[2]}`;
    }
    return null;
}
window.resolveNaturalTime = resolveNaturalTime;

function addMinutesToTime(hhmm, minutesToAdd) {
    const clean = resolveNaturalTime(hhmm) || '09:00';
    const [h, m] = clean.split(':').map(Number);
    const total = Math.min((h * 60 + m) + (parseInt(minutesToAdd, 10) || 60), 23 * 60 + 59);
    return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function diffTimeMinutes(startStr, endStr) {
    const s = resolveNaturalTime(startStr);
    const e = resolveNaturalTime(endStr);
    if (!s || !e) return 60;
    const [sH, sM] = s.split(':').map(Number);
    const [eH, eM] = e.split(':').map(Number);
    const diff = (eH * 60 + eM) - (sH * 60 + sM);
    return diff > 0 ? diff : 60;
}

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function formatAiMarkdownToHtml(text) {
    if (!text) return '';
    let out = String(text).trim();
    out = out.replace(/```[\s\S]*?```/g, (block) => {
        const inner = block.replace(/^```[a-z]*\n?/i, '').replace(/```$/, '');
        return `<code style="display:block;background:#f1f5f9;padding:8px;border-radius:6px;font-size:11.5px;">${escapeHtml(inner)}</code>`;
    });
    out = out.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
    out = out.replace(/(^|[^*])\*([^*]+?)\*(?!\*)/g, '$1<i>$2</i>');
    out = out.replace(/`([^`]+?)`/g, '<code style="background:#f1f5f9;padding:1px 5px;border-radius:4px;font-size:11.5px;">$1</code>');
    out = out.replace(/^###\s+(.+)$/gm, '<b style="font-size:14px;color:#4338ca;">$1</b>');
    out = out.replace(/^##\s+(.+)$/gm, '<b style="font-size:14.5px;color:#1e1b4b;">$1</b>');
    return out;
}

function updateLiveLoaderStatus(statusText) {
    const loaders = document.querySelectorAll('[id^="ai-loader-"], [id^="drawer-loader-"]');
    loaders.forEach(el => {
        el.innerHTML = `🤖 <i>${escapeHtml(statusText)}</i>`;
    });
}

function getCleanPersistedHistory() {
    if (!Array.isArray(window._aiChatHistory)) window._aiChatHistory = [];
    const clean = [];
    for (const msg of window._aiChatHistory) {
        if (!msg || typeof msg.content !== 'string') continue;
        const text = msg.content.trim();
        if (!text) continue;
        const role = (msg.role === 'model' || msg.role === 'assistant') ? 'model' : 'user';
        if (clean.length > 0 && clean[clean.length - 1].role === role) {
            clean[clean.length - 1].content += '\n\n' + text;
        } else {
            clean.push({ role, content: text });
        }
    }
    let sliced = clean.slice(-4); // Mantieni solo gli ultimi 4 turni
    while (sliced.length > 0 && sliced[0].role !== 'user') {
        sliced.shift();
    }
    window._aiChatHistory = sliced;
    return sliced;
}

function clearAiChatHistory() {
    window._aiChatHistory = [];
    window._aiAgentContext.pendingAction = null;
    invalidateAiReadCache();
}
window.clearAiChatHistory = clearAiChatHistory;

// -------------------------------------------------------------------------
// 3. RECUPERO CHIAVE IA SILENZIOSO
// -------------------------------------------------------------------------
async function getOrLoadAiApiKey() {
    if (window._runtimeAiKey && window._runtimeAiKey.length > 15 && !window._runtimeAiKey.includes("INSERISCI")) {
        return window._runtimeAiKey;
    }
    if (typeof loadSecureAiKey === 'function') {
        const key = await loadSecureAiKey();
        if (key && key.length > 15 && !key.includes("INSERISCI")) return key;
    }
    return null;
}
window.getOrLoadAiApiKey = getOrLoadAiApiKey;

// -------------------------------------------------------------------------
// 4. DATA DICTIONARY E META-TOOL DECLARATIONS
// -------------------------------------------------------------------------
const READABLE_TABLES = [
    'users', 'customers', 'inventory', 'price_history', 'stock_lots',
    'appointments', 'operator_schedules', 'sales', 'sale_items', 'expenses',
    'suppliers', 'product_suppliers', 'supplier_settlements', 'service_consumables',
    'packages_config', 'package_items', 'customer_packages',
    'shared_workstations', 'workstation_bookings', 'message_logs', 'settings'
];

const WRITABLE_TABLES = [
    'appointments', 'customers', 'inventory', 'expenses', 'suppliers',
    'service_consumables', 'packages_config', 'package_items',
    'shared_workstations', 'workstation_bookings', 'operator_schedules',
    'price_history', 'settings'
];

const PROTECTED_SETTING_KEYS = ['gemini', 'openrouter', 'groq', 'api_key', 'ai_key', 'secret', 'token', 'subscription_tier', 'enabled_modules'];

function isProtectedSettingKey(key) {
    const k = String(key || '').toLowerCase();
    return PROTECTED_SETTING_KEYS.some(p => k.includes(p));
}

const GEMINI_FUNCTION_DECLARATIONS = [
    {
        name: "query_data",
        description: "Interroga qualsiasi tabella del database locale del salone. Supporta filtri, ricerca fuzzy, date, ordinamento e aggregazioni (count, sum, avg, min, max, group_by).",
        parameters: {
            type: "OBJECT",
            properties: {
                table: { type: "STRING", enum: READABLE_TABLES },
                search_text: { type: "STRING" },
                date_from: { type: "STRING", description: "YYYY-MM-DD" },
                date_to: { type: "STRING", description: "YYYY-MM-DD" },
                exclude_blocks: { type: "BOOLEAN" },
                enrich_prices: { type: "BOOLEAN" },
                filters: {
                    type: "ARRAY",
                    items: {
                        type: "OBJECT",
                        properties: {
                            field: { type: "STRING" },
                            op: { type: "STRING", enum: ["eq", "neq", "gt", "gte", "lt", "lte", "contains", "starts_with", "fuzzy_name", "in"] },
                            value: { type: "STRING" }
                        },
                        required: ["field", "op", "value"]
                    }
                },
                order_by: { type: "STRING" },
                order_dir: { type: "STRING", enum: ["asc", "desc"] },
                limit: { type: "INTEGER" },
                aggregation: {
                    type: "OBJECT",
                    properties: {
                        group_by: { type: "STRING" },
                        metric: { type: "STRING", enum: ["count", "sum", "avg", "min", "max"] },
                        metric_field: { type: "STRING" }
                    },
                    required: ["metric"]
                }
            },
            required: ["table"]
        }
    },
    {
        name: "run_business_analytics",
        description: "Esegue analisi ufficiali (margini reali, volumi, RFM, cross-selling, bilancio mensile, report vendite, stagionalità) e simulazioni What-If (WHAT_IF_BULK_PURCHASE per analisi acquisti/prezzi fornitore, WHAT_IF_PRICE_CHANGE, WHAT_IF_BREAK_EVEN, WHAT_IF_STAFF_SATURATION).",
        parameters: {
            type: "OBJECT",
            properties: {
                analysis_type: {
                    type: "STRING",
                    enum: [
                        "GET_MARGIN_INSIGHTS", "GET_VOLUME_INSIGHTS", "GET_MONTHLY_BALANCE",
                        "GET_SEASONAL_INSIGHTS", "GET_CROSS_SELLING", "GET_RFM_ANALYSIS",
                        "GET_SALES_REPORT", "GET_CUSTOMER_INSIGHTS", "GET_CURRENT_PRICE",
                        "GET_HISTORY", "GET_CONSUMABLES_BY_SERVICE", "WHAT_IF_PRICE_CHANGE",
                        "WHAT_IF_BULK_PURCHASE", "WHAT_IF_BREAK_EVEN", "WHAT_IF_STAFF_SATURATION"
                    ]
                },
                start_date: { type: "STRING" },
                end_date: { type: "STRING" },
                name_filter: { type: "STRING" },
                target_id: { type: "STRING" },
                what_if_target: { type: "STRING" },
                what_if_value: { type: "NUMBER" },
                what_if_unit: { type: "STRING", enum: ["percent", "euro"] },
                margin_threshold_pct: { type: "NUMBER" }
            },
            required: ["analysis_type"]
        }
    },
    {
        name: "check_scheduling_constraints",
        description: "Verifica turni lavorativi, pause pranzo, chiusure/ferie e sovrapposizioni agenda. Usalo solo se l'utente chiede esplicitamente di verificare slot liberi senza fissare l'appuntamento.",
        parameters: {
            type: "OBJECT",
            properties: {
                date: { type: "STRING" },
                start_time: { type: "STRING" },
                end_time: { type: "STRING" },
                operator: { type: "STRING" },
                workstation_id: { type: "STRING" },
                exclude_appointment_id: { type: "STRING" }
            },
            required: ["date", "start_time"]
        }
    },
    {
        name: "propose_write_operation",
        description: "Prepara (SENZA eseguire subito) INSERT, UPDATE o DELETE con conferma HITL. Per INSERT su appointments risolve automaticamente cliente, prezzo, durata e verifica vincoli in 1 solo passaggio rapido.",
        parameters: {
            type: "OBJECT",
            properties: {
                action: { type: "STRING", enum: ["INSERT", "UPDATE", "DELETE"] },
                table: { type: "STRING", enum: WRITABLE_TABLES },
                record_id: { type: "STRING" },
                fields_json: { type: "STRING" },
                reason: { type: "STRING" }
            },
            required: ["action", "table"]
        }
    }
];

// -------------------------------------------------------------------------
// 5. IMPLEMENTAZIONE DETERMINISTICA DEI META-TOOL (COMPATTI)
// -------------------------------------------------------------------------
function parseLooseScalar(valStr) {
    if (valStr === null || valStr === undefined) return '';
    const s = String(valStr).trim();
    if (s === 'true') return true;
    if (s === 'false') return false;
    if (s !== '' && !isNaN(Number(s))) return Number(s);
    return s;
}

function getRecordDateStr(table, row) {
    if (!row) return '';
    if (row.date) return String(row.date).substring(0, 10);
    if (table === 'message_logs' && row.sent_at) return String(row.sent_at).substring(0, 10);
    if (table === 'stock_lots' && row.created_at) return String(row.created_at).substring(0, 10);
    if (table === 'price_history' && row.date_from) return String(row.date_from).substring(0, 10);
    if (table === 'customer_packages' && row.expiry_date) return String(row.expiry_date).substring(0, 10);
    if (row.updated_at) return String(row.updated_at).substring(0, 10);
    return '';
}

function fuzzyTokensMatch(haystack, query) {
    if (!query) return true;
    const cleanQ = String(query).toLowerCase().replace(/⭐\s*\[preview\]/gi, '').trim();
    const tokens = cleanQ.split(/\s+/).filter(t => t.length > 0);
    if (tokens.length === 0) return true;
    const cleanHay = String(haystack || '').toLowerCase();
    return tokens.every(tok => cleanHay.includes(tok));
}

function buildSearchableTextForRow(table, row, customersMap) {
    if (table === 'customers') return `${row.first_name || ''} ${row.last_name || ''} ${row.phone || ''} ${row.email || ''} ${row.notes || ''}`;
    if (table === 'appointments') return `${row.cust_name || ''} ${row.service || ''} ${row.assigned_user || ''} ${row.notes || ''} ${row.date || ''} ${row.time || ''}`;
    if (table === 'inventory') return `${row.name || ''} ${row.type || ''} ${row.model || ''} ${row.barcode || ''} ${row.size || ''}`;
    if (table === 'stock_lots') return `${row.product_name || ''} ${row.product_id || ''} ${row.created_at || ''}`;
    if (table === 'sales') return `${customersMap.get(String(row.cust_id || '').trim()) || row.cust_id || ''} ${row.payment_method || ''} ${row.created_by || ''} ${row.date || ''}`;
    if (table === 'sale_items') return `${row.item_name || ''}`;
    if (table === 'expenses') return `${row.description || ''} ${row.date || ''}`;
    if (table === 'suppliers') return `${row.name || ''} ${row.contact_person || ''} ${row.phone || ''} ${row.email || ''}`;
    return JSON.stringify(row);
}

function matchFilterCondition(rowVal, op, targetValStr) {
    if (op === 'in') {
        const parts = String(targetValStr).split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
        return parts.includes(String(rowVal ?? '').trim().toLowerCase());
    }
    if (op === 'contains') return String(rowVal ?? '').toLowerCase().includes(String(targetValStr ?? '').toLowerCase());
    if (op === 'starts_with') return String(rowVal ?? '').toLowerCase().startsWith(String(targetValStr ?? '').toLowerCase());
    if (op === 'fuzzy_name') return fuzzyTokensMatch(String(rowVal ?? ''), String(targetValStr ?? ''));

    const parsedTarget = parseLooseScalar(targetValStr);
    const rvNum = (rowVal !== null && rowVal !== undefined && rowVal !== '' && !isNaN(Number(rowVal))) ? Number(rowVal) : null;
    const tvNum = (typeof parsedTarget === 'number') ? parsedTarget : null;

    if (op === 'eq') {
        if (typeof parsedTarget === 'boolean') return (rowVal === true || rowVal === 1 || rowVal === '1' || rowVal === 'true') === parsedTarget;
        if (rvNum !== null && tvNum !== null) return rvNum === tvNum;
        return String(rowVal ?? '').trim().toLowerCase() === String(targetValStr ?? '').trim().toLowerCase();
    }
    if (op === 'neq') return !matchFilterCondition(rowVal, 'eq', targetValStr);
    if (rvNum !== null && tvNum !== null) {
        if (op === 'gt') return rvNum > tvNum;
        if (op === 'gte') return rvNum >= tvNum;
        if (op === 'lt') return rvNum < tvNum;
        if (op === 'lte') return rvNum <= tvNum;
    } else {
        const a = String(rowVal ?? '').toLowerCase();
        const b = String(targetValStr ?? '').toLowerCase();
        if (op === 'gt') return a > b;
        if (op === 'gte') return a >= b;
        if (op === 'lt') return a < b;
        if (op === 'lte') return a <= b;
    }
    return false;
}

async function getEnrichedInventoryData() {
    if (window._aiShortCache && window._aiShortCache.has('__enriched_inventory')) {
        return window._aiShortCache.get('__enriched_inventory');
    }

    const [inventory, priceHistory, stockLots, suppliers] = await Promise.all([
        cachedGetAll('inventory'),
        cachedGetAll('price_history'),
        cachedGetAll('stock_lots'),
        cachedGetAll('suppliers')
    ]);

    const nowIso = new Date().toISOString();
    const suppMap = new Map(suppliers.map(s => [String(s.id), s.name]));

    const enriched = inventory.map(item => {
        const itemPh = priceHistory.filter(ph => String(ph.product_id) === String(item.id));
        let activePh = itemPh.find(ph => {
            const from = ph.date_from || '1900-01-01T00:00:00.000Z';
            const to = ph.date_to || '9999-12-31T23:59:59.999Z';
            return nowIso >= from && nowIso <= to;
        });
        if (!activePh && itemPh.length > 0) {
            itemPh.sort((a, b) => String(b.date_from || '').localeCompare(String(a.date_from || '')));
            activePh = itemPh[0];
        }

        const prodLots = stockLots.filter(l => String(l.product_id) === String(item.id));
        const lotsRemaining = prodLots.reduce((acc, l) => acc + (parseFloat(l.qty_remaining) || 0), 0);
        const realStock = (item.type === 'prodotto' && prodLots.length > 0) ? lotsRemaining : (parseFloat(item.stock) || 0);

        return {
            id: item.id,
            name: item.name,
            type: item.type,
            model: item.model || null,
            barcode: item.barcode || null,
            current_price: activePh ? (parseFloat(activePh.price) || 0) : 0,
            current_cost: activePh ? (parseFloat(activePh.cost) || 0) : 0,
            real_stock: realStock,
            duration_minutes: item.duration_minutes || null,
            supplier_name: item.supplier_id ? (suppMap.get(String(item.supplier_id)) || null) : null
        };
    });

    if (window._aiShortCache) window._aiShortCache.set('__enriched_inventory', enriched);
    return enriched;
}

function compactRecordForLLM(table, r) {
    if (table === 'appointments') {
        return { id: r.id, cust_name: r.cust_name, date: r.date, time: r.time, end_time: r.end_time, service: r.service, price: r.price, operator: r.assigned_user };
    }
    if (table === 'customers') {
        return { id: r.id, name: r.full_name || `${r.first_name || ''} ${r.last_name || ''}`.trim(), phone: r.phone, notes: r.notes || null };
    }
    if (table === 'stock_lots') {
        return { product: r.product_name, date: r.created_at ? r.created_at.substring(0, 10) : '', qty: r.initial_qty, unit_cost: r.unit_cost, total_cost: r.total_lot_cost };
    }
    if (table === 'sales') {
        return { id: r.id, date: r.date, total: r.total, customer: r.customer_name, seller: r.created_by };
    }
    if (table === 'expenses') {
        return { id: r.id, date: r.date, desc: r.description, amount: r.amount };
    }
    return r;
}

async function metaTool_query_data(params = {}) {
    const table = String(params.table || '').trim();
    if (!READABLE_TABLES.includes(table)) {
        return { error: `Tabella "${table}" non riconosciuta.` };
    }

    let rows = [];
    if (table === 'inventory' && params.enrich_prices !== false) {
        rows = await getEnrichedInventoryData();
    } else if (table === 'stock_lots') {
        const [lots, inventory] = await Promise.all([cachedGetAll('stock_lots'), cachedGetAll('inventory')]);
        const invMap = new Map(inventory.map(i => [String(i.id), i]));
        rows = lots.map(l => {
            const initQty = parseFloat(l.initial_qty) || 0;
            const unitCost = parseFloat(l.unit_cost) || 0;
            const prod = invMap.get(String(l.product_id));
            return {
                ...l,
                product_name: prod ? prod.name : 'Prodotto',
                total_lot_cost: Number((initQty * unitCost).toFixed(2))
            };
        });
    } else {
        rows = await cachedGetAll(table);
    }

    if (table === 'users') {
        rows = rows.map(u => ({ id: u.id, username: u.username, role: u.role, color: u.color }));
    } else if (table === 'settings') {
        rows = rows.filter(s => !isProtectedSettingKey(s.key));
    }

    if (table === 'appointments' && params.exclude_blocks !== false) {
        rows = rows.filter(a => {
            const cust = String(a.cust_name || '').toLowerCase();
            const srv = String(a.service || '').toLowerCase();
            return !(cust.includes('pausa') || cust.includes('pranzo') || srv.includes('pausa') || srv.includes('pranzo') ||
                     cust.includes('chiusura') || cust.includes('ferie') || srv.includes('chiusura') || srv.includes('ferie'));
        });
    }

    let customersMap = new Map();
    if (table === 'sales' || (table === 'appointments' && params.search_text)) {
        const custs = await cachedGetAll('customers');
        custs.forEach(c => customersMap.set(String(c.id).trim(), `${c.first_name || ''} ${c.last_name || ''}`.trim()));
    }

    if (table === 'customers') {
        rows = rows.map(c => ({ ...c, full_name: `${c.first_name || ''} ${c.last_name || ''}`.trim() }));
    } else if (table === 'sales') {
        rows = rows.map(s => ({
            ...s,
            customer_name: customersMap.get(String(s.cust_id || '').trim()) || (s.cust_id === 'CLIENTE_STORICO' ? 'Storico' : 'Occasionale')
        }));
    }

    const dateFrom = params.date_from ? resolveNaturalDate(params.date_from) : '';
    const dateTo = params.date_to ? resolveNaturalDate(params.date_to) : '';
    if (dateFrom || dateTo) {
        rows = rows.filter(r => {
            const d = getRecordDateStr(table, r);
            if (!d) return false;
            if (dateFrom && d < dateFrom) return false;
            if (dateTo && d > dateTo) return false;
            return true;
        });
    }

    if (params.search_text && String(params.search_text).trim() !== '') {
        const q = String(params.search_text).trim();
        rows = rows.filter(r => fuzzyTokensMatch(buildSearchableTextForRow(table, r, customersMap), q));
    }

    if (Array.isArray(params.filters) && params.filters.length > 0) {
        rows = rows.filter(r => params.filters.every(f => (!f || !f.field || !f.op) ? true : matchFilterCondition(r[f.field], f.op, f.value)));
    }

    if (params.aggregation && params.aggregation.metric) {
        const agg = params.aggregation;
        const metric = agg.metric;
        const metricField = agg.metric_field || (table === 'sales' ? 'total' : (table === 'expenses' ? 'amount' : (table === 'stock_lots' ? 'total_lot_cost' : 'price')));
        const groupBy = agg.group_by || 'ALL';

        const buckets = new Map();
        const getGroupKey = (row) => {
            if (!groupBy || groupBy === 'ALL') return 'TOTALE';
            if (groupBy === 'day_of_week') {
                const dStr = getRecordDateStr(table, row);
                if (!dStr) return 'N/D';
                const dObj = new Date(dStr + 'T00:00:00');
                return isNaN(dObj.getTime()) ? 'N/D' : ITALIAN_DAYS[dObj.getDay()];
            }
            if (groupBy === 'month') {
                const dStr = getRecordDateStr(table, row);
                return dStr ? dStr.substring(0, 7) : 'N/D';
            }
            if (groupBy === 'hour') {
                const tStr = String(row.time || '').substring(0, 2);
                return tStr ? `${tStr}:00` : 'N/D';
            }
            const rawVal = row[groupBy];
            return (rawVal !== undefined && rawVal !== null && String(rawVal).trim() !== '') ? String(rawVal) : 'N/D';
        };

        let overallCount = 0, overallSum = 0;
        for (const r of rows) {
            const key = getGroupKey(r);
            if (!buckets.has(key)) buckets.set(key, { key, count: 0, sum: 0 });
            const b = buckets.get(key);
            const num = parseFloat(r[metricField]) || 0;
            b.count += 1; b.sum += num;
            overallCount += 1; overallSum += num;
        }

        const groups = Array.from(buckets.values()).map(b => ({
            group: b.key,
            count: b.count,
            sum: Number(b.sum.toFixed(2)),
            avg: b.count > 0 ? Number((b.sum / b.count).toFixed(2)) : 0
        })).sort((a, b) => b.sum - a.sum);

        return {
            table, total_matched: rows.length, metric, group_by: groupBy,
            total_sum: Number(overallSum.toFixed(2)),
            total_avg: overallCount > 0 ? Number((overallSum / overallCount).toFixed(2)) : 0,
            groups: groups.slice(0, 20)
        };
    }

    const orderBy = params.order_by || (table === 'appointments' || table === 'sales' || table === 'expenses' ? 'date' : null);
    const orderDir = params.order_dir || (table === 'appointments' ? 'asc' : 'desc');
    if (orderBy) {
        rows.sort((a, b) => {
            const va = a[orderBy], vb = b[orderBy];
            let cmp = (typeof va === 'number' && typeof vb === 'number')
                ? (va - vb)
                : (String(va ?? '') + (orderBy === 'date' && a.time ? ` ${a.time}` : '')).localeCompare(String(vb ?? '') + (orderBy === 'date' && b.time ? ` ${b.time}` : ''));
            return orderDir === 'desc' ? -cmp : cmp;
        });
    }

    const limit = Math.min(Math.max(parseInt(params.limit, 10) || 15, 1), 35);
    const sliced = rows.slice(0, limit).map(r => compactRecordForLLM(table, r));

    if (table === 'customers' && sliced.length === 1) {
        window._aiAgentContext.lastCustomer = sliced[0].name;
        window._aiAgentContext.lastCustomerId = sliced[0].id;
    } else if (table === 'appointments' && params.search_text && sliced.length > 0) {
        window._aiAgentContext.lastCustomer = sliced[0].cust_name;
        if (sliced.length === 1) {
            window._aiAgentContext.lastAppointment = sliced[0];
            window._aiAgentContext.lastAppointmentId = sliced[0].id;
        }
    }

    return { table, total_matched: rows.length, returned: sliced.length, records: sliced };
}

async function metaTool_run_business_analytics(params = {}) {
    const type = String(params.analysis_type || '').trim();
    const startDate = params.start_date ? resolveNaturalDate(params.start_date) : '1900-01-01';
    const endDate = params.end_date ? resolveNaturalDate(params.end_date) : '2099-12-31';

    if (type === 'GET_MARGIN_INSIGHTS') {
        const raw = await window.universalQuery({ action: 'GET_MARGIN_INSIGHTS', data: { startDate, endDate } }) || [];
        const enriched = raw.map(m => ({
            item: m.item_name,
            sold: m.total_sold,
            revenue: Number(parseFloat(m.total_revenue || 0).toFixed(2)),
            margin: Number(parseFloat(m.total_margin || 0).toFixed(2)),
            margin_pct: parseFloat(m.total_revenue || 0) > 0 ? Number(((parseFloat(m.total_margin) / parseFloat(m.total_revenue)) * 100).toFixed(1)) : 0
        }));
        const filtered = params.name_filter ? enriched.filter(x => x.item.toLowerCase().includes(params.name_filter.toLowerCase())) : enriched;
        return { analysis_type: type, period: `${startDate} -> ${endDate}`, count: filtered.length, items: filtered.slice(0, 20) };
    }

    if (type === 'GET_VOLUME_INSIGHTS') {
        const raw = await window.universalQuery({ action: 'GET_VOLUME_INSIGHTS', data: { startDate, endDate } }) || [];
        return { analysis_type: type, count: raw.length, items: raw.slice(0, 25) };
    }

    if (type === 'GET_MONTHLY_BALANCE') {
        const raw = await window.universalQuery({ action: 'GET_MONTHLY_BALANCE' }) || [];
        const months = raw.map(m => ({
            month: m.m_label,
            revenue: Number(parseFloat(m.revenue || 0).toFixed(2)),
            expenses: Number(parseFloat(m.total_expenses || 0).toFixed(2)),
            net_profit: Number(((parseFloat(m.revenue || 0)) - (parseFloat(m.total_expenses || 0))).toFixed(2))
        }));
        return { analysis_type: type, months: months.slice(0, 18) };
    }

    if (type === 'GET_SEASONAL_INSIGHTS') {
        const raw = await window.universalQuery({ action: 'GET_SEASONAL_INSIGHTS' }) || [];
        return { analysis_type: type, items: raw.slice(0, 25) };
    }

    if (type === 'GET_CROSS_SELLING') {
        const raw = await window.universalQuery({ action: 'GET_CROSS_SELLING' }) || [];
        const pairs = raw.map(p => ({
            itemA: p.itemA, itemB: p.itemB, count: p.occurrences,
            confidence_pct: p.totalA > 0 ? Number(((p.occurrences / p.totalA) * 100).toFixed(1)) : 0
        }));
        return { analysis_type: type, pairs: pairs.slice(0, 15) };
    }

    if (type === 'GET_RFM_ANALYSIS') {
        const raw = await window.universalQuery({ action: 'GET_RFM_ANALYSIS', data: { nameFilter: params.name_filter || '' } }) || [];
        const segmented = raw.map(c => {
            let segment = 'Occasionale';
            if (c.recency > c.avg_recency * 2 && c.frequency > 1) segment = 'Perso';
            else if (c.recency > c.avg_recency) segment = 'A Rischio';
            else if (c.frequency > c.avg_freq && c.monetary > c.avg_monetary) segment = 'VIP';
            else if (c.frequency > 1) segment = 'Fedele';
            return { name: c.name, visits: c.frequency, spent: Number(parseFloat(c.monetary || 0).toFixed(2)), segment };
        }).sort((a, b) => b.spent - a.spent);
        return { analysis_type: type, customers: segmented.slice(0, 20) };
    }

    if (type === 'GET_SALES_REPORT') {
        let rows = await window.universalQuery({ action: 'GET_SALES_REPORT' }) || [];
        if (params.start_date) rows = rows.filter(r => r.date >= resolveNaturalDate(params.start_date));
        if (params.end_date) rows = rows.filter(r => r.date <= resolveNaturalDate(params.end_date));
        if (params.name_filter) {
            const nf = params.name_filter.toLowerCase();
            rows = rows.filter(r => (r.customer_name || '').toLowerCase().includes(nf) || (r.item_name || '').toLowerCase().includes(nf));
        }

        const summary = rows.reduce((acc, r) => {
            acc.total_gross += parseFloat(r.sold_price) || 0;
            acc.total_final += parseFloat(r.final_price) || 0;
            acc.total_salon_revenue += parseFloat(r.salon_revenue) || 0;
            return acc;
        }, { total_gross: 0, total_final: 0, total_salon_revenue: 0 });

        return {
            analysis_type: type,
            period: `${params.start_date || 'inizio'} -> ${params.end_date || 'fine'}`,
            total_transactions: rows.length,
            summary: {
                gross_sales: Number(summary.total_gross.toFixed(2)),
                final_sales: Number(summary.total_final.toFixed(2)),
                salon_revenue: Number(summary.total_salon_revenue.toFixed(2))
            },
            sample_recent_sales: rows.slice(0, 8).map(r => ({
                date: r.date, item: r.item_name, final: r.final_price, revenue: r.salon_revenue
            }))
        };
    }

    if (type === 'GET_CUSTOMER_INSIGHTS') {
        const raw = await window.universalQuery({ action: 'GET_CUSTOMER_INSIGHTS', data: { startDate, endDate } }) || [];
        return { analysis_type: type, customers: raw.slice(0, 20) };
    }

    if (['GET_CURRENT_PRICE', 'GET_HISTORY', 'GET_CONSUMABLES_BY_SERVICE'].includes(type)) {
        if (!params.target_id) return { error: `Per ${type} serve target_id.` };
        return { analysis_type: type, result: await window.universalQuery({ action: type, id: params.target_id }) };
    }

    if (type === 'WHAT_IF_PRICE_CHANGE') {
        const [marginInsights, inventory] = await Promise.all([
            window.universalQuery({ action: 'GET_MARGIN_INSIGHTS', data: { startDate, endDate } }),
            getEnrichedInventoryData()
        ]);
        const target = String(params.what_if_target || 'highest_margin').toLowerCase();
        const deltaVal = parseFloat(params.what_if_value) || 10;
        const unit = params.what_if_unit || 'percent';

        const enriched = (marginInsights || []).map(m => {
            const inv = inventory.find(i => i.name.toLowerCase() === String(m.item_name || '').toLowerCase());
            const rev = parseFloat(m.total_revenue) || 0, margin = parseFloat(m.total_margin) || 0, sold = parseFloat(m.total_sold) || 0;
            return {
                item_name: m.item_name, type: inv ? inv.type : 'servizio', sold, rev, margin,
                avg_price: sold > 0 ? (rev / sold) : (inv ? inv.current_price : 0),
                avg_cost: sold > 0 ? ((parseFloat(m.total_cost) || 0) / sold) : (inv ? inv.current_cost : 0)
            };
        });

        let selected = enriched.filter(x => x.item_name.toLowerCase().includes(target));
        if (selected.length === 0) selected = enriched.filter(x => x.type === 'servizio').slice(0, 1);
        if (selected.length === 0) return { status: "NO_MATCHING_ITEMS" };

        let totalCur = 0, totalSim = 0;
        const details = selected.slice(0, 10).map(it => {
            const curP = it.avg_price;
            const newP = unit === 'euro' ? Math.max(curP + deltaVal, 0) : Math.max(curP * (1 + deltaVal / 100), 0);
            const curM = (curP - it.avg_cost) * it.sold, simM = (newP - it.avg_cost) * (it.sold * 0.95);
            totalCur += curM; totalSim += simM;
            return { item: it.item_name, cur_price: Number(curP.toFixed(2)), sim_price: Number(newP.toFixed(2)), margin_delta: Number((simM - curM).toFixed(2)) };
        });

        return { analysis_type: type, total_margin_delta: Number((totalSim - totalCur).toFixed(2)), details };
    }

    if (type === 'WHAT_IF_BULK_PURCHASE') {
        const yearNow = getTodayYmd().substring(0, 4);
        const sDate = params.start_date ? resolveNaturalDate(params.start_date) : `${yearNow}-01-01`;
        const eDate = params.end_date ? resolveNaturalDate(params.end_date) : `${yearNow}-12-31`;
        const filterStr = (params.name_filter || (params.what_if_target && params.what_if_target !== 'ALL' ? params.what_if_target : '') || '').trim();

        const [inventory, allLots, allExpenses] = await Promise.all([
            getEnrichedInventoryData(),
            cachedGetAll('stock_lots'),
            cachedGetAll('expenses')
        ]);

        let targetProducts = inventory.filter(i => i.type === 'prodotto');
        if (filterStr) targetProducts = targetProducts.filter(p => fuzzyTokensMatch(`${p.name} ${p.model || ''}`, filterStr));
        if (targetProducts.length === 0) return { analysis_type: type, status: "PRODUCT_NOT_FOUND", message: `Nessun prodotto trovato per "${filterStr}".` };

        const hasVal = params.what_if_value !== undefined && params.what_if_value !== null && !isNaN(parseFloat(params.what_if_value));
        const whatIfVal = hasVal ? parseFloat(params.what_if_value) : null;
        const whatIfUnit = params.what_if_unit || 'euro';

        let grandSpent = 0, grandUnits = 0;
        const products = [];

        for (const prod of targetProducts.slice(0, 5)) {
            const lots = allLots.filter(l => String(l.product_id) === String(prod.id)).filter(l => {
                const d = l.created_at ? String(l.created_at).substring(0, 10) : '';
                return !d || (d >= sDate && d <= eDate);
            });

            const totalUnits = lots.reduce((s, l) => s + (parseFloat(l.initial_qty) || 0), 0);
            const totalSpentLots = lots.reduce((s, l) => s + ((parseFloat(l.initial_qty) || 0) * (parseFloat(l.unit_cost) || 0)), 0);

            const expSpent = (allExpenses || []).filter(e => e.date && e.date >= sDate && e.date <= eDate && fuzzyTokensMatch(e.description, prod.name))
                .reduce((s, e) => s + (parseFloat(e.amount) || 0), 0);

            const effectiveSpent = totalSpentLots > 0 ? totalSpentLots : expSpent;
            const avgCost = totalUnits > 0 ? (effectiveSpent / totalUnits) : (prod.current_cost || 0);

            grandSpent += effectiveSpent;
            grandUnits += totalUnits;

            let comparison = null;
            if (hasVal) {
                if (whatIfUnit === 'percent') {
                    const discounted = effectiveSpent * (1 - whatIfVal / 100);
                    comparison = { hypothetical_cost: Number(discounted.toFixed(2)), savings: Number((effectiveSpent - discounted).toFixed(2)) };
                } else {
                    const byUnitCost = totalUnits * whatIfVal;
                    comparison = {
                        as_unit_price_10euro: {
                            total_hypothetical: Number(byUnitCost.toFixed(2)),
                            savings: Number((effectiveSpent - byUnitCost).toFixed(2))
                        },
                        as_lump_sum_10euro: {
                            total_hypothetical: Number(whatIfVal.toFixed(2)),
                            savings: Number((effectiveSpent - whatIfVal).toFixed(2))
                        }
                    };
                }
            }

            products.push({
                product: prod.name,
                units_purchased: totalUnits,
                total_spent: Number(effectiveSpent.toFixed(2)),
                avg_unit_cost: Number(avgCost.toFixed(2)),
                current_stock: prod.real_stock,
                comparison
            });
        }

        return {
            analysis_type: type, period: `${sDate} -> ${eDate}`,
            total_units: grandUnits, total_spent: Number(grandSpent.toFixed(2)),
            products
        };
    }

    if (type === 'WHAT_IF_BREAK_EVEN') {
        const todayStr = getTodayYmd();
        const targetMonth = params.start_date ? resolveNaturalDate(params.start_date).substring(0, 7) : todayStr.substring(0, 7);
        const [expenses, balance] = await Promise.all([cachedGetAll('expenses'), window.universalQuery({ action: 'GET_MONTHLY_BALANCE' })]);
        const monthExp = expenses.filter(e => e.date && e.date.startsWith(targetMonth)).reduce((s, e) => s + (parseFloat(e.amount) || 0), 0);
        const monthBal = (balance || []).find(b => b.m_label === targetMonth);
        const monthRev = monthBal ? (parseFloat(monthBal.revenue) || 0) : 0;
        const gap = Math.max(monthExp - monthRev, 0);

        return {
            analysis_type: type, month: targetMonth,
            expenses: Number(monthExp.toFixed(2)), revenue: Number(monthRev.toFixed(2)),
            remaining_to_break_even: Number(gap.toFixed(2)), break_even_reached: gap === 0
        };
    }

    return { error: `Tipo di analisi non supportato: ${type}` };
}

async function metaTool_check_scheduling_constraints(params = {}) {
    const dateStr = resolveNaturalDate(params.date);
    const startTimeStr = resolveNaturalTime(params.start_time) || '09:00';
    const endTimeStr = resolveNaturalTime(params.end_time) || addMinutesToTime(startTimeStr, 60);
    const operatorName = String(params.operator || (typeof currentUser !== 'undefined' && currentUser ? currentUser.username : 'admin')).trim();
    const excludeId = params.exclude_appointment_id ? String(params.exclude_appointment_id).trim() : null;

    const warnings = [];
    const dayOfWeek = new Date(dateStr + 'T00:00:00').getDay();
    const [schedules, appointments] = await Promise.all([cachedGetAll('operator_schedules'), cachedGetAll('appointments')]);

    const opLower = operatorName.toLowerCase();
    const sched = schedules.find(s => String(s.username || '').trim().toLowerCase() === opLower && Number(s.day_of_week) === dayOfWeek);

    if (!sched || Number(sched.is_working) !== 1) {
        warnings.push(`L'operatore ${operatorName} risulta a riposo il ${dateStr} (${ITALIAN_DAYS[dayOfWeek]}).`);
    } else {
        const shifts = [];
        if (sched.start_time_1 && sched.end_time_1) shifts.push({ start: sched.start_time_1.substring(0, 5), end: sched.end_time_1.substring(0, 5) });
        if (sched.start_time_2 && sched.end_time_2) shifts.push({ start: sched.start_time_2.substring(0, 5), end: sched.end_time_2.substring(0, 5) });
        if (shifts.length > 0 && !shifts.some(sh => startTimeStr >= sh.start && endTimeStr <= sh.end)) {
            warnings.push(`Fuori turno: ${startTimeStr}-${endTimeStr} non rientra nelle fasce di ${operatorName}.`);
        }
    }

    const dayApps = appointments.filter(a => {
        if (excludeId && String(a.id).trim() === excludeId) return false;
        if (a.date !== dateStr) return false;
        return String(a.assigned_user || 'admin').trim().toLowerCase() === opLower || `${a.cust_name || ''} ${a.service || ''}`.toLowerCase().includes('chiusura');
    });

    dayApps.filter(a => {
        const aStart = (a.time || '00:00').substring(0, 5);
        const aEnd = a.end_time ? a.end_time.substring(0, 5) : addMinutesToTime(aStart, 60);
        return startTimeStr < aEnd && endTimeStr > aStart;
    }).forEach(c => {
        warnings.push(`Conflitto agenda con "${c.cust_name}" (${c.service || 'Impegno'}) ${(c.time || '').substring(0, 5)}-${(c.end_time || '').substring(0, 5)}.`);
    });

    return { is_valid: warnings.length === 0, date: dateStr, start_time: startTimeStr, end_time: endTimeStr, operator: operatorName, warnings };
}

function buildDiffHtml(beforeObj, afterObj, keysToCompare) {
    const rows = [];
    for (const k of keysToCompare) {
        const bVal = beforeObj ? beforeObj[k] : undefined;
        const aVal = afterObj ? afterObj[k] : undefined;
        if (String(bVal ?? '') !== String(aVal ?? '')) {
            rows.push(
                `<div style="font-size:11.5px;padding:3px 0;border-bottom:1px dashed #e2e8f0;">` +
                `<b>${escapeHtml(k)}:</b> <span style="color:#dc2626;text-decoration:line-through;">${escapeHtml(bVal ?? '-')}</span> ➔ ` +
                `<span style="color:#047857;font-weight:700;">${escapeHtml(aVal ?? '-')}</span></div>`
            );
        }
    }
    return rows.join('');
}

async function metaTool_propose_write_operation(params = {}) {
    const action = String(params.action || '').toUpperCase().trim();
    const table = String(params.table || '').trim();
    const recordId = params.record_id ? String(params.record_id).trim() : null;
    const salonId = getActiveSalonId();

    if (!['INSERT', 'UPDATE', 'DELETE'].includes(action)) return { status: "ERROR", error: `Azione non valida: ${action}` };
    if (!WRITABLE_TABLES.includes(table)) return { status: "ERROR", error: `La tabella "${table}" non è modificabile.` };

    let fields = {};
    if (params.fields_json) {
        try { fields = typeof params.fields_json === 'string' ? JSON.parse(params.fields_json) : params.fields_json; }
        catch (e) { return { status: "ERROR", error: "fields_json non valido: " + e.message }; }
    } else if (params.data && typeof params.data === 'object') {
        fields = { ...params.data };
    }

    if (table === 'settings' && isProtectedSettingKey(fields.key)) {
        return { status: "ERROR", error: `La chiave "${fields.key}" è protetta.` };
    }

    let existingRecord = null;
    if (action === 'UPDATE' || action === 'DELETE') {
        if (!recordId) return { status: "MISSING_RECORD_ID", error: "Per UPDATE o DELETE serve record_id." };
        const rows = (table === 'inventory') ? await getEnrichedInventoryData() : await cachedGetAll(table);
        existingRecord = rows.find(r => String(r.id).trim() === recordId || (table === 'settings' && String(r.key) === recordId));
        if (!existingRecord) return { status: "NOT_FOUND", error: `Nessun record trovato in "${table}" con ID "${recordId}".` };
    }

    const nowIso = new Date().toISOString();
    let payload = {}, meta = {}, warnings = [], summaryText = params.reason || `${action} su ${table}`, diffHtml = '';

    if (table === 'appointments') {
        if (action === 'INSERT') {
            const missing = [];
            if (!fields.cust_name) missing.push('cust_name (nome cliente)');
            if (!fields.date) missing.push('date (giorno)');
            if (!fields.time) missing.push('time (orario inizio)');
            if (!fields.service) missing.push('service (trattamento/servizio)');
            if (missing.length > 0) return { status: "MISSING_REQUIRED_FIELDS", missing, message: `Chiedi prima all'utente: ${missing.join(', ')}` };

            const dateStr = resolveNaturalDate(fields.date);
            const timeStr = resolveNaturalTime(fields.time);
            if (!timeStr) return { status: "MISSING_REQUIRED_FIELDS", missing: ['time (HH:MM valido)'], message: "Orario inizio non valido." };

            const [inv, custs, workstations] = await Promise.all([
                getEnrichedInventoryData(),
                cachedGetAll('customers'),
                cachedGetAll('shared_workstations')
            ]);
            const srvQuery = String(fields.service).toLowerCase().trim();
            const matchedSrv = inv.find(i => i.type === 'servizio' && (i.name.toLowerCase() === srvQuery || i.name.toLowerCase().includes(srvQuery)));
            const durMin = parseInt(fields.duration_minutes, 10) || (matchedSrv && parseInt(matchedSrv.duration_minutes, 10)) || 60;
            const endTimeStr = resolveNaturalTime(fields.end_time) || addMinutesToTime(timeStr, durMin);
            const price = (fields.price !== undefined && !isNaN(parseFloat(fields.price))) ? parseFloat(fields.price) : (matchedSrv ? matchedSrv.current_price : 0);
            const operator = fields.assigned_user || (typeof currentUser !== 'undefined' && currentUser ? currentUser.username : 'admin');
            const matchedCust = custs.find(c => fuzzyTokensMatch(`${c.first_name || ''} ${c.last_name || ''}`, fields.cust_name));

            // ASSEGNAZIONE POSTAZIONE SOLO SE RICHIESTA ESPLICITAMENTE
            let wsId = null;
            if (fields.workstation_id) {
                wsId = fields.workstation_id;
            } else if (fields.workstation_name) {
                const ws = workstations.find(w => fuzzyTokensMatch(w.name, fields.workstation_name));
                if (ws) wsId = ws.id;
            }

            const check = await metaTool_check_scheduling_constraints({
                date: dateStr, start_time: timeStr, end_time: endTimeStr, operator, workstation_id: wsId
            });
            warnings = check.warnings || [];

            let notes = fields.notes || 'Creato tramite Assistente IA';
            if (wsId) notes += ` [WS:${wsId}]`;
            meta = wsId ? { workstation_id: wsId } : {};

            payload = {
                id: crypto.randomUUID(), salon_id: salonId,
                cust_name: matchedCust ? `${matchedCust.first_name} ${matchedCust.last_name}`.trim() : fields.cust_name,
                date: dateStr, time: timeStr, end_time: endTimeStr,
                service: matchedSrv ? matchedSrv.name : fields.service,
                price, assigned_user: operator, notes
            };
            const wsObj = wsId ? workstations.find(w => String(w.id) === String(wsId)) : null;
            summaryText = `Nuovo appuntamento per ${payload.cust_name} il ${dateStr} (${timeStr} - ${endTimeStr}) • ${payload.service} (€ ${price.toFixed(2)}) • Op: ${operator}` + (wsObj ? ` • Postazione: ${wsObj.name}` : '');
        } else if (action === 'UPDATE') {
            const dateStr = fields.date ? resolveNaturalDate(fields.date) : existingRecord.date;
            const timeStr = fields.time ? (resolveNaturalTime(fields.time) || existingRecord.time) : (existingRecord.time || '09:00').substring(0, 5);
            const origDur = diffTimeMinutes(existingRecord.time, existingRecord.end_time);
            const newDur = parseInt(fields.duration_minutes, 10) || origDur;
            const endTimeStr = fields.end_time ? (resolveNaturalTime(fields.end_time) || addMinutesToTime(timeStr, newDur)) : addMinutesToTime(timeStr, newDur);
            const operator = fields.assigned_user || existingRecord.assigned_user || 'admin';
            const price = (fields.price !== undefined && !isNaN(parseFloat(fields.price))) ? parseFloat(fields.price) : (parseFloat(existingRecord.price) || 0);

            const check = await metaTool_check_scheduling_constraints({ date: dateStr, start_time: timeStr, end_time: endTimeStr, operator, exclude_appointment_id: recordId });
            warnings = check.warnings || [];

            payload = {
                cust_name: fields.cust_name || existingRecord.cust_name,
                date: dateStr, time: timeStr, end_time: endTimeStr,
                service: fields.service || existingRecord.service,
                price, assigned_user: operator,
                notes: fields.notes !== undefined ? fields.notes : existingRecord.notes
            };
            diffHtml = buildDiffHtml(existingRecord, payload, ['cust_name', 'date', 'time', 'end_time', 'service', 'price', 'assigned_user', 'notes']);
            summaryText = `Modifica appuntamento di ${payload.cust_name}: ${dateStr} (${timeStr} - ${endTimeStr}) • ${payload.service}`;
        } else {
            payload = { ...existingRecord };
            summaryText = `Cancellazione appuntamento di ${existingRecord.cust_name} del ${existingRecord.date} alle ${String(existingRecord.time || '').substring(0, 5)} (${existingRecord.service || ''})`;
            if (String(existingRecord.notes || '').includes('[PKG:')) warnings.push('Appuntamento da pacchetto: 1 seduta verrà riaccreditata.');
        }
    } else if (table === 'inventory') {
        if (action === 'INSERT') {
            const missing = [];
            if (!fields.name) missing.push('name (nome prodotto o servizio)');
            if (!fields.type || !['prodotto', 'servizio'].includes(String(fields.type).toLowerCase())) missing.push("type ('prodotto' o 'servizio')");
            if (fields.price === undefined || fields.price === null || isNaN(parseFloat(fields.price))) missing.push('price (prezzo in €)');
            if (missing.length > 0) return { status: "MISSING_REQUIRED_FIELDS", missing, message: `Chiedi prima all'utente: ${missing.join(', ')}` };

            const itemType = String(fields.type).toLowerCase();
            const newId = crypto.randomUUID();
            const listPrice = parseFloat(fields.price) || 0;
            const unitCost = parseFloat(fields.cost) || 0;
            const initStock = itemType === 'prodotto' ? (parseFloat(fields.stock) || 0) : 0;

            payload = {
                id: newId, salon_id: salonId, name: String(fields.name).trim(), type: itemType,
                stock: initStock, min_stock: itemType === 'prodotto' ? (parseInt(fields.min_stock, 10) || 1) : 0,
                model: fields.model || null, barcode: fields.barcode || null, size: fields.size || null,
                unit: fields.unit || 'Pezzi', location: fields.location || null, supplier_id: fields.supplier_id || null,
                is_consignment: Boolean(fields.is_consignment), consignment_split_pct: parseFloat(fields.consignment_split_pct) || 0,
                discount_absorption: fields.discount_absorption || 'salon',
                duration_minutes: itemType === 'servizio' ? (parseInt(fields.duration_minutes, 10) || 30) : null,
                requires_operator: fields.requires_operator !== undefined ? Boolean(fields.requires_operator) : (itemType === 'servizio'),
                required_workstations: Array.isArray(fields.required_workstations) ? fields.required_workstations : [],
                updated_at: nowIso
            };
            meta = { price: listPrice, cost: unitCost, create_initial_fifo_lot: (itemType === 'prodotto' && initStock > 0) };
            summaryText = `Creazione ${itemType} "${payload.name}" • Prezzo: € ${listPrice.toFixed(2)}` +
                (itemType === 'prodotto' ? ` • Stock: ${initStock} ${payload.unit} (Costo: € ${unitCost.toFixed(2)})` : ` • Durata: ${payload.duration_minutes} min`);
        } else if (action === 'UPDATE') {
            const newPrice = (fields.price !== undefined && !isNaN(parseFloat(fields.price))) ? parseFloat(fields.price) : undefined;
            const newCost = (fields.cost !== undefined && !isNaN(parseFloat(fields.cost))) ? parseFloat(fields.cost) : undefined;
            const allowedCols = ['name', 'type', 'stock', 'min_stock', 'model', 'barcode', 'size', 'unit', 'location', 'supplier_id', 'is_consignment', 'consignment_split_pct', 'discount_absorption', 'duration_minutes', 'requires_operator', 'required_workstations'];
            payload = { updated_at: nowIso };
            for (const col of allowedCols) { if (fields[col] !== undefined) payload[col] = fields[col]; }
            const afterForDiff = { ...existingRecord, ...payload, current_price: newPrice !== undefined ? newPrice : existingRecord.current_price, current_cost: newCost !== undefined ? newCost : existingRecord.current_cost };
            if (newPrice !== undefined || newCost !== undefined) {
                meta = { update_price_history: true, price: newPrice !== undefined ? newPrice : (existingRecord.current_price || 0), cost: newCost !== undefined ? newCost : (existingRecord.current_cost || 0) };
            }
            diffHtml = buildDiffHtml(existingRecord, afterForDiff, ['name', 'current_price', 'current_cost', 'stock', 'min_stock', 'duration_minutes']);
            summaryText = `Aggiornamento articolo "${existingRecord.name}"` + (newPrice !== undefined ? ` • Nuovo prezzo: € ${newPrice.toFixed(2)}` : '');
        } else {
            payload = { ...existingRecord };
            summaryText = `Eliminazione articolo "${existingRecord.name}" (${existingRecord.type})`;
            warnings.push('Verranno rimossi anche i listini storici collegati in price_history.');
        }
    } else if (table === 'customers') {
        if (action === 'INSERT') {
            const missing = [];
            if (!fields.first_name) missing.push('first_name');
            if (!fields.last_name) missing.push('last_name');
            if (missing.length > 0) return { status: "MISSING_REQUIRED_FIELDS", missing, message: `Chiedi prima all'utente: ${missing.join(', ')}` };
            const custs = await cachedGetAll('customers');
            const dup = custs.find(c =>
                (String(c.first_name || '').toLowerCase() === String(fields.first_name).toLowerCase() &&
                 String(c.last_name || '').toLowerCase() === String(fields.last_name).toLowerCase()) ||
                (fields.phone && c.phone && String(c.phone).replace(/\D/g, '') === String(fields.phone).replace(/\D/g, ''))
            );
            if (dup) warnings.push(`Esiste già un cliente simile: ${dup.first_name} ${dup.last_name}.`);
            payload = {
                id: crypto.randomUUID(), salon_id: salonId,
                first_name: String(fields.first_name).trim(), last_name: String(fields.last_name).trim(),
                phone: fields.phone || '', email: fields.email || '',
                birth_date: fields.birth_date ? resolveNaturalDate(fields.birth_date) : null,
                gdpr_consent: fields.gdpr_consent ? 1 : 0, gdpr_date: fields.gdpr_consent ? getTodayYmd() : null,
                notes: fields.notes || '', booking_status: fields.booking_status || 'approved'
            };
            summaryText = `Nuovo cliente: ${payload.first_name} ${payload.last_name} (${payload.phone || 'senza tel'})`;
        } else if (action === 'UPDATE') {
            payload = { ...fields }; delete payload.id; delete payload.salon_id;
            diffHtml = buildDiffHtml(existingRecord, { ...existingRecord, ...payload }, Object.keys(payload));
            summaryText = `Aggiornamento scheda cliente ${existingRecord.first_name} ${existingRecord.last_name}`;
        } else {
            payload = { ...existingRecord };
            summaryText = `Eliminazione cliente ${existingRecord.first_name} ${existingRecord.last_name}`;
        }
    } else if (table === 'expenses') {
        if (action === 'INSERT') {
            if (!fields.description || fields.amount === undefined || isNaN(parseFloat(fields.amount))) {
                return { status: "MISSING_REQUIRED_FIELDS", missing: ['description', 'amount'], message: "Inserisci descrizione e importo spesa." };
            }
            payload = { id: crypto.randomUUID(), salon_id: salonId, date: fields.date ? resolveNaturalDate(fields.date) : getTodayYmd(), description: String(fields.description).trim(), amount: parseFloat(fields.amount) };
            summaryText = `Registrazione spesa "${payload.description}" di € ${payload.amount.toFixed(2)} in data ${payload.date}`;
        } else if (action === 'UPDATE') {
            payload = { ...fields };
            if (payload.date) payload.date = resolveNaturalDate(payload.date);
            if (payload.amount !== undefined) payload.amount = parseFloat(payload.amount);
            diffHtml = buildDiffHtml(existingRecord, { ...existingRecord, ...payload }, ['date', 'description', 'amount']);
            summaryText = `Modifica spesa "${existingRecord.description}"`;
        } else {
            payload = { ...existingRecord };
            summaryText = `Eliminazione spesa "${existingRecord.description}" (€ ${parseFloat(existingRecord.amount || 0).toFixed(2)})`;
        }
    } else if (table === 'settings') {
        if (action === 'DELETE') return { status: "ERROR", error: "Le impostazioni non possono essere eliminate." };
        if (!fields.key || fields.value === undefined) return { status: "MISSING_REQUIRED_FIELDS", missing: ['key', 'value'], message: "Specifica key e value." };
        payload = { key: String(fields.key), value: String(fields.value) };
        summaryText = `Aggiornamento impostazione "${payload.key}" = "${payload.value}"`;
    } else {
        if (action === 'INSERT') {
            payload = { id: crypto.randomUUID(), salon_id: salonId, ...fields };
            summaryText = `Nuovo record in ${table}`;
        } else if (action === 'UPDATE') {
            payload = { ...fields }; delete payload.id; delete payload.salon_id;
            summaryText = `Modifica record in ${table}`;
        } else {
            payload = { ...existingRecord };
            summaryText = `Eliminazione record da ${table}`;
        }
    }

    window._aiAgentContext.pendingAction = { action, table, id: recordId || payload.id, payload, meta, warnings, diffHtml, summary: summaryText };
    return { status: "ARMED_FOR_CONFIRMATION", action, table, summary: summaryText, warnings, payload_preview: payload };
}

async function dispatchMetaTool(name, args = {}) {
    const t0 = performance.now();
    const labelMap = {
        query_data: `Interrogo ${args.table || 'database'}...`,
        run_business_analytics: `Elaboro analisi (${args.analysis_type || 'business'})...`,
        check_scheduling_constraints: `Verifico turni e disponibilità...`,
        propose_write_operation: `Preparo riepilogo operazione...`
    };
    updateLiveLoaderStatus(labelMap[name] || 'Elaboro...');

    try {
        let res;
        if (name === 'query_data') res = await metaTool_query_data(args);
        else if (name === 'run_business_analytics') res = await metaTool_run_business_analytics(args);
        else if (name === 'check_scheduling_constraints') res = await metaTool_check_scheduling_constraints(args);
        else if (name === 'propose_write_operation') res = await metaTool_propose_write_operation(args);
        else res = { error: `Tool sconosciuto: ${name}` };

        console.log(`⚡ [TOOL ${name}] ${Math.round(performance.now() - t0)} ms`, args);
        return res;
    } catch (err) {
        console.error(`❌ [TOOL ERROR] ${name}:`, err);
        return { error: err.message || 'Errore esecuzione tool' };
    }
}

// -------------------------------------------------------------------------
// 6. MOTORE LLM RESILIENTE CON RETRY VELOCE (3.5-FLASH-LITE PRIMARIO)
// -------------------------------------------------------------------------
function buildStaticSystemInstruction() {
    return `Sei l'Assistente Executive Autonomo di "VaiMUp", copilota gestionale per titolari e staff del salone.
Parli con il gestore/staff, mai come call center verso clienti esterni. Tono: naturale, concreto, sintetico e diretto.

REGOLE FERREE:
1. NON inventare MAI numeri, prezzi, ID, giacenze, incassi, appuntamenti o date. Chiama i tool per leggere i dati reali.
2. NON fare MAI somme o calcoli a mente: usa \`query_data\` con \`aggregation\` o \`run_business_analytics\`. Per analisi acquisti prodotti da fornitori / carico unico a inizio anno usa \`run_business_analytics(analysis_type="WHAT_IF_BULK_PURCHASE", ...)\`.
3. RAGIONAMENTO TEMPORALE: converti espressioni naturali ("dopodomani", "1 ora e 20 minuti" -> 80 min, "quello del 14") in YYYY-MM-DD / HH:MM / minuti esatti.
4. ESEGUE TOOL IN PARALLELO quando servono più tabelle contemporaneamente.
5. PRODOTTI/SERVIZI: \`inventory\` NON ha colonna \`price\` su Supabase (i prezzi stanno in \`price_history\`). Per creare/modificare articoli usa \`propose_write_operation(table="inventory", ...)\` con \`price\` (e opz. \`cost\`, \`stock\`) in \`fields_json\`.
6. APPUNTAMENTI E POSTAZIONI (VELOCITÀ 1 SOLO STEP):
   - Di default tutti gli appuntamenti sono a LAVORO LIBERO / POLTRONA NORMALE (SENZA postazione riservata).
   - NON inserire MAI "workstation_id" o "workstation_name" a meno che l'utente NON chieda ESPLICITAMENTE una cabina o postazione nel suo messaggio (es. "in cabina 1", "su postazione Pilates"). Se non viene menzionata alcuna postazione, NON assegnarla mai!
   - Per creare un appuntamento (INSERT) con cliente/data/ora noti, chiama DIRETTAMENTE \`propose_write_operation(action="INSERT", table="appointments", fields_json=...)\`: il tool risolve automaticamente cliente, prezzo, durata e verifica i vincoli orari in un solo colpo!
7. CONFERMA UMANA (HITL): quando \`propose_write_operation\` restituisce \`ARMED_FOR_CONFIRMATION\`, la card coi pulsanti viene mostrata automaticamente. Non generare HTML.

${window.VAIMUP_APP_MANUAL}`;
}

function buildDynamicTurnPrefix() {
    const now = new Date();
    const todayStr = getTodayYmd();
    const dayOfWeek = ITALIAN_DAYS[now.getDay()];
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const salonId = getActiveSalonId();
    const staffName = (typeof currentUser !== 'undefined' && currentUser && currentUser.username) ? currentUser.username : 'Titolare';

    const ctx = window._aiAgentContext;
    const parts = [`[Contesto live: ${dayOfWeek} ${todayStr} ${timeStr} | Salone: ${salonId} | Utente: ${staffName}`];
    if (ctx.lastCustomer) parts.push(`Ultimo cliente: "${ctx.lastCustomer}"${ctx.lastCustomerId ? ` (${ctx.lastCustomerId})` : ''}`);
    if (ctx.lastAppointment) parts.push(`Ultimo app: ID=${ctx.lastAppointment.id} ${ctx.lastAppointment.cust_name} ${ctx.lastAppointment.date} ${ctx.lastAppointment.time}`);
    return parts.join(' | ') + ']\n';
}

function buildGeminiConfigForModel(model, isSynthesisOnly) {
    if (model === 'gemini-3.5-flash-lite' || model === 'gemini-3.1-flash-lite') {
        return {
            maxOutputTokens: 2500,
            thinkingConfig: { thinkingLevel: isSynthesisOnly ? "MINIMAL" : "LOW" }
        };
    }
    return {
        temperature: 0.1,
        maxOutputTokens: 2500,
        thinkingConfig: { thinkingLevel: "LOW" }
    };
}

async function callGeminiWithTools(apiKey, systemInstruction, contents, mode = 'tool_step') {
    const isSynthesisOnly = (mode === 'synthesis_only');

    // ⚡ SOLO MODELLI FLASH VELOCI (Rimosso 2.5-flash-lite che dà 404, e rimosso Helium che dà timeout 78s)
    const baseCascade = [
        "gemini-3.5-flash-lite",
        "gemini-3.1-flash-lite",
        "gemini-3.6-flash",
        "gemini-flash-latest",
        "gemini-3.8-flash"
    ];

    const models = baseCascade.filter(m => !window._aiBlockedModels.has(m));
    const effectiveModels = models.length > 0 ? models : ["gemini-3.5-flash-lite", "gemini-3.6-flash"];

    let lastError = null;

    for (const model of effectiveModels) {
        const body = {
            system_instruction: { parts: [{ text: systemInstruction }] },
            contents,
            tools: [{ functionDeclarations: GEMINI_FUNCTION_DECLARATIONS }],
            generationConfig: buildGeminiConfigForModel(model, isSynthesisOnly)
        };
        if (isSynthesisOnly) {
            body.toolConfig = { functionCallingConfig: { mode: "NONE" } };
        }

        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

        // Tentativo con auto-retry immediato su 503 (1.2s di attesa)
        for (let attempt = 1; attempt <= 2; attempt++) {
            const tCall = performance.now();
            try {
                const fetchOpts = {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(body)
                };
                if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
                    fetchOpts.signal = AbortSignal.timeout(AI_FETCH_TIMEOUT_MS);
                }

                const res = await fetch(url, fetchOpts);

                if (res.ok) {
                    const data = await res.json();
                    const candidate = data?.candidates?.[0];
                    if (candidate?.content?.parts) {
                        console.log(`⚡ [Gemini] ${model} (${mode}) in ${Math.round(performance.now() - tCall)} ms | thoughts=${data?.usageMetadata?.thoughtsTokenCount || 0}`);
                        return { provider: 'gemini', model, content: candidate.content, finishReason: candidate.finishReason };
                    }
                    lastError = `Risposta vuota da ${model}`;
                    break;
                }

                // 🛑 GESTIONE 404: MODELLO DEPRECATO -> BLOCCA PER SEMPRE IN SESSIONE
                if (res.status === 404 || res.status === 403) {
                    const errTxt = await res.text();
                    window._aiBlockedModels.add(model);
                    lastError = `${model} HTTP ${res.status}: ${errTxt.substring(0, 120)}`;
                    console.warn(`[Gemini Blocked] ${lastError}`);
                    break; // Passa al modello successivo
                }

                // 🛑 GESTIONE 503 / 429: SPIKE TEMPORANEO -> ATTESA 1.2s E RETRY IMMEDIATO
                if (res.status === 503 || res.status === 429) {
                    if (attempt === 1) {
                        console.warn(`[Gemini Spike 503] ${model} occupato. Breve attesa 1.2s e riprova...`);
                        await new Promise(r => setTimeout(r, 1200));
                        continue; // Ritenta lo stesso modello veloce!
                    } else {
                        const errTxt = await res.text();
                        lastError = `${model} HTTP 503: ${errTxt.substring(0, 100)}`;
                        console.warn(`[Gemini Failover to next model] ${lastError}`);
                        break;
                    }
                }

                const errTxt = await res.text();
                lastError = `${model} HTTP ${res.status}: ${errTxt.substring(0, 120)}`;
                break;

            } catch (err) {
                const isTimeout = err.name === 'TimeoutError' || err.name === 'AbortError';
                lastError = `${model}: ${isTimeout ? 'timeout 10s' : err.message}`;
                console.warn(`[Gemini Network Error] ${lastError}`);
                break;
            }
        }
    }

    throw new Error(lastError || "Tutti i modelli Flash hanno risposto con errore.");
}

function toOpenAiToolsSchema() {
    function convertSchema(node) {
        if (!node || typeof node !== 'object') return node;
        const copy = { ...node };
        if (typeof copy.type === 'string') copy.type = copy.type.toLowerCase();
        if (copy.properties && typeof copy.properties === 'object') {
            const newProps = {};
            for (const [k, v] of Object.entries(copy.properties)) newProps[k] = convertSchema(v);
            copy.properties = newProps;
        }
        if (copy.items) copy.items = convertSchema(copy.items);
        return copy;
    }

    return GEMINI_FUNCTION_DECLARATIONS.map(fn => ({
        type: "function",
        function: { name: fn.name, description: fn.description, parameters: convertSchema(fn.parameters) }
    }));
}

async function callOpenRouterWithTools(apiKey, messages, disableTools = false) {
    const staticCandidates = [
        "openrouter/free",
        "nvidia/nemotron-3.5-super-vl:free",
        "nvidia/nemotron-3.5-lightning:free",
        "google/gemini-3.6-flash",
        "google/gemini-3.8-flash"
    ];

    const tools = toOpenAiToolsSchema();
    let lastError = null;

    for (const modelId of staticCandidates) {
        try {
            const fetchOpts = {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${apiKey}`,
                    'HTTP-Referer': window.location.origin,
                    'X-Title': 'VaiMUp AI Agent'
                },
                body: JSON.stringify({
                    model: modelId,
                    messages,
                    tools,
                    tool_choice: disableTools ? "none" : "auto",
                    temperature: 0.1,
                    max_tokens: 2500
                })
            };
            if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
                fetchOpts.signal = AbortSignal.timeout(AI_FETCH_TIMEOUT_MS);
            }

            const res = await fetch('https://openrouter.ai/api/v1/chat/completions', fetchOpts);
            if (res.ok) {
                const data = await res.json();
                const msg = data?.choices?.[0]?.message;
                if (msg) return { provider: 'openrouter', model: modelId, message: msg };
            } else {
                const errBody = await res.text();
                lastError = `${modelId} HTTP ${res.status}: ${errBody.substring(0, 150)}`;
            }
        } catch (err) {
            lastError = `${modelId}: ${err.message}`;
        }
    }

    throw new Error(lastError || "Nessun endpoint OpenRouter disponibile.");
}

async function runAgenticLoop(rawQuery) {
    const apiKey = await getOrLoadAiApiKey();
    if (!apiKey) throw new Error("API_KEY_MISSING");

    const systemInstruction = buildStaticSystemInstruction();
    const userMessageWithContext = buildDynamicTurnPrefix() + rawQuery;
    const history = getCleanPersistedHistory();
    const isGoogleKey = apiKey.startsWith("AIza") || apiKey.startsWith("AQ.");
    const MAX_STEPS = 5;

    let armedActionThisTurn = null;
    let finalText = "";

    if (isGoogleKey) {
        const turnContents = history.map(h => ({
            role: h.role === 'model' ? 'model' : 'user',
            parts: [{ text: h.content }]
        }));
        turnContents.push({ role: 'user', parts: [{ text: userMessageWithContext }] });

        for (let step = 0; step < MAX_STEPS; step++) {
            const resp = await callGeminiWithTools(apiKey, systemInstruction, turnContents, 'tool_step');
            const parts = resp.content.parts || [];

            const fnCalls = parts.filter(p => p.functionCall && p.functionCall.name);
            const textParts = parts
                .filter(p => !p.thought && typeof p.text === 'string' && p.text.trim() !== '')
                .map(p => p.text.trim());

            if (fnCalls.length === 0) {
                finalText = textParts.join('\n\n');
                break;
            }

            turnContents.push({ role: 'model', parts });

            // Esecuzione parallela
            const toolResults = await Promise.all(
                fnCalls.map(async (part) => {
                    const fnName = part.functionCall.name;
                    const fnArgs = part.functionCall.args || {};
                    const resultObj = await dispatchMetaTool(fnName, fnArgs);
                    return { fnName, resultObj };
                })
            );

            const responseParts = [];
            for (const { fnName, resultObj } of toolResults) {
                if (fnName === 'propose_write_operation' && resultObj && resultObj.status === 'ARMED_FOR_CONFIRMATION') {
                    armedActionThisTurn = window._aiAgentContext.pendingAction;
                }
                responseParts.push({
                    functionResponse: { name: fnName, response: { result: resultObj } }
                });
            }

            // ⚡ SHORT-CIRCUIT: Se ha armato un'azione (es. appuntamento), salta il roundtrip e mostra subito la card!
            if (armedActionThisTurn) {
                finalText = `Ho verificato i dettagli e preparato l'operazione richiesta. Controlla e conferma qui sotto:`;
                break;
            }

            turnContents.push({ role: 'user', parts: responseParts });

            // ⚡ FAST-PATH SINTESI ANALITICA: Se ha eseguito un'analisi, genera subito la risposta finale veloce
            const hasAnalytics = toolResults.some(r => r.fnName === 'run_business_analytics');
            if (hasAnalytics) {
                updateLiveLoaderStatus('Scrivo la risposta...');
                const fastSynth = await callGeminiWithTools(apiKey, systemInstruction, turnContents, 'synthesis_only');
                const fastText = (fastSynth.content.parts || [])
                    .filter(p => !p.thought && typeof p.text === 'string' && p.text.trim() !== '')
                    .map(p => p.text.trim())
                    .join('\n\n');
                if (fastText) {
                    finalText = fastText;
                    break;
                }
            }
        }

        if (!finalText && !armedActionThisTurn) {
            updateLiveLoaderStatus('Scrivo la risposta finale...');
            turnContents.push({
                role: 'user',
                parts: [{ text: "Non chiamare altri tool. Rispondi subito in modo sintetico e chiaro usando esclusivamente i dati già estratti sopra." }]
            });
            const forcedResp = await callGeminiWithTools(apiKey, systemInstruction, turnContents, 'synthesis_only');
            finalText = (forcedResp.content.parts || [])
                .filter(p => !p.thought && typeof p.text === 'string' && p.text.trim() !== '')
                .map(p => p.text.trim())
                .join('\n\n');
        }
    } else {
        const messages = [{ role: 'system', content: systemInstruction }];
        for (const h of history) messages.push({ role: h.role === 'model' ? 'assistant' : 'user', content: h.content });
        messages.push({ role: 'user', content: userMessageWithContext });

        for (let step = 0; step < MAX_STEPS; step++) {
            const resp = await callOpenRouterWithTools(apiKey, messages, false);
            const msg = resp.message;
            const toolCalls = Array.isArray(msg.tool_calls) ? msg.tool_calls : [];

            if (toolCalls.length === 0) {
                finalText = (msg.content || '').trim();
                break;
            }

            messages.push(msg);

            const toolResults = await Promise.all(
                toolCalls.map(async (tc) => {
                    const fnName = tc.function?.name;
                    let fnArgs = {};
                    try { fnArgs = tc.function?.arguments ? JSON.parse(tc.function.arguments) : {}; } catch (e) { fnArgs = {}; }
                    const resultObj = await dispatchMetaTool(fnName, fnArgs);
                    return { id: tc.id, fnName, resultObj };
                })
            );

            for (const { id, fnName, resultObj } of toolResults) {
                if (fnName === 'propose_write_operation' && resultObj && resultObj.status === 'ARMED_FOR_CONFIRMATION') {
                    armedActionThisTurn = window._aiAgentContext.pendingAction;
                }
                messages.push({ role: 'tool', tool_call_id: id, content: JSON.stringify(resultObj) });
            }

            if (armedActionThisTurn) {
                finalText = `Ho verificato i dettagli e preparato l'operazione richiesta. Controlla e conferma qui sotto:`;
                break;
            }
        }

        if (!finalText && !armedActionThisTurn) {
            updateLiveLoaderStatus('Scrivo la risposta finale...');
            messages.push({ role: 'user', content: "Sintetizza subito la risposta in italiano usando i dati già estratti." });
            const forcedResp = await callOpenRouterWithTools(apiKey, messages, true);
            finalText = (forcedResp.message?.content || '').trim();
        }
    }

    return {
        finalText: finalText || "Elaborazione completata.",
        armedAction: armedActionThisTurn
    };
}

// -------------------------------------------------------------------------
// 7. BUILDER CARD HITL DETERMINISTICA
// -------------------------------------------------------------------------
function buildHitlConfirmationCardHtml(pending) {
    if (!pending) return '';

    const isDelete = pending.action === 'DELETE';
    const isUpdate = pending.action === 'UPDATE';

    let confirmLabel = '✓ Conferma ed Esegui';
    let confirmStyle = 'background:#00B894;color:#fff;border:none;';
    if (isDelete) {
        confirmLabel = '🗑️ Conferma ed Elimina';
        confirmStyle = 'background:#dc2626;color:#fff;border:none;';
    } else if (isUpdate) {
        confirmLabel = '✓ Conferma Modifica';
    }

    const warningsHtml = (pending.warnings && pending.warnings.length > 0)
        ? `<div style="background:#fef3c7;border:1px solid #fde68a;color:#92400e;padding:8px 10px;border-radius:8px;font-size:11.5px;margin-top:8px;"><b>⚠️ Avvisi rilevati:</b><br>${pending.warnings.map(w => `• ${escapeHtml(w)}`).join('<br>')}</div>`
        : '';

    const diffBlock = pending.diffHtml
        ? `<div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:8px;padding:8px 10px;margin-top:8px;"><div style="font-size:10px;font-weight:800;color:#64748b;text-transform:uppercase;margin-bottom:4px;">Modifiche (Prima ➔ Dopo)</div>${pending.diffHtml}</div>`
        : '';

    return `<div style="margin-top:10px;background:#f8fafc;border:1.5px solid #c4b5fd;border-left:5px solid ${isDelete ? '#dc2626' : '#6C5CE7'};border-radius:12px;padding:12px;">` +
        `<div style="font-size:11px;font-weight:800;color:${isDelete ? '#dc2626' : '#4338ca'};text-transform:uppercase;margin-bottom:4px;">📋 Operazione in attesa di conferma (${escapeHtml(pending.action)} • ${escapeHtml(pending.table)})</div>` +
        `<div style="font-size:13px;font-weight:700;color:#1e1b4b;">${escapeHtml(pending.summary)}</div>` +
        diffBlock +
        warningsHtml +
        `<div class="ai-hitl-actions" style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;">` +
        `<button type="button" class="btn" style="padding:8px 14px;font-size:12px;font-weight:800;cursor:pointer;border-radius:8px;min-height:unset;${confirmStyle}" onclick="window.confirmAiPendingAction(this)">${confirmLabel}</button>` +
        `<button type="button" class="btn" style="padding:8px 14px;font-size:12px;font-weight:700;cursor:pointer;border-radius:8px;min-height:unset;background:#e2e8f0;color:#334155;border:none;" onclick="window.cancelAiPendingAction(this)">✕ Annulla</button>` +
        `</div></div>`;
}

// -------------------------------------------------------------------------
// 8. ENTRYPOINT CONVERSAZIONALE PRINCIPALE
// -------------------------------------------------------------------------
async function processAiAgentQuery(userQuery) {
    const rawQuery = (userQuery || '').trim();
    if (!rawQuery) return "Scrivi o pronuncia una richiesta per iniziare.";
    const q = rawQuery.toLowerCase();

    if (window._aiAgentContext.pendingAction) {
        const isStrictApproval = /^(s[ìi]|conferma|procedi|esegui|ok|vai|fatto|perfetto)$/i.test(q);
        const isStrictCancel = /^(no|annulla|cancella operazione|lascia stare|stop)$/i.test(q);

        if (isStrictApproval) return await confirmAiPendingAction(null);
        if (isStrictCancel) return cancelAiPendingAction(null);
        window._aiAgentContext.pendingAction = null;
    }

    const directGuide = getDeterministicAppGuide(q);
    if (directGuide) {
        window._aiChatHistory.push({ role: 'user', content: rawQuery });
        window._aiChatHistory.push({ role: 'model', content: directGuide.replace(/<[^>]*>/g, ' ') });
        return directGuide;
    }

    try {
        const t0 = performance.now();
        const { finalText, armedAction } = await runAgenticLoop(rawQuery);
        console.log(`⏱️ [VAIMUP AI] Risposta totale in ${Math.round(performance.now() - t0)} ms`);

        window._aiChatHistory.push({ role: 'user', content: rawQuery });
        window._aiChatHistory.push({ role: 'model', content: finalText });

        let formattedHtml = formatAiMarkdownToHtml(finalText);
        if (armedAction) {
            formattedHtml += buildHitlConfirmationCardHtml(armedAction);
        }
        return formattedHtml;

    } catch (err) {
        if (err.message === "API_KEY_MISSING") {
            return "🤖 Il servizio IA non è configurato sul database. Chiedi all'amministratore di inserire la chiave API nella tabella <code>settings</code>.";
        }
        console.error("❌ [VAIMUP AI ERROR]:", err);
        return `⚠️ Errore di comunicazione con il motore IA: ${escapeHtml(err.message)}`;
    }
}
window.processAiAgentQuery = processAiAgentQuery;

// -------------------------------------------------------------------------
// 9. ESECUZIONE COMPOSITA HUMAN-IN-THE-LOOP & REFRESH UI GLOBALE
// -------------------------------------------------------------------------
async function refreshAllAppViewsAfterAiWrite() {
    try {
        if (typeof refreshAllData === 'function') await refreshAllData();
        if (typeof renderCalendar === 'function') renderCalendar();
        if (typeof renderProducts === 'function') await renderProducts();
        if (typeof renderServices === 'function') await renderServices();
        if (typeof renderCust === 'function') renderCust();
        if (typeof renderSuppliers === 'function') await renderSuppliers();
        if (typeof loadExpenses === 'function') await loadExpenses();
        if (typeof loadBalance === 'function') await loadBalance();
        if (typeof loadDailyTargetWidget === 'function') await loadDailyTargetWidget();
        if (typeof updateStats === 'function') await updateStats();
    } catch (e) {
        console.warn("[AI UI Refresh Warning]:", e);
    }
}

async function confirmAiPendingAction(btnElement = null) {
    const pending = window._aiAgentContext.pendingAction;
    if (!pending) {
        const msg = "⚠️ Nessuna operazione in attesa di conferma.";
        if (btnElement) appendAgentMessage(msg, false, btnElement);
        return msg;
    }

    if (btnElement) {
        const container = btnElement.closest('.ai-hitl-actions');
        if (container) {
            container.innerHTML = '<span style="font-size:11px;font-weight:800;color:#047857;background:#dcfce7;padding:4px 8px;border-radius:6px;">✓ Azione confermata ed eseguita</span>';
        }
    }

    window._aiAgentContext.pendingAction = null;
    invalidateAiReadCache();
    const salonId = getActiveSalonId();
    const nowIso = new Date().toISOString();

    try {
        const { action, table, payload, id, meta } = pending;
        const targetId = id || payload?.id;

        if (table === 'settings') {
            await window.universalQuery({ action: 'UPSERT_SETTING', data: { key: payload.key, value: payload.value } });
        } else if (table === 'inventory') {
            if (action === 'INSERT') {
                await window.universalQuery({ action: 'INSERT', table: 'inventory', data: payload });
                await window.universalQuery({
                    action: 'INSERT',
                    table: 'price_history',
                    data: {
                        id: crypto.randomUUID(), salon_id: salonId, product_id: payload.id,
                        cost: meta?.cost || 0, price: meta?.price || 0, date_from: nowIso, date_to: null
                    }
                });
                if (meta?.create_initial_fifo_lot) {
                    await window.universalQuery({
                        action: 'INSERT',
                        table: 'stock_lots',
                        data: {
                            id: crypto.randomUUID(), salon_id: salonId, product_id: payload.id,
                            initial_qty: payload.stock, qty_remaining: payload.stock,
                            unit_cost: meta?.cost || 0, created_at: nowIso
                        }
                    });
                }
            } else if (action === 'UPDATE') {
                await window.universalQuery({ action: 'UPDATE', table: 'inventory', data: payload, id: targetId });
                if (meta?.update_price_history) {
                    const history = await window.universalQuery({ action: 'GET_HISTORY', id: targetId }) || [];
                    const active = history.find(h => !h.date_to);
                    if (active) {
                        await window.universalQuery({ action: 'UPDATE', table: 'price_history', data: { date_to: nowIso }, id: active.id });
                    }
                    await window.universalQuery({
                        action: 'INSERT',
                        table: 'price_history',
                        data: {
                            id: crypto.randomUUID(), salon_id: salonId, product_id: targetId,
                            cost: meta.cost || 0, price: meta.price || 0, date_from: nowIso, date_to: null
                        }
                    });
                }
            } else if (action === 'DELETE') {
                const history = await window.universalQuery({ action: 'GET_HISTORY', id: targetId }) || [];
                for (const h of history) {
                    await window.universalQuery({ action: 'DELETE', table: 'price_history', id: h.id });
                }
                await window.universalQuery({ action: 'DELETE', table: 'inventory', id: targetId });
            }
        } else if (table === 'appointments') {
            if (action === 'DELETE') {
                await window.universalQuery({ action: 'RELEASE_WORKSTATION_BOOKING', data: { appointmentId: targetId } }).catch(() => {});
                if (typeof restorePackageSessionIfApplicable === 'function') {
                    await restorePackageSessionIfApplicable(payload).catch(() => {});
                }
                await window.universalQuery({ action: 'DELETE', table: 'appointments', id: targetId });
                window._aiAgentContext.lastAppointment = null;
                window._aiAgentContext.lastAppointmentId = null;
            } else if (action === 'UPDATE') {
                await window.universalQuery({ action: 'UPDATE', table: 'appointments', data: payload, id: targetId });
                window._aiAgentContext.lastAppointment = { ...payload, id: targetId };
                window._aiAgentContext.lastAppointmentId = targetId;
                window._aiAgentContext.lastCustomer = payload.cust_name;
            } else if (action === 'INSERT') {
                const res = await window.universalQuery({ action: 'INSERT', table: 'appointments', data: payload });
                const savedId = res?.lastInsertRowid || res?.id || targetId;
                if (meta?.workstation_id) {
                    await window.universalQuery({
                        action: 'BOOK_WORKSTATION_ATOMIC',
                        data: {
                            workstationId: meta.workstation_id,
                            date: payload.date,
                            startTime: payload.time,
                            endTime: payload.end_time,
                            appointmentId: savedId,
                            operatorName: payload.assigned_user,
                            notes: `Appuntamento: ${payload.cust_name} (${payload.service})`
                        }
                    }).catch(() => {});
                }
                window._aiAgentContext.lastAppointment = { ...payload, id: savedId };
                window._aiAgentContext.lastAppointmentId = savedId;
                window._aiAgentContext.lastCustomer = payload.cust_name;
            }
        } else {
            if (action === 'INSERT') await window.universalQuery({ action: 'INSERT', table, data: payload });
            else if (action === 'UPDATE') await window.universalQuery({ action: 'UPDATE', table, data: payload, id: targetId });
            else if (action === 'DELETE') await window.universalQuery({ action: 'DELETE', table, id: targetId });
        }

        await refreshAllAppViewsAfterAiWrite();

        const successText = `✅ <b>Operazione completata con successo!</b><br>${escapeHtml(pending.summary)}`;
        window._aiChatHistory.push({ role: 'model', content: `Operazione confermata ed eseguita: ${pending.summary}` });

        if (btnElement) {
            appendAgentMessage(successText, false, btnElement);
            if (typeof window.speakAiResponse === 'function') window.speakAiResponse(successText);
        }
        return successText;

    } catch (err) {
        const errorText = `❌ Errore durante l'esecuzione: ${escapeHtml(err.message)}`;
        if (btnElement) appendAgentMessage(errorText, false, btnElement);
        return errorText;
    }
}
window.confirmAiPendingAction = confirmAiPendingAction;

function cancelAiPendingAction(btnElement = null) {
    window._aiAgentContext.pendingAction = null;

    if (btnElement) {
        const container = btnElement.closest('.ai-hitl-actions');
        if (container) {
            container.innerHTML = '<span style="font-size:11px;font-weight:800;color:#dc2626;background:#fee2e2;padding:4px 8px;border-radius:6px;">✕ Operazione annullata</span>';
        }
    }

    const cancelText = "❌ <b>Operazione annullata.</b> Nessuna modifica è stata applicata al database.";
    window._aiChatHistory.push({ role: 'model', content: "Operazione annullata dall'utente." });

    if (btnElement) {
        appendAgentMessage(cancelText, false, btnElement);
        if (typeof window.speakAiResponse === 'function') window.speakAiResponse(cancelText);
    }
    return cancelText;
}
window.cancelAiPendingAction = cancelAiPendingAction;

// -------------------------------------------------------------------------
// 10. DOM MESSAGING, SINTESI VOCALE & PUSH-TO-TALK
// -------------------------------------------------------------------------
function appendAgentMessage(content, isUser = false, sourceBtn = null) {
    const chatBox = document.getElementById('ai-chat-messages');
    const drawerBox = document.getElementById('ai-drawer-messages');
    const formattedContent = String(content).replace(/\n/g, '<br>');

    const userHtml = `<div style="background:#ede9fe;color:#4338ca;padding:12px 16px;border-radius:12px;align-self:flex-end;max-width:85%;font-size:13px;line-height:1.4;font-weight:600;margin-top:6px;">${formattedContent}</div>`;
    const botHtml = `<div style="background:white;padding:14px 16px;border-radius:12px;border:1px solid #e2e8f0;align-self:flex-start;max-width:88%;font-size:13px;line-height:1.5;color:#1e1b4b;display:flex;flex-direction:column;gap:8px;margin-top:6px;"><div>🤖 ${formattedContent}</div><button type="button" class="btn" style="align-self:flex-start;padding:2px 6px;font-size:10px;background:#ede9fe;color:#6d28d9;border:1px solid #c4b5fd;border-radius:4px;cursor:pointer;min-height:unset;" onclick="window.speakAiResponse(this.previousElementSibling.innerText)">🔊 Ascolta</button></div>`;
    const htmlToInsert = isUser ? userHtml : botHtml;

    if (sourceBtn) {
        const targetContainer = sourceBtn.closest('#ai-chat-messages, #ai-drawer-messages');
        if (targetContainer) {
            targetContainer.innerHTML += htmlToInsert;
            targetContainer.scrollTop = targetContainer.scrollHeight;
            return;
        }
    }

    if (chatBox) {
        chatBox.innerHTML += htmlToInsert;
        chatBox.scrollTop = chatBox.scrollHeight;
    }
    if (drawerBox) {
        drawerBox.innerHTML += htmlToInsert;
        drawerBox.scrollTop = drawerBox.scrollHeight;
    }
}
window.appendAgentMessage = appendAgentMessage;

function speakAiResponse(text) {
    if (!('speechSynthesis' in window) || !text) return;
    window.speechSynthesis.cancel();

    let clean = String(text)
        .replace(/<[^>]*>/g, ' ')
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/[*_~`#]/g, ' ')
        .replace(/([\u2700-\u27BF]|[\uE000-\uF8FF]|\uD83C[\uDC00-\uDFFF]|\uD83D[\uDC00-\uDFFF]|[\u2011-\u26FF]|\uD83E[\uDD10-\uDDFF])/g, '')
        .replace(/\s+/g, ' ')
        .trim();

    if (!clean) return;
    if (clean.length > 280) {
        const cut = clean.substring(0, 280).lastIndexOf('.');
        clean = cut > 60 ? clean.substring(0, cut + 1) : clean.substring(0, 280) + '...';
    }

    const u = new SpeechSynthesisUtterance(clean);
    u.lang = 'it-IT';
    u.rate = 0.98;
    const voices = window.speechSynthesis.getVoices();
    const it = voices.find(v => v.lang === 'it-IT' && (v.name.includes('Google') || v.name.includes('Natural') || v.name.includes('Cosimo') || v.name.includes('Elsa')));
    if (it) u.voice = it;
    window.speechSynthesis.speak(u);
}
window.speakAiResponse = speakAiResponse;

function sendQuickAiPrompt(text) {
    const input = document.getElementById('ai-user-input');
    if (input) {
        input.value = text;
        if (typeof sendAIQuery === 'function') sendAIQuery();
    }
}
window.sendQuickAiPrompt = sendQuickAiPrompt;

function sendQuickAiPromptDrawer(text) {
    const input = document.getElementById('ai-drawer-input');
    if (input) {
        input.value = text;
        if (typeof sendAIDrawerQuery === 'function') sendAIDrawerQuery();
    }
}
window.sendQuickAiPromptDrawer = sendQuickAiPromptDrawer;

let pttSpeechRecognizer = null;
let isPttListening = false;

function togglePushToTalkVoice() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
        return alert("Il tuo browser non supporta il riconoscimento vocale nativo. Consigliamo Google Chrome o Microsoft Edge.");
    }

    const micBtn = document.getElementById('ai-mic-btn');
    if (isPttListening) {
        if (pttSpeechRecognizer) { try { pttSpeechRecognizer.stop(); } catch (e) {} }
        if (micBtn) { micBtn.style.background = '#f1f5f9'; micBtn.style.color = '#475569'; micBtn.innerText = '🎙️'; }
        isPttListening = false;
        return;
    }

    try {
        pttSpeechRecognizer = new SpeechRecognition();
        pttSpeechRecognizer.lang = 'it-IT';
        pttSpeechRecognizer.interimResults = false;
        pttSpeechRecognizer.maxAlternatives = 1;

        pttSpeechRecognizer.onstart = () => {
            isPttListening = true;
            if (micBtn) { micBtn.style.background = '#fee2e2'; micBtn.style.color = '#dc2626'; micBtn.innerText = '🔴'; }
        };
        pttSpeechRecognizer.onresult = (event) => {
            const transcript = event.results?.[0]?.[0]?.transcript?.trim() || "";
            if (micBtn) { micBtn.style.background = '#f1f5f9'; micBtn.style.color = '#475569'; micBtn.innerText = '🎙️'; }
            isPttListening = false;
            if (transcript.length > 1) {
                const inputField = document.getElementById('ai-user-input');
                if (inputField) inputField.value = transcript;
                if (typeof sendAIQuery === 'function') sendAIQuery();
            }
        };
        pttSpeechRecognizer.onerror = () => {
            if (micBtn) { micBtn.style.background = '#f1f5f9'; micBtn.style.color = '#475569'; micBtn.innerText = '🎙️'; }
            isPttListening = false;
        };
        pttSpeechRecognizer.onend = () => {
            if (micBtn) { micBtn.style.background = '#f1f5f9'; micBtn.style.color = '#475569'; micBtn.innerText = '🎙️'; }
            isPttListening = false;
        };
        pttSpeechRecognizer.start();
    } catch (err) {
        console.error("Errore avvio Push-To-Talk:", err);
    }
}
window.togglePushToTalkVoice = togglePushToTalkVoice;