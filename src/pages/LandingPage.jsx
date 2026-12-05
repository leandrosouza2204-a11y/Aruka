import { useId, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, Check, ChevronDown, ClipboardList, Dumbbell, LayoutDashboard, Menu, ShieldCheck, UsersRound, WalletCards, X } from "lucide-react";
import { commercialPlans } from "../data/commercialPlans";
import "./LandingPremium.css";

const nav = [
  ["Benefícios", "#beneficios"], ["Funcionalidades", "#funcionalidades"],
  ["Como funciona", "#como-funciona"], ["Planos", "#planos"], ["Sobre", "/sobre"],
];
const features = [
  { icon: UsersRound, title: "Alunos", text: "Cadastros, planos e informações de acompanhamento reunidos no contexto de cada aluno." },
  { icon: Dumbbell, title: "Treinos e exercícios", text: "Organize fichas e exercícios, acompanhe status e mantenha os treinos vinculados aos alunos." },
  { icon: CalendarDays, title: "Agenda profissional", text: "Visualize compromissos e organize seus atendimentos em uma agenda integrada à rotina." },
  { icon: ClipboardList, title: "Avaliações", text: "Registre avaliações e consulte o histórico para apoiar o acompanhamento profissional." },
  { icon: WalletCards, title: "Financeiro", text: "Acompanhe contratos, parcelas e vencimentos com clareza sobre sua operação." },
  { icon: LayoutDashboard, title: "Gestão inteligente", text: "Reúna indicadores e informações para olhar a consultoria com mais contexto." },
];
const faqs = [
  ["Para quem é o Aruka?", "Para personal trainers e consultores fitness que querem organizar alunos, treinos, avaliações, financeiro e acompanhamento em uma plataforma."],
  ["Meu aluno também acessa o Aruka?", "Quando o acesso está disponível, o aluno pode visualizar o treino ativo, executar sessões e consultar o histórico."],
  ["Consigo montar e entregar treinos?", "Sim. Você pode cadastrar fichas, organizar exercícios, acompanhar status e vincular treinos aos alunos."],
  ["Posso acompanhar avaliações e evolução dos alunos?", "Sim. O produto mantém registros e históricos de avaliações para apoiar o acompanhamento profissional."],
  ["O Aruka funciona no celular?", "Sim. O Aruka pode ser usado no navegador do celular e instalado em dispositivos compatíveis."],
  ["O que está incluído no meu plano?", "Os planos atuais incluem acesso completo ao Aruka. A diferença entre eles é o período contratado."],
];
const durations = { mensal: "30 dias", trimestral: "3 meses", semestral: "6 meses", anual: "12 meses" };
const modulePreviews = [
  { id: "workouts", label: "Treinos", title: "Prescrição com contexto", text: "Organize fichas, dias de treino e exercícios para cada aluno.", width: 1425, height: 900 },
  { id: "students", label: "Alunos", title: "Acompanhamento em um só lugar", text: "Consulte a carteira, os planos e a situação de cada aluno.", width: 1425, height: 900 },
  { id: "schedule", label: "Agenda", title: "Seus atendimentos à vista", text: "Visualize compromissos e organize a semana da consultoria.", width: 1425, height: 900 },
  { id: "finance", label: "Financeiro", title: "Mais clareza financeira", text: "Acompanhe indicadores, parcelas e vencimentos da operação.", width: 1165, height: 650 },
  { id: "assessments", label: "Avaliações", title: "Evolução documentada", text: "Acesse registros de avaliação e o histórico dos alunos.", width: 1425, height: 900 },
  { id: "management", label: "Gestão", title: "Visão do negócio", text: "Organize locais de atendimento e informações para sua gestão.", width: 1425, height: 900 },
];

function Screenshot({ theme, mobile = false, priority = false, className = "" }) {
  return <img className={className} src={`/landing-product/dashboard-${theme}-${mobile ? "mobile" : "desktop"}.webp`} width={mobile ? 390 : 1425} height={mobile ? 844 : 900} alt={`Dashboard profissional do Aruka em tema ${theme === "dark" ? "escuro" : "claro"}${mobile ? ", na tela de um celular" : ""}`} loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : "auto"} decoding="async" />;
}

function LandingPage() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [theme, setTheme] = useState("dark");
  const [module, setModule] = useState(modulePreviews[0]);
  const menuId = useId();
  return (
    <div className="landing-premium">
      <header className="lp-header">
        <div className="lp-shell lp-header-inner">
          <Link className="lp-logo" to="/" aria-label="Aruka, página inicial"><img src="/brand/aruka-logo-white.png" alt="Aruka" width="190" height="65" /></Link>
          <nav className="lp-nav" aria-label="Navegação pública">{nav.map(([label, href]) => href.startsWith("/") ? <Link key={href} to={href}>{label}</Link> : <a key={href} href={href}>{label}</a>)}</nav>
          <div className="lp-header-actions"><Link className="lp-login" to="/login">Entrar</Link><Link className="lp-button lp-button-gold lp-header-cta" to="/login">Começar agora</Link><button className="lp-menu-toggle" type="button" aria-controls={menuId} aria-expanded={menuOpen} aria-label={menuOpen ? "Fechar menu" : "Abrir menu"} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X size={22} /> : <Menu size={22} />}</button></div>
        </div>
        <nav id={menuId} className="lp-mobile-nav" aria-label="Menu público mobile" hidden={!menuOpen}>{nav.map(([label, href]) => href.startsWith("/") ? <Link key={href} to={href} onClick={() => setMenuOpen(false)}>{label}</Link> : <a key={href} href={href} onClick={() => setMenuOpen(false)}>{label}</a>)}<Link to="/login" onClick={() => setMenuOpen(false)}>Começar agora</Link></nav>
      </header>
      <main>
        <section className="lp-hero"><div className="lp-shell lp-hero-grid"><div className="lp-hero-copy"><span className="lp-kicker"><span /> Plataforma para consultorias fitness</span><h1>Sua consultoria <em>em outro nível.</em></h1><p>Organize seus alunos, planeje treinos, acompanhe resultados e gerencie seu negócio em uma única plataforma.</p><div className="lp-hero-actions"><Link className="lp-button lp-button-gold" to="/login">Começar agora</Link><a className="lp-button lp-button-outline" href="#funcionalidades">Conhecer o Aruka</a></div><div className="lp-hero-note"><ShieldCheck size={17} /> Feito para a rotina de quem acompanha pessoas.</div></div><div className="lp-hero-visual"><div className="lp-screen lp-hero-screen"><div className="lp-screen-bar"><span /><span /><span /><small>Visão geral da consultoria</small></div><Screenshot theme="dark" priority /></div><div className="lp-screen-caption"><span>UMA VISÃO COMPLETA</span><span>Aruka para profissionais</span></div></div></div></section>
        <section className="lp-proof"><div className="lp-shell lp-proof-inner"><span>MENOS FRAGMENTAÇÃO.<br /><strong>MAIS CONTEXTO.</strong></span><p>Seu trabalho acontece em muitos lugares. Sua operação pode acontecer em um só.</p><div className="lp-proof-tags"><span><Check size={16} /> Alunos</span><span><Check size={16} /> Treinos</span><span><Check size={16} /> Gestão</span></div></div></section>
        <section className="lp-section lp-benefits" id="beneficios"><div className="lp-shell lp-benefit-grid"><div><span className="lp-eyebrow">PENSADO PARA O SEU DIA A DIA</span><h2>Uma consultoria organizada abre espaço para o que importa.</h2></div><div><p className="lp-lead">Do primeiro cadastro ao acompanhamento contínuo, encontre as informações que ajudam você a cuidar melhor da sua operação.</p><div className="lp-benefit-points"><div><strong>Mais clareza</strong><span>Informações reunidas para apoiar suas decisões.</span></div><div><strong>Mais continuidade</strong><span>Alunos, treinos e atendimentos conectados à rotina.</span></div></div></div></div></section>
        <section className="lp-section lp-features" id="funcionalidades"><div className="lp-shell"><div className="lp-section-head"><div><span className="lp-eyebrow">TUDO NO SEU LUGAR</span><h2>Seu trabalho tem muitas frentes.<br />O Aruka reúne as principais.</h2></div><p>Recursos para acompanhar alunos e cuidar da consultoria, sem perder o contexto entre uma tarefa e outra.</p></div><div className="lp-features-grid">{features.map(({icon: Icon,title,text})=><article className="lp-feature" key={title}><Icon size={22} aria-hidden="true" /><h3>{title}</h3><p>{text}</p></article>)}</div><div className="lp-module-showcase"><div className="lp-module-heading"><div><span className="lp-eyebrow">O PRODUTO NA PRÁTICA</span><h2>Conheça o Aruka por dentro.</h2></div><p>Explore algumas das ferramentas que fazem parte da sua rotina.</p></div><div className="lp-module-tabs" role="group" aria-label="Escolher módulo para visualizar">{modulePreviews.map(item=><button key={item.id} type="button" aria-pressed={module.id===item.id} onClick={()=>setModule(item)}>{item.label}</button>)}</div><div className="lp-module-content"><div className="lp-module-copy"><span className="lp-eyebrow">{module.label.toUpperCase()}</span><h3>{module.title}</h3><p>{module.text}</p><small>Imagem real do produto com dados demonstrativos.</small></div><div className="lp-screen lp-module-screen"><img src={`/landing-product/${module.id}-light.webp`} width={module.width} height={module.height} alt={`Tela real de ${module.label} do Aruka com dados demonstrativos`} loading="lazy" decoding="async" /></div></div></div></div></section>
        <section className="lp-section lp-themes" id="como-funciona"><div className="lp-shell lp-theme-layout"><div className="lp-theme-copy"><span className="lp-eyebrow">UMA EXPERIÊNCIA, DO SEU JEITO</span><h2>Clareza em qualquer tema.</h2><p>Escolha entre Light Premium e Dark Premium. A mesma visão da sua operação, com a experiência que combina com seu momento.</p><div className="lp-theme-switch" role="group" aria-label="Comparar temas do produto"><button type="button" data-theme-choice="dark" aria-pressed={theme === "dark"} onClick={() => setTheme("dark")}>Dark Premium</button><button type="button" data-theme-choice="light" aria-pressed={theme === "light"} onClick={() => setTheme("light")}>Light Premium</button></div><span className="lp-small-note">Prévia real do produto com dados demonstrativos.</span></div><div className="lp-screen lp-compare-screen"><div className="lp-screen-bar"><span /><span /><span /><small>{theme === "dark" ? "DARK PREMIUM" : "LIGHT PREMIUM"}</small></div><Screenshot theme={theme} /></div></div></section>
        <section className="lp-section lp-mobile-section"><div className="lp-shell lp-mobile-layout"><div className="lp-mobile-copy"><span className="lp-eyebrow">ACOMPANHE DE ONDE ESTIVER</span><h2>Sua rotina também cabe no celular.</h2><p>Consulte o painel e navegue entre agenda, alunos e financeiro em uma experiência adaptada ao seu dispositivo.</p><div className="lp-mobile-details"><span><Check size={17} /> Navegação pensada para telas menores</span><span><Check size={17} /> Acesso pelo navegador em dispositivos compatíveis</span></div></div><div className="lp-phones"><div className="lp-phone lp-phone-back"><Screenshot theme="light" mobile /></div><div className="lp-phone lp-phone-front"><Screenshot theme="dark" mobile /></div></div></div></section>
        <section className="lp-section lp-story"><div className="lp-shell lp-story-inner"><span className="lp-eyebrow">SOBRE O ARUKA</span><div><h2>Tecnologia para quem acompanha jornadas.</h2><p>Inspirado em movimento e transformação, o Aruka existe para simplificar caminhos e apoiar uma consultoria mais organizada.</p><Link className="lp-text-link" to="/sobre">Conheça nossa história</Link></div></div></section>
        <section className="lp-section lp-pricing" id="planos"><div className="lp-shell"><div className="lp-section-head"><div><span className="lp-eyebrow">PLANOS</span><h2>Um acesso completo.<br />O período é sua escolha.</h2></div><p>Escolha como prefere começar e tenha acesso ao Aruka durante o período contratado.</p></div><div className="lp-plan-grid">{commercialPlans.map(plan=><article className="lp-plan" key={plan.id}><span>ACESSO {plan.nome.toUpperCase()}</span><h3>{plan.nome}</h3><p>{durations[plan.id] || plan.descricao}</p><div><Check size={16} /> Acesso completo ao Aruka</div></article>)}</div><Link className="lp-button lp-button-gold" to="/login">Começar agora</Link></div></section>
        <section className="lp-section lp-faq"><div className="lp-shell lp-faq-layout"><div><span className="lp-eyebrow">DÚVIDAS COMUNS</span><h2>Direto ao ponto.</h2><p>O essencial para conhecer a plataforma.</p></div><div className="lp-faq-list">{faqs.map(([question,answer])=><details key={question}><summary>{question}<ChevronDown size={19} /></summary><p>{answer}</p></details>)}</div></div></section>
        <section className="lp-final"><div className="lp-shell lp-final-inner"><div><span className="lp-eyebrow">PRÓXIMO PASSO</span><h2>Seu trabalho merece uma plataforma à altura.</h2><p>Organize a operação e acompanhe cada etapa da sua consultoria.</p></div><Link className="lp-button lp-button-gold" to="/login">Começar agora</Link></div></section>
      </main>
      <footer className="lp-footer"><div className="lp-shell lp-footer-main"><div><Link className="lp-logo" to="/" aria-label="Aruka, página inicial"><img src="/brand/aruka-logo-white.png" alt="Aruka" width="190" height="65" /></Link><p>Tecnologia para quem transforma vidas.</p></div><nav aria-label="Links públicos"><a href="#beneficios">Benefícios</a><a href="#funcionalidades">Funcionalidades</a><a href="#planos">Planos</a><Link to="/sobre">Sobre</Link><Link to="/politica-privacidade">Privacidade</Link><Link to="/termos-de-uso">Termos</Link></nav></div><div className="lp-shell lp-footer-bottom">Aruka · Gestão para consultorias fitness</div></footer>
    </div>
  );
}
export default LandingPage;
