# Contrato para um futuro adaptador WhatsApp

Automação de WhatsApp permanece adiada. A Agenda segue com a preparação manual de mensagens existente. A futura integração poderá usar os mesmos fatos de domínio e manter operação, configuração e histórico de canal independentes.

| Contrato atual | Extensão futura |
| --- | --- |
| O motor identifica o tipo, origem e versão do evento e grava um trabalho com vencimento, expiração e chave única por profissional. | Consumir evento elegível e revalidar origem, versão e destinatário antes de reservar para envio. A chave por canal deve incluir o destinatário estável e a versão do template. |
| A Central registra a notificação do profissional, com leitura, dispensa e histórico próprios. | Selecionar explicitamente profissional ou aluno conforme regra aprovada. Validar vínculo, finalidade, consentimento verificável, opt-out e preferências por canal, inclusive após a reserva. |
| A tabela de entregas existente é específica de Web Push, com inscrição de dispositivo, lease, retentativas e estados próprios. | Criar entrega do canal separada quando houver aprovação. Manter snapshot mínimo de destinatário, identificador de template e idioma, referência externa, tentativas e estado. Reusar semântica de idempotência, expiração, cancelamento e recuperação de lease. |
| A Agenda confirma atendimento por transição de domínio e registra origem e autor. | Tratar aceitação, entrega e leitura de uma mensagem como estados de transporte. Uma confirmação de atendimento exige resposta vinculada, regra de negócio e transição de domínio autorizadas. |

O número exclusivo do Aruka e a configuração do canal ficam sujeitos à aprovação operacional. Um webhook futuro deve verificar a origem, deduplicar eventos, correlacionar identificadores do provedor, tolerar eventos fora de ordem e registrar apenas dados necessários. Definir limites por profissional e por organização, budget, alertas de consumo e desligamento do canal antes de qualquer ativação. Custo recorrente autorizado nesta etapa é R$ 0,00.
