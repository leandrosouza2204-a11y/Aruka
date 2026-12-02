import { useEffect, useMemo, useState } from "react";
import AvaliacaoFotoField from "../features/avaliacoes/components/AvaliacaoFotoField";
import AccessibleModal from "./AccessibleModal";

const avaliacaoVazia = {
  alunoId: "",
  aluno: "",
  data: "",
  idade: "",
  sexo: "",
  status: "inicial",
  altura: "",
  peso: "",
  medidas: {},
  dobras: {},
  fotos: {},
  observacoes: "",
  objetivoAtual: "",
  aderenciaTreino: "",
  aderenciaDieta: "",
};

const medidasCampos = [
  ["pescoco", "Pescoço"],
  ["ombro", "Ombro"],
  ["torax", "Tórax"],
  ["cintura", "Cintura"],
  ["abdomen", "Abdômen"],
  ["quadril", "Quadril"],
  ["bracoDireito", "Braço direito"],
  ["bracoEsquerdo", "Braço esquerdo"],
  ["antebracoDireito", "Antebraço direito"],
  ["antebracoEsquerdo", "Antebraço esquerdo"],
  ["coxaDireita", "Coxa direita"],
  ["coxaEsquerda", "Coxa esquerda"],
  ["panturrilhaDireita", "Panturrilha direita"],
  ["panturrilhaEsquerda", "Panturrilha esquerda"],
];

const dobrasCampos = [
  ["peitoral", "Peitoral"],
  ["abdominal", "Abdominal"],
  ["coxa", "Coxa"],
  ["triceps", "Tríceps"],
  ["subescapular", "Subescapular"],
  ["supraIliaca", "Supra-ilíaca"],
  ["axilarMedia", "Axilar média"],
];

function AvaliacaoModal({ alunos, avaliacao, alunoIdInicial = "", onClose, onSave }) {
  const [form, setForm] = useState(() => ({
    ...avaliacaoVazia,
    alunoId: avaliacao?.alunoId || alunoIdInicial || "",
    ...avaliacao,
    medidas: { ...avaliacaoVazia.medidas, ...avaliacao?.medidas },
    dobras: { ...avaliacaoVazia.dobras, ...avaliacao?.dobras },
    fotos: { ...avaliacaoVazia.fotos, ...avaliacao?.fotos },
  }));
  const [fotosLocais, setFotosLocais] = useState({
    frente: { file: null, previewUrl: "", removida: false },
    lateral: { file: null, previewUrl: "", removida: false },
    costas: { file: null, previewUrl: "", removida: false },
  });
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);

  const alunosPorId = useMemo(
    () => new Map(alunos.map((aluno) => [aluno.id, aluno])),
    [alunos]
  );

  function atualizar(campo, valor) {
    setForm({ ...form, [campo]: valor });
    if (campo === "alunoId" || campo === "data") setErro("");
  }

  function atualizarGrupo(grupo, campo, valor) {
    setForm({
      ...form,
      [grupo]: {
        ...form[grupo],
        [campo]: valor,
      },
    });
  }

  useEffect(() => () => {
    Object.values(fotosLocais).forEach((foto) => {
      if (foto.previewUrl) URL.revokeObjectURL(foto.previewUrl);
    });
  }, [fotosLocais]);

  function atualizarFotoLocal(campo, file) {
    setFotosLocais((atuais) => {
      if (atuais[campo]?.previewUrl) URL.revokeObjectURL(atuais[campo].previewUrl);
      return {
        ...atuais,
        [campo]: {
          file,
          previewUrl: URL.createObjectURL(file),
          removida: false,
        },
      };
    });
  }

  function removerFotoLocal(campo) {
    setFotosLocais((atuais) => {
      if (atuais[campo]?.previewUrl) URL.revokeObjectURL(atuais[campo].previewUrl);
      return {
        ...atuais,
        [campo]: {
          file: null,
          previewUrl: "",
          removida: true,
        },
      };
    });
  }

  function previewFoto(campo) {
    const local = fotosLocais[campo];
    if (local.previewUrl) return local.previewUrl;
    if (local.removida) return "";
    return form.fotosPreview?.[campo] || form.fotos[campo] || "";
  }

  async function salvar() {
    if (salvando) return;
    const alunoSelecionado = alunosPorId.get(form.alunoId);

    if (!alunoSelecionado || !form.data) {
      setErro("Informe o aluno e a data da avaliação.");
      document.getElementById(alunoSelecionado ? "avaliacao-date" : "avaliacao-student")?.focus();
      return;
    }

    setErro("");
    setSalvando(true);
    try {
      const erroAoSalvar = await onSave({
        ...form,
        fotosPendentes: {
          frente: { file: fotosLocais.frente.file, removida: fotosLocais.frente.removida },
          lateral: { file: fotosLocais.lateral.file, removida: fotosLocais.lateral.removida },
          costas: { file: fotosLocais.costas.file, removida: fotosLocais.costas.removida },
        },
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
      contentClassName="assessment-form-dialog avaliacao-form-modal"
      title="Avaliação Física"
      description="Registre medidas, fotos e indicadores corporais."
      data-testid="avaliacao-form"
      footer={
        <>
          <button className="app-button app-button-secondary" type="button" onClick={onClose}>Cancelar</button>
          <button className="app-button app-button-primary" type="button" onClick={salvar} disabled={salvando} aria-busy={salvando}>
            {salvando ? "Salvando..." : "Salvar Avaliação"}
          </button>
        </>
      }
    >
      {erro && <p className="app-error" id="avaliacao-form-error" role="alert">{erro}</p>}

      <Secao titulo="Dados básicos">
        <Campo label="Aluno *" helper="Ao abrir pela ficha do aluno, o aluno já vem selecionado.">
          <select
            id="avaliacao-student"
            data-testid="avaliacao-student"
            value={form.alunoId || ""}
            onChange={(e) => atualizar("alunoId", e.target.value)}
            required
            aria-invalid={Boolean(erro && !form.alunoId)}
            aria-describedby={erro && !form.alunoId ? "avaliacao-form-error" : undefined}
            style={campo}
          >
            <option value="">Selecione</option>
            {alunos.map((aluno) => (
              <option key={aluno.id} value={aluno.id}>
                {aluno.nome}
              </option>
            ))}
          </select>
        </Campo>
        <Input id="avaliacao-date" label="Data da avaliação" type="date" value={form.data} invalid={Boolean(erro && !form.data)} onChange={(valor) => atualizar("data", valor)} />
        <Input label="Idade" value={form.idade} onChange={(valor) => atualizar("idade", valor)} />
        <Campo label="Sexo">
          <select value={form.sexo} onChange={(e) => atualizar("sexo", e.target.value)} style={campo}>
            <option value="">Selecione</option>
            <option value="Masculino">Masculino</option>
            <option value="Feminino">Feminino</option>
          </select>
        </Campo>
        <Campo label="Status da avaliação">
          <select value={form.status} onChange={(e) => atualizar("status", e.target.value)} style={campo}>
            <option value="inicial">Inicial</option>
            <option value="acompanhamento">Acompanhamento</option>
            <option value="retorno">Retorno</option>
            <option value="final">Final</option>
          </select>
        </Campo>
        <Input label="Altura (cm)" value={form.altura} onChange={(valor) => atualizar("altura", valor)} helper="Unidade: cm. Exemplo: 168." />
        <Input label="Peso atual (kg)" value={form.peso} onChange={(valor) => atualizar("peso", valor)} helper="Unidade: kg. Exemplo: 72,5." />
      </Secao>

      <Secao titulo="Medidas corporais (cm)">
        <p style={avisoFotos}>Unidade: cm.</p>
        {medidasCampos.map(([chave, label]) => (
          <Input
            key={chave}
            label={label}
            value={form.medidas[chave] || ""}
            onChange={(valor) => atualizarGrupo("medidas", chave, valor)}
          />
        ))}
      </Secao>

      <Secao titulo="Dobras cutâneas (opcional)">
        <p style={avisoFotos}>Unidade: mm.</p>
        {dobrasCampos.map(([chave, label]) => (
          <Input
            key={chave}
            label={label}
            value={form.dobras[chave] || ""}
            onChange={(valor) => atualizarGrupo("dobras", chave, valor)}
          />
        ))}
      </Secao>

      <Secao titulo="Fotos (opcional)">
        <p style={avisoFotos}>
          As fotos são opcionais e ajudam a comparar a evolução.
        </p>
        <AvaliacaoFotoField
          id="avaliacao-foto-frente"
          label="Foto frente"
          value={fotosLocais.frente.file}
          previewUrl={previewFoto("frente")}
          onFileChange={(file) => atualizarFotoLocal("frente", file)}
          onRemove={() => removerFotoLocal("frente")}
        />
        <AvaliacaoFotoField
          id="avaliacao-foto-lateral"
          label="Foto lateral"
          value={fotosLocais.lateral.file}
          previewUrl={previewFoto("lateral")}
          onFileChange={(file) => atualizarFotoLocal("lateral", file)}
          onRemove={() => removerFotoLocal("lateral")}
        />
        <AvaliacaoFotoField
          id="avaliacao-foto-costas"
          label="Foto costas"
          value={fotosLocais.costas.file}
          previewUrl={previewFoto("costas")}
          onFileChange={(file) => atualizarFotoLocal("costas", file)}
          onRemove={() => removerFotoLocal("costas")}
        />
        <p style={avisoFotos}>
          As imagens selecionadas serão enviadas ao salvar a avaliação.
        </p>
      </Secao>

      <Secao titulo="Observações">
        <Input label="Objetivo atual" value={form.objetivoAtual} onChange={(valor) => atualizar("objetivoAtual", valor)} />
        <Input label="Aderência ao treino" value={form.aderenciaTreino} onChange={(valor) => atualizar("aderenciaTreino", valor)} />
        <Input label="Aderência à dieta" value={form.aderenciaDieta} onChange={(valor) => atualizar("aderenciaDieta", valor)} />
        <Campo label="Observações do avaliador">
          <textarea
            rows="4"
            value={form.observacoes}
            onChange={(e) => atualizar("observacoes", e.target.value)}
            style={{ ...campo, minHeight: "96px", resize: "vertical" }}
          />
        </Campo>
      </Secao>
    </AccessibleModal>
  );
}

function Secao({ titulo, children }) {
  return (
    <section className="assessment-form-section" style={secao}>
      <h3 style={secaoTitulo}>{titulo}</h3>
      <div className="assessment-form-grid" style={grid}>{children}</div>
    </section>
  );
}

function Campo({ label, children, helper }) {
  return (
    <label style={campoGrupo}>
      <span style={labelCampo}>{label}</span>
      {children}
      {helper && <span className="avaliacao-field-help" style={textoAuxiliar}>{helper}</span>}
    </label>
  );
}

function Input({ id, label, value, onChange, type = "text", helper, required = false, invalid = false }) {
  return (
    <Campo label={label} helper={helper || (type === "date" ? "Informe a data do registro." : "")}>
      <input
        id={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required || type === "date"}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? "avaliacao-form-error" : undefined}
        style={campo}
      />
    </Campo>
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
  gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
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

const avisoFotos = {
  gridColumn: "1 / -1",
  margin: "0",
  color: "#64748b",
  fontSize: "13px",
  lineHeight: 1.45,
};

export default AvaliacaoModal;
