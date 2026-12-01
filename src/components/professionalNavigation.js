import { Home, CalendarDays, Users, DollarSign, Dumbbell, BookOpenCheck, ClipboardCheck, MessageCircle, Scale, Tags, ShieldCheck, ListChecks, KeyRound } from "lucide-react";

export const navigationGroups = [
  { label: "Principal", items: [
    { label: "Início", to: "/dashboard", icon: Home },
    { label: "Agenda", to: "/agenda", icon: CalendarDays, permission: "professional" },
    { label: "Alunos", to: "/alunos", icon: Users },
    { label: "Financeiro", to: "/financeiro", icon: DollarSign },
  ] },
  { label: "Acompanhamento de alunos", items: [
    { label: "Treinos", to: "/treinos", icon: Dumbbell },
    { label: "Exercícios", to: "/exercicios", icon: BookOpenCheck },
    { label: "Avaliações", to: "/avaliacoes", icon: ClipboardCheck },
    { label: "Contato com alunos", to: "/contato-alunos", icon: MessageCircle, permission: "professional" },
  ] },
  { label: "Gestão do negócio", items: [
    { label: "Gestão Inteligente", to: "/gestao-inteligente", icon: Scale, permission: "professional" },
    { label: "Planos", to: "/planos", icon: Tags },
    { label: "Administração", to: "/admin/usuarios", icon: ShieldCheck, permission: "admin" },
    { label: "Logs", to: "/admin/logs", icon: ListChecks, permission: "admin" },
  ] },
  { label: "Conta e segurança", items: [
    { label: "Alterar senha", to: "/alterar-senha", icon: KeyRound },
  ] },
];

export function visibleNavigationGroups({ professional, admin }) {
  return navigationGroups.map(group => ({
    ...group,
    items: group.items.filter(item => !item.permission || (item.permission === "professional" ? professional : admin)),
  })).filter(group => group.items.length);
}

export function navigationItemIsActive(pathname, to) {
  return pathname === to || pathname.startsWith(`${to}/`);
}
