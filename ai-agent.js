// =========================================================================
// 🤖 VAIMUP AUTONOMOUS AGENT v3.4 - ULTRA-FAST FLASH-LITE & 1-STEP HITL
// Primario: gemini-3.5-flash-lite | Timeout 12s | Cooldown 503 | Zero Waste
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

if (!window._aiBlockedModels) window._aiBlockedModels = new Set();      // 403 / 404 permanenti in sessione
if (!window._aiCooldownModels) window._aiCooldownModels = new Map();   // 503 / 429 cooldown 60s
if (!window._aiShortCache) window._aiShortCache = new Map();
const AI_READ_CACHE_TTL_MS = 20000;
const AI_MODEL_COOLDOWN_MS = 60000;
const AI_FETCH_TIMEOUT_MS = 12000;

function invalidateAiReadCache() {
    if (window._aiShortCache) window._aiShortCache.clear();
}

function isModelAvailable(model) {
    if (window._aiBlockedModels.has(model)) return false;
    const until = window._aiCooldownModels.get(model);
    if (until && Date.now() < until) return false;
    if (until && Date.now() >= until) window._aiCooldownModels.delete(model);
    return true;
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
            `1. Nel menu laterale apri <b>"📈 Report Vendite"</b> (sezione <i>Gestione & Analisi</i>).<br>` +
            `2. Filtra la vendita (Data, Cliente, Prodotto o Venditore).<br>` +
            `3. Clicca su <b>"Storna"</b> a destra e conferma.<br><br>` +
            `✨ Ripristina automaticamente giacenze, lotti FIFO (anche consumabili) e ricalcola il bilancio.`;
    }

    if (q.includes('carico') && (q.includes('magazzino') || q.includes('merce') || q.includes('fifo') || q.includes('prodotto'))) {
        return `📦 <b>Guida Ufficiale: Carico Merce con Lotti FIFO</b><br><br>` +
            `1. Apri <b>"📦 Magazzino Prodotti"</b>.<br>` +
            `2. Clicca <b>"⚡ Scan & Carico"</b> (laser/fotocamera) oppure l'icona <b>"📦"</b> sulla riga del prodotto.<br>` +
            `3. Inserisci quantità e costo totale e conferma.<br><br>` +
            `✨ Crea il lotto FIFO storico e, se di proprietà, registra la spesa a bilancio.`;
    }

    return null;
}
window.getDeterministicAppGuide = getDeterministicAppGuide;

// -------------------------------------------------------------------------
// 2. UTILITY TEMPORALI, DI FORMATTAZIONE E SICUREZZA TENANT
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
    let sliced = clean.slice(-8);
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
// 3. RECUPERO CHIAVE IA SILENZIOSO (ZERO ESPOSIZIONE UI)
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
// 4. SCHEMA DATA DICTIONARY E META-TOOL DECLARATIONS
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

const PROTECTED_SETTING_KEYS = ['gemini', 'openrouter', 'api_key', 'ai_key', 'secret', 'token', 'subscription_tier', 'enabled_modules'];

function isProtectedSettingKey(key) {
    const k = String(key || '').toLowerCase();
    return PROTECTED_SETTING_KEYS.some(p => k.includes(p));
}

const GEMINI_FUNCTION_DECLARATIONS = [
    {
        name: "query_data",
        description: "Interroga qualsiasi tabella del database locale del salone. Supporta filtri, ricerca fuzzy, intervalli date, ordinamento e aggregazioni (count, sum, avg, min, max, group_by). Su stock_lots arricchisce con product_name e total_lot_cost.",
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
        description: "Esegue analisi ufficiali (margini reali, volumi, RFM, cross-selling, bilancio mensile, report vendite, stagionalità) e simulazioni What-If (WHAT_IF_PRICE_CHANGE, WHAT_IF_BULK_PURCHASE, WHAT_IF_BREAK_EVEN, WHAT_IF_STAFF_SATURATION).",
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
        description: "Verifica turni lavorativi, pause pranzo, chiusure/ferie, sovrapposizioni agenda e disponibilità cabina. Utile solo se l'utente chiede esplicitamente di verificare slot liberi senza creare l'appuntamento.",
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
        description: "Prepara (SENZA eseguire subito) INSERT, UPDATE o DELETE su qualsiasi tabella consentita con conferma HITL. Per INSERT su appointments risolve automaticamente cliente, prezzo, durata, cabina (workstation_id o workstation_name) e verifica i vincoli orari in un solo passaggio.",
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
// 5. IMPLEMENTAZIONE DETERMINISTICA DEI 4 META-TOOL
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
    if (table === 'customers') return `${row.first_name || ''} ${row.last_name || ''} ${row.last_name || ''} ${row.first_name || ''} ${row.phone || ''} ${row.email || ''} ${row.notes || ''}`;
    if (table === 'appointments') return `${row.cust_name || ''} ${row.service || ''} ${row.assigned_user || ''} ${row.notes || ''} ${row.date || ''} ${row.time || ''}`;
    if (table === 'inventory') return `${row.name || ''} ${row.type || ''} ${row.model || ''} ${row.barcode || ''} ${row.size || ''} ${row.location || ''}`;
    if (table === 'stock_lots') return `${row.product_name || ''} ${row.product_id || ''} ${row.created_at || ''}`;
    if (table === 'sales') return `${customersMap.get(String(row.cust_id || '').trim()) || row.cust_id || ''} ${row.payment_method || ''} ${row.created_by || ''} ${row.date || ''}`;
    if (table === 'sale_items') return `${row.item_name || ''}`;
    if (table === 'expenses') return `${row.description || ''} ${row.date || ''}`;
    if (table === 'suppliers') return `${row.name || ''} ${row.contact_person || ''} ${row.phone || ''} ${row.email || ''} ${row.notes || ''}`;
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
    const [inventory, priceHistory, stockLots, suppliers] = await Promise.all([
        cachedGetAll('inventory'),
        cachedGetAll('price_history'),
        cachedGetAll('stock_lots'),
        cachedGetAll('suppliers')
    ]);

    const nowIso = new Date().toISOString();
    const suppMap = new Map(suppliers.map(s => [String(s.id), s.name]));

    return inventory.map(item => {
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
            ...item,
            current_price: activePh ? (parseFloat(activePh.price) || 0) : 0,
            current_cost: activePh ? (parseFloat(activePh.cost) || 0) : 0,
            real_stock: realStock,
            supplier_name: item.supplier_id ? (suppMap.get(String(item.supplier_id)) || null) : null
        };
    });
}

async function metaTool_query_data(params = {}) {
    const table = String(params.table || '').trim();
    if (!READABLE_TABLES.includes(table)) {
        return { error: `Tabella "${table}" non riconosciuta o non accessibile.` };
    }

    let rows = [];
    if (table === 'inventory' && params.enrich_prices !== false) {
        rows = await getEnrichedInventoryData();
    } else if (table === 'stock_lots') {
        const [lots, inventory] = await Promise.all([cachedGetAll('stock_lots'), cachedGetAll('inventory')]);
        const invMap = new Map(inventory.map(i => [String(i.id), i]));
        rows = lots.map(l => {
            const initQty = parseFloat(l.initial_qty) || 0;
            const remQty = parseFloat(l.qty_remaining) || 0;
            const unitCost = parseFloat(l.unit_cost) || 0;
            const prod = invMap.get(String(l.product_id));
            return {
                ...l,
                product_name: prod ? prod.name : 'Prodotto sconosciuto',
                total_lot_cost: Number((initQty * unitCost).toFixed(2)),
                remaining_lot_value: Number((remQty * unitCost).toFixed(2))
            };
        });
    } else {
        rows = await cachedGetAll(table);
    }

    if (table === 'users') {
        rows = rows.map(u => ({ id: u.id, salon_id: u.salon_id, username: u.username, role: u.role, color: u.color, status: u.status }));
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
    if (table === 'sales' || table === 'customer_packages' || (table === 'appointments' && params.search_text)) {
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
            return (rawVal !== undefined && rawVal !== null && String(rawVal).trim() !== '') ? String(rawVal) : 'Non specificato';
        };

        let overallCount = 0, overallSum = 0, overallMin = null, overallMax = null;
        for (const r of rows) {
            const key = getGroupKey(r);
            if (!buckets.has(key)) buckets.set(key, { key, count: 0, sum: 0, min: null, max: null });
            const b = buckets.get(key);
            const num = parseFloat(r[metricField]) || 0;
            b.count += 1; b.sum += num;
            b.min = (b.min === null) ? num : Math.min(b.min, num);
            b.max = (b.max === null) ? num : Math.max(b.max, num);

            overallCount += 1; overallSum += num;
            overallMin = (overallMin === null) ? num : Math.min(overallMin, num);
            overallMax = (overallMax === null) ? num : Math.max(overallMax, num);
        }

        const groups = Array.from(buckets.values()).map(b => {
            let val = b.count;
            if (metric === 'sum') val = Number(b.sum.toFixed(2));
            else if (metric === 'avg') val = b.count > 0 ? Number((b.sum / b.count).toFixed(2)) : 0;
            else if (metric === 'min') val = b.min !== null ? Number(b.min.toFixed(2)) : 0;
            else if (metric === 'max') val = b.max !== null ? Number(b.max.toFixed(2)) : 0;
            return { group: b.key, count: b.count, sum: Number(b.sum.toFixed(2)), avg: b.count > 0 ? Number((b.sum / b.count).toFixed(2)) : 0, value: val };
        }).sort((a, b) => b.value - a.value);

        let overallVal = overallCount;
        if (metric === 'sum') overallVal = Number(overallSum.toFixed(2));
        else if (metric === 'avg') overallVal = overallCount > 0 ? Number((overallSum / overallCount).toFixed(2)) : 0;
        else if (metric === 'min') overallVal = overallMin !== null ? Number(overallMin.toFixed(2)) : 0;
        else if (metric === 'max') overallVal = overallMax !== null ? Number(overallMax.toFixed(2)) : 0;

        return { table, total_matched_records: rows.length, metric, metric_field: metric === 'count' ? null : metricField, group_by: groupBy, overall_value: overallVal, groups: groups.slice(0, 35) };
    }

    const orderBy = params.order_by || (table === 'appointments' || table === 'sales' || table === 'expenses' ? 'date' : (table === 'stock_lots' ? 'created_at' : null));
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

    const limit = Math.min(Math.max(parseInt(params.limit, 10) || 20, 1), 60);
    const sliced = rows.slice(0, limit);

    if (table === 'customers' && sliced.length === 1) {
        window._aiAgentContext.lastCustomer = sliced[0].full_name;
        window._aiAgentContext.lastCustomerId = sliced[0].id;
    } else if (table === 'appointments' && params.search_text && sliced.length > 0) {
        window._aiAgentContext.lastCustomer = sliced[0].cust_name;
        if (sliced.length === 1) {
            window._aiAgentContext.lastAppointment = sliced[0];
            window._aiAgentContext.lastAppointmentId = sliced[0].id;
        }
    }

    return { table, total_matched: rows.length, returned_count: sliced.length, truncated: rows.length > sliced.length, records: sliced };
}

async function metaTool_run_business_analytics(params = {}) {
    const type = String(params.analysis_type || '').trim();
    const startDate = params.start_date ? resolveNaturalDate(params.start_date) : '1900-01-01';
    const endDate = params.end_date ? resolveNaturalDate(params.end_date) : '2099-12-31';

    if (type === 'GET_MARGIN_INSIGHTS') {
        const raw = await window.universalQuery({ action: 'GET_MARGIN_INSIGHTS', data: { startDate, endDate } }) || [];
        const enriched = raw.map(m => {
            const rev = parseFloat(m.total_revenue) || 0, margin = parseFloat(m.total_margin) || 0, sold = parseFloat(m.total_sold) || 0;
            return { ...m, avg_unit_revenue: sold > 0 ? Number((rev / sold).toFixed(2)) : 0, margin_pct: rev > 0 ? Number(((margin / rev) * 100).toFixed(1)) : 0 };
        });
        const filtered = params.name_filter ? enriched.filter(x => String(x.item_name || '').toLowerCase().includes(params.name_filter.toLowerCase())) : enriched;
        return { analysis_type: type, start_date: startDate, end_date: endDate, count: filtered.length, items: filtered.slice(0, 35) };
    }

    if (type === 'GET_VOLUME_INSIGHTS') {
        const raw = await window.universalQuery({ action: 'GET_VOLUME_INSIGHTS', data: { startDate, endDate } }) || [];
        return { analysis_type: type, start_date: startDate, end_date: endDate, count: raw.length, items: raw.slice(0, 35) };
    }

    if (type === 'GET_MONTHLY_BALANCE') {
        const raw = await window.universalQuery({ action: 'GET_MONTHLY_BALANCE' }) || [];
        const formatted = raw.map(m => ({
            month: m.m_label,
            salon_revenue: Number((parseFloat(m.revenue) || 0).toFixed(2)),
            expenses: Number((parseFloat(m.total_expenses) || 0).toFixed(2)),
            net_profit: Number(((parseFloat(m.revenue) || 0) - (parseFloat(m.total_expenses) || 0)).toFixed(2))
        }));
        return { analysis_type: type, months_count: formatted.length, months: formatted.slice(0, 24) };
    }

    if (type === 'GET_SEASONAL_INSIGHTS') {
        const raw = await window.universalQuery({ action: 'GET_SEASONAL_INSIGHTS' }) || [];
        return { analysis_type: type, count: raw.length, items: raw.slice(0, 40) };
    }

    if (type === 'GET_CROSS_SELLING') {
        const raw = await window.universalQuery({ action: 'GET_CROSS_SELLING' }) || [];
        const enriched = raw.map(p => ({ itemA: p.itemA, itemB: p.itemB, bought_together_count: p.occurrences, confidence_pct: p.totalA > 0 ? Number(((p.occurrences / p.totalA) * 100).toFixed(1)) : 0 }));
        return { analysis_type: type, pairs_count: enriched.length, pairs: enriched.slice(0, 25) };
    }

    if (type === 'GET_RFM_ANALYSIS') {
        const raw = await window.universalQuery({ action: 'GET_RFM_ANALYSIS', data: { nameFilter: params.name_filter || '' } }) || [];
        const segmented = raw.map(c => {
            let segment = 'Occasionale';
            if (c.recency > c.avg_recency * 2 && c.frequency > 1) segment = 'Perso';
            else if (c.recency > c.avg_recency) segment = 'A Rischio';
            else if (c.frequency > c.avg_freq && c.monetary > c.avg_monetary) segment = 'VIP';
            else if (c.frequency > 1) segment = 'Fedele';
            return { ...c, segment };
        }).sort((a, b) => b.monetary - a.monetary);
        return { analysis_type: type, customers_count: segmented.length, customers: segmented.slice(0, 35) };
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
            acc.total_discount += parseFloat(r.discount) || 0;
            acc.total_final += parseFloat(r.final_price) || 0;
            acc.total_salon_revenue += parseFloat(r.salon_revenue) || 0;
            return acc;
        }, { total_gross: 0, total_discount: 0, total_final: 0, total_salon_revenue: 0 });
        Object.keys(summary).forEach(k => { summary[k] = Number(summary[k].toFixed(2)); });
        return { analysis_type: type, total_rows: rows.length, summary, rows: rows.slice(0, 30) };
    }

    if (type === 'GET_CUSTOMER_INSIGHTS') {
        const raw = await window.universalQuery({ action: 'GET_CUSTOMER_INSIGHTS', data: { startDate, endDate } }) || [];
        return { analysis_type: type, count: raw.length, customers: raw.slice(0, 35) };
    }

    if (['GET_CURRENT_PRICE', 'GET_HISTORY', 'GET_CONSUMABLES_BY_SERVICE'].includes(type)) {
        if (!params.target_id) return { error: `Per ${type} è necessario target_id.` };
        return { analysis_type: type, target_id: params.target_id, result: await window.universalQuery({ action: type, id: params.target_id }) };
    }

    if (type === 'WHAT_IF_PRICE_CHANGE') {
        const [marginInsights, inventory, sales] = await Promise.all([
            window.universalQuery({ action: 'GET_MARGIN_INSIGHTS', data: { startDate, endDate } }),
            getEnrichedInventoryData(),
            cachedGetAll('sales')
        ]);
        const target = String(params.what_if_target || 'highest_margin');
        const targetLower = target.toLowerCase();
        const val = parseFloat(params.what_if_value);
        const deltaVal = isNaN(val) ? 10 : val;
        const unit = params.what_if_unit || 'percent';
        const marginThresh = parseFloat(params.margin_threshold_pct) || 50;

        const validDates = sales.map(s => s.date).filter(d => d && d >= startDate && d <= endDate).sort();
        let monthsSpan = 1;
        if (validDates.length >= 2) {
            monthsSpan = Math.max(((new Date(validDates[validDates.length - 1] + 'T00:00:00') - new Date(validDates[0] + 'T00:00:00')) / (1000 * 60 * 60 * 24 * 30.4)), 1);
        }

        const enriched = (marginInsights || []).map(m => {
            const inv = inventory.find(i => i.name.toLowerCase() === String(m.item_name || '').toLowerCase());
            const rev = parseFloat(m.total_revenue) || 0, margin = parseFloat(m.total_margin) || 0, sold = parseFloat(m.total_sold) || 0;
            return {
                item_name: m.item_name, type: inv ? inv.type : 'altro', sold, rev, margin,
                margin_pct: rev > 0 ? (margin / rev) * 100 : 0,
                avg_price: sold > 0 ? (rev / sold) : (inv ? inv.current_price : 0),
                avg_cost: sold > 0 ? ((parseFloat(m.total_cost) || 0) / sold) : (inv ? inv.current_cost : 0)
            };
        });

        let selected = [];
        if (targetLower === 'highest_margin') selected = enriched.filter(x => x.type === 'servizio').slice(0, 1);
        else if (targetLower === 'highest_volume') selected = [...enriched].sort((a, b) => b.sold - a.sold).slice(0, 1);
        else if (targetLower === 'margin_below') selected = enriched.filter(x => x.margin_pct < marginThresh && x.avg_price > 0);
        else if (targetLower === 'all_services') selected = enriched.filter(x => x.type === 'servizio' && x.avg_price > 0);
        else if (targetLower === 'all_products') selected = enriched.filter(x => x.type === 'prodotto' && x.avg_price > 0);
        else {
            selected = enriched.filter(x => String(x.item_name || '').toLowerCase().includes(targetLower));
            if (selected.length === 0) {
                selected = inventory.filter(i => i.name.toLowerCase().includes(targetLower)).map(inv => ({
                    item_name: inv.name, type: inv.type, sold: Math.round(monthsSpan * 10),
                    rev: inv.current_price * Math.round(monthsSpan * 10),
                    margin: (inv.current_price - inv.current_cost) * Math.round(monthsSpan * 10),
                    margin_pct: inv.current_price > 0 ? ((inv.current_price - inv.current_cost) / inv.current_price) * 100 : 0,
                    avg_price: inv.current_price, avg_cost: inv.current_cost,
                    estimated_volume_note: 'Nessuna vendita storica: simulato su 10 unità/mese'
                }));
            }
        }
        if (selected.length === 0) return { analysis_type: type, status: "NO_MATCHING_ITEMS", message: "Nessun articolo corrispondente." };

        let totalCur = 0, totalSim = 0;
        const details = selected.map(it => {
            const curP = it.avg_price;
            const newP = unit === 'euro' ? Math.max(curP + deltaVal, 0) : Math.max(curP * (1 + deltaVal / 100), 0);
            const pctChange = curP > 0 ? ((newP - curP) / curP) * 100 : 0;
            const retention = pctChange >= 0 ? Math.max(1 - ((pctChange / 100) * 0.25), 0.85) : Math.min(1 + ((Math.abs(pctChange) / 100) * 0.15), 1.15);
            const mVol = it.sold / monthsSpan, sVol = mVol * retention;
            const curM = (curP - it.avg_cost) * mVol, simM = (newP - it.avg_cost) * sVol;
            totalCur += curM; totalSim += simM;
            return {
                item_name: it.item_name, current_avg_price: Number(curP.toFixed(2)), simulated_new_price: Number(newP.toFixed(2)),
                current_margin_pct: Number(it.margin_pct.toFixed(1)),
                simulated_margin_pct: newP > 0 ? Number((((newP - it.avg_cost) / newP) * 100).toFixed(1)) : 0,
                monthly_volume_base: Number(mVol.toFixed(1)), monthly_volume_simulated: Number(sVol.toFixed(1)),
                monthly_margin_delta: Number((simM - curM).toFixed(2))
            };
        });
        return {
            analysis_type: type, target, items_analyzed: details.length,
            total_current_monthly_margin: Number(totalCur.toFixed(2)),
            total_simulated_monthly_margin: Number(totalSim.toFixed(2)),
            net_monthly_margin_delta: Number((totalSim - totalCur).toFixed(2)),
            net_yearly_margin_delta: Number(((totalSim - totalCur) * 12).toFixed(2)),
            details: details.slice(0, 20)
        };
    }

    if (type === 'WHAT_IF_BULK_PURCHASE') {
        const yearNow = getTodayYmd().substring(0, 4);
        const sDate = params.start_date ? resolveNaturalDate(params.start_date) : `${yearNow}-01-01`;
        const eDate = params.end_date ? resolveNaturalDate(params.end_date) : `${yearNow}-12-31`;
        const filterStr = (params.name_filter || (params.what_if_target && params.what_if_target !== 'ALL' ? params.what_if_target : '') || '').trim();

        const [inventory, allLots, allExpenses, allSales, allSaleItems] = await Promise.all([
            getEnrichedInventoryData(),
            cachedGetAll('stock_lots'),
            cachedGetAll('expenses'),
            cachedGetAll('sales'),
            cachedGetAll('sale_items')
        ]);

        let targetProducts = inventory.filter(i => i.type === 'prodotto');
        if (filterStr) targetProducts = targetProducts.filter(p => fuzzyTokensMatch(`${p.name} ${p.model || ''} ${p.barcode || ''}`, filterStr));
        if (targetProducts.length === 0) return { analysis_type: type, status: "PRODUCT_NOT_FOUND", message: `Nessun prodotto trovato per "${filterStr}".` };

        const salesMap = new Map(allSales.map(s => [String(s.id), s]));
        const hasVal = params.what_if_value !== undefined && params.what_if_value !== null && !isNaN(parseFloat(params.what_if_value));
        const whatIfVal = hasVal ? parseFloat(params.what_if_value) : null;
        const whatIfUnit = params.what_if_unit || 'euro';

        let grandTotalSpent = 0, grandTotalUnits = 0;
        const products = [];

        for (const prod of targetProducts) {
            const lots = allLots.filter(l => String(l.product_id) === String(prod.id)).filter(l => {
                const d = l.created_at ? String(l.created_at).substring(0, 10) : '';
                return !d || (d >= sDate && d <= eDate);
            }).sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || '')));

            const matchingExpenses = allExpenses.filter(e => {
                if (!e.date || e.date < sDate || e.date > eDate) return false;
                const desc = String(e.description || '').toLowerCase();
                return (desc.includes('carico') || desc.includes('acquisto') || desc.includes('fornit')) && fuzzyTokensMatch(desc, prod.name);
            });

            const totalUnitsLots = lots.reduce((s, l) => s + (parseFloat(l.initial_qty) || 0), 0);
            const totalRemainingLots = lots.reduce((s, l) => s + (parseFloat(l.qty_remaining) || 0), 0);
            const totalSpentLots = lots.reduce((s, l) => s + ((parseFloat(l.initial_qty) || 0) * (parseFloat(l.unit_cost) || 0)), 0);
            const totalSpentExpenses = matchingExpenses.reduce((s, e) => s + (parseFloat(e.amount) || 0), 0);

            const effectiveSpent = totalSpentLots > 0 ? totalSpentLots : totalSpentExpenses;
            const weightedAvgUnitCost = totalUnitsLots > 0 ? (effectiveSpent / totalUnitsLots) : (prod.current_cost || 0);
            const unitCosts = lots.map(l => parseFloat(l.unit_cost) || 0).filter(c => c > 0);
            const firstUnitCost = unitCosts.length > 0 ? unitCosts[0] : (prod.current_cost || 0);
            const lastUnitCost = unitCosts.length > 0 ? unitCosts[unitCosts.length - 1] : (prod.current_cost || 0);

            const soldInPeriod = allSaleItems.filter(si => {
                const sale = salesMap.get(String(si.sale_id));
                return sale && sale.date && sale.date >= sDate && sale.date <= eDate &&
                       String(si.item_name || '').toLowerCase() === String(prod.name || '').toLowerCase();
            }).reduce((s, si) => s + (parseFloat(si.qty) || 1), 0);

            grandTotalSpent += effectiveSpent;
            grandTotalUnits += totalUnitsLots;

            let whatIfComparison = null;
            if (hasVal) {
                if (whatIfUnit === 'percent') {
                    const discTotal = effectiveSpent * (1 - whatIfVal / 100);
                    whatIfComparison = { mode: 'discount_percent', discount_pct: whatIfVal, hypothetical_total_cost: Number(discTotal.toFixed(2)), savings_euro: Number((effectiveSpent - discTotal).toFixed(2)) };
                } else {
                    const unitXTotalCost = totalUnitsLots * whatIfVal;
                    whatIfComparison = {
                        interpretation_A_total_lump_sum_euro: {
                            hypothetical_total_cost: Number(whatIfVal.toFixed(2)),
                            savings_euro: Number((effectiveSpent - whatIfVal).toFixed(2)),
                            savings_pct: effectiveSpent > 0 ? Number((((effectiveSpent - whatIfVal) / effectiveSpent) * 100).toFixed(1)) : 0,
                            implied_unit_cost: totalUnitsLots > 0 ? Number((whatIfVal / totalUnitsLots).toFixed(2)) : 0
                        },
                        interpretation_B_unit_price_euro: {
                            hypothetical_total_cost: Number(unitXTotalCost.toFixed(2)),
                            savings_euro: Number((effectiveSpent - unitXTotalCost).toFixed(2)),
                            savings_pct: effectiveSpent > 0 ? Number((((effectiveSpent - unitXTotalCost) / effectiveSpent) * 100).toFixed(1)) : 0
                        }
                    };
                }
            }

            products.push({
                product_name: prod.name,
                unit: prod.unit || 'Pezzi',
                is_consignment: Boolean(prod.is_consignment),
                current_selling_price: prod.current_price,
                current_real_stock: prod.real_stock,
                lots_count: lots.length,
                total_units_purchased: totalUnitsLots,
                units_remaining_from_period_lots: totalRemainingLots,
                units_sold_in_period: soldInPeriod,
                effective_total_spent: Number(effectiveSpent.toFixed(2)),
                weighted_avg_unit_cost: Number(weightedAvgUnitCost.toFixed(2)),
                first_unit_cost_in_period: Number(firstUnitCost.toFixed(2)),
                last_unit_cost_in_period: Number(lastUnitCost.toFixed(2)),
                lots_history: lots.slice(0, 12).map(l => ({
                    date: l.created_at ? String(l.created_at).substring(0, 10) : '',
                    qty: parseFloat(l.initial_qty) || 0,
                    unit_cost: parseFloat(l.unit_cost) || 0,
                    lot_total: Number(((parseFloat(l.initial_qty) || 0) * (parseFloat(l.unit_cost) || 0)).toFixed(2))
                })),
                what_if_bulk_purchase: whatIfComparison
            });
        }

        return {
            analysis_type: type, period: `${sDate} -> ${eDate}`,
            products_analyzed: products.length,
            grand_total_units_purchased: grandTotalUnits,
            grand_total_spent_euro: Number(grandTotalSpent.toFixed(2)),
            products: products.slice(0, 15)
        };
    }

    if (type === 'WHAT_IF_BREAK_EVEN') {
        const todayStr = getTodayYmd();
        const targetMonth = params.start_date ? resolveNaturalDate(params.start_date).substring(0, 7) : todayStr.substring(0, 7);
        const [year, month] = targetMonth.split('-').map(Number);
        const daysInMonth = new Date(year, month, 0).getDate();

        const [expenses, balance, schedules, users, appointments] = await Promise.all([
            cachedGetAll('expenses'),
            window.universalQuery({ action: 'GET_MONTHLY_BALANCE' }),
            cachedGetAll('operator_schedules'),
            cachedGetAll('users'),
            cachedGetAll('appointments')
        ]);

        const monthExp = expenses.filter(e => e.date && e.date.startsWith(targetMonth)).reduce((s, e) => s + (parseFloat(e.amount) || 0), 0);
        const monthBal = (balance || []).find(b => b.m_label === targetMonth);
        const monthRev = monthBal ? (parseFloat(monthBal.revenue) || 0) : 0;

        const activeUsernames = new Set(users.map(u => String(u.username || '').trim().toLowerCase()));
        const activeSchedules = schedules.filter(s => activeUsernames.has(String(s.username || '').trim().toLowerCase()));
        const closureDates = new Set();
        appointments.forEach(a => {
            if (a.date && a.date.startsWith(targetMonth)) {
                const txt = `${a.cust_name || ''} ${a.service || ''}`.toLowerCase();
                if (txt.includes('chiusura') || txt.includes('ferie')) closureDates.add(a.date);
            }
        });

        const todayObj = new Date(todayStr + 'T00:00:00');
        let workingDaysRemaining = 0;
        for (let d = 1; d <= daysInMonth; d++) {
            const dt = new Date(year, month - 1, d);
            const dStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
            if (dt < todayObj || closureDates.has(dStr)) continue;
            const dow = dt.getDay();
            const working = activeSchedules.length > 0 ? activeSchedules.some(s => Number(s.day_of_week) === dow && Number(s.is_working) === 1) : (dow !== 0);
            if (working) workingDaysRemaining++;
        }

        const gap = Math.max(monthExp - monthRev, 0);
        return {
            analysis_type: type, month: targetMonth,
            monthly_expenses: Number(monthExp.toFixed(2)),
            month_to_date_salon_revenue: Number(monthRev.toFixed(2)),
            remaining_to_break_even: Number(gap.toFixed(2)),
            break_even_reached: gap === 0,
            working_days_remaining: workingDaysRemaining,
            required_daily_revenue: Number((workingDaysRemaining > 0 ? gap / workingDaysRemaining : gap).toFixed(2))
        };
    }

    if (type === 'WHAT_IF_STAFF_SATURATION') {
        const sDate = params.start_date ? resolveNaturalDate(params.start_date) : getTodayYmd();
        let eDate = params.end_date ? resolveNaturalDate(params.end_date) : null;
        if (!eDate) {
            const d = new Date(sDate + 'T00:00:00');
            d.setDate(d.getDate() + 6);
            eDate = d.toISOString().split('T')[0];
        }
        const [users, schedules, appointments] = await Promise.all([cachedGetAll('users'), cachedGetAll('operator_schedules'), cachedGetAll('appointments')]);

        const staffStats = users.map(u => {
            const uname = u.username, uLower = String(uname || '').trim().toLowerCase();
            let availableMinutes = 0, bookedMinutes = 0, appointmentsCount = 0;
            const dCur = new Date(sDate + 'T00:00:00'), dEnd = new Date(eDate + 'T00:00:00');
            while (dCur <= dEnd) {
                const dStr = `${dCur.getFullYear()}-${String(dCur.getMonth() + 1).padStart(2, '0')}-${String(dCur.getDate()).padStart(2, '0')}`;
                const dow = dCur.getDay();
                const isClosed = appointments.some(a => a.date === dStr && (!a.assigned_user || String(a.assigned_user).trim().toLowerCase() === uLower) && `${a.cust_name || ''} ${a.service || ''}`.toLowerCase().match(/chiusura|ferie/));
                if (!isClosed) {
                    const sched = schedules.find(s => String(s.username || '').trim().toLowerCase() === uLower && Number(s.day_of_week) === dow);
                    if (sched && Number(sched.is_working) === 1) {
                        if (sched.start_time_1 && sched.end_time_1) availableMinutes += diffTimeMinutes(sched.start_time_1, sched.end_time_1);
                        if (sched.start_time_2 && sched.end_time_2) availableMinutes += diffTimeMinutes(sched.start_time_2, sched.end_time_2);
                    }
                }
                dCur.setDate(dCur.getDate() + 1);
            }
            appointments.forEach(a => {
                if (!a.date || a.date < sDate || a.date > eDate) return;
                if (String(a.assigned_user || 'admin').trim().toLowerCase() !== uLower) return;
                if (`${a.cust_name || ''} ${a.service || ''}`.toLowerCase().match(/pausa|pranzo|chiusura|ferie/)) return;
                bookedMinutes += diffTimeMinutes(a.time, a.end_time);
                appointmentsCount++;
            });
            return {
                operator: uname, appointments_count: appointmentsCount,
                booked_hours: Number((bookedMinutes / 60).toFixed(2)),
                scheduled_hours: Number((availableMinutes / 60).toFixed(2)),
                saturation_pct: availableMinutes > 0 ? Number(((bookedMinutes / availableMinutes) * 100).toFixed(1)) : 0
            };
        });
        return { analysis_type: type, start_date: sDate, end_date: eDate, operators: staffStats };
    }

    return { error: `Tipo di analisi non supportato: ${type}` };
}

async function metaTool_check_scheduling_constraints(params = {}) {
    const dateStr = resolveNaturalDate(params.date);
    const startTimeStr = resolveNaturalTime(params.start_time) || '09:00';
    const endTimeStr = resolveNaturalTime(params.end_time) || addMinutesToTime(startTimeStr, 60);
    const operatorName = String(params.operator || (typeof currentUser !== 'undefined' && currentUser ? currentUser.username : 'admin')).trim();
    const excludeId = params.exclude_appointment_id ? String(params.exclude_appointment_id).trim() : null;
    const workstationId = params.workstation_id ? String(params.workstation_id).trim() : null;

    const warnings = [];
    const dayOfWeek = new Date(dateStr + 'T00:00:00').getDay();

    const [schedules, appointments] = await Promise.all([cachedGetAll('operator_schedules'), cachedGetAll('appointments')]);

    const opLower = operatorName.toLowerCase();
    const sched = schedules.find(s => String(s.username || '').trim().toLowerCase() === opLower && Number(s.day_of_week) === dayOfWeek);

    const shifts = [];
    if (!sched || Number(sched.is_working) !== 1) {
        warnings.push(`L'operatore ${operatorName} risulta a riposo il ${dateStr} (${ITALIAN_DAYS[dayOfWeek]}).`);
    } else {
        if (sched.start_time_1 && sched.end_time_1) shifts.push({ start: sched.start_time_1.substring(0, 5), end: sched.end_time_1.substring(0, 5) });
        if (sched.start_time_2 && sched.end_time_2) shifts.push({ start: sched.start_time_2.substring(0, 5), end: sched.end_time_2.substring(0, 5) });
        if (shifts.length > 0 && !shifts.some(sh => startTimeStr >= sh.start && endTimeStr <= sh.end)) {
            warnings.push(`Fuori turno: ${startTimeStr}-${endTimeStr} non rientra nelle fasce di ${operatorName} (${shifts.map(s => `${s.start}-${s.end}`).join(' e ')}).`);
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

    if (workstationId) {
        try {
            const wsCheck = await window.universalQuery({ action: 'CHECK_WORKSTATION_AVAILABILITY', data: { workstationId, date: dateStr, startTime: startTimeStr, endTime: endTimeStr } });
            if (wsCheck && wsCheck.available === false) warnings.push(`Conflitto postazione: ${wsCheck.message}`);
        } catch (e) {}
    }

    const suggestedSlots = [];
    if (warnings.length > 0 && shifts.length > 0) {
        const durMin = diffTimeMinutes(startTimeStr, endTimeStr);
        for (const sh of shifts) {
            let cur = sh.start;
            while (addMinutesToTime(cur, durMin) <= sh.end && suggestedSlots.length < 3) {
                const candidateEnd = addMinutesToTime(cur, durMin);
                const hasOverlap = dayApps.some(a => {
                    const aStart = (a.time || '00:00').substring(0, 5);
                    const aEnd = a.end_time ? a.end_time.substring(0, 5) : addMinutesToTime(aStart, 60);
                    return cur < aEnd && candidateEnd > aStart;
                });
                if (!hasOverlap && candidateEnd > cur) suggestedSlots.push(`${cur}-${candidateEnd}`);
                cur = addMinutesToTime(cur, 30);
            }
        }
    }

    return { is_valid: warnings.length === 0, date: dateStr, day_of_week: ITALIAN_DAYS[dayOfWeek], start_time: startTimeStr, end_time: endTimeStr, operator: operatorName, warnings, suggested_free_slots_same_day: suggestedSlots };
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
    if (!WRITABLE_TABLES.includes(table)) return { status: "ERROR", error: `La tabella "${table}" non è modificabile dall'assistente.` };

    let fields = {};
    if (params.fields_json) {
        try { fields = typeof params.fields_json === 'string' ? JSON.parse(params.fields_json) : params.fields_json; }
        catch (e) { return { status: "ERROR", error: "fields_json non è un JSON valido: " + e.message }; }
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

            // Risolvi eventuale postazione da ID, nome o required_workstations del servizio
            let wsId = fields.workstation_id || null;
            if (!wsId && fields.workstation_name) {
                const ws = workstations.find(w => fuzzyTokensMatch(w.name, fields.workstation_name));
                if (ws) wsId = ws.id;
            }
            if (!wsId && matchedSrv && Array.isArray(matchedSrv.required_workstations) && matchedSrv.required_workstations.length > 0) {
                wsId = matchedSrv.required_workstations[0];
            }

            const check = await metaTool_check_scheduling_constraints({
                date: dateStr, start_time: timeStr, end_time: endTimeStr, operator, workstation_id: wsId
            });
            warnings = check.warnings || [];
            if (warnings.length > 0 && check.suggested_free_slots_same_day?.length > 0) {
                warnings.push(`Primi slot liberi il ${dateStr}: ${check.suggested_free_slots_same_day.join(', ')}`);
            }

            let notes = fields.notes || 'Creato tramite Assistente IA';
            if (wsId) notes += ` [WS:${wsId}]`;
            meta = wsId ? { workstation_id: wsId } : {};

            payload = {
                id: crypto.randomUUID(), salon_id: salonId,
                cust_name: matchedCust ? `${matchedCust.first_name} ${matchedCust.last_name}`.trim() : fields.cust_name,
                cust_id: matchedCust ? matchedCust.id : (fields.cust_id || null),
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
            if (warnings.length > 0 && check.suggested_free_slots_same_day?.length > 0) {
                warnings.push(`Primi slot liberi il ${dateStr}: ${check.suggested_free_slots_same_day.join(', ')}`);
            }

            payload = {
                cust_name: fields.cust_name || existingRecord.cust_name,
                cust_id: fields.cust_id !== undefined ? fields.cust_id : existingRecord.cust_id,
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
            if (fields.price === undefined || fields.price === null || isNaN(parseFloat(fields.price))) missing.push('price (prezzo di listino in €)');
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
            summaryText = `Creazione ${itemType} "${payload.name}" • Prezzo listino: € ${listPrice.toFixed(2)}` +
                (itemType === 'prodotto' ? ` • Giacenza iniziale: ${initStock} ${payload.unit} (Costo unit: € ${unitCost.toFixed(2)})` : ` • Durata: ${payload.duration_minutes} min`);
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
            diffHtml = buildDiffHtml(existingRecord, afterForDiff, ['name', 'current_price', 'current_cost', 'stock', 'min_stock', 'duration_minutes', 'barcode', 'size', 'location']);
            summaryText = `Aggiornamento articolo "${existingRecord.name}"` + (newPrice !== undefined ? ` • Nuovo prezzo: € ${newPrice.toFixed(2)}` : '');
        } else {
            payload = { ...existingRecord };
            summaryText = `Eliminazione articolo "${existingRecord.name}" (${existingRecord.type})`;
            warnings.push('Verranno rimossi anche i listini storici collegati in price_history.');
        }
    } else if (table === 'customers') {
        if (action === 'INSERT') {
            const missing = [];
            if (!fields.first_name) missing.push('first_name (nome)');
            if (!fields.last_name) missing.push('last_name (cognome)');
            if (missing.length > 0) return { status: "MISSING_REQUIRED_FIELDS", missing, message: `Chiedi prima all'utente: ${missing.join(', ')}` };
            const custs = await cachedGetAll('customers');
            const dup = custs.find(c =>
                (String(c.first_name || '').toLowerCase() === String(fields.first_name).toLowerCase() &&
                 String(c.last_name || '').toLowerCase() === String(fields.last_name).toLowerCase()) ||
                (fields.phone && c.phone && String(c.phone).replace(/\D/g, '') === String(fields.phone).replace(/\D/g, ''))
            );
            if (dup) warnings.push(`Esiste già un cliente simile: ${dup.first_name} ${dup.last_name} (${dup.phone || 'tel N/D'}).`);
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
            const missing = [];
            if (!fields.description) missing.push('description (descrizione spesa)');
            if (fields.amount === undefined || isNaN(parseFloat(fields.amount)) || parseFloat(fields.amount) <= 0) missing.push('amount (importo > 0)');
            if (missing.length > 0) return { status: "MISSING_REQUIRED_FIELDS", missing, message: `Chiedi prima all'utente: ${missing.join(', ')}` };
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
            summaryText = `Eliminazione spesa "${existingRecord.description}" (€ ${parseFloat(existingRecord.amount || 0).toFixed(2)} del ${existingRecord.date})`;
        }
    } else if (table === 'settings') {
        if (action === 'DELETE') return { status: "ERROR", error: "Le impostazioni non possono essere eliminate." };
        if (!fields.key || fields.value === undefined) return { status: "MISSING_REQUIRED_FIELDS", missing: ['key', 'value'], message: "Specifica key e value." };
        payload = { key: String(fields.key), value: String(fields.value) };
        summaryText = `Aggiornamento impostazione "${payload.key}" = "${payload.value}"`;
    } else {
        if (action === 'INSERT') {
            payload = { id: crypto.randomUUID(), salon_id: salonId, ...fields };
            summaryText = `Nuovo record in ${table}: ${fields.name || fields.description || fields.username || JSON.stringify(fields)}`;
        } else if (action === 'UPDATE') {
            payload = { ...fields }; delete payload.id; delete payload.salon_id;
            diffHtml = buildDiffHtml(existingRecord, { ...existingRecord, ...payload }, Object.keys(payload));
            summaryText = `Modifica record in ${table} (ID: ${recordId})`;
        } else {
            payload = { ...existingRecord };
            summaryText = `Eliminazione record da ${table}: ${existingRecord.name || existingRecord.description || recordId}`;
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
// 6. MOTORE LLM ULTRA-VELOCE (3.5-FLASH-LITE PRIMARIO + TIMEOUT + COOLDOWN)
// -------------------------------------------------------------------------
function buildStaticSystemInstruction() {
    return `Sei l'Assistente Executive Autonomo di "VaiMUp", copilota gestionale per titolari e staff del salone.
Parli con il gestore/staff, mai come call center verso clienti esterni. Tono: naturale, concreto, preciso e diretto.

REGOLE FERREE ANTI-ALLUCINAZIONE E VELOCITÀ:
1. NON inventare MAI numeri, prezzi, ID, giacenze, incassi, appuntamenti o date. Chiama i tool per leggere i dati reali.
2. NON fare MAI somme o moltiplicazioni a mente: usa \`query_data\` con \`aggregation\` o \`run_business_analytics\`. Per analisi acquisti prodotti / carico unico a inizio anno usa \`run_business_analytics(analysis_type="WHAT_IF_BULK_PURCHASE", ...)\`.
3. RAGIONAMENTO TEMPORALE E DURATE: converti espressioni naturali ("dopodomani", "1 ora e 20 minuti" -> 80 min, "quello del 14") in YYYY-MM-DD / HH:MM / minuti esatti usando la data nel messaggio utente.
4. ESEGUE TOOL IN PARALLELO quando servono più tabelle contemporaneamente.
5. PRODOTTI/SERVIZI: \`inventory\` NON ha colonna \`price\` su Supabase (i prezzi stanno in \`price_history\`). Per creare/modificare articoli usa \`propose_write_operation(table="inventory", ...)\` con \`price\` (e opz. \`cost\`, \`stock\`) in \`fields_json\`.
6. APPUNTAMENTI (1 SOLO STEP PER NUOVI INSERIMENTI):
   - Per CREARE un nuovo appuntamento (\`INSERT\`) con cliente/data/ora/servizio noti, chiama DIRETTAMENTE \`propose_write_operation(action="INSERT", table="appointments", fields_json=...)\`: il sistema risolve automaticamente cliente, prezzo, durata, postazione e verifica i vincoli orari! NON fare giri inutili di \`query_data\` o \`check_scheduling_constraints\` prima dell'INSERT, a meno che non manchi l'operatore/postazione e l'utente chieda di cercarne uno.
   - Per MODIFICARE/ELIMINARE un appuntamento esistente di cui non hai l'ID, cerca prima l'ID con \`query_data(table="appointments", search_text=...)\` e poi chiama \`propose_write_operation\`.
7. CAMPI MANCANTI: se mancano campi essenziali per creare un record, chiedi all'utente prima di armare la conferma.
8. CONFERMA UMANA (HITL): quando \`propose_write_operation\` restituisce \`ARMED_FOR_CONFIRMATION\`, la card coi pulsanti viene mostrata automaticamente. Non generare HTML.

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
    if (model === 'gemini-3.5-flash-lite') {
        return {
            maxOutputTokens: 3072,
            thinkingConfig: { thinkingLevel: isSynthesisOnly ? "MINIMAL" : "LOW" }
        };
    }
    if (model === 'gemini-helium') {
        return {
            temperature: 0.1,
            maxOutputTokens: 3072,
            thinkingConfig: { thinkingLevel: isSynthesisOnly ? "MINIMAL" : "LOW" }
        };
    }
    if (model === 'gemini-3.8-flash' || model === 'gemini-4-hydrogen') {
        return {
            temperature: 0.1,
            maxOutputTokens: 3072,
            thinkingConfig: { thinkingLevel: "LOW" }
        };
    }
    return { temperature: 0.1, maxOutputTokens: 3072 };
}

async function callGeminiWithTools(apiKey, systemInstruction, contents, mode = 'tool_step') {
    const isSynthesisOnly = (mode === 'synthesis_only');

    // Ordine ottimizzato per velocità reale e affidabilità:
    // 1. gemini-3.5-flash-lite (~0.6s - 1.5s, stabile, zero 503 persistenti)
    // 2. gemini-2.5-flash-lite (fallback veloce)
    // 3. gemini-3.8-flash (se non in cooldown 503)
    // 4. gemini-helium (fallback finale)
    const baseCascade = ["gemini-3.5-flash-lite", "gemini-2.5-flash-lite", "gemini-3.8-flash", "gemini-helium"];
    let models = baseCascade.filter(isModelAvailable);
    if (models.length === 0) {
        // Se tutti in cooldown 503 temporaneo, riprova flash-lite
        window._aiCooldownModels.clear();
        models = ["gemini-3.5-flash-lite", "gemini-2.5-flash-lite"];
    }

    let lastError = null;
    for (const model of models) {
        const body = {
            system_instruction: { parts: [{ text: systemInstruction }] },
            contents,
            tools: [{ functionDeclarations: GEMINI_FUNCTION_DECLARATIONS }],
            generationConfig: buildGeminiConfigForModel(model, isSynthesisOnly)
        };
        if (isSynthesisOnly) {
            body.toolConfig = { functionCallingConfig: { mode: "NONE" } };
        }

        const tCall = performance.now();
        try {
            const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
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
                    console.log(`⚡ [Gemini] ${model} (${mode}) in ${Math.round(performance.now() - tCall)} ms | thoughts=${data?.usageMetadata?.thoughtsTokenCount || 0} | cached=${data?.usageMetadata?.cachedContentTokenCount || 0}`);
                    return { provider: 'gemini', model, content: candidate.content, finishReason: candidate.finishReason };
                }
                lastError = `Risposta vuota da ${model} (finish=${candidate?.finishReason || 'N/A'})`;
            } else {
                const errTxt = await res.text();
                lastError = `${model} HTTP ${res.status}: ${errTxt.substring(0, 180)}`;
                console.warn(`[Gemini Failover] ${lastError}`);
                if (res.status === 403 || res.status === 404) {
                    window._aiBlockedModels.add(model);
                } else if (res.status === 503 || res.status === 429) {
                    window._aiCooldownModels.set(model, Date.now() + AI_MODEL_COOLDOWN_MS);
                }
            }
        } catch (err) {
            const isTimeout = err.name === 'TimeoutError' || err.name === 'AbortError';
            lastError = `${model}: ${isTimeout ? 'timeout 12s' : err.message}`;
            console.warn(`[Gemini Network/Timeout] ${lastError}`);
            if (isTimeout) {
                window._aiCooldownModels.set(model, Date.now() + AI_MODEL_COOLDOWN_MS);
            }
        }
    }
    throw new Error(lastError || "Tutti i modelli Gemini Free Tier hanno risposto con errore.");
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

async function discoverOpenRouterFreeToolModels() {
    if (Array.isArray(window._cachedOpenRouterFreeModels) && window._cachedOpenRouterFreeModels.length > 0) {
        return window._cachedOpenRouterFreeModels;
    }
    try {
        const res = await fetch('https://openrouter.ai/api/v1/models');
        if (!res.ok) return [];
        const json = await res.json();
        const models = (json.data || [])
            .filter(m => m && m.id && String(m.pricing?.prompt) === '0' && String(m.pricing?.completion) === '0' && Array.isArray(m.supported_parameters) && m.supported_parameters.includes('tools'))
            .map(m => m.id)
            .slice(0, 6);
        window._cachedOpenRouterFreeModels = models;
        return models;
    } catch (e) {
        return [];
    }
}

async function callOpenRouterWithTools(apiKey, messages, disableTools = false) {
    const staticCandidates = [
        "openrouter/free",
        "nvidia/nemotron-3.5-super-vl:free",
        "nvidia/nemotron-3.5-lightning:free",
        "nvidia/nemotron-3-ultra-550b-a55b:free",
        "google/gemini-3.8-flash",
        "google/gemini-3.6-flash",
        "meta-llama/llama-3.3-70b-instruct"
    ];

    const tools = toOpenAiToolsSchema();
    const tried = new Set();
    let lastError = null;

    async function tryModel(modelId) {
        if (!modelId || tried.has(modelId)) return null;
        tried.add(modelId);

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
                max_tokens: 3072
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
            lastError = `${modelId}: risposta vuota`;
            return null;
        } else {
            const errBody = await res.text();
            lastError = `${modelId} HTTP ${res.status}: ${errBody.substring(0, 220)}`;
            console.warn(`[OpenRouter Failover] ${lastError}`);
            return null;
        }
    }

    for (const modelId of staticCandidates) {
        try { const ok = await tryModel(modelId); if (ok) return ok; }
        catch (err) { lastError = `${modelId}: ${err.message}`; }
    }
    const liveFreeModels = await discoverOpenRouterFreeToolModels();
    for (const modelId of liveFreeModels) {
        try { const ok = await tryModel(modelId); if (ok) return ok; }
        catch (err) { lastError = `${modelId}: ${err.message}`; }
    }
    throw new Error(lastError || "Nessun modello OpenRouter disponibile.");
}

async function runAgenticLoop(rawQuery) {
    const apiKey = await getOrLoadAiApiKey();
    if (!apiKey) throw new Error("API_KEY_MISSING");

    const systemInstruction = buildStaticSystemInstruction();
    const userMessageWithContext = buildDynamicTurnPrefix() + rawQuery;
    const history = getCleanPersistedHistory();
    const isGoogleKey = apiKey.startsWith("AIza") || apiKey.startsWith("AQ.");
    const MAX_STEPS = 6;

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

            const toolResults = await Promise.all(
                fnCalls.map(async (part) => {
                    const fnName = part.functionCall.name;
                    const fnArgs = part.functionCall.args || {};
                    const resultObj = await dispatchMetaTool(fnName, fnArgs);
                    return { fnName, resultObj };
                })
            );

            const responseParts = [];
            let hasOnlyAnalyticsOrQuery = true;
            for (const { fnName, resultObj } of toolResults) {
                if (fnName === 'propose_write_operation' && resultObj && resultObj.status === 'ARMED_FOR_CONFIRMATION') {
                    armedActionThisTurn = window._aiAgentContext.pendingAction;
                }
                if (fnName !== 'query_data' && fnName !== 'run_business_analytics') {
                    hasOnlyAnalyticsOrQuery = false;
                }
                responseParts.push({
                    functionResponse: { name: fnName, response: { result: resultObj } }
                });
            }

            if (armedActionThisTurn) {
                finalText = `Ho verificato i dati e preparato l'operazione. Controlla i dettagli e gli eventuali avvisi qui sotto prima di confermare.`;
                break;
            }

            turnContents.push({ role: 'user', parts: responseParts });

            if (hasOnlyAnalyticsOrQuery && toolResults.some(r => r.fnName === 'run_business_analytics' && !r.resultObj?.error && r.resultObj?.status !== 'PRODUCT_NOT_FOUND' && r.resultObj?.status !== 'NO_MATCHING_ITEMS')) {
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
                parts: [{ text: "Non chiamare altri tool. Rispondi ora in italiano in modo chiaro e sintetico usando esclusivamente i dati già raccolti sopra." }]
            });
            const forcedResp = await callGeminiWithTools(apiKey, systemInstruction, turnContents, 'synthesis_only');
            finalText = (forcedResp.content.parts || [])
                .filter(p => !p.thought && typeof p.text === 'string' && p.text.trim() !== '')
                .map(p => p.text.trim())
                .join('\n\n');
        }
    } else {
        const messages = [{ role: 'system', content: systemInstruction }];
        for (const h of history) {
            messages.push({ role: h.role === 'model' ? 'assistant' : 'user', content: h.content });
        }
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
                finalText = `Ho verificato i dati e preparato l'operazione. Controlla i dettagli e gli eventuali avvisi qui sotto prima di confermare.`;
                break;
            }
        }

        if (!finalText && !armedActionThisTurn) {
            updateLiveLoaderStatus('Scrivo la risposta finale...');
            messages.push({ role: 'user', content: "Non chiamare altri tool. Sintetizza subito la risposta finale in italiano usando solo i dati già estratti." });
            const forcedResp = await callOpenRouterWithTools(apiKey, messages, true);
            finalText = (forcedResp.message?.content || '').trim();
        }
    }

    return {
        finalText: finalText || "Non sono riuscito a generare una risposta testuale completa. Riprova formulando la domanda in modo più diretto.",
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