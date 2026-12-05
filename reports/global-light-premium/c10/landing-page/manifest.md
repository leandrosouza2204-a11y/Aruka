# Landing page — origem e privacidade dos assets

Capturas realizadas na rota `/dashboard` do candidato local com código de produto `fad827c2ed010afdbc204a808445b1e4c1bb31de`, herdado pelo checkpoint `bf0b54342469edab90d844ffc5b0808251ba9bbd`. O servidor de QA utiliza Supabase local `127.0.0.1:54321` e a conta sintética existente; não foram criados registros nem acessados dados de produção. Os quatro arquivos abaixo são capturas diretas do navegador em WebP, sem reconstrução ou alteração de valores.

| Arquivo público | Tema | Viewport | Origem e inspeção |
| --- | --- | --- | --- |
| `public/landing-product/dashboard-dark-desktop.webp` | Dark | 1440 × 900; recorte 1425 × 900 | Dashboard real local; borda da scrollbar excluída sem alterar layout ou rolagem; inspeção visual sem dados pessoais |
| `public/landing-product/dashboard-light-desktop.webp` | Light | 1440 × 900; recorte 1425 × 900 | Mesmo módulo e dados; recorte da scrollbar e inspeção visual |
| `public/landing-product/dashboard-dark-mobile.webp` | Dark | 390 × 844 | Dashboard real mobile local; inspeção visual sem nomes, contatos, credenciais ou identificadores sensíveis |
| `public/landing-product/dashboard-light-mobile.webp` | Light | 390 × 844 | Mesmo módulo e dados em mobile; inspeção visual sem nomes, contatos, credenciais ou identificadores sensíveis |

As imagens secundárias a seguir reutilizam capturas reais dos ciclos anteriores, produzidas com a fixture sintética local e consideradas representativas dos módulos. Elas não demonstram equivalência pixel a pixel com o último commit. Foram convertidas para WebP e recortadas; não foram redesenhadas nem tiveram valores alterados. Inspeção visual: sem nomes reais, telefones, e-mails, credenciais ou identificadores sensíveis. Os rótulos QA são sintéticos.

| Asset | Rota / tema / viewport original | Evidência de origem | Tratamento |
| --- | --- | --- | --- |
| `workouts-light.webp` | `/treinos`, Light, 1440 × 900 | `screenshots/c04/editor-light-desktop.png` | recorte lateral da scrollbar; modal de prescrição |
| `students-light.webp` | `/alunos`, Light, 1440 × 900 | `screenshots/c03/alunos-light-desktop.png` | recorte lateral; filtro sintético QA |
| `schedule-light.webp` | `/agenda`, Light, 1440 × 900 | `screenshots/c03/agenda-light-desktop.png` | recorte lateral; agenda sintética |
| `finance-light.webp` | `/financeiro`, Light, 1440 × 900 | `screenshots/c06/refined-finance-1440.png` | recorte de 260 px à esquerda e área superior de 650 px; não inclui linhas individuais |
| `assessments-light.webp` | `/avaliacoes`, Light, 1440 × 900 | `screenshots/c05/avaliacoes-final-light-desktop.png` | recorte lateral; alunos QA sintéticos |
| `management-light.webp` | `/gestao-inteligente`, Light, 1440 × 900 | `screenshots/c07/candidate-gestao-light-desktop.png` | recorte lateral; locais QA sintéticos |

Os valores são demonstrativos da fixture local. Não há telas geradas por IA ou simuladas na landing. O conjunto existente não demonstra uma carteira comercialmente equilibrada; isolamento completo do backend para escritas não foi comprovado, portanto não foram criados ou alterados dados para esta missão. Os indicadores permanecem autênticos, mas a composição numérica solicitada continua uma limitação.

Os dez arquivos WebP totalizam 578.558 bytes. A imagem principal é prioritária; as demais são carregadas sob demanda, com largura, altura e texto alternativo definidos. A comparação de temas e o seletor de módulos usam estado apenas da landing e não alteram a preferência do produto. A evidência de página completa percorre a página e aguarda a decodificação das imagens para registrar os smartphones preenchidos.

Baseline: `baseline-desktop-full.png`, `baseline-desktop-hero.png`, `baseline-mobile-full.png` e `baseline-mobile-hero.png`. Evidência candidata e resultados dirigidos ficam neste diretório. A homologação em dispositivo físico e a validação autenticada do operador permanecem pendentes; não são demonstradas por estas capturas.

O operador aprovou visualmente a versão refinada e aceitou a limitação da fixture não equilibrada, a reutilização das seis evidências, a ausência de auditoria integral de acessibilidade e a ausência de teste em dispositivo físico. A aprovação não altera as limitações funcionais ou autoriza publicação. O checkpoint da landing permanece pendente de conclusão manual.
