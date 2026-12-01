import { Fragment } from "react";
import TableActions, { TableActionItem } from "../../../components/TableActions";
import LoadingState from "../../../components/LoadingState";
import { formatarData, formatarMoeda } from "../../../data/alunosUtils";
import { classeStatusAluno } from "../../../data/statusHelpers";
import { normalizarTelefoneWhatsApp } from "../../../services/whatsappService";
import { formatarAtencaoCobranca } from "../../financeiro/utils/billingAttention";
import AlunosEmptyState from "./AlunosEmptyState";

function AlunosTable({
  alunos,
  carregando,
  nomePlano,
  onCheckin,
  onDetalhes,
  onEditar,
  onExcluir,
  onNovoAluno,
  renderInlineDetails,
  selectedAlunoId = "",
  hasActiveFilters = false,
  styles,
  totalAlunos = 0,
}) {
  return (
    <div className="app-table-scroll desktop-table alunos-table" role="region" aria-label="Tabela de alunos" tabIndex={0}>
      <table className="app-table" style={styles.tabela}>
        <thead>
          <tr style={styles.linhaCabecalho}>
            <th style={styles.tabelaHeader}>Nome</th>
            <th className="cell-nowrap" style={styles.tabelaHeader}>WhatsApp</th>
            <th style={styles.tabelaHeader}>Plano</th>
            <th className="cell-nowrap" style={styles.tabelaHeader}>Valor</th>
            <th className="cell-nowrap" style={styles.tabelaHeader}>Vencimento</th>
            <th style={styles.tabelaHeader}>Status</th>
            <th style={styles.tabelaHeader}>Cobrança</th>
            <th style={styles.tabelaHeader}>Ações</th>
          </tr>
        </thead>

        <tbody>
          {!carregando &&
            alunos.map((aluno) => (
              <Fragment key={aluno.id}>
                <tr>
                  <td className="cell-wide" style={styles.tabelaCelula}>{aluno.nome}</td>
                  <td className="cell-nowrap" style={styles.tabelaCelula}>{aluno.whatsapp || "-"}</td>
                  <td style={styles.tabelaCelula}>{nomePlano(aluno.plano)}</td>
                  <td className="cell-nowrap" style={styles.tabelaCelula}>{formatarMoeda(aluno.valor)}</td>
                  <td className="cell-nowrap" style={styles.tabelaCelula}>{formatarData(aluno.vencimento)}</td>
                  <td style={styles.tabelaCelula}>
                    <span className={classeStatusAluno(aluno.status)}>
                      {aluno.status}
                    </span>
                  </td>
                  <td style={styles.tabelaCelula}>
                    <span className={classeStatusAluno(aluno.atencaoCobranca?.highestPriority?.status)}>
                      {formatarAtencaoCobranca(aluno.atencaoCobranca)}
                    </span>
                  </td>
                  <td style={styles.tabelaCelula}>
                    <div className="table-actions-inline">
                      <button
                        onClick={() => onDetalhes(aluno.id)}
                        className="table-button table-button-secondary"
                        data-testid="aluno-action-details"
                      >
                        Detalhes
                      </button>
                      <button
                        onClick={() => onCheckin(aluno)}
                        className="table-button table-button-success"
                        data-testid="aluno-action-whatsapp"
                        disabled={!normalizarTelefoneWhatsApp(aluno.whatsapp)}
                        title={
                          normalizarTelefoneWhatsApp(aluno.whatsapp)
                            ? "Enviar check-in semanal pelo WhatsApp"
                            : "WhatsApp não cadastrado"
                        }
                      >
                        Check-in
                      </button>
                      <TableActions>
                        <TableActionItem
                          data-testid="aluno-action-edit"
                          onClick={() => onEditar(aluno)}
                        >
                          Editar
                        </TableActionItem>
                        <TableActionItem
                          data-testid="aluno-action-delete"
                          onClick={() => onExcluir(aluno.id)}
                          variant="danger"
                        >
                          Excluir
                        </TableActionItem>
                      </TableActions>
                    </div>
                  </td>
                </tr>
                {selectedAlunoId === aluno.id && renderInlineDetails && (
                  <tr data-testid="aluno-inline-details-row">
                    <td colSpan="8" style={styles.tabelaCelula}>
                      {renderInlineDetails(aluno)}
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}

          {carregando && (
            <tr>
              <td style={styles.estadoVazio} colSpan="8">
                <LoadingState texto="Carregando alunos..." />
              </td>
            </tr>
          )}

          {!carregando && alunos.length === 0 && (
            <tr>
              <td style={styles.estadoVazio} colSpan="8">
                <AlunosEmptyState
                  hasActiveFilters={hasActiveFilters}
                  onNovoAluno={onNovoAluno}
                  totalAlunos={totalAlunos}
                />
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

export default AlunosTable;
