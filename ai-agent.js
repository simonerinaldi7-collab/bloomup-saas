// =========================================================================
// 🤖 VAIMUP AUTONOMOUS AGENT v3.0 - NATIVE FUNCTION CALLING & META-TOOLS
// Architettura Multi-Step Agentic Loop con Zero Hardcoding & Zero Allucinazioni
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

// -------------------------------------------------------------------------
// 1. KNOWLEDGE BASE OPERATIVA & GUIDE PROCEDURALI
// -------------------------------------------------------------------------
window.VAIMUP_APP_MANUAL = `
MANUALE OPERATIVO VAIMUP (FUNZIONALITÀ E PERCORSI REALI):
1. STORNO DI CASSA (VENDITE):
   - Percorso: Menu laterale -> "📈 Report Vendite" (sezione Gestione & Analisi).
   - Procedura: individua la riga con i filtri (data, cliente, prodotto, venditore) e clicca il pulsante rosso "Storna" a destra.
   - Effetti automatici (VOID_SALE): ripristina le giacenze e i lotti FIFO (anche i consumabili dei servizi) ed elimina l'incasso dal bilancio. Nota: non si possono stornare vendite direttamente dalla chat AI per sicurezza contabile.
2. CARICO MAGAZZINO & LOTTI FIFO:
   - Percorso: Menu laterale -> "📦 Magazzino Prodotti".
   - Modalità rapida barcode: pulsante verde "⚡ Scan & Carico" (pistola laser USB/Bluetooth o fotocamera smartphone, supporta anche scarico uso interno/rotture).
   - Modalità manuale: icona "📦" nella riga del prodotto. Genera un lotto FIFO in stock_lots e registra automaticamente la spesa a bilancio se il prodotto è di proprietà (non in conto vendita).
3. LISTINO SERVIZI & CONSUMABILI:
   - Percorso: Menu laterale -> "✂️ Listino Servizi".
   - I prezzi storici e attuali vivono in price_history (la tabella inventory non ha colonna price su cloud).
   - Icona "📦" sul servizio associa i materiali consumabili scaricati automaticamente alla vendita.
4. PACCHETTI & CARNET:
   - Configurazione: "🎁 Pacchetti & Carnet" -> "+ Nuovo Pacchetto" (supporta condivisione Multi-Salon e split ricavi % o €).
   - Vendita/Rate: in "🛒 Cassa & POS" selezionando prima il cliente e poi il pacchetto (gestisce acconti, rate residue e data di scadenza).
   - Riscatto seduta: aprendo un appuntamento in Agenda per quel cliente appare il box "🎁 Pacchetto Attivo", che scala 1 seduta a € 0.00.
5. SPAZI & COWORKING (POSTAZIONI CONDIVISE):
   - Percorso: "🏢 Spazi & Coworking" (viste Giorno/Settimana, blocco atomico anti-overbooking).
   - Privacy GDPR: gli altri saloni vedono lo slot occupato e l'ID salone occupante, ma non i dati del cliente finale.
6. PRINT STUDIO & SOCIAL CONTENT STUDIO:
   - Stampa Listini & Cartelli QR: "🖨️ Stampa & Listini" (formati A4, A5, A3, Poster 50x70, temi, logo salone, QR self-booking).
   - Social Studio: "📱 Social Content Studio" (Story 9:16, Post 4:5, Post 1:1, Prima & Dopo con zoom/pan, template promozionali).
7. BOOKING ONLINE (SELF-BOOKING 24/7):
   - Attivazione: "⚙️ Configurazione" -> scheda "🌐 Booking & Broadcast".
   - I clienti prenotano dal link (?book=SALON_ID) o QR Code senza scaricare app. Supporta approvazione nuovi profili, preavviso minimo disdetta/spostamento, cabine autonome e offerte speciali.
8. IMPORTAZIONE DATI & TURNI STAFF:
   - Migrazione: "🚀 Migrazione Dati" (importa clienti, agenda, vendite, servizi, prodotti da Treatwell, Fresha, Excel, CSV).
   - Orari & Turni: "🕒 Orari & Turni Staff" (imposta fasce mattina/pomeriggio, pause pranzo automatiche e giorni di riposo).
`;

function getDeterministicAppGuide(query) {
    const q = (query || '').toLowerCase().trim();
    const isHowTo = q.startsWith('come ') || q.includes('come si') || q.includes('come faccio') || q.includes('dove ') || q.includes('guida');
    if (!isHowTo) return null;

    if (q.includes('storn') || (q.includes('annulla') && q.includes('vendit')) || (q.includes('cancella') && q.includes('scontrin'))) {
        return `🛒 <b>Guida Ufficiale: Come Effettuare uno Storno di Cassa</b><br><br>` +
            `In VaiMUp lo storno è una procedura protetta con <b>effetto retroattivo automatico e completo</b>:<br><br>` +
            `1. <b>Apri il Report:</b> Nel menu laterale clicca su <b>"📈 Report Vendite"</b> (sezione <i>Gestione & Analisi</i>).<br>` +
            `2. <b>Individua la Vendita:</b> Usa i filtri in alto (Cliente, Prodotto, Venditore o Date).<br>` +
            `3. <b>Premi "Storna":</b> All'estrema destra della riga, clicca sul pulsante rosso <b>"Storna"</b> e conferma.<br><br>` +
            `✨ <b>Effetti automatici in background:</b><br>` +
            `• Ripristina istantaneamente giacenze e lotti FIFO (inclusi i consumabili dei servizi).<br>` +
            `• Annulla l'incasso dal bilancio e ricalcola i margini netti reali.`;
    }

    if (q.includes('carico') && (q.includes('magazzino') || q.includes('merce') || q.includes('fifo') || q.includes('prodotto'))) {
        return `📦 <b>Guida Ufficiale: Carico Merce con Tracciamento Lotti FIFO</b><br><br>` +
            `1. <b>Vai al Magazzino:</b> Dal menu laterale apri <b>"📦 Magazzino Prodotti"</b>.<br>` +
            `2. <b>Modalità Rapida Barcode:</b> Clicca su <b>"⚡ Scan & Carico"</b> in alto (pistola laser o fotocamera 📷), inserisci quantità e costo totale.<br>` +
            `3. <b>Carico da Tabella:</b> Nella riga del prodotto clicca sull'icona <b>"📦"</b>, indica quantità e spesa complessiva e conferma.<br><br>` +
            `✨ Il sistema crea un lotto FIFO storico e, per i prodotti di proprietà, registra automaticamente la spesa a bilancio.`;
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
    // Converte Markdown base dell'LLM in HTML pulito compatibile con .replace(/\n/g, '<br>') di index.html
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
    // Conserva gli ultimi 10 turni e assicura che la history inizi con 'user'
    let sliced = clean.slice(-10);
    while (sliced.length > 0 && sliced[0].role !== 'user') {
        sliced.shift();
    }
    window._aiChatHistory = sliced;
    return sliced;
}

function clearAiChatHistory() {
    window._aiChatHistory = [];
    window._aiAgentContext.pendingAction = null;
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
        description: "Interroga qualsiasi tabella del database locale del salone (multi-tenant). Supporta filtri strutturati, ricerca testuale fuzzy, intervalli data, ordinamento e aggregazioni dinamiche (count, sum, avg, min, max, group_by) così da non dover fare conti a mente.",
        parameters: {
            type: "OBJECT",
            properties: {
                table: {
                    type: "STRING",
                    description: "Nome esatto della tabella da interrogare.",
                    enum: READABLE_TABLES
                },
                search_text: {
                    type: "STRING",
                    description: "Testo libero / nome parziale da cercare (usa token matching fuzzy su nomi clienti, servizi, prodotti, note, ecc.)."
                },
                date_from: {
                    type: "STRING",
                    description: "Data iniziale inclusa in formato YYYY-MM-DD."
                },
                date_to: {
                    type: "STRING",
                    description: "Data finale inclusa in formato YYYY-MM-DD."
                },
                exclude_blocks: {
                    type: "BOOLEAN",
                    description: "Valido su appointments: se true (default) esclude i blocchi tecnici 'Pausa Pranzo' e 'Chiusura / Ferie'."
                },
                enrich_prices: {
                    type: "BOOLEAN",
                    description: "Valido su inventory: se true (default) allega current_price e current_cost da price_history e real_stock dai lotti FIFO."
                },
                filters: {
                    type: "ARRAY",
                    description: "Elenco di filtri AND aggiuntivi.",
                    items: {
                        type: "OBJECT",
                        properties: {
                            field: { type: "STRING", description: "Nome del campo (es. 'type', 'assigned_user', 'booking_status', 'current_price', 'real_stock')." },
                            op: {
                                type: "STRING",
                                enum: ["eq", "neq", "gt", "gte", "lt", "lte", "contains", "starts_with", "fuzzy_name", "in"]
                            },
                            value: { type: "STRING", description: "Valore di confronto come stringa (per 'in', separa con virgola)." }
                        },
                        required: ["field", "op", "value"]
                    }
                },
                order_by: {
                    type: "STRING",
                    description: "Campo su cui ordinare i risultati (es. 'date', 'total', 'name', 'real_stock')."
                },
                order_dir: {
                    type: "STRING",
                    enum: ["asc", "desc"]
                },
                limit: {
                    type: "INTEGER",
                    description: "Numero massimo di righe dettagliate da restituire (default 25, max 60)."
                },
                aggregation: {
                    type: "OBJECT",
                    description: "Calcolo deterministico aggregato. Quando presente restituisce statistiche esatte invece dell'elenco righe.",
                    properties: {
                        group_by: {
                            type: "STRING",
                            description: "Campo di raggruppamento (es. 'day_of_week', 'month', 'date', 'hour', 'assigned_user', 'payment_method', 'type', 'service', 'item_name', 'customer_name', o 'ALL' per totale unico)."
                        },
                        metric: {
                            type: "STRING",
                            enum: ["count", "sum", "avg", "min", "max"]
                        },
                        metric_field: {
                            type: "STRING",
                            description: "Campo numerico su cui applicare sum/avg/min/max (es. 'total', 'amount', 'price', 'salon_revenue', 'real_stock')."
                        }
                    },
                    required: ["metric"]
                }
            },
            required: ["table"]
        }
    },
    {
        name: "run_business_analytics",
        description: "Esegue analisi di business ufficiali del motore VaiMUp (margini di competenza reale al netto di FIFO e conto vendita, RFM clienti, cross-selling, bilancio mensile, report vendite, stagionalità) e simulazioni deterministiche What-If (elasticità prezzo, break-even mensile su giorni lavorativi residui, saturazione staff).",
        parameters: {
            type: "OBJECT",
            properties: {
                analysis_type: {
                    type: "STRING",
                    enum: [
                        "GET_MARGIN_INSIGHTS",
                        "GET_VOLUME_INSIGHTS",
                        "GET_MONTHLY_BALANCE",
                        "GET_SEASONAL_INSIGHTS",
                        "GET_CROSS_SELLING",
                        "GET_RFM_ANALYSIS",
                        "GET_SALES_REPORT",
                        "GET_CUSTOMER_INSIGHTS",
                        "GET_CURRENT_PRICE",
                        "GET_HISTORY",
                        "GET_CONSUMABLES_BY_SERVICE",
                        "WHAT_IF_PRICE_CHANGE",
                        "WHAT_IF_BREAK_EVEN",
                        "WHAT_IF_STAFF_SATURATION"
                    ]
                },
                start_date: { type: "STRING", description: "Data inizio YYYY-MM-DD (opzionale)." },
                end_date: { type: "STRING", description: "Data fine YYYY-MM-DD (opzionale)." },
                name_filter: { type: "STRING", description: "Filtro testuale su cliente/articolo (opzionale)." },
                target_id: { type: "STRING", description: "ID articolo/servizio per GET_CURRENT_PRICE, GET_HISTORY, GET_CONSUMABLES_BY_SERVICE." },
                what_if_target: {
                    type: "STRING",
                    description: "Per WHAT_IF_PRICE_CHANGE: nome servizio/prodotto specifico, oppure 'margin_below', 'highest_margin', 'highest_volume', 'all_services', 'all_products'."
                },
                what_if_value: { type: "NUMBER", description: "Variazione numerica (es. 10 per +10%, -5 per -5€)." },
                what_if_unit: { type: "STRING", enum: ["percent", "euro"] },
                margin_threshold_pct: { type: "NUMBER", description: "Soglia % margine per target='margin_below' (es. 50 per margine sotto il 50%)." }
            },
            required: ["analysis_type"]
        }
    },
    {
        name: "check_scheduling_constraints",
        description: "Verifica in modo deterministico turni lavorativi (operator_schedules), pause pranzo, ferie/chiusure, sovrapposizioni agenda (appointments) ed eventuale disponibilità cabina (workstation_bookings). Suggerisce anche i primi slot liberi in caso di conflitto.",
        parameters: {
            type: "OBJECT",
            properties: {
                date: { type: "STRING", description: "Data YYYY-MM-DD." },
                start_time: { type: "STRING", description: "Orario inizio HH:MM." },
                end_time: { type: "STRING", description: "Orario fine HH:MM (opzionale; se omesso stima +60 min)." },
                operator: { type: "STRING", description: "Username dell'operatore." },
                workstation_id: { type: "STRING", description: "ID postazione fisica condivisa (opzionale)." },
                exclude_appointment_id: { type: "STRING", description: "ID appuntamento da escludere in caso di modifica (opzionale)." }
            },
            required: ["date", "start_time"]
        }
    },
    {
        name: "propose_write_operation",
        description: "Prepara (SENZA eseguire subito) una scrittura INSERT, UPDATE o DELETE su qualsiasi tabella operativa del salone con conferma Human-In-The-Loop. Gestisce automaticamente le tabelle correlate (es. su inventory crea/aggiorna anche price_history e stock_lots senza inviare price ad inventory; su appointments verifica i vincoli orari e preserva i campi esistenti). Se mancano campi obbligatori per un nuovo inserimento, restituisce l'elenco dei campi da chiedere prima all'utente.",
        parameters: {
            type: "OBJECT",
            properties: {
                action: {
                    type: "STRING",
                    enum: ["INSERT", "UPDATE", "DELETE"]
                },
                table: {
                    type: "STRING",
                    enum: WRITABLE_TABLES
                },
                record_id: {
                    type: "STRING",
                    description: "ID esatto del record esistente (obbligatorio per UPDATE e DELETE)."
                },
                fields_json: {
                    type: "STRING",
                    description: "Oggetto JSON serializzato con i campi da inserire o modificare (es. '{\"name\":\"Shampoo Bio\",\"type\":\"prodotto\",\"price\":22,\"cost\":8,\"stock\":10,\"min_stock\":2}'). Per DELETE può essere '{}'."
                },
                reason: {
                    type: "STRING",
                    description: "Breve spiegazione dell'operazione proposta per il titolare."
                }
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
    if (table === 'customers') {
        return `${row.first_name || ''} ${row.last_name || ''} ${row.last_name || ''} ${row.first_name || ''} ${row.phone || ''} ${row.email || ''} ${row.notes || ''}`;
    }
    if (table === 'appointments') {
        return `${row.cust_name || ''} ${row.service || ''} ${row.assigned_user || ''} ${row.notes || ''} ${row.date || ''} ${row.time || ''}`;
    }
    if (table === 'inventory') {
        return `${row.name || ''} ${row.type || ''} ${row.model || ''} ${row.barcode || ''} ${row.size || ''} ${row.location || ''}`;
    }
    if (table === 'sales') {
        const cName = customersMap.get(String(row.cust_id || '').trim()) || row.cust_id || '';
        return `${cName} ${row.payment_method || ''} ${row.created_by || ''} ${row.date || ''}`;
    }
    if (table === 'sale_items') {
        return `${row.item_name || ''}`;
    }
    if (table === 'expenses') {
        return `${row.description || ''} ${row.date || ''}`;
    }
    if (table === 'suppliers') {
        return `${row.name || ''} ${row.contact_person || ''} ${row.phone || ''} ${row.email || ''} ${row.notes || ''}`;
    }
    return JSON.stringify(row);
}

function matchFilterCondition(rowVal, op, targetValStr) {
    if (op === 'in') {
        const parts = String(targetValStr).split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
        const rv = String(rowVal ?? '').trim().toLowerCase();
        return parts.includes(rv);
    }

    if (op === 'contains') {
        return String(rowVal ?? '').toLowerCase().includes(String(targetValStr ?? '').toLowerCase());
    }
    if (op === 'starts_with') {
        return String(rowVal ?? '').toLowerCase().startsWith(String(targetValStr ?? '').toLowerCase());
    }
    if (op === 'fuzzy_name') {
        return fuzzyTokensMatch(String(rowVal ?? ''), String(targetValStr ?? ''));
    }

    const parsedTarget = parseLooseScalar(targetValStr);
    const rvNum = (rowVal !== null && rowVal !== undefined && rowVal !== '' && !isNaN(Number(rowVal))) ? Number(rowVal) : null;
    const tvNum = (typeof parsedTarget === 'number') ? parsedTarget : null;

    if (op === 'eq') {
        if (typeof parsedTarget === 'boolean') {
            const rvBool = (rowVal === true || rowVal === 1 || rowVal === '1' || rowVal === 'true');
            return rvBool === parsedTarget;
        }
        if (rvNum !== null && tvNum !== null) return rvNum === tvNum;
        return String(rowVal ?? '').trim().toLowerCase() === String(targetValStr ?? '').trim().toLowerCase();
    }
    if (op === 'neq') {
        return !matchFilterCondition(rowVal, 'eq', targetValStr);
    }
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
        window.universalQuery({ action: 'GET_ALL', table: 'inventory' }),
        window.universalQuery({ action: 'GET_ALL', table: 'price_history' }),
        window.universalQuery({ action: 'GET_ALL', table: 'stock_lots' }),
        window.universalQuery({ action: 'GET_ALL', table: 'suppliers' })
    ]);

    const nowIso = new Date().toISOString();
    const suppMap = new Map((suppliers || []).map(s => [String(s.id), s.name]));

    return (inventory || []).map(item => {
        const itemPh = (priceHistory || []).filter(ph => String(ph.product_id) === String(item.id));
        let activePh = itemPh.find(ph => {
            const from = ph.date_from || '1900-01-01T00:00:00.000Z';
            const to = ph.date_to || '9999-12-31T23:59:59.999Z';
            return nowIso >= from && nowIso <= to;
        });
        if (!activePh && itemPh.length > 0) {
            itemPh.sort((a, b) => String(b.date_from || '').localeCompare(String(a.date_from || '')));
            activePh = itemPh[0];
        }

        const prodLots = (stockLots || []).filter(l => String(l.product_id) === String(item.id));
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
    } else {
        rows = await window.universalQuery({ action: 'GET_ALL', table }) || [];
    }

    // Sanitizzazione sicurezza su users e settings
    if (table === 'users') {
        rows = rows.map(u => ({
            id: u.id,
            salon_id: u.salon_id,
            username: u.username,
            role: u.role,
            color: u.color,
            status: u.status
        }));
    } else if (table === 'settings') {
        rows = rows.filter(s => !isProtectedSettingKey(s.key));
    }

    // Esclusione blocchi tecnici su appointments (di default true)
    if (table === 'appointments' && params.exclude_blocks !== false) {
        rows = rows.filter(a => {
            const cust = String(a.cust_name || '').toLowerCase();
            const srv = String(a.service || '').toLowerCase();
            const isBlock = cust.includes('pausa') || cust.includes('pranzo') || srv.includes('pausa') || srv.includes('pranzo') ||
                            cust.includes('chiusura') || cust.includes('ferie') || srv.includes('chiusura') || srv.includes('ferie');
            return !isBlock;
        });
    }

    // Mappa clienti per risolvere nomi in sales / search
    let customersMap = new Map();
    if (table === 'sales' || table === 'customer_packages' || (table === 'appointments' && params.search_text)) {
        const custs = await window.universalQuery({ action: 'GET_ALL', table: 'customers' }) || [];
        custs.forEach(c => {
            customersMap.set(String(c.id).trim(), `${c.first_name || ''} ${c.last_name || ''}`.trim());
        });
    }

    // Arricchimento helper temporaneo non invasivo
    if (table === 'customers') {
        rows = rows.map(c => ({
            ...c,
            full_name: `${c.first_name || ''} ${c.last_name || ''}`.trim()
        }));
    } else if (table === 'sales') {
        rows = rows.map(s => ({
            ...s,
            customer_name: customersMap.get(String(s.cust_id || '').trim()) || (s.cust_id === 'CLIENTE_STORICO' ? 'Storico' : 'Occasionale')
        }));
    }

    // Filtro intervallo date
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

    // Ricerca testuale fuzzy
    if (params.search_text && String(params.search_text).trim() !== '') {
        const q = String(params.search_text).trim();
        rows = rows.filter(r => {
            const hay = buildSearchableTextForRow(table, r, customersMap);
            return fuzzyTokensMatch(hay, q);
        });
    }

    // Filtri strutturati AND
    if (Array.isArray(params.filters) && params.filters.length > 0) {
        rows = rows.filter(r => {
            return params.filters.every(f => {
                if (!f || !f.field || !f.op) return true;
                return matchFilterCondition(r[f.field], f.op, f.value);
            });
        });
    }

    // Aggregazioni dinamiche deterministiche
    if (params.aggregation && params.aggregation.metric) {
        const agg = params.aggregation;
        const metric = agg.metric;
        const metricField = agg.metric_field || (table === 'sales' ? 'total' : (table === 'expenses' ? 'amount' : 'price'));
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

        let overallCount = 0;
        let overallSum = 0;
        let overallMin = null;
        let overallMax = null;

        for (const r of rows) {
            const key = getGroupKey(r);
            if (!buckets.has(key)) {
                buckets.set(key, { key, count: 0, sum: 0, min: null, max: null });
            }
            const b = buckets.get(key);
            const num = parseFloat(r[metricField]) || 0;

            b.count += 1;
            b.sum += num;
            b.min = (b.min === null) ? num : Math.min(b.min, num);
            b.max = (b.max === null) ? num : Math.max(b.max, num);

            overallCount += 1;
            overallSum += num;
            overallMin = (overallMin === null) ? num : Math.min(overallMin, num);
            overallMax = (overallMax === null) ? num : Math.max(overallMax, num);
        }

        const groups = Array.from(buckets.values()).map(b => {
            let val = b.count;
            if (metric === 'sum') val = Number(b.sum.toFixed(2));
            else if (metric === 'avg') val = b.count > 0 ? Number((b.sum / b.count).toFixed(2)) : 0;
            else if (metric === 'min') val = b.min !== null ? Number(b.min.toFixed(2)) : 0;
            else if (metric === 'max') val = b.max !== null ? Number(b.max.toFixed(2)) : 0;
            return {
                group: b.key,
                count: b.count,
                sum: Number(b.sum.toFixed(2)),
                avg: b.count > 0 ? Number((b.sum / b.count).toFixed(2)) : 0,
                value: val
            };
        }).sort((a, b) => b.value - a.value);

        let overallVal = overallCount;
        if (metric === 'sum') overallVal = Number(overallSum.toFixed(2));
        else if (metric === 'avg') overallVal = overallCount > 0 ? Number((overallSum / overallCount).toFixed(2)) : 0;
        else if (metric === 'min') overallVal = overallMin !== null ? Number(overallMin.toFixed(2)) : 0;
        else if (metric === 'max') overallVal = overallMax !== null ? Number(overallMax.toFixed(2)) : 0;

        return {
            table,
            total_matched_records: rows.length,
            metric,
            metric_field: metric === 'count' ? null : metricField,
            group_by: groupBy,
            overall_value: overallVal,
            groups: groups.slice(0, 40)
        };
    }

    // Ordinamento
    const orderBy = params.order_by || (table === 'appointments' || table === 'sales' || table === 'expenses' ? 'date' : null);
    const orderDir = params.order_dir || (table === 'appointments' ? 'asc' : 'desc');
    if (orderBy) {
        rows.sort((a, b) => {
            const va = a[orderBy];
            const vb = b[orderBy];
            let cmp = 0;
            if (typeof va === 'number' && typeof vb === 'number') {
                cmp = va - vb;
            } else {
                const sa = String(va ?? '') + (orderBy === 'date' && a.time ? ` ${a.time}` : '');
                const sb = String(vb ?? '') + (orderBy === 'date' && b.time ? ` ${b.time}` : '');
                cmp = sa.localeCompare(sb);
            }
            return orderDir === 'desc' ? -cmp : cmp;
        });
    }

    const limit = Math.min(Math.max(parseInt(params.limit, 10) || 25, 1), 60);
    const sliced = rows.slice(0, limit);

    // Aggiorna memoria contestuale se è stato trovato 1 cliente o 1 appuntamento univoco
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

    return {
        table,
        total_matched: rows.length,
        returned_count: sliced.length,
        truncated: rows.length > sliced.length,
        records: sliced
    };
}

async function metaTool_run_business_analytics(params = {}) {
    const type = String(params.analysis_type || '').trim();
    const startDate = params.start_date ? resolveNaturalDate(params.start_date) : '1900-01-01';
    const endDate = params.end_date ? resolveNaturalDate(params.end_date) : '2099-12-31';

    if (type === 'GET_MARGIN_INSIGHTS') {
        const raw = await window.universalQuery({ action: 'GET_MARGIN_INSIGHTS', data: { startDate, endDate } }) || [];
        const enriched = raw.map(m => {
            const rev = parseFloat(m.total_revenue) || 0;
            const margin = parseFloat(m.total_margin) || 0;
            const sold = parseFloat(m.total_sold) || 0;
            return {
                ...m,
                avg_unit_revenue: sold > 0 ? Number((rev / sold).toFixed(2)) : 0,
                margin_pct: rev > 0 ? Number(((margin / rev) * 100).toFixed(1)) : 0
            };
        });
        const filtered = params.name_filter
            ? enriched.filter(x => String(x.item_name || '').toLowerCase().includes(params.name_filter.toLowerCase()))
            : enriched;
        return { analysis_type: type, start_date: startDate, end_date: endDate, count: filtered.length, items: filtered.slice(0, 40) };
    }

    if (type === 'GET_VOLUME_INSIGHTS') {
        const raw = await window.universalQuery({ action: 'GET_VOLUME_INSIGHTS', data: { startDate, endDate } }) || [];
        return { analysis_type: type, start_date: startDate, end_date: endDate, count: raw.length, items: raw.slice(0, 40) };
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
        return { analysis_type: type, count: raw.length, items: raw.slice(0, 50) };
    }

    if (type === 'GET_CROSS_SELLING') {
        const raw = await window.universalQuery({ action: 'GET_CROSS_SELLING' }) || [];
        const enriched = raw.map(p => ({
            itemA: p.itemA,
            itemB: p.itemB,
            bought_together_count: p.occurrences,
            confidence_pct: p.totalA > 0 ? Number(((p.occurrences / p.totalA) * 100).toFixed(1)) : 0
        }));
        return { analysis_type: type, pairs_count: enriched.length, pairs: enriched.slice(0, 30) };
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
        return { analysis_type: type, customers_count: segmented.length, customers: segmented.slice(0, 40) };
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

        return { analysis_type: type, total_rows: rows.length, summary, rows: rows.slice(0, 35) };
    }

    if (type === 'GET_CUSTOMER_INSIGHTS') {
        const raw = await window.universalQuery({ action: 'GET_CUSTOMER_INSIGHTS', data: { startDate, endDate } }) || [];
        return { analysis_type: type, count: raw.length, customers: raw.slice(0, 40) };
    }

    if (['GET_CURRENT_PRICE', 'GET_HISTORY', 'GET_CONSUMABLES_BY_SERVICE'].includes(type)) {
        if (!params.target_id) return { error: `Per ${type} è necessario target_id.` };
        const res = await window.universalQuery({ action: type, id: params.target_id });
        return { analysis_type: type, target_id: params.target_id, result: res };
    }

    // SIMULATORE 1: WHAT-IF VARIAZIONE PREZZO (supporta singolo articolo, categoria, o "margin_below")
    if (type === 'WHAT_IF_PRICE_CHANGE') {
        const marginInsights = await window.universalQuery({ action: 'GET_MARGIN_INSIGHTS', data: { startDate, endDate } }) || [];
        const inventory = await getEnrichedInventoryData();
        const target = String(params.what_if_target || 'highest_margin');
        const targetLower = target.toLowerCase();
        const val = parseFloat(params.what_if_value);
        const deltaVal = isNaN(val) ? 10 : val;
        const unit = params.what_if_unit || 'percent';
        const marginThresh = parseFloat(params.margin_threshold_pct) || 50;

        // Calcola mesi nel dataset per stima mensile realistica
        const sales = await window.universalQuery({ action: 'GET_ALL', table: 'sales' }) || [];
        const validDates = sales.map(s => s.date).filter(d => d && d >= startDate && d <= endDate).sort();
        let monthsSpan = 1;
        if (validDates.length >= 2) {
            const dMin = new Date(validDates[0] + 'T00:00:00');
            const dMax = new Date(validDates[validDates.length - 1] + 'T00:00:00');
            monthsSpan = Math.max(((dMax - dMin) / (1000 * 60 * 60 * 24 * 30.4)), 1);
        }

        const enriched = marginInsights.map(m => {
            const inv = inventory.find(i => i.name.toLowerCase() === String(m.item_name || '').toLowerCase());
            const rev = parseFloat(m.total_revenue) || 0;
            const margin = parseFloat(m.total_margin) || 0;
            const sold = parseFloat(m.total_sold) || 0;
            const marginPct = rev > 0 ? (margin / rev) * 100 : 0;
            const avgPrice = sold > 0 ? (rev / sold) : (inv ? inv.current_price : 0);
            const avgCost = sold > 0 ? ((parseFloat(m.total_cost) || 0) / sold) : (inv ? inv.current_cost : 0);
            return {
                item_name: m.item_name,
                type: inv ? inv.type : 'altro',
                sold,
                rev,
                margin,
                margin_pct: marginPct,
                avg_price: avgPrice,
                avg_cost: avgCost
            };
        });

        let selected = [];
        if (targetLower === 'highest_margin') {
            selected = enriched.filter(x => x.type === 'servizio').slice(0, 1);
            if (selected.length === 0) selected = enriched.slice(0, 1);
        } else if (targetLower === 'highest_volume') {
            selected = [...enriched].sort((a, b) => b.sold - a.sold).slice(0, 1);
        } else if (targetLower === 'margin_below') {
            selected = enriched.filter(x => x.margin_pct < marginThresh && x.avg_price > 0);
        } else if (targetLower === 'all_services') {
            selected = enriched.filter(x => x.type === 'servizio' && x.avg_price > 0);
        } else if (targetLower === 'all_products') {
            selected = enriched.filter(x => x.type === 'prodotto' && x.avg_price > 0);
        } else {
            selected = enriched.filter(x => String(x.item_name || '').toLowerCase().includes(targetLower));
            if (selected.length === 0) {
                const invMatch = inventory.filter(i => i.name.toLowerCase().includes(targetLower));
                selected = invMatch.map(inv => ({
                    item_name: inv.name,
                    type: inv.type,
                    sold: Math.round(monthsSpan * 10),
                    rev: inv.current_price * Math.round(monthsSpan * 10),
                    margin: (inv.current_price - inv.current_cost) * Math.round(monthsSpan * 10),
                    margin_pct: inv.current_price > 0 ? ((inv.current_price - inv.current_cost) / inv.current_price) * 100 : 0,
                    avg_price: inv.current_price,
                    avg_cost: inv.current_cost,
                    estimated_volume_note: 'Nessuna vendita storica: simulato su 10 unità/mese'
                }));
            }
        }

        if (selected.length === 0) {
            return { analysis_type: type, status: "NO_MATCHING_ITEMS", message: "Nessun servizio o prodotto corrispondente ai criteri della simulazione." };
        }

        let totalCurrentMonthlyMargin = 0;
        let totalSimulatedMonthlyMargin = 0;
        const itemResults = selected.map(it => {
            const currentPrice = it.avg_price;
            const newPrice = unit === 'euro' ? Math.max(currentPrice + deltaVal, 0) : Math.max(currentPrice * (1 + deltaVal / 100), 0);
            const pctChange = currentPrice > 0 ? ((newPrice - currentPrice) / currentPrice) * 100 : 0;
            // Elasticità: +10% prezzo -> ~2.5% calo volumi (retention min 85%); calo prezzo -> +1.5% volumi max
            const retention = pctChange >= 0
                ? Math.max(1 - ((pctChange / 100) * 0.25), 0.85)
                : Math.min(1 + ((Math.abs(pctChange) / 100) * 0.15), 1.15);

            const monthlyVol = it.sold / monthsSpan;
            const simMonthlyVol = monthlyVol * retention;
            const curMonthlyMargin = (currentPrice - it.avg_cost) * monthlyVol;
            const simMonthlyMargin = (newPrice - it.avg_cost) * simMonthlyVol;
            const newMarginPct = newPrice > 0 ? ((newPrice - it.avg_cost) / newPrice) * 100 : 0;

            totalCurrentMonthlyMargin += curMonthlyMargin;
            totalSimulatedMonthlyMargin += simMonthlyMargin;

            return {
                item_name: it.item_name,
                type: it.type,
                current_avg_price: Number(currentPrice.toFixed(2)),
                simulated_new_price: Number(newPrice.toFixed(2)),
                current_margin_pct: Number(it.margin_pct.toFixed(1)),
                simulated_margin_pct: Number(newMarginPct.toFixed(1)),
                monthly_volume_base: Number(monthlyVol.toFixed(1)),
                monthly_volume_simulated: Number(simMonthlyVol.toFixed(1)),
                retention_pct: Number((retention * 100).toFixed(1)),
                monthly_margin_delta: Number((simMonthlyMargin - curMonthlyMargin).toFixed(2)),
                estimated_volume_note: it.estimated_volume_note || null
            };
        });

        const netMonthlyDelta = totalSimulatedMonthlyMargin - totalCurrentMonthlyMargin;
        return {
            analysis_type: type,
            target: target,
            items_analyzed: itemResults.length,
            total_current_monthly_margin: Number(totalCurrentMonthlyMargin.toFixed(2)),
            total_simulated_monthly_margin: Number(totalSimulatedMonthlyMargin.toFixed(2)),
            net_monthly_margin_delta: Number(netMonthlyDelta.toFixed(2)),
            net_yearly_margin_delta: Number((netMonthlyDelta * 12).toFixed(2)),
            details: itemResults.slice(0, 20)
        };
    }

    // SIMULATORE 2: BREAK-EVEN MENSILE SU GIORNI RESIDUI
    if (type === 'WHAT_IF_BREAK_EVEN') {
        const todayStr = getTodayYmd();
        const targetMonth = params.start_date ? resolveNaturalDate(params.start_date).substring(0, 7) : todayStr.substring(0, 7);
        const [year, month] = targetMonth.split('-').map(Number);
        const daysInMonth = new Date(year, month, 0).getDate();

        const [expenses, balance, schedules, users, appointments] = await Promise.all([
            window.universalQuery({ action: 'GET_ALL', table: 'expenses' }),
            window.universalQuery({ action: 'GET_MONTHLY_BALANCE' }),
            window.universalQuery({ action: 'GET_ALL', table: 'operator_schedules' }),
            window.universalQuery({ action: 'GET_ALL', table: 'users' }),
            window.universalQuery({ action: 'GET_ALL', table: 'appointments' })
        ]);

        const monthExp = (expenses || []).filter(e => e.date && e.date.startsWith(targetMonth))
            .reduce((s, e) => s + (parseFloat(e.amount) || 0), 0);
        const monthBal = (balance || []).find(b => b.m_label === targetMonth);
        const monthRev = monthBal ? (parseFloat(monthBal.revenue) || 0) : 0;

        const activeUsernames = new Set((users || []).map(u => String(u.username || '').trim().toLowerCase()));
        const activeSchedules = (schedules || []).filter(s => activeUsernames.has(String(s.username || '').trim().toLowerCase()));
        const closureDates = new Set();
        (appointments || []).forEach(a => {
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
            let working = false;
            if (activeSchedules.length > 0) {
                working = activeSchedules.some(s => Number(s.day_of_week) === dow && Number(s.is_working) === 1);
            } else {
                working = dow !== 0;
            }
            if (working) workingDaysRemaining++;
        }

        const gap = Math.max(monthExp - monthRev, 0);
        const dailyTarget = workingDaysRemaining > 0 ? (gap / workingDaysRemaining) : gap;
        return {
            analysis_type: type,
            month: targetMonth,
            monthly_expenses: Number(monthExp.toFixed(2)),
            month_to_date_salon_revenue: Number(monthRev.toFixed(2)),
            remaining_to_break_even: Number(gap.toFixed(2)),
            break_even_reached: gap === 0,
            working_days_remaining: workingDaysRemaining,
            required_daily_revenue: Number(dailyTarget.toFixed(2))
        };
    }

    // SIMULATORE 3: SATURAZIONE STAFF
    if (type === 'WHAT_IF_STAFF_SATURATION') {
        const sDate = params.start_date ? resolveNaturalDate(params.start_date) : getTodayYmd();
        let eDate = params.end_date ? resolveNaturalDate(params.end_date) : null;
        if (!eDate) {
            const d = new Date(sDate + 'T00:00:00');
            d.setDate(d.getDate() + 6);
            eDate = d.toISOString().split('T')[0];
        }

        const [users, schedules, appointments] = await Promise.all([
            window.universalQuery({ action: 'GET_ALL', table: 'users' }),
            window.universalQuery({ action: 'GET_ALL', table: 'operator_schedules' }),
            window.universalQuery({ action: 'GET_ALL', table: 'appointments' })
        ]);

        const staffStats = [];
        for (const u of (users || [])) {
            const uname = u.username;
            const uLower = String(uname || '').trim().toLowerCase();
            let availableMinutes = 0;
            let bookedMinutes = 0;
            let appointmentsCount = 0;

            const dCur = new Date(sDate + 'T00:00:00');
            const dEnd = new Date(eDate + 'T00:00:00');
            while (dCur <= dEnd) {
                const dStr = `${dCur.getFullYear()}-${String(dCur.getMonth() + 1).padStart(2, '0')}-${String(dCur.getDate()).padStart(2, '0')}`;
                const dow = dCur.getDay();

                const isClosed = (appointments || []).some(a => {
                    if (a.date !== dStr) return false;
                    const txt = `${a.cust_name || ''} ${a.service || ''}`.toLowerCase();
                    const sameUser = !a.assigned_user || String(a.assigned_user).trim().toLowerCase() === uLower;
                    return sameUser && (txt.includes('chiusura') || txt.includes('ferie'));
                });

                if (!isClosed) {
                    const sched = (schedules || []).find(s => String(s.username || '').trim().toLowerCase() === uLower && Number(s.day_of_week) === dow);
                    if (sched && Number(sched.is_working) === 1) {
                        if (sched.start_time_1 && sched.end_time_1) availableMinutes += diffTimeMinutes(sched.start_time_1, sched.end_time_1);
                        if (sched.start_time_2 && sched.end_time_2) availableMinutes += diffTimeMinutes(sched.start_time_2, sched.end_time_2);
                    }
                }
                dCur.setDate(dCur.getDate() + 1);
            }

            (appointments || []).forEach(a => {
                if (!a.date || a.date < sDate || a.date > eDate) return;
                if (String(a.assigned_user || 'admin').trim().toLowerCase() !== uLower) return;
                const txt = `${a.cust_name || ''} ${a.service || ''}`.toLowerCase();
                if (txt.includes('pausa') || txt.includes('pranzo') || txt.includes('chiusura') || txt.includes('ferie')) return;
                bookedMinutes += diffTimeMinutes(a.time, a.end_time);
                appointmentsCount++;
            });

            staffStats.push({
                operator: uname,
                appointments_count: appointmentsCount,
                booked_hours: Number((bookedMinutes / 60).toFixed(2)),
                scheduled_hours: Number((availableMinutes / 60).toFixed(2)),
                saturation_pct: availableMinutes > 0 ? Number(((bookedMinutes / availableMinutes) * 100).toFixed(1)) : 0
            });
        }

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
    const dateObj = new Date(dateStr + 'T00:00:00');
    const dayOfWeek = dateObj.getDay();

    const [schedules, appointments] = await Promise.all([
        window.universalQuery({ action: 'GET_ALL', table: 'operator_schedules' }),
        window.universalQuery({ action: 'GET_ALL', table: 'appointments' })
    ]);

    const opLower = operatorName.toLowerCase();
    const sched = (schedules || []).find(s => String(s.username || '').trim().toLowerCase() === opLower && Number(s.day_of_week) === dayOfWeek);

    const shifts = [];
    if (!sched || Number(sched.is_working) !== 1) {
        warnings.push(`L'operatore ${operatorName} risulta a riposo il ${dateStr} (${ITALIAN_DAYS[dayOfWeek]}).`);
    } else {
        if (sched.start_time_1 && sched.end_time_1) {
            shifts.push({ start: sched.start_time_1.substring(0, 5), end: sched.end_time_1.substring(0, 5) });
        }
        if (sched.start_time_2 && sched.end_time_2) {
            shifts.push({ start: sched.start_time_2.substring(0, 5), end: sched.end_time_2.substring(0, 5) });
        }
        if (shifts.length > 0) {
            const fits = shifts.some(sh => startTimeStr >= sh.start && endTimeStr <= sh.end);
            if (!fits) {
                warnings.push(`Fuori turno: ${startTimeStr}-${endTimeStr} non rientra nelle fasce lavorative di ${operatorName} (${shifts.map(s => `${s.start}-${s.end}`).join(' e ')}).`);
            }
        }
    }

    const dayApps = (appointments || []).filter(a => {
        if (excludeId && String(a.id).trim() === excludeId) return false;
        if (a.date !== dateStr) return false;
        const aOp = String(a.assigned_user || 'admin').trim().toLowerCase();
        return aOp === opLower || `${a.cust_name || ''} ${a.service || ''}`.toLowerCase().includes('chiusura');
    });

    const conflicts = dayApps.filter(a => {
        const aStart = (a.time || '00:00').substring(0, 5);
        const aEnd = a.end_time ? a.end_time.substring(0, 5) : addMinutesToTime(aStart, 60);
        return startTimeStr < aEnd && endTimeStr > aStart;
    });

    conflicts.forEach(c => {
        warnings.push(`Conflitto agenda con "${c.cust_name}" (${c.service || 'Impegno'}) dalle ${(c.time || '').substring(0, 5)} alle ${(c.end_time || '').substring(0, 5)}.`);
    });

    if (workstationId) {
        try {
            const wsCheck = await window.universalQuery({
                action: 'CHECK_WORKSTATION_AVAILABILITY',
                data: { workstationId, date: dateStr, startTime: startTimeStr, endTime: endTimeStr }
            });
            if (wsCheck && wsCheck.available === false) {
                warnings.push(`Conflitto postazione: ${wsCheck.message}`);
            }
        } catch (e) {}
    }

    // Suggerisce fino a 3 slot alternativi liberi se ci sono conflitti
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
                if (!hasOverlap && candidateEnd > cur) {
                    suggestedSlots.push(`${cur}-${candidateEnd}`);
                }
                cur = addMinutesToTime(cur, 30);
            }
        }
    }

    return {
        is_valid: warnings.length === 0,
        date: dateStr,
        day_of_week: ITALIAN_DAYS[dayOfWeek],
        start_time: startTimeStr,
        end_time: endTimeStr,
        operator: operatorName,
        warnings,
        suggested_free_slots_same_day: suggestedSlots
    };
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

    if (!['INSERT', 'UPDATE', 'DELETE'].includes(action)) {
        return { status: "ERROR", error: `Azione non valida: ${action}` };
    }
    if (!WRITABLE_TABLES.includes(table)) {
        return { status: "ERROR", error: `La tabella "${table}" non è modificabile dall'assistente. Per storni o cassa usa le viste dedicate.` };
    }

    let fields = {};
    if (params.fields_json) {
        try {
            fields = typeof params.fields_json === 'string' ? JSON.parse(params.fields_json) : params.fields_json;
        } catch (e) {
            return { status: "ERROR", error: "fields_json non è un JSON valido: " + e.message };
        }
    } else if (params.data && typeof params.data === 'object') {
        fields = { ...params.data };
    }

    if (table === 'settings' && isProtectedSettingKey(fields.key)) {
        return { status: "ERROR", error: `La chiave "${fields.key}" è protetta e non può essere modificata dall'assistente.` };
    }

    // Carica eventuale record esistente per UPDATE / DELETE
    let existingRecord = null;
    if (action === 'UPDATE' || action === 'DELETE') {
        if (!recordId) {
            return { status: "MISSING_RECORD_ID", error: "Per UPDATE o DELETE è obbligatorio passare record_id (cercalo prima con query_data)." };
        }
        const rows = (table === 'inventory')
            ? await getEnrichedInventoryData()
            : (await window.universalQuery({ action: 'GET_ALL', table }) || []);
        existingRecord = rows.find(r => String(r.id).trim() === recordId || (table === 'settings' && String(r.key) === recordId));
        if (!existingRecord) {
            return { status: "NOT_FOUND", error: `Nessun record trovato in "${table}" con ID "${recordId}".` };
        }
    }

    const nowIso = new Date().toISOString();
    let payload = {};
    let meta = {};
    let warnings = [];
    let summaryText = params.reason || `${action} su ${table}`;
    let diffHtml = '';

    // ------------------------------------------------------------------
    // GESTIONE SPECIFICA TABELLA PER TABELLA (RELAZIONALE & VALIDAZIONE)
    // ------------------------------------------------------------------
    if (table === 'appointments') {
        if (action === 'INSERT') {
            const missing = [];
            if (!fields.cust_name) missing.push('cust_name (nome cliente)');
            if (!fields.date) missing.push('date (giorno)');
            if (!fields.time) missing.push('time (orario inizio)');
            if (!fields.service) missing.push('service (trattamento/servizio)');
            if (missing.length > 0) {
                return { status: "MISSING_REQUIRED_FIELDS", missing, message: `Chiedi prima all'utente: ${missing.join(', ')}` };
            }

            const dateStr = resolveNaturalDate(fields.date);
            const timeStr = resolveNaturalTime(fields.time);
            if (!timeStr) return { status: "MISSING_REQUIRED_FIELDS", missing: ['time (HH:MM valido)'], message: "Orario inizio non valido." };

            const inv = await getEnrichedInventoryData();
            const srvQuery = String(fields.service).toLowerCase().trim();
            const matchedSrv = inv.find(i => i.type === 'servizio' && (i.name.toLowerCase() === srvQuery || i.name.toLowerCase().includes(srvQuery)));

            const durMin = parseInt(fields.duration_minutes, 10) || (matchedSrv && parseInt(matchedSrv.duration_minutes, 10)) || 60;
            const endTimeStr = resolveNaturalTime(fields.end_time) || addMinutesToTime(timeStr, durMin);
            const price = (fields.price !== undefined && !isNaN(parseFloat(fields.price)))
                ? parseFloat(fields.price)
                : (matchedSrv ? matchedSrv.current_price : 0);
            const operator = fields.assigned_user || (typeof currentUser !== 'undefined' && currentUser ? currentUser.username : 'admin');

            // Risolvi cust_id se esiste in anagrafica
            const custs = await window.universalQuery({ action: 'GET_ALL', table: 'customers' }) || [];
            const matchedCust = custs.find(c => fuzzyTokensMatch(`${c.first_name || ''} ${c.last_name || ''}`, fields.cust_name));

            const check = await metaTool_check_scheduling_constraints({
                date: dateStr, start_time: timeStr, end_time: endTimeStr, operator
            });
            warnings = check.warnings || [];

            payload = {
                id: crypto.randomUUID(),
                salon_id: salonId,
                cust_name: matchedCust ? `${matchedCust.first_name} ${matchedCust.last_name}`.trim() : fields.cust_name,
                cust_id: matchedCust ? matchedCust.id : (fields.cust_id || null),
                date: dateStr,
                time: timeStr,
                end_time: endTimeStr,
                service: matchedSrv ? matchedSrv.name : fields.service,
                price: price,
                assigned_user: operator,
                notes: fields.notes || 'Creato tramite Assistente IA'
            };
            summaryText = `Nuovo appuntamento per ${payload.cust_name} il ${dateStr} (${timeStr} - ${endTimeStr}) • ${payload.service} (€ ${price.toFixed(2)}) • Op: ${operator}`;

        } else if (action === 'UPDATE') {
            const dateStr = fields.date ? resolveNaturalDate(fields.date) : existingRecord.date;
            const timeStr = fields.time ? (resolveNaturalTime(fields.time) || existingRecord.time) : (existingRecord.time || '09:00').substring(0, 5);
            const origDur = diffTimeMinutes(existingRecord.time, existingRecord.end_time);
            const newDur = parseInt(fields.duration_minutes, 10) || origDur;
            const endTimeStr = fields.end_time
                ? (resolveNaturalTime(fields.end_time) || addMinutesToTime(timeStr, newDur))
                : addMinutesToTime(timeStr, newDur);
            const operator = fields.assigned_user || existingRecord.assigned_user || 'admin';
            const price = (fields.price !== undefined && !isNaN(parseFloat(fields.price)))
                ? parseFloat(fields.price)
                : (parseFloat(existingRecord.price) || 0);

            const check = await metaTool_check_scheduling_constraints({
                date: dateStr, start_time: timeStr, end_time: endTimeStr, operator, exclude_appointment_id: recordId
            });
            warnings = check.warnings || [];

            payload = {
                cust_name: fields.cust_name || existingRecord.cust_name,
                cust_id: fields.cust_id !== undefined ? fields.cust_id : existingRecord.cust_id,
                date: dateStr,
                time: timeStr,
                end_time: endTimeStr,
                service: fields.service || existingRecord.service,
                price: price,
                assigned_user: operator,
                notes: fields.notes !== undefined ? fields.notes : existingRecord.notes
            };
            diffHtml = buildDiffHtml(existingRecord, payload, ['cust_name', 'date', 'time', 'end_time', 'service', 'price', 'assigned_user', 'notes']);
            summaryText = `Modifica appuntamento di ${payload.cust_name}: ${dateStr} (${timeStr} - ${endTimeStr}) • ${payload.service}`;

        } else if (action === 'DELETE') {
            payload = { ...existingRecord };
            summaryText = `Cancellazione appuntamento di ${existingRecord.cust_name} del ${existingRecord.date} alle ${String(existingRecord.time || '').substring(0, 5)} (${existingRecord.service || ''})`;
            if (String(existingRecord.notes || '').includes('[PKG:')) {
                warnings.push('L’appuntamento è coperto da pacchetto: alla conferma 1 seduta verrà riaccreditata al cliente.');
            }
        }

    } else if (table === 'inventory') {
        if (action === 'INSERT') {
            const missing = [];
            if (!fields.name) missing.push('name (nome prodotto o servizio)');
            if (!fields.type || !['prodotto', 'servizio'].includes(String(fields.type).toLowerCase())) {
                missing.push("type ('prodotto' o 'servizio')");
            }
            if (fields.price === undefined || fields.price === null || isNaN(parseFloat(fields.price))) {
                missing.push('price (prezzo di listino in €)');
            }
            if (missing.length > 0) {
                return { status: "MISSING_REQUIRED_FIELDS", missing, message: `Chiedi prima all'utente: ${missing.join(', ')}` };
            }

            const itemType = String(fields.type).toLowerCase();
            const newId = crypto.randomUUID();
            const listPrice = parseFloat(fields.price) || 0;
            const unitCost = parseFloat(fields.cost) || 0;
            const initStock = itemType === 'prodotto' ? (parseFloat(fields.stock) || 0) : 0;

            // ATTENZIONE SUPABASE: inventory NON ha la colonna price né cost!
            payload = {
                id: newId,
                salon_id: salonId,
                name: String(fields.name).trim(),
                type: itemType,
                stock: initStock,
                min_stock: itemType === 'prodotto' ? (parseInt(fields.min_stock, 10) || 1) : 0,
                model: fields.model || null,
                barcode: fields.barcode || null,
                size: fields.size || null,
                unit: fields.unit || 'Pezzi',
                location: fields.location || null,
                supplier_id: fields.supplier_id || null,
                is_consignment: Boolean(fields.is_consignment),
                consignment_split_pct: parseFloat(fields.consignment_split_pct) || 0,
                discount_absorption: fields.discount_absorption || 'salon',
                duration_minutes: itemType === 'servizio' ? (parseInt(fields.duration_minutes, 10) || 30) : null,
                requires_operator: fields.requires_operator !== undefined ? Boolean(fields.requires_operator) : (itemType === 'servizio'),
                required_workstations: Array.isArray(fields.required_workstations) ? fields.required_workstations : [],
                updated_at: nowIso
            };

            meta = {
                price: listPrice,
                cost: unitCost,
                create_initial_fifo_lot: (itemType === 'prodotto' && initStock > 0)
            };

            summaryText = `Creazione ${itemType} "${payload.name}" • Prezzo listino: € ${listPrice.toFixed(2)}` +
                (itemType === 'prodotto' ? ` • Giacenza iniziale: ${initStock} ${payload.unit} (Costo unit: € ${unitCost.toFixed(2)})` : ` • Durata: ${payload.duration_minutes} min`);

        } else if (action === 'UPDATE') {
            const newPrice = (fields.price !== undefined && !isNaN(parseFloat(fields.price))) ? parseFloat(fields.price) : undefined;
            const newCost = (fields.cost !== undefined && !isNaN(parseFloat(fields.cost))) ? parseFloat(fields.cost) : undefined;

            // Estrai solo le colonne valide di inventory (escludendo price, cost, current_price, current_cost, real_stock)
            const allowedCols = ['name', 'type', 'stock', 'min_stock', 'model', 'barcode', 'size', 'unit', 'location', 'supplier_id', 'is_consignment', 'consignment_split_pct', 'discount_absorption', 'duration_minutes', 'requires_operator', 'required_workstations'];
            payload = { updated_at: nowIso };
            for (const col of allowedCols) {
                if (fields[col] !== undefined) payload[col] = fields[col];
            }

            const afterForDiff = {
                ...existingRecord,
                ...payload,
                current_price: newPrice !== undefined ? newPrice : existingRecord.current_price,
                current_cost: newCost !== undefined ? newCost : existingRecord.current_cost
            };

            if (newPrice !== undefined || newCost !== undefined) {
                meta = {
                    update_price_history: true,
                    price: newPrice !== undefined ? newPrice : (existingRecord.current_price || 0),
                    cost: newCost !== undefined ? newCost : (existingRecord.current_cost || 0)
                };
            }

            diffHtml = buildDiffHtml(existingRecord, afterForDiff, ['name', 'current_price', 'current_cost', 'stock', 'min_stock', 'duration_minutes', 'barcode', 'size', 'location']);
            summaryText = `Aggiornamento articolo "${existingRecord.name}"` + (newPrice !== undefined ? ` • Nuovo prezzo: € ${newPrice.toFixed(2)}` : '');

        } else if (action === 'DELETE') {
            payload = { ...existingRecord };
            summaryText = `Eliminazione articolo "${existingRecord.name}" (${existingRecord.type}) da catalogo/magazzino`;
            warnings.push('Verranno rimossi anche i listini storici collegati in price_history.');
        }

    } else if (table === 'customers') {
        if (action === 'INSERT') {
            const missing = [];
            if (!fields.first_name) missing.push('first_name (nome)');
            if (!fields.last_name) missing.push('last_name (cognome)');
            if (missing.length > 0) {
                return { status: "MISSING_REQUIRED_FIELDS", missing, message: `Chiedi prima all'utente: ${missing.join(', ')}` };
            }
            const custs = await window.universalQuery({ action: 'GET_ALL', table: 'customers' }) || [];
            const dup = custs.find(c =>
                (String(c.first_name || '').toLowerCase() === String(fields.first_name).toLowerCase() &&
                 String(c.last_name || '').toLowerCase() === String(fields.last_name).toLowerCase()) ||
                (fields.phone && c.phone && String(c.phone).replace(/\D/g, '') === String(fields.phone).replace(/\D/g, ''))
            );
            if (dup) {
                warnings.push(`Esiste già un cliente simile: ${dup.first_name} ${dup.last_name} (${dup.phone || 'tel N/D'}).`);
            }
            payload = {
                id: crypto.randomUUID(),
                salon_id: salonId,
                first_name: String(fields.first_name).trim(),
                last_name: String(fields.last_name).trim(),
                phone: fields.phone || '',
                email: fields.email || '',
                birth_date: fields.birth_date ? resolveNaturalDate(fields.birth_date) : null,
                gdpr_consent: fields.gdpr_consent ? 1 : 0,
                gdpr_date: fields.gdpr_consent ? getTodayYmd() : null,
                notes: fields.notes || '',
                booking_status: fields.booking_status || 'approved'
            };
            summaryText = `Nuovo cliente: ${payload.first_name} ${payload.last_name} (${payload.phone || 'senza tel'})`;
        } else if (action === 'UPDATE') {
            payload = { ...fields };
            delete payload.id;
            delete payload.salon_id;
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
            if (fields.amount === undefined || isNaN(parseFloat(fields.amount)) || parseFloat(fields.amount) <= 0) {
                missing.push('amount (importo > 0)');
            }
            if (missing.length > 0) {
                return { status: "MISSING_REQUIRED_FIELDS", missing, message: `Chiedi prima all'utente: ${missing.join(', ')}` };
            }
            payload = {
                id: crypto.randomUUID(),
                salon_id: salonId,
                date: fields.date ? resolveNaturalDate(fields.date) : getTodayYmd(),
                description: String(fields.description).trim(),
                amount: parseFloat(fields.amount)
            };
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
        if (action === 'DELETE') {
            return { status: "ERROR", error: "Le impostazioni non possono essere eliminate, solo aggiornate." };
        }
        if (!fields.key || fields.value === undefined) {
            return { status: "MISSING_REQUIRED_FIELDS", missing: ['key', 'value'], message: "Specifica key e value dell'impostazione." };
        }
        payload = { key: String(fields.key), value: String(fields.value) };
        summaryText = `Aggiornamento impostazione "${payload.key}" = "${payload.value}"`;

    } else {
        // Handler universale generico per suppliers, packages_config, package_items,
        // shared_workstations, workstation_bookings, operator_schedules, service_consumables, price_history
        if (action === 'INSERT') {
            payload = {
                id: crypto.randomUUID(),
                salon_id: salonId,
                ...fields
            };
            summaryText = `Nuovo record in ${table}: ${fields.name || fields.description || fields.username || JSON.stringify(fields)}`;
        } else if (action === 'UPDATE') {
            payload = { ...fields };
            delete payload.id;
            delete payload.salon_id;
            diffHtml = buildDiffHtml(existingRecord, { ...existingRecord, ...payload }, Object.keys(payload));
            summaryText = `Modifica record in ${table} (ID: ${recordId})`;
        } else {
            payload = { ...existingRecord };
            summaryText = `Eliminazione record da ${table}: ${existingRecord.name || existingRecord.description || recordId}`;
        }
    }

    // Arma la conferma HITL
    window._aiAgentContext.pendingAction = {
        action,
        table,
        id: recordId || payload.id,
        payload,
        meta,
        warnings,
        diffHtml,
        summary: summaryText
    };

    return {
        status: "ARMED_FOR_CONFIRMATION",
        action,
        table,
        summary: summaryText,
        warnings,
        payload_preview: payload
    };
}

async function dispatchMetaTool(name, args = {}) {
    console.log(`⚡ [VAIMUP AGENT TOOL] ${name}`, args);
    try {
        if (name === 'query_data') return await metaTool_query_data(args);
        if (name === 'run_business_analytics') return await metaTool_run_business_analytics(args);
        if (name === 'check_scheduling_constraints') return await metaTool_check_scheduling_constraints(args);
        if (name === 'propose_write_operation') return await metaTool_propose_write_operation(args);
        return { error: `Tool sconosciuto: ${name}` };
    } catch (err) {
        console.error(`❌ [TOOL ERROR] ${name}:`, err);
        return { error: err.message || 'Errore esecuzione tool' };
    }
}

// -------------------------------------------------------------------------
// 6. MOTORE LLM NATIVO CON FUNCTION CALLING (GEMINI FREE TIER + OPENROUTER)
// -------------------------------------------------------------------------
function buildSystemInstruction() {
    const now = new Date();
    const todayStr = getTodayYmd();
    const dayOfWeek = ITALIAN_DAYS[now.getDay()];
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const salonId = getActiveSalonId();
    const staffName = (typeof currentUser !== 'undefined' && currentUser && currentUser.username) ? currentUser.username : 'Titolare';

    const ctx = window._aiAgentContext;
    const contextSummary = [
        ctx.lastCustomer ? `Ultimo cliente citato: "${ctx.lastCustomer}"${ctx.lastCustomerId ? ` (ID: ${ctx.lastCustomerId})` : ''}` : null,
        ctx.lastAppointment ? `Ultimo appuntamento gestito: ID=${ctx.lastAppointment.id}, Cliente="${ctx.lastAppointment.cust_name}", Data=${ctx.lastAppointment.date}, Ora=${ctx.lastAppointment.time}-${ctx.lastAppointment.end_time}, Servizio="${ctx.lastAppointment.service}"` : null
    ].filter(Boolean).join(' | ');

    return `Sei l'Assistente Executive Autonomo di "VaiMUp", copilota gestionale per titolari e staff del salone.
Parli con il gestore/staff (${staffName}), mai come call center verso clienti esterni. Tono: naturale, concreto, preciso, da assistente executive esperto.

CONTESTO TEMPORALE E TENANT REALE (GROUNDING):
- Oggi è ${dayOfWeek}, ${todayStr}, ore ${timeStr}.
- Salone attivo (salon_id): "${salonId}".
${contextSummary ? `- Memoria sessione: ${contextSummary}` : ''}

REGOLE FERREE ANTI-ALLUCINAZIONE:
1. NON inventare MAI numeri, prezzi, ID, giacenze, incassi, appuntamenti o date. Chiama sempre i tool per leggere i dati reali.
2. NON fare MAI matematica complessa o somme a mente: usa \`query_data\` con \`aggregation\` (\`count\`, \`sum\`, \`avg\`, \`min\`, \`max\`, \`group_by\`) o \`run_business_analytics\`.
3. RAGIONAMENTO TEMPORALE E DURATE: interpreta frasi naturali ("dopodomani", "il prossimo giovedì", "1 ora e 20 minuti" -> 80 min, "quello del 14") convertendole in YYYY-MM-DD / HH:MM / minuti esatti prima di chiamare i tool.
4. MULTI-STEP AUTONOMO: per richieste complesse esegui più chiamate tool in sequenza (es. 1) cerca cliente/appuntamento/servizio -> 2) controlla \`check_scheduling_constraints\` -> 3) arma \`propose_write_operation\`).
5. REGOLA CRITICA PRODOTTI/SERVIZI: la tabella \`inventory\` NON ha la colonna \`price\` su Supabase (i prezzi stanno in \`price_history\`). \`query_data\` su \`inventory\` arricchisce già i record con \`current_price\`, \`current_cost\` e \`real_stock\`. Per creare/modificare articoli usa \`propose_write_operation(table="inventory", ...)\` includendo \`price\` (e opzionalmente \`cost\`, \`stock\`) in \`fields_json\`: il bridge li instrada in \`price_history\` e \`stock_lots\`.
6. REGOLA APPUNTAMENTI: \`query_data\` su \`appointments\` esclude di default \`Pausa Pranzo\` e \`Chiusura / Ferie\` (imposta \`exclude_blocks: false\` solo se l'utente li chiede esplicitamente). Prima di proporre inserimenti o spostamenti, verifica sempre \`check_scheduling_constraints\`.
7. CAMPI MANCANTI: se l'utente chiede di creare un record (es. nuovo prodotto senza prezzo, o nuovo appuntamento senza orario) e mancano campi essenziali, NON tirare a indovinare e NON armare la conferma: chiedi in modo naturale le informazioni mancanti.
8. CONFERMA UMANA (HITL): quando \`propose_write_operation\` restituisce \`ARMED_FOR_CONFIRMATION\`, rispondi in modo conciso spiegando l'operazione proposta e invita a confermare (la scheda interattiva coi pulsanti verrà mostrata automaticamente sotto al tuo testo; non scrivere codice HTML o pulsanti finti).

${window.VAIMUP_APP_MANUAL}`;
}

async function callGeminiWithTools(apiKey, systemInstruction, contents) {
    // Modelli Free Tier Google AI Studio ordinati dal più capace al fallback ad alta disponibilità
    const models = [
        "gemini-4-hydrogen",
        "gemini-3.8-flash",
        "gemini-3.5-flash-lite",
        "gemini-2.5-flash-lite"
    ];

    let lastError = null;
    for (const model of models) {
        const is35Lite = model === 'gemini-3.5-flash-lite';
        const genConfig = is35Lite
            ? { maxOutputTokens: 1600 }
            : { temperature: 0.1, maxOutputTokens: 1600 };

        const body = {
            system_instruction: { parts: [{ text: systemInstruction }] },
            contents,
            tools: [{ functionDeclarations: GEMINI_FUNCTION_DECLARATIONS }],
            generationConfig: genConfig
        };

        try {
            const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
            const res = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            });

            if (res.ok) {
                const data = await res.json();
                const candidate = data?.candidates?.[0];
                if (candidate?.content?.parts) {
                    return { provider: 'gemini', model, content: candidate.content };
                }
                lastError = `Risposta vuota da ${model}`;
            } else {
                const errTxt = await res.text();
                lastError = `${model} HTTP ${res.status}: ${errTxt.substring(0, 180)}`;
                console.warn(`[Gemini Failover] ${lastError}`);
            }
        } catch (err) {
            lastError = `${model}: ${err.message}`;
            console.warn(`[Gemini Network Failover] ${lastError}`);
        }
    }
    throw new Error(lastError || "Tutti i modelli Gemini Free Tier hanno risposto con errore.");
}

function toOpenAiToolsSchema() {
    function convertSchema(node) {
        if (!node || typeof node !== 'object') return node;
        const copy = { ...node };
        if (typeof copy.type === 'string') {
            copy.type = copy.type.toLowerCase();
        }
        if (copy.properties && typeof copy.properties === 'object') {
            const newProps = {};
            for (const [k, v] of Object.entries(copy.properties)) {
                newProps[k] = convertSchema(v);
            }
            copy.properties = newProps;
        }
        if (copy.items) {
            copy.items = convertSchema(copy.items);
        }
        return copy;
    }

    return GEMINI_FUNCTION_DECLARATIONS.map(fn => ({
        type: "function",
        function: {
            name: fn.name,
            description: fn.description,
            parameters: convertSchema(fn.parameters)
        }
    }));
}

async function callOpenRouterWithTools(apiKey, messages) {
    const candidateModels = [
        "google/gemini-2.5-flash",
        "meta-llama/llama-3.3-70b-instruct",
        "openrouter/auto"
    ];
    const tools = toOpenAiToolsSchema();

    let lastError = null;
    for (const modelId of candidateModels) {
        try {
            const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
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
                    tool_choice: "auto",
                    temperature: 0.1,
                    max_tokens: 1600
                })
            });

            if (res.ok) {
                const data = await res.json();
                const msg = data?.choices?.[0]?.message;
                if (msg) return { provider: 'openrouter', model: modelId, message: msg };
            } else {
                lastError = `${modelId} HTTP ${res.status}: ${(await res.text()).substring(0, 150)}`;
                console.warn(`[OpenRouter Failover] ${lastError}`);
            }
        } catch (err) {
            lastError = `${modelId}: ${err.message}`;
        }
    }
    throw new Error(lastError || "Errore durante la chiamata a OpenRouter.");
}

async function runAgenticLoop(rawQuery) {
    const apiKey = await getOrLoadAiApiKey();
    if (!apiKey) throw new Error("API_KEY_MISSING");

    const systemInstruction = buildSystemInstruction();
    const history = getCleanPersistedHistory();
    const isGoogleKey = apiKey.startsWith("AIza") || apiKey.startsWith("AQ.");
    const MAX_STEPS = 6;

    let armedActionThisTurn = null;
    let finalText = "";

    if (isGoogleKey) {
        // Costruzione cronologia nativa Gemini: { role: 'user'|'model', parts: [{ text }] }
        const turnContents = history.map(h => ({
            role: h.role === 'model' ? 'model' : 'user',
            parts: [{ text: h.content }]
        }));
        turnContents.push({ role: 'user', parts: [{ text: rawQuery }] });

        for (let step = 0; step < MAX_STEPS; step++) {
            const resp = await callGeminiWithTools(apiKey, systemInstruction, turnContents);
            const parts = resp.content.parts || [];

            const fnCalls = parts.filter(p => p.functionCall && p.functionCall.name);
            const textParts = parts.filter(p => typeof p.text === 'string' && p.text.trim() !== '').map(p => p.text.trim());

            if (fnCalls.length === 0) {
                finalText = textParts.join('\n\n');
                break;
            }

            // Preserva esattamente i parts del modello (inclusi eventuali thoughtSignature)
            turnContents.push({ role: 'model', parts });

            const responseParts = [];
            for (const part of fnCalls) {
                const fnName = part.functionCall.name;
                const fnArgs = part.functionCall.args || {};
                const resultObj = await dispatchMetaTool(fnName, fnArgs);

                if (fnName === 'propose_write_operation' && resultObj && resultObj.status === 'ARMED_FOR_CONFIRMATION') {
                    armedActionThisTurn = window._aiAgentContext.pendingAction;
                }

                responseParts.push({
                    functionResponse: {
                        name: fnName,
                        response: { result: resultObj }
                    }
                });
            }

            // In Gemini v1beta le functionResponse vanno nel turno role:'user'
            turnContents.push({ role: 'user', parts: responseParts });
        }

        if (!finalText && armedActionThisTurn) {
            finalText = `Ho preparato l'operazione richiesta. Verifica i dettagli qui sotto prima di confermare.`;
        }
    } else {
        // Protocollo nativo OpenAI / OpenRouter Tool Calling
        const messages = [{ role: 'system', content: systemInstruction }];
        for (const h of history) {
            messages.push({ role: h.role === 'model' ? 'assistant' : 'user', content: h.content });
        }
        messages.push({ role: 'user', content: rawQuery });

        for (let step = 0; step < MAX_STEPS; step++) {
            const resp = await callOpenRouterWithTools(apiKey, messages);
            const msg = resp.message;
            const toolCalls = Array.isArray(msg.tool_calls) ? msg.tool_calls : [];

            if (toolCalls.length === 0) {
                finalText = (msg.content || '').trim();
                break;
            }

            messages.push(msg);

            for (const tc of toolCalls) {
                const fnName = tc.function?.name;
                let fnArgs = {};
                try {
                    fnArgs = tc.function?.arguments ? JSON.parse(tc.function.arguments) : {};
                } catch (e) { fnArgs = {}; }

                const resultObj = await dispatchMetaTool(fnName, fnArgs);
                if (fnName === 'propose_write_operation' && resultObj && resultObj.status === 'ARMED_FOR_CONFIRMATION') {
                    armedActionThisTurn = window._aiAgentContext.pendingAction;
                }

                messages.push({
                    role: 'tool',
                    tool_call_id: tc.id,
                    content: JSON.stringify(resultObj)
                });
            }
        }

        if (!finalText && armedActionThisTurn) {
            finalText = `Ho preparato l'operazione richiesta. Verifica i dettagli qui sotto prima di confermare.`;
        }
    }

    return { finalText: finalText || "Operazione elaborata.", armedAction: armedActionThisTurn };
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

    // HTML compatto su una riga per evitare <br> spuri quando index.html fa .replace(/\n/g, '<br>')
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

    // 1. Gestione conferme/annullamenti testuali Human-In-The-Loop
    if (window._aiAgentContext.pendingAction) {
        const isStrictApproval = /^(s[ìi]|conferma|procedi|esegui|ok|vai|fatto|perfetto)$/i.test(q);
        const isStrictCancel = /^(no|annulla|cancella operazione|lascia stare|stop)$/i.test(q);

        if (isStrictApproval) {
            return await confirmAiPendingAction(null);
        }
        if (isStrictCancel) {
            return cancelAiPendingAction(null);
        }
        // Se l'utente cambia argomento o corregge la richiesta, disarmiamo la vecchia proposta e riprocessiamo
        window._aiAgentContext.pendingAction = null;
    }

    // 2. Guide procedurali deterministiche istantanee (0 token, 0 latenza)
    const directGuide = getDeterministicAppGuide(q);
    if (directGuide) {
        window._aiChatHistory.push({ role: 'user', content: rawQuery });
        window._aiChatHistory.push({ role: 'model', content: directGuide.replace(/<[^>]*>/g, ' ') });
        return directGuide;
    }

    // 3. Esecuzione Multi-Step Agentic Loop con Native Function Calling
    try {
        const { finalText, armedAction } = await runAgenticLoop(rawQuery);

        // Salva SOLO turni puliti nella cronologia multi-turn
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
                        id: crypto.randomUUID(),
                        salon_id: salonId,
                        product_id: payload.id,
                        cost: meta?.cost || 0,
                        price: meta?.price || 0,
                        date_from: nowIso,
                        date_to: null
                    }
                });
                if (meta?.create_initial_fifo_lot) {
                    await window.universalQuery({
                        action: 'INSERT',
                        table: 'stock_lots',
                        data: {
                            id: crypto.randomUUID(),
                            salon_id: salonId,
                            product_id: payload.id,
                            initial_qty: payload.stock,
                            qty_remaining: payload.stock,
                            unit_cost: meta?.cost || 0,
                            created_at: nowIso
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
                            id: crypto.randomUUID(),
                            salon_id: salonId,
                            product_id: targetId,
                            cost: meta.cost || 0,
                            price: meta.price || 0,
                            date_from: nowIso,
                            date_to: null
                        }
                    });
                }
            } else if (action === 'DELETE') {
                // Pulisce righe figlie locali per evitare record orfani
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
                window._aiAgentContext.lastAppointment = { ...payload, id: savedId };
                window._aiAgentContext.lastAppointmentId = savedId;
                window._aiAgentContext.lastCustomer = payload.cust_name;
            }
        } else {
            if (action === 'INSERT') {
                await window.universalQuery({ action: 'INSERT', table, data: payload });
            } else if (action === 'UPDATE') {
                await window.universalQuery({ action: 'UPDATE', table, data: payload, id: targetId });
            } else if (action === 'DELETE') {
                await window.universalQuery({ action: 'DELETE', table, id: targetId });
            }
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