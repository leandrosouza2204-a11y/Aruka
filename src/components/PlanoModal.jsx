import { useRef, useState } from "react";
import AccessibleModal from "./AccessibleModal";
import {
  limparNomePlano,
  MENSAGEM_PLANO_DUPLICADO,
  planoTemNomeDuplicado,
} from "../features/planos/utils/normalizarNomePlano";

const planoVazio = {
  nome: "",
  descricao: "",
  duracaoMeses: 1,
  valor: "",
  ativo: true,
  permiteParcelamento: false,
  quantidadeParcelas: 1,
  valorParcela: "",
  intervaloParcelasMeses: 1,
  valorParcelaManual: false,
};

function PlanoModal({ plano, planosExistentes = [], onClose, onSave, salvando, erroFormulario }) {
  const [form, setForm] = useState(() => normalizarForm({ ...planoVazio, ...plano }));
  const [erros, setErros] = useState({});
  const nomeRef = useRef(null);
  const duracaoRef = useRef(null);
  const parcelasRef = useRef(null);

  function atualizar(campo, valor) {
    const proximoForm = { ...form, [campo]: valor };

    if (erros[campo]) {
      setErros({ ...erros, [campo]: "" });
    }

    if (
      form.permiteParcelamento &&
      !form.valorParcelaManual &&
      ["valor", "quantidadeParcelas"].includes(campo)
    ) {
      proximoForm.valorParcela = calcularValorParcela(
        proximoForm.valor,
        proximoForm.quantidadeParcelas
      );
    }

    setForm(proximoForm);
  }

  function alternarParcelamento(ativo) {
    setErros((atuais) => ({ ...atuais, quantidadeParcelas: "" }));
    const quantidadeParcelas = ativo
      ? Math.max(Number(form.quantidadeParcelas || form.duracaoMeses || 2), 2)
      : 1;

    setForm({
      ...form,
      permiteParcelamento: ativo,
      quantidadeParcelas,
      intervaloParcelasMeses: ativo ? Number(form.intervaloParcelasMeses || 1) : 1,
      valorParcela: ativo ? calcularValorParcela(form.valor, quantidadeParcelas) : "",
      valorParcelaManual: false,
    });
  }

  function atualizarValorParcela(valor) {
    setForm({ ...form, valorParcela: valor, valorParcelaManual: true });
  }

  function salvar() {
    const nomeLimpo = limparNomePlano(form.nome);

    if (!nomeLimpo) {
      setErros({ nome: "Informe o nome do plano." });
      nomeRef.current?.focus();
      return;
    }

    if (planoTemNomeDuplicado(planosExistentes, nomeLimpo, plano?.id)) {
      setErros({ nome: MENSAGEM_PLANO_DUPLICADO });
      nomeRef.current?.focus();
      return;
    }

    if (Number(form.duracaoMeses || 0) <= 0) {
      setErros({ duracaoMeses: "Informe uma duração válida." });
      duracaoRef.current?.focus();
      return;
    }

    if (form.permiteParcelamento && Number(form.quantidadeParcelas || 0) <= 1) {
      setErros({ quantidadeParcelas: "Informe pelo menos 2 parcelas." });
      parcelasRef.current?.focus();
      return;
    }

    onSave({
      ...form,
      nome: nomeLimpo,
      descricao: form.descricao.trim(),
      duracaoMeses: Number(form.duracaoMeses || 1),
      valor: Number(form.valor || 0),
      ativo: Boolean(form.ativo),
      permiteParcelamento: Boolean(form.permiteParcelamento),
      quantidadeParcelas: form.permiteParcelamento
        ? Number(form.quantidadeParcelas || 1)
        : 1,
      valorParcela: form.permiteParcelamento
        ? Number(form.valorParcela || 0)
        : 0,
      intervaloParcelasMeses: form.permiteParcelamento
        ? Number(form.intervaloParcelasMeses || 1)
        : 1,
    });
  }

  return (
    <AccessibleModal
      isOpen
      onClose={onClose}
      size="lg"
      initialFocusRef={nomeRef}
      closeOnOverlayClick={false}
      className="professional-form-overlay"
      contentClassName="professional-form-dialog plano-form-modal"
      title={plano?.id ? "Editar Plano" : "Novo Plano"}
      description="Defina preço, duração e parcelamento."
      data-testid="plano-form"
      footer={
        <>
          <button className="app-button app-button-secondary" type="button" onClick={onClose}>Cancelar</button>
          <button className="app-button app-button-primary" type="button" onClick={salvar} disabled={salvando} aria-busy={salvando}>
            {salvando ? "Salvando..." : "Salvar Plano"}
          </button>
        </>
      }
    >
      {erroFormulario && <p className="app-error" role="alert">{erroFormulario}</p>}
      <div className="plano-form-grid" style={formGrid}>
        <Campo label="Nome do plano">
          <input
            ref={nomeRef}
            value={form.nome}
            onChange={(e) => atualizar("nome", e.target.value)}
            onBlur={() => atualizar("nome", limparNomePlano(form.nome))}
            placeholder="Ex: Mensal"
            aria-invalid={Boolean(erros.nome)}
            aria-describedby={erros.nome ? "plano-name-error" : undefined}
            style={campo}
          />
          {erros.nome && <span className="plano-field-error" id="plano-name-error" role="alert">{erros.nome}</span>}
        </Campo>

        <Campo label="Duração em meses">
          <input
            ref={duracaoRef}
            type="number"
            min="1"
            value={form.duracaoMeses}
            onChange={(e) => atualizar("duracaoMeses", e.target.value)}
            aria-invalid={Boolean(erros.duracaoMeses)}
            aria-describedby={erros.duracaoMeses ? "plano-duration-error" : undefined}
            style={campo}
          />
          {erros.duracaoMeses && <span className="plano-field-error" id="plano-duration-error" role="alert">{erros.duracaoMeses}</span>}
        </Campo>

        <Campo label="Valor total do plano">
          <input
            type="number"
            min="0"
            step="0.01"
            value={form.valor}
            onChange={(e) => atualizar("valor", e.target.value)}
            style={campo}
          />
        </Campo>

        <Campo label="Status">
          <select
            value={form.ativo ? "ativo" : "inativo"}
            onChange={(e) => atualizar("ativo", e.target.value === "ativo")}
            style={campo}
          >
            <option value="ativo">Ativo</option>
            <option value="inativo">Inativo</option>
          </select>
        </Campo>

        <label className="plan-installment-toggle" style={switchCard}>
          <input
            type="checkbox"
            checked={form.permiteParcelamento}
            onChange={(e) => alternarParcelamento(e.target.checked)}
          />
          <span className="plan-installment-content">
            <strong>Permitir parcelamento</strong>
            <small>Quando ativo, o Financeiro acompanha parcelas separadas do vencimento final do plano.</small>
          </span>
        </label>

        {form.permiteParcelamento && (
          <>
            <Campo label="Quantidade de parcelas">
              <input
                ref={parcelasRef}
                type="number"
                min="2"
                value={form.quantidadeParcelas}
                onChange={(e) => atualizar("quantidadeParcelas", e.target.value)}
                aria-invalid={Boolean(erros.quantidadeParcelas)}
                aria-describedby={erros.quantidadeParcelas ? "plano-installments-error" : undefined}
                style={campo}
              />
              {erros.quantidadeParcelas && <span className="plano-field-error" id="plano-installments-error" role="alert">{erros.quantidadeParcelas}</span>}
            </Campo>

            <Campo label="Valor por parcela">
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.valorParcela}
                onChange={(e) => atualizarValorParcela(e.target.value)}
                style={campo}
              />
            </Campo>

            <Campo label="Intervalo entre parcelas">
              <select
                value={form.intervaloParcelasMeses}
                onChange={(e) => atualizar("intervaloParcelasMeses", e.target.value)}
                style={campo}
              >
                <option value="1">Mensal</option>
                <option value="2">A cada 2 meses</option>
                <option value="3">A cada 3 meses</option>
              </select>
            </Campo>
          </>
        )}

        <Campo label="Descrição">
          <textarea
            rows="3"
            value={form.descricao}
            onChange={(e) => atualizar("descricao", e.target.value)}
            placeholder="Detalhes, condições ou observações do plano"
            style={{ ...campo, minHeight: "84px", resize: "vertical" }}
          />
        </Campo>
      </div>
    </AccessibleModal>
  );
}

function Campo({ label, children }) {
  return (
    <label style={campoGrupo}>
      <span style={labelCampo}>{label}</span>
      {children}
    </label>
  );
}

function normalizarForm(plano) {
  const permiteParcelamento = Boolean(plano.permiteParcelamento);
  const quantidadeParcelas = permiteParcelamento
    ? Math.max(Number(plano.quantidadeParcelas || plano.duracaoMeses || 2), 2)
    : 1;

  return {
    ...plano,
    permiteParcelamento,
    quantidadeParcelas,
    valorParcela: permiteParcelamento
      ? plano.valorParcela || calcularValorParcela(plano.valor, quantidadeParcelas)
      : "",
    intervaloParcelasMeses: Number(plano.intervaloParcelasMeses || 1),
    valorParcelaManual: Boolean(plano.valorParcela),
  };
}

function calcularValorParcela(valor, quantidadeParcelas) {
  const parcelas = Math.max(Number(quantidadeParcelas || 1), 1);
  const total = Number(valor || 0);

  return parcelas > 0 ? (total / parcelas).toFixed(2) : "";
}

const formGrid = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
  gap: "14px",
  marginTop: "8px",
};

const campoGrupo = { display: "flex", flexDirection: "column", gap: "6px" };
const labelCampo = { color: "#374151", fontSize: "13px", fontWeight: "700" };

const campo = {
  width: "100%",
  minHeight: "42px",
  border: "1px solid #d1d5db",
  borderRadius: "8px",
  padding: "9px 11px",
  background: "white",
  color: "#111827",
  outline: "none",
};

const switchCard = {
  gridColumn: "1 / -1",
};

export default PlanoModal;
