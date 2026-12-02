import { useMemo, useState } from "react";
import AccessibleModal from "./AccessibleModal";

const anamneseVazia = {
  alunoId: "",
  aluno: "",
  profissao: "",
  rotinaTrabalho: "",
  objetivoPrincipal: "",
  objetivoSecundario: "",
  doencaDiagnosticada: "",
  medicamento: "",
  doresLesoes: "",
  cirurgia: "",
  restricaoMedica: "",
  liberadoExercicios: "",
  jaTreinou: "",
  tempoExperiencia: "",
  frequenciaSemanal: "",
  diasDisponiveis: "",
  tempoPorTreino: "",
  localTreino: "",
  equipamentos: "",
  qualidadeSono: "",
  horasSono: "",
  nivelEstresse: "",
  ingestaoAgua: "",
  consumoAlcool: "",
  tabagismo: "",
  segueDieta: "",
  nutricionista: "",
  refeicoesDia: "",
  dificuldadeAlimentacao: "",
  fomeNoite: "",
  compulsaoAlimentar: "",
  exerciciosGosta: "",
  exerciciosNaoGosta: "",
  gruposPrioritarios: "",
  limitacoesHorario: "",
  observacoesImportantes: "",
  escalaSono: "",
  escalaEstresse: "",
  escalaEnergia: "",
  escalaFome: "",
  escalaMotivacao: "",
  escalaAdesaoRotina: "",
};

const camposSimNao = new Set([
  "doencaDiagnosticada",
  "medicamento",
  "doresLesoes",
  "cirurgia",
  "restricaoMedica",
  "liberadoExercicios",
  "jaTreinou",
  "consumoAlcool",
  "tabagismo",
  "segueDieta",
  "nutricionista",
  "fomeNoite",
  "compulsaoAlimentar",
]);

const escalas = [
  ["escalaSono", "Sono"],
  ["escalaEstresse", "Estresse"],
  ["escalaEnergia", "Energia"],
  ["escalaFome", "Fome"],
  ["escalaMotivacao", "Motivação"],
  ["escalaAdesaoRotina", "Adesão à rotina"],
];

const secoes = [
  {
    titulo: "Dados pessoais",
    campos: [
      ["profissao", "Profissão"],
      ["rotinaTrabalho", "Rotina de trabalho"],
      ["objetivoPrincipal", "Objetivo principal"],
      ["objetivoSecundario", "Objetivo secundário"],
    ],
  },
  {
    titulo: "Saúde geral",
    campos: [
      ["doencaDiagnosticada", "Possui alguma doença diagnosticada?"],
      ["medicamento", "Usa medicamento?"],
      ["doresLesoes", "Possui dores ou lesões?"],
      ["cirurgia", "Já fez cirurgia?"],
      ["restricaoMedica", "Possui restrição médica?"],
      ["liberadoExercicios", "Está liberado para praticar exercícios?"],
    ],
  },
  {
    titulo: "Histórico de treino",
    campos: [
      ["jaTreinou", "Já treinou musculação?"],
      ["tempoExperiencia", "Tempo de experiência"],
      ["frequenciaSemanal", "Frequência semanal disponível"],
      ["diasDisponiveis", "Dias disponíveis"],
      ["tempoPorTreino", "Tempo por treino"],
      ["localTreino", "Local de treino"],
      ["equipamentos", "Equipamentos disponíveis"],
    ],
  },
  {
    titulo: "Hábitos",
    campos: [
      ["qualidadeSono", "Qualidade do sono"],
      ["horasSono", "Horas de sono por noite"],
      ["ingestaoAgua", "Ingestão de água"],
      ["consumoAlcool", "Consumo de álcool"],
      ["tabagismo", "Tabagismo"],
    ],
  },
  {
    titulo: "Alimentação",
    campos: [
      ["segueDieta", "Segue dieta?"],
      ["nutricionista", "Possui nutricionista?"],
      ["refeicoesDia", "Número de refeições por dia"],
      ["dificuldadeAlimentacao", "Dificuldade com alimentação"],
      ["fomeNoite", "Fome à noite"],
      ["compulsaoAlimentar", "Compulsão alimentar"],
    ],
  },
  {
    titulo: "Preferências",
    campos: [
      ["exerciciosGosta", "Exercícios que gosta"],
      ["exerciciosNaoGosta", "Exercícios que não gosta"],
      ["gruposPrioritarios", "Grupos musculares prioritários"],
      ["limitacoesHorario", "Limitações de horário"],
      ["observacoesImportantes", "Observações importantes"],
    ],
  },
];

function AnamneseModal({ alunos, anamnese, alunoIdInicial = "", onClose, onSave }) {
  const [form, setForm] = useState(() => ({
    ...anamneseVazia,
    alunoId: anamnese?.alunoId || alunoIdInicial || "",
    ...anamnese,
  }));
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const alunosPorId = useMemo(
    () => new Map(alunos.map((aluno) => [aluno.id, aluno])),
    [alunos]
  );

  function atualizar(campo, valor) {
    setForm({ ...form, [campo]: valor });
    if (campo === "alunoId") setErro("");
  }

  async function salvar() {
    if (salvando) return;
    const alunoSelecionado = alunosPorId.get(form.alunoId);

    if (!alunoSelecionado) {
      setErro("Informe o aluno da anamnese.");
      document.getElementById("anamnese-student")?.focus();
      return;
    }

    setErro("");
    setSalvando(true);
    try {
      const erroAoSalvar = await onSave({
        ...form,
        alunoId: alunoSelecionado.id,
        aluno: alunoSelecionado.nome,
        nomeAluno: alunoSelecionado.nome,
      });
      if (erroAoSalvar) setErro(erroAoSalvar);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <AccessibleModal
      isOpen
      size="xl"
      onClose={onClose}
      closeOnOverlayClick={false}
      className="assessment-form-overlay"
      contentClassName="assessment-form-dialog anamnese-form-modal"
      title="Anamnese"
      description="Registre o contexto, a rotina, os hábitos e as preferências do aluno."
      data-testid="anamnese-form"
      footer={
        <>
          <button className="app-button app-button-secondary" type="button" onClick={onClose}>Cancelar</button>
          <button className="app-button app-button-primary" type="button" onClick={salvar} disabled={salvando} aria-busy={salvando}>
            {salvando ? "Salvando..." : "Salvar Anamnese"}
          </button>
        </>
      }
    >
      {erro && <p className="app-error" id="anamnese-form-error" role="alert">{erro}</p>}

      <section className="assessment-form-section" style={secao}>
        <h3 style={secaoTitulo}>Aluno</h3>
        <label style={campoGrupo}>
          <span style={labelCampo}>Aluno *</span>
          <select
            id="anamnese-student"
            data-testid="anamnese-student"
            value={form.alunoId || ""}
            onChange={(e) => atualizar("alunoId", e.target.value)}
            required
            aria-invalid={Boolean(erro && !form.alunoId)}
            aria-describedby={erro && !form.alunoId ? "anamnese-form-error" : undefined}
            style={campo}
          >
            <option value="">Selecione</option>
            {alunos.map((aluno) => (
              <option key={aluno.id} value={aluno.id}>
                {aluno.nome}
              </option>
            ))}
          </select>
          <span className="avaliacao-field-help" style={textoAuxiliar}>
            Ao abrir pela ficha do aluno, o aluno já vem selecionado.
          </span>
        </label>
      </section>

      <section className="assessment-form-section" style={secao}>
        <h3 style={secaoTitulo}>Escalas de acompanhamento</h3>
        <div className="assessment-form-grid" style={grid}>
          {escalas.map(([chave, label]) => (
            <label key={chave} style={campoGrupo}>
              <span style={labelCampo}>{label} (1 a 5)</span>
              <select
                value={form[chave]}
                onChange={(e) => atualizar(chave, e.target.value)}
                style={campo}
              >
                <option value="">Selecione</option>
                <option value="1">1 - Muito baixo</option>
                <option value="2">2 - Baixo</option>
                <option value="3">3 - Moderado</option>
                <option value="4">4 - Bom</option>
                <option value="5">5 - Excelente</option>
              </select>
            </label>
          ))}
        </div>
      </section>

      {secoes.map((secaoItem) => (
        <section key={secaoItem.titulo} className="assessment-form-section" style={secao}>
          <h3 style={secaoTitulo}>{secaoItem.titulo}</h3>
          <div className="assessment-form-grid" style={grid}>
            {secaoItem.campos.map(([chave, label]) => (
              <label key={chave} style={campoGrupo}>
                <span style={labelCampo}>{label}</span>
                {chave === "consumoAlcool" ? (
                  <select
                    value={form[chave]}
                    onChange={(e) => atualizar(chave, e.target.value)}
                    style={campo}
                  >
                    <option value="">Selecione</option>
                    <option value="Sim">Sim</option>
                    <option value="Sim, socialmente">Sim, socialmente</option>
                    <option value="Não">Não</option>
                    <option value="Não informado">Não informado</option>
                  </select>
                ) : camposSimNao.has(chave) ? (
                  <select
                    value={form[chave]}
                    onChange={(e) => atualizar(chave, e.target.value)}
                    style={campo}
                  >
                    <option value="">Selecione</option>
                    <option value="Sim">Sim</option>
                    <option value="Não">Não</option>
                    <option value="Não informado">Não informado</option>
                  </select>
                ) : (
                  <textarea
                    rows="2"
                    value={form[chave]}
                    onChange={(e) => atualizar(chave, e.target.value)}
                    style={{ ...campo, minHeight: "70px", resize: "vertical" }}
                  />
                )}
              </label>
            ))}
          </div>
        </section>
      ))}
    </AccessibleModal>
  );
}

const secao = {
  borderTop: "1px solid #e5e7eb",
  marginTop: "22px",
  paddingTop: "18px",
};

const secaoTitulo = { margin: "0 0 14px", fontSize: "17px" };

const grid = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
  gap: "12px",
};

const campoGrupo = { display: "flex", flexDirection: "column", gap: "6px" };
const labelCampo = { color: "#374151", fontSize: "13px", fontWeight: "700" };
const textoAuxiliar = {
  color: "#64748b",
  fontSize: "12px",
  lineHeight: 1.35,
};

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

export default AnamneseModal;
