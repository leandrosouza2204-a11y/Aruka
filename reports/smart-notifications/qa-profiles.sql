create table public.perfis (user_id uuid primary key, role text not null, tipo_acesso text not null, status text not null);
grant select on public.perfis to authenticated;
insert into public.perfis values ('00000000-0000-0000-0000-000000000001','user','assinante','ativo'), ('00000000-0000-0000-0000-000000000002','user','beta','ativo'), ('00000000-0000-0000-0000-000000000003','student','pendente','ativo');
