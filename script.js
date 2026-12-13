/* ============================================================
   ZORGKOMPAS CONTROLLER - FINAL V4 (Met Café Claude integratie)
   ============================================================ */

import { ZK_SCENARIOS, ZK_FORFAIT_UITLEG } from "./scenarios.js";
import { zkRunScenario, voorbehoudHtml, peilRegelHtml, peilVoetHtml, PEIL_LABEL_AAN } from "./scenarioEngine.js";

// ------------------------------------------------------------
// 1. LEXICON DATABASE
// ------------------------------------------------------------
const LEXICON_DB = {
    "BRSS": "Basis de Remboursement: Het wettelijk basistarief. De Sécu vergoedt een % van dit bedrag.",
    "Secteur 1": "Arts houdt zich strikt aan de overheidstarieven. Geen supplementen.",
    "Secteur 2": "Arts mag zelf tarieven bepalen. Je betaalt het supplement zelf.",
    "OPTAM": "Arts met gematigde tarieven. Betere vergoeding dan 'puur' Secteur 2.",
    "ALD": "Affection Longue Durée: Chronische ziekte. 100% vergoeding van de basis, alleen voor zorg die bij de aandoening hoort (het protocole de soins).",
    "Franchise": "Eigen risico per handeling (bijv. €2). Wordt nooit vergoed.",
    "Vignette": "Kleurcode op medicijnen die vergoeding bepaalt (65%, 30%, 15%).",
    "Forfait Journalier": ZK_FORFAIT_UITLEG,
    "Parcours de soins": "Zorgtraject. Altijd eerst naar je vaste huisarts (médecin traitant) voor verwijzing. Zonder aangemelde médecin traitant vergoedt de Sécu 30 procent in plaats van 70 procent van het tarief. Uitzonderingen, zoals onder de 16 jaar, spoed en buiten je eigen woonplaats, rekent de tool niet door.",
    "Dépassements": "Ereloonsupplementen bovenop het basistarief.",
    "Auxiliaire médical": "Paramedici zoals fysiotherapeuten.",
    "SSR": "Revalidatiekliniek (Soins de Suite et de Réadaptation).",
    "Derde betaler": "Tiers Payant: Verzekering betaalt direct aan zorgverlener.",
    "Forfait Technique": "Vast bedrag voor zware apparatuur (MRI/CT), betaald door Sécu."
};

// ------------------------------------------------------------
// 2. STATE MANAGEMENT
// ------------------------------------------------------------
const ZK_STATE = {
    status: "worker",
    mutuelle: 2,
    optam: "onbekend",
    ald: false,
    traitant: true,
    private: false,
    scenario: null
};

// ------------------------------------------------------------
// 3. CAFÉ CLAUDE INTEGRATIE
// ------------------------------------------------------------
function checkCafeClaudeReferral() {
    const urlParams = new URLSearchParams(window.location.search);
    const fromCafeClaude = urlParams.get('from') === 'cafeclaude';
    
    if (fromCafeClaude) {
        showCafeClaudeButton();
    }
}

function showCafeClaudeButton() {
    const banner = document.createElement('div');
    banner.id = 'zk-cafeclaude-banner';
    banner.innerHTML = `
        <a href="https://infofrankrijk.com/cafe-claude" class="zk-cafeclaude-btn">
            ← Terug naar Café Claude
        </a>
    `;
    
    // Voeg CSS toe
    const style = document.createElement('style');
    style.textContent = `
        #zk-cafeclaude-banner {
            background: linear-gradient(135deg, #800000 0%, #a00000 100%);
            padding: 12px 20px;
            text-align: center;
            position: sticky;
            top: 0;
            z-index: 1000;
            box-shadow: 0 2px 8px rgba(0,0,0,0.15);
        }
        .zk-cafeclaude-btn {
            display: inline-flex;
            align-items: center;
            gap: 8px;
            color: white;
            text-decoration: none;
            font-family: 'Inter', sans-serif;
            font-weight: 600;
            font-size: 15px;
            padding: 8px 20px;
            background: rgba(255,255,255,0.15);
            border-radius: 6px;
            transition: background 0.2s;
        }
        .zk-cafeclaude-btn:hover {
            background: rgba(255,255,255,0.25);
        }
    `;
    document.head.appendChild(style);
    
    // Voeg banner toe aan begin van body
    document.body.insertBefore(banner, document.body.firstChild);
}

// ------------------------------------------------------------
// 4. INIT
// ------------------------------------------------------------
function initApp() {
    // Check of we van Café Claude komen
    checkCafeClaudeReferral();
    
    const select = document.getElementById("zk-scenario-select");
    
    ZK_SCENARIOS.forEach(s => {
        const opt = document.createElement("option");
        opt.value = s.id;
        opt.textContent = s.label;
        select.appendChild(opt);
    });

    attachListeners();

    const voet = document.getElementById("peilVoet");
    if (voet) { voet.innerHTML = peilVoetHtml(); voet.hidden = !PEIL_LABEL_AAN; }
}

function attachListeners() {
    const ids = ["zk-mutuelle", "zk-optam", "zk-opt-ald", "zk-opt-traitant", "zk-opt-private"];
    ids.forEach(id => {
        const el = document.getElementById(id);
        if(el) el.addEventListener("change", updateState);
    });

    const select = document.getElementById("zk-scenario-select");
    if(select) {
        select.addEventListener("change", (e) => {
            ZK_STATE.scenario = e.target.value;
            updateCalculation();
        });
    }
}

function updateState(e) {
    const val = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    const key = e.target.id.replace("zk-opt-", "").replace("zk-", "");
    
    if(key === "mutuelle") ZK_STATE.mutuelle = Number(val);
    else ZK_STATE[key] = val;

    updateCalculation();
}

// ------------------------------------------------------------
// 5. BEREKENING & RENDER
// ------------------------------------------------------------
function updateCalculation() {
    if (!ZK_STATE.scenario) return;

    const result = zkRunScenario(ZK_STATE.scenario, ZK_STATE);
    if (!result) return;

    document.getElementById("zk-total-value").textContent = formatMoney(result.totals.user);
    const zonder = document.getElementById("zk-total-zonder");
    if (zonder) zonder.textContent = "Zonder mutuelle: " + formatMoney(result.totals.user_zonder_mutuelle);
    renderOutput(result);
}

function renderOutput(result) {
    const container = document.getElementById("zk-output");
    const s = result.scenario;

    // --- INTRO CARD (Aangepast met Label) ---
    let html = `
        <div class="zk-intro-card">
            <div style="background:#f3f4f6; padding:10px 15px; border-radius:6px; font-size:14px; color:#333; margin-bottom:15px; border-left:4px solid #999;">
                <strong style="display:block; margin-bottom:4px; color:#000;">Nauwkeurigheid kostenraming:</strong>
                ${s.accuracy_text}
            </div>

            <h3>${s.label}</h3>
            <p>${s.description}</p>
            ${result.aldZonderEffect ? `<p class="zk-subtext">Je hebt ALD aangevinkt, maar in dit scenario hoort geen zorg bij een ALD-aandoening. Voor deze zorg gelden de gewone regels.</p>` : ""}
            
            <div style="display:flex; justify-content:space-between; color:var(--brand); font-weight:bold; font-size:18px; margin-top:15px; border-top:1px solid #eee; padding-top:15px;">
                <span>Jouw geschatte bijdrage, met je mutuelle:</span>
                <span>${formatMoney(result.totals.user)}</span>
            </div>
            <div style="display:flex; justify-content:space-between; color:#444; font-size:15px; margin-top:6px;">
                <span>Zonder mutuelle (alleen Sécu):</span>
                <span>${formatMoney(result.totals.user_zonder_mutuelle)}</span>
            </div>
        </div>
    `;

    // --- STAPPEN ---
    result.steps.forEach((step, index) => {
        let icon = "";
        if (step.notes.some(n => n.includes("100%"))) {
            icon = `<img src="assets/check.svg" class="icon-img" alt="OK">`;
        } else if (step.cost_user > 50) {
            icon = `<img src="assets/alert.svg" class="icon-img" alt="Let op">`;
        } else if (step.label.toLowerCase().includes("operatie") || step.label.includes("SSR")) {
            icon = `<img src="assets/hospital.svg" class="icon-img" alt="Zorg">`;
        }

        let niceLabel = injectTooltips(step.label, step.lex);

        const warnings = step.notes.map(n => 
            `<div class="zk-warning"><img src="assets/alert.svg" style="width:16px"> ${n}</div>`
        ).join("");

        html += `
        <div class="zk-step" onclick="this.classList.toggle('open')">
            <div class="zk-step-header">
                <div class="zk-step-title">
                    <span style="color:#999; font-size:12px;">${index+1}.</span>
                    ${icon} ${niceLabel}
                </div>
                <div class="zk-step-cost">${formatMoney(step.cost_user)}</div>
            </div>
            
            <div class="zk-step-body">
                <div class="zk-row"><span>Totale kosten:</span> <strong>${formatMoney(step.cost_total)}</strong></div>
                <div class="zk-row zk-subtext"><span>Vergoed Ameli:</span> <span>${formatMoney(step.cost_ameli)}</span></div>
                <div class="zk-row zk-subtext"><span>Vergoed Mutuelle:</span> <span>${formatMoney(step.cost_mutuelle)}</span></div>
                
                <div class="zk-row" style="color:var(--brand); font-weight:bold; margin-top:10px; border-top:1px dashed #ddd; padding-top:5px;">
                    <span>Zelf betalen:</span> <span>${formatMoney(step.cost_user)}</span>
                </div>
                
                ${warnings}
            </div>
        </div>`;
    });

    // Voorbehoud, direct daaronder de Peil-stempel
    html += voorbehoudHtml() + peilRegelHtml();

    container.innerHTML = html;
}

function injectTooltips(text, terms = []) {
    if (!terms || terms.length === 0) return text;

    let newText = text;
    terms.forEach(term => {
        const definition = LEXICON_DB[term];
        if (definition && newText.includes(term)) {
            const replacement = `
                <span class="zk-tooltip-wrapper" data-tip="${definition}">
                    ${term}<img src="assets/info.svg" class="zk-info-icon" alt="[i]">
                </span>`;
            newText = newText.replace(term, replacement);
        }
    });
    return newText;
}

function formatMoney(amount) {
    return "€ " + amount.toFixed(2).replace(".", ",");
}

initApp();

// Hoogte melden aan de omringende pagina (iframe op infofrankrijk.com). Zonder luisteraar gebeurt er niets.
(function () {
    if (typeof window === "undefined" || typeof window.addEventListener !== "function" || !window.parent || window.parent === window) return;
    let laatste = 0;
    function melden() {
        const h = Math.ceil(Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0));
        if (h === laatste) return;
        laatste = h;
        try { window.parent.postMessage({ type: "if-iframe-height", height: h }, "*"); } catch (e) { /* geen luisteraar */ }
    }
    window.addEventListener("load", melden);
    window.addEventListener("resize", melden);
    if (typeof ResizeObserver !== "undefined") {
        const ro = new ResizeObserver(melden);
        ro.observe(document.documentElement);
        if (document.body) ro.observe(document.body);
    }
    melden();
})();
