import { useCallback, useEffect, useRef, useState } from "react";
import { Archive, Building2, ClipboardList, Pencil, Plus, RefreshCw, RotateCcw, Trash2 } from "lucide-react";
import Sidebar from "../../../components/Sidebar";
import PageHero from "../../../components/PageHero";
import AccessibleModal from "../../../components/AccessibleModal";
import { useConfirm } from "../../../hooks/useConfirm";
import { useToast } from "../../../hooks/useToast";
import { deleteSmartManagementLocation, deleteSmartManagementService, listSmartManagementLocations, listSmartManagementServices, saveSmartManagementLocation, saveSmartManagementService, updateSmartManagementLocationStatus, updateSmartManagementServiceStatus } from "../../../services/smartManagementService";
import { RULE_LABELS, parseBrazilianNumber, parsePercentage, ruleSummary, validateTiers } from "../utils/transferRules";
import { PRICING_MODEL_LABELS, SERVICE_TYPE_LABELS, buildServiceSummary, formatServicePrice, validateServiceForm } from "../utils/servicesPricing";
import CommercialPresentationPanel from "./CommercialPresentationPanel";
import LocationComparatorPanel from "./LocationComparatorPanel";
import ProfitabilityPanel from "./ProfitabilityPanel";
import ProfitabilityOverview from "./ProfitabilityOverview";

const emptyLocationForm = () => ({ id: "", name: "", description: "", ruleType: "none", amountInput: "", tiers: [] });
const emptyServiceForm = () => ({ id: "", name: "", description: "", serviceType: "personal_training", pricingModel: "MONTHLY_PACKAGE", priceInput: "", sessionsPerWeek: "", sessionsPerMonth: "", sessionsInPackage: "", sessionDurationMinutes: "", minStudents: "1", maxStudents: "" });

const areas = [
  { id: "locations", label: "Locais & Repasses", title: "Locais de atendimento", description: "Organize os locais e as regras de repasse.", Panel: LocationsPanel },
  { id: "services", label: "Serviços & Precificação", title: "Serviços e precificação", description: "Consulte preços, frequência e capacidade dos serviços.", Panel: ServicesPanel },
  { id: "profitability", label: "Rentabilidade", title: "Rentabilidade estimada", description: "Compare receita, repasse e retorno estimados por atendimento.", Panel: ProfitabilityOverview },
  { id: "simulator", label: "Simulador", title: "Simulador Inteligente", description: "Compare cenários de serviço, local, alunos e repasse.", Panel: ProfitabilityPanel },
  { id: "comparator", label: "Comparador", title: "Comparador de Locais", description: "Compare os repasses para o mesmo atendimento em diferentes locais.", Panel: LocationComparatorPanel },
  { id: "commercial", label: "Apresentação", title: "Apresentação Comercial", description: "Monte uma mensagem com seus serviços ativos.", Panel: CommercialPresentationPanel },
];

function SmartManagementFoundationPage() {
  const [area, setArea] = useState("locations");
  const current = areas.find((item) => item.id === area);
  const { Panel } = current;

  function navigateTabs(event) {
    const index = areas.indexOf(current);
    const last = areas.length - 1;
    const destinations = {
      ArrowRight: (index + 1) % areas.length,
      ArrowDown: (index + 1) % areas.length,
      ArrowLeft: (index + last) % areas.length,
      ArrowUp: (index + last) % areas.length,
      Home: 0,
      End: last,
    };
    if (!Object.hasOwn(destinations, event.key)) return;
    event.preventDefault();
    const nextIndex = destinations[event.key];
    setArea(areas[nextIndex].id);
    event.currentTarget.querySelectorAll("[role=tab]")[nextIndex]?.focus();
  }

  return (
    <div className="app-shell smart-management-shell">
      <Sidebar />
      <main className="app-main page-container smart-management-page smart-management-locations-page" data-testid="smart-management-page">
        <PageHero variant="operational" eyebrow="GESTÃO INTELIGENTE" title={current.title} description={current.description} />
        <div className="smart-management-area-tabs" role="tablist" aria-label="Áreas da Gestão Inteligente" onKeyDown={navigateTabs}>
          {areas.map(({ id, label }) => (
            <button
              type="button"
              role="tab"
              id={"smart-management-tab-" + id}
              key={id}
              aria-selected={area === id}
              aria-controls="smart-management-panel"
              tabIndex={area === id ? 0 : -1}
              className={area === id ? "is-active" : ""}
              onClick={() => setArea(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <div id="smart-management-panel" role="tabpanel" aria-labelledby={"smart-management-tab-" + area}>
          <Panel onNavigate={setArea} />
        </div>
      </main>
    </div>
  );
}

function LocationsPanel() {
  const [status, setStatus] = useState("active");
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [form, setForm] = useState(null);
  const [formError, setFormError] = useState("");
  function openForm(values) {
    setFormError("");
    setForm(values);
  }
  const [saving, setSaving] = useState(false);
  const { confirmar } = useConfirm();
  const toast = useToast();
  const loadLocations = useCallback(async () => {
    setLoading(true); setError("");
    try { setLocations(await listSmartManagementLocations(status)); }
    catch { setError("Não foi possível carregar os locais de atendimento."); }
    finally { setLoading(false); }
  }, [status]);
  useEffect(() => { void Promise.resolve().then(loadLocations); }, [loadLocations]);
  async function changeStatus(location) {
    const archiving = location.status === "active";
    const confirmed = await confirmar({ titulo: archiving ? "Arquivar local" : "Reativar local", descricao: archiving ? "Este local deixará de aparecer entre os locais ativos." : "Este local voltará a aparecer entre os locais ativos.", textoConfirmar: archiving ? "Arquivar" : "Reativar", variante: archiving ? "perigo" : "primario", testIdPrefix: "smart-management-location" });
    if (!confirmed) return;
    try { await updateSmartManagementLocationStatus(location.id, archiving ? "archived" : "active"); toast.sucesso(archiving ? "Local arquivado" : "Local reativado", archiving ? "O histórico e a regra de repasse foram preservados." : "O local voltou para a lista de ativos."); loadLocations(); }
    catch { toast.erro("Não foi possível atualizar o local", "Tente novamente em alguns instantes."); }
  }
  async function deleteLocation(location) {
    const confirmed = await confirmar({ titulo: "Excluir local?", descricao: "Esta ação remove definitivamente o local e sua configuração de repasse. Não poderá ser desfeita.", textoConfirmar: "Excluir", variante: "perigo", testIdPrefix: "smart-management-location-delete" });
    if (!confirmed) return;
    try { await deleteSmartManagementLocation(location.id); toast.sucesso("Local excluído", "O local foi removido definitivamente."); loadLocations(); }
    catch { toast.erro("Não foi possível excluir o local", "O local foi preservado. Tente novamente em alguns instantes."); }
  }
  function editLocation(location) { openForm({ id: location.id, name: location.name, description: location.description, ruleType: location.rule?.type || "none", amountInput: location.rule?.amount === null ? "" : String(location.rule?.amount ?? ""), tiers: location.rule?.tiers || [] }); }
  async function submit(event) {
    event.preventDefault(); const name = form.name.trim(); const amount = form.ruleType === "percentage" ? parsePercentage(form.amountInput) : parseBrazilianNumber(form.amountInput); const tierResult = validateTiers(form.tiers);
    if (!name) { setFormError("Informe o nome do local de atendimento."); return; }
    if (["fixed", "per_student", "percentage"].includes(form.ruleType) && amount === null) { setFormError(form.ruleType === "percentage" ? "Informe um percentual entre 0% e 100%." : "Informe um valor de repasse válido."); return; }
    if (form.ruleType === "tiered" && (form.tiers.length === 0 || tierResult.errors.length)) { setFormError(tierResult.errors[0] || "Adicione ao menos uma faixa de alunos."); return; }
    setFormError("");
    setSaving(true);
    try { await saveSmartManagementLocation({ id: form.id, name, description: form.description, ruleType: form.ruleType, amount: ["fixed", "per_student", "percentage"].includes(form.ruleType) ? amount : null, tiers: form.ruleType === "tiered" ? tierResult.tiers : [] }); toast.sucesso(form.id ? "Alterações salvas" : "Local adicionado com sucesso.", "A configuração de repasse foi salva."); setForm(null); loadLocations(); }
    catch { setFormError("Não foi possível salvar o local. Seus dados continuam no formulário."); }
    finally { setSaving(false); }
  }
  return <><div className="smart-management-panel-actions"><button type="button" className="btn btn-primary smart-management-primary-action" onClick={() => openForm(emptyLocationForm())}><Plus size={18} aria-hidden="true" />Adicionar local</button></div><StatusTabs status={status} setStatus={setStatus} label="Situação dos locais" />{loading && <div className="smart-management-state" role="status">Carregando locais de atendimento...</div>}{!loading && error && <RetryState error={error} onRetry={loadLocations} />}{!loading && !error && locations.length === 0 && <section className="smart-management-empty-state"><Building2 size={30} aria-hidden="true" /><h2>{status === "active" ? "Você ainda não cadastrou nenhum local de atendimento." : "Nenhum local arquivado."}</h2><p>{status === "active" ? "Adicione academias, estúdios ou outros locais onde você atende para começar a organizar seus repasses." : "Os locais arquivados aparecerão aqui para que você possa reativá-los."}</p>{status === "active" && <button type="button" className="btn btn-primary" onClick={() => openForm(emptyLocationForm())}><Plus size={18} aria-hidden="true" />Adicionar local</button>}</section>}{!loading && !error && locations.length > 0 && <section className="smart-management-location-list" aria-label="Locais cadastrados">{locations.map((location) => <LocationCard key={location.id} location={location} onEdit={() => editLocation(location)} onStatus={() => changeStatus(location)} onDelete={() => deleteLocation(location)} />)}</section>}{form && <LocationForm error={formError} form={form} setForm={setForm} saving={saving} onClose={() => !saving && setForm(null)} onSubmit={submit} />}</>;
}

function ServicesPanel() {
  const [status, setStatus] = useState("active");
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [form, setForm] = useState(null);
  const [formError, setFormError] = useState("");
  function openForm(values) {
    setFormError("");
    setForm(values);
  }
  const [saving, setSaving] = useState(false);
  const { confirmar } = useConfirm();
  const toast = useToast();
  const loadServices = useCallback(async () => {
    setLoading(true); setError("");
    try { setServices(await listSmartManagementServices(status)); }
    catch { setError("Não foi possível carregar os serviços cadastrados."); }
    finally { setLoading(false); }
  }, [status]);
  useEffect(() => { void Promise.resolve().then(loadServices); }, [loadServices]);
  function editService(service) { openForm({ id: service.id, name: service.name, description: service.description, serviceType: service.serviceType, pricingModel: service.pricingModel, priceInput: String(service.price).replace(".", ","), sessionsPerWeek: service.sessionsPerWeek || "", sessionsPerMonth: service.sessionsPerMonth || "", sessionsInPackage: service.sessionsInPackage || "", sessionDurationMinutes: service.sessionDurationMinutes || "", minStudents: service.minStudents || "1", maxStudents: service.maxStudents || "" }); }
  async function changeStatus(service) {
    const archiving = service.status === "active";
    const confirmed = await confirmar({ titulo: archiving ? "Arquivar serviço" : "Reativar serviço", descricao: archiving ? "O serviço sairá da tabela de preços ativa." : "O serviço voltará para a tabela de preços ativa.", textoConfirmar: archiving ? "Arquivar" : "Reativar", variante: archiving ? "perigo" : "primario", testIdPrefix: "smart-management-service" });
    if (!confirmed) return;
    try { await updateSmartManagementServiceStatus(service.id, archiving ? "archived" : "active"); toast.sucesso(archiving ? "Serviço arquivado" : "Serviço reativado", archiving ? "A oferta comercial foi preservada no histórico." : "A oferta voltou para a tabela ativa."); loadServices(); }
    catch { toast.erro("Não foi possível atualizar o serviço", "Tente novamente em alguns instantes."); }
  }
  async function deleteService(service) {
    const confirmed = await confirmar({ titulo: "Excluir serviço?", descricao: "Esta ação remove definitivamente o serviço. Não poderá ser desfeita.", textoConfirmar: "Excluir", variante: "perigo", testIdPrefix: "smart-management-service-delete" });
    if (!confirmed) return;
    try { await deleteSmartManagementService(service.id); toast.sucesso("Serviço excluído", "O serviço foi removido definitivamente."); loadServices(); }
    catch { toast.erro("Não foi possível excluir o serviço", "O serviço foi preservado. Tente novamente em alguns instantes."); }
  }
  async function submit(event) {
    event.preventDefault(); const result = validateServiceForm(form);
    if (result.errors.length) { setFormError(result.errors[0]); return; }
    setFormError("");
    setSaving(true);
    try { await saveSmartManagementService(result.values); toast.sucesso(form.id ? "Serviço atualizado" : "Serviço cadastrado", "A tabela de preços foi atualizada."); setForm(null); loadServices(); }
    catch { setFormError("Não foi possível salvar o serviço. Seus dados continuam no formulário."); }
    finally { setSaving(false); }
  }
  return <><div className="smart-management-panel-actions"><button type="button" className="btn btn-primary smart-management-primary-action" onClick={() => openForm(emptyServiceForm())}><Plus size={18} aria-hidden="true" />Cadastrar serviço</button></div><StatusTabs status={status} setStatus={setStatus} label="Situação dos serviços" />{loading && <div className="smart-management-state" role="status">Carregando tabela de preços...</div>}{!loading && error && <RetryState error={error} onRetry={loadServices} />}{!loading && !error && services.length === 0 && <section className="smart-management-empty-state"><ClipboardList size={30} aria-hidden="true" /><h2>{status === "active" ? "Você ainda não cadastrou nenhum serviço." : "Nenhum serviço arquivado."}</h2><p>{status === "active" ? "Cadastre sua oferta comercial para consultar preços, frequência, duração e capacidade em um só lugar." : "Serviços arquivados aparecerão aqui para reativação quando necessário."}</p>{status === "active" && <button type="button" className="btn btn-primary" onClick={() => openForm(emptyServiceForm())}><Plus size={18} aria-hidden="true" />Cadastrar serviço</button>}</section>}{!loading && !error && services.length > 0 && <section className="smart-management-location-list" aria-label="Tabela de preços">{services.map((service) => <ServiceCard key={service.id} service={service} onEdit={() => editService(service)} onStatus={() => changeStatus(service)} onDelete={() => deleteService(service)} />)}</section>}{form && <ServiceForm error={formError} form={form} setForm={setForm} saving={saving} onClose={() => !saving && setForm(null)} onSubmit={submit} />}</>;
}

function StatusTabs({ status, setStatus, label }) { return <div className="smart-management-status-tabs" role="tablist" aria-label={label}><button type="button" role="tab" aria-selected={status === "active"} className={status === "active" ? "is-active" : ""} onClick={() => setStatus("active")}>Ativos</button><button type="button" role="tab" aria-selected={status === "archived"} className={status === "archived" ? "is-active" : ""} onClick={() => setStatus("archived")}>Arquivados</button></div>; }
function RetryState({ error, onRetry }) { return <div className="smart-management-state smart-management-error" role="alert"><span>{error}</span><button type="button" className="btn btn-secondary" onClick={onRetry}><RefreshCw size={16} aria-hidden="true" />Tentar novamente</button></div>; }
function LocationCard({ location, onEdit, onStatus, onDelete }) { return <article className="smart-management-location-card"><div className="smart-management-location-copy"><div className="smart-management-card-heading"><h2>{location.name}</h2><span className={`status-badge ${location.status === "active" ? "status-badge-success" : "status-badge-muted"}`}>{location.status === "active" ? "Ativo" : "Arquivado"}</span></div>{location.description && <p>{location.description}</p>}<strong>{ruleSummary(location.rule)}</strong></div><div className="smart-management-card-actions"><button type="button" className="btn btn-secondary" onClick={onEdit}><Pencil size={16} aria-hidden="true" />Editar</button><button type="button" className="btn btn-secondary" onClick={onStatus}>{location.status === "active" ? <Archive size={16} aria-hidden="true" /> : <RotateCcw size={16} aria-hidden="true" />}{location.status === "active" ? "Arquivar" : "Reativar"}</button><button type="button" className="btn btn-danger" onClick={onDelete}><Trash2 size={16} aria-hidden="true" />Excluir</button></div></article>; }
function ServiceCard({ service, onEdit, onStatus, onDelete }) { return <article className="smart-management-location-card smart-management-service-card"><div className="smart-management-location-copy"><div className="smart-management-card-heading"><h2>{service.name}</h2><span className={`status-badge ${service.status === "active" ? "status-badge-success" : "status-badge-muted"}`}>{service.status === "active" ? "Ativo" : "Arquivado"}</span></div>{service.description && <p>{service.description}</p>}<strong>{formatServicePrice(service)}</strong><span className="smart-management-service-meta">{SERVICE_TYPE_LABELS[service.serviceType]} · {buildServiceSummary(service)}</span></div><div className="smart-management-card-actions"><button type="button" className="btn btn-secondary" onClick={onEdit}><Pencil size={16} aria-hidden="true" />Editar</button><button type="button" className="btn btn-secondary" onClick={onStatus}>{service.status === "active" ? <Archive size={16} aria-hidden="true" /> : <RotateCcw size={16} aria-hidden="true" />}{service.status === "active" ? "Arquivar" : "Reativar"}</button><button type="button" className="btn btn-danger" onClick={onDelete}><Trash2 size={16} aria-hidden="true" />Excluir</button></div></article>; }

function LocationForm({ error, form, setForm, saving, onClose, onSubmit }) {
  const nameRef = useRef(null); const tierResult = form.ruleType === "tiered" ? validateTiers(form.tiers) : { errors: [] };
  function update(next) { setForm((current) => ({ ...current, ...next })); }
  function updateTier(index, key, value) { update({ tiers: form.tiers.map((tier, current) => current === index ? { ...tier, [key]: value } : tier) }); }
  return <AccessibleModal isOpen onClose={onClose} className="professional-form-overlay" contentClassName="professional-form-dialog smart-management-form-modal" title={form.id ? "Editar local" : "Adicionar local"} description="Configure os dados do local e a regra de repasse." size="lg" initialFocusRef={nameRef} closeOnOverlayClick={!saving} footer={<><button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>Cancelar</button><button type="submit" form="smart-management-location-form" className="btn btn-primary" disabled={saving}>{saving ? "Salvando..." : form.id ? "Salvar alterações" : "Adicionar local"}</button></>}><form id="smart-management-location-form" className="smart-management-form" onSubmit={onSubmit}>{error && <p className="app-error" role="alert">{error}</p>}<label>Nome do local<input ref={nameRef} required maxLength="255" value={form.name} onChange={(event) => update({ name: event.target.value })} /></label><label>Observações<textarea maxLength="2000" value={form.description} onChange={(event) => update({ description: event.target.value })} /></label><fieldset><legend>Configuração de repasse</legend><div className="smart-management-rule-options">{Object.entries(RULE_LABELS).map(([value, label]) => <label key={value} className={form.ruleType === value ? "is-selected" : ""}><input type="radio" name="ruleType" checked={form.ruleType === value} onChange={() => update({ ruleType: value, amountInput: "", tiers: value === "tiered" ? form.tiers : [] })} />{label}</label>)}</div>{form.ruleType === "none" && <p className="smart-management-hint">Este local não tem custo de repasse.</p>}{["fixed", "per_student", "percentage"].includes(form.ruleType) && <label>{form.ruleType === "fixed" ? "Valor do repasse" : form.ruleType === "per_student" ? "Valor por aluno" : "Percentual do repasse"}<div className="smart-management-amount-input"><span>{form.ruleType === "percentage" ? "%" : "R$"}</span><input inputMode="decimal" value={form.amountInput} onChange={(event) => update({ amountInput: event.target.value })} placeholder={form.ruleType === "percentage" ? "20" : "75,00"} /></div><small>{form.ruleType === "fixed" ? "Valor cobrado por atendimento, independente da quantidade de alunos." : form.ruleType === "per_student" ? "Valor de repasse para cada aluno no atendimento." : "Parcela percentual destinada ao repasse."}</small></label>}{form.ruleType === "tiered" && <TierEditor tiers={form.tiers} errors={tierResult.errors} onAdd={() => update({ tiers: [...form.tiers, { minStudents: "", maxStudents: "", amount: "" }] })} onChange={updateTier} onRemove={(index) => update({ tiers: form.tiers.filter((_, current) => current !== index) })} />}</fieldset></form></AccessibleModal>;
}

function ServiceForm({ error, form, setForm, saving, onClose, onSubmit }) {
  const nameRef = useRef(null);
  function update(next) { setForm((current) => ({ ...current, ...next, sessionsInPackage: next.pricingModel && next.pricingModel !== "FIXED_PACKAGE" ? "" : next.sessionsInPackage ?? current.sessionsInPackage })); }
  return <AccessibleModal isOpen onClose={onClose} className="professional-form-overlay" contentClassName="professional-form-dialog smart-management-form-modal" title={form.id ? "Editar serviço" : "Cadastrar serviço"} description="Configure a oferta comercial e o modelo de preço." size="lg" initialFocusRef={nameRef} closeOnOverlayClick={!saving} footer={<><button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>Cancelar</button><button type="submit" form="smart-management-service-form" className="btn btn-primary" disabled={saving}>{saving ? "Salvando..." : form.id ? "Salvar alterações" : "Cadastrar serviço"}</button></>}><form id="smart-management-service-form" className="smart-management-form" onSubmit={onSubmit}>{error && <p className="app-error" role="alert">{error}</p>}<label>Nome do serviço<input ref={nameRef} required maxLength="255" value={form.name} onChange={(event) => update({ name: event.target.value })} /></label><label>Descrição<textarea maxLength="2000" value={form.description} onChange={(event) => update({ description: event.target.value })} /></label><div className="smart-management-form-grid"><label>Tipo de serviço<select value={form.serviceType} onChange={(event) => update({ serviceType: event.target.value })}>{Object.entries(SERVICE_TYPE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label>Modelo de preço<select value={form.pricingModel} onChange={(event) => update({ pricingModel: event.target.value })}>{Object.entries(PRICING_MODEL_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label></div><label>Preço<div className="smart-management-amount-input"><span>R$</span><input required inputMode="decimal" value={form.priceInput} onChange={(event) => update({ priceInput: event.target.value })} placeholder="800,00" /></div></label><div className="smart-management-form-grid"><label>Frequência semanal<input type="number" min="1" inputMode="numeric" value={form.sessionsPerWeek} onChange={(event) => update({ sessionsPerWeek: event.target.value })} placeholder="2" /></label><label>Duração da sessão<input type="number" min="1" inputMode="numeric" value={form.sessionDurationMinutes} onChange={(event) => update({ sessionDurationMinutes: event.target.value })} placeholder="60" /></label></div>{form.pricingModel === "FIXED_PACKAGE" && <label>Sessões no pacote<input required type="number" min="1" inputMode="numeric" value={form.sessionsInPackage} onChange={(event) => update({ sessionsInPackage: event.target.value })} placeholder="10" /></label>}<div className="smart-management-form-grid"><label>Mínimo de alunos<input required type="number" min="1" inputMode="numeric" value={form.minStudents} onChange={(event) => update({ minStudents: event.target.value })} /></label><label>Máximo de alunos<input type="number" min="1" inputMode="numeric" value={form.maxStudents} onChange={(event) => update({ maxStudents: event.target.value })} placeholder="ou mais" /></label></div></form></AccessibleModal>;
}

function TierEditor({ tiers, errors, onAdd, onChange, onRemove }) { return <div className="smart-management-tier-editor"><div className="smart-management-tier-header"><div><h3>Faixas de repasse</h3><p>Defina a quantidade de alunos e o valor para cada faixa.</p></div><button type="button" className="btn btn-secondary" onClick={onAdd}><Plus size={16} aria-hidden="true" />Adicionar faixa</button></div>{tiers.map((tier, index) => <div className="smart-management-tier-row" key={index}><label>A partir de<input type="number" min="1" value={tier.minStudents} onChange={(event) => onChange(index, "minStudents", event.target.value)} /></label><label>Até<input type="number" min="1" value={tier.maxStudents ?? ""} onChange={(event) => onChange(index, "maxStudents", event.target.value)} placeholder="ou mais" /></label><label>Repasse<input inputMode="decimal" value={tier.amount} onChange={(event) => onChange(index, "amount", event.target.value)} placeholder="R$ 0,00" /></label><button type="button" className="smart-management-icon-button" onClick={() => onRemove(index)} aria-label="Remover faixa"><Trash2 size={18} aria-hidden="true" /></button></div>)}{errors.length > 0 && <p className="smart-management-field-error" role="alert">{errors[0]}</p>}{tiers.length === 0 && <p className="smart-management-hint">Adicione faixas como 1 aluno, 2 alunos e 3 ou mais.</p>}</div>; }

export default SmartManagementFoundationPage;
