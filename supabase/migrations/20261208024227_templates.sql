-- Modèles de documents et de compartiments.
-- L'insertion copie l'arbre : un modèle modifié ne change pas les documents déjà créés.
-- Pas d'IA, pas de partage public.

create table public.templates (
  id uuid primary key default private.uuid_v7(),
  owner_id uuid references auth.users (id) on delete cascade,
  kind text not null check (kind in ('document', 'compartment')),
  title text not null,
  description text not null default '',
  body jsonb not null default '[]'::jsonb,
  built_in boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint templates_owner_check check (
    (built_in and owner_id is null)
    or (not built_in and owner_id is not null)
  )
);

create index templates_owner_idx on public.templates (owner_id, kind);
create index templates_builtin_idx on public.templates (built_in, kind);

create trigger templates_touch
  before update on public.templates
  for each row
  execute function private.touch_updated_at();

revoke all on table public.templates from public, anon, authenticated;

grant select, insert, update, delete on table public.templates to authenticated;
grant select, insert, update, delete on table public.templates to service_role;

alter table public.templates enable row level security;

create policy templates_select
  on public.templates
  for select
  to authenticated
  using (built_in or owner_id = (select auth.uid()));

create policy templates_insert
  on public.templates
  for insert
  to authenticated
  with check (owner_id = (select auth.uid()) and built_in = false);

create policy templates_update
  on public.templates
  for update
  to authenticated
  using (owner_id = (select auth.uid()) and built_in = false)
  with check (owner_id = (select auth.uid()) and built_in = false);

create policy templates_delete
  on public.templates
  for delete
  to authenticated
  using (owner_id = (select auth.uid()) and built_in = false);

-- Aide locale à la migration pour décrire un compartiment de départ.
create function pg_temp.template_node(
  node_id text,
  parent_id text,
  node_type text,
  node_title text,
  node_position integer,
  node_fields jsonb default '[]'::jsonb
)
returns jsonb
language sql
as $$
  select jsonb_build_object(
    'id', node_id,
    'parentId', parent_id,
    'type', node_type,
    'title', node_title,
    'position', node_position,
    'content', '{"type":"doc","content":[{"type":"paragraph"}]}'::jsonb,
    'fields', node_fields,
    'collapsed', false
  );
$$;

create function pg_temp.named_fields(variadic labels text[])
returns jsonb
language sql
as $$
  select coalesce(
    jsonb_agg(jsonb_build_object('id', 'f' || ordinality::text, 'label', label, 'value', '')),
    '[]'::jsonb
  )
  from unnest(labels) with ordinality as field(label, ordinality);
$$;

insert into public.templates (kind, title, description, body, built_in)
values
  (
    'document',
    'Organisation d''une idée',
    'Poser l''idée, ce qui la rend actuelle, et la suite.',
    jsonb_build_array(
      pg_temp.template_node('idea', null, 'section', 'L''idée', 0),
      pg_temp.template_node('why', null, 'idea', 'Pourquoi maintenant', 1),
      pg_temp.template_node('core', null, 'fiche', 'Essentiel', 2, pg_temp.named_fields('Nom', 'Description')),
      pg_temp.template_node('next', null, 'section', 'Suite', 3)
    ),
    true
  ),
  (
    'document',
    'Présentation d''un concept',
    'Nommer le concept, son principe, un exemple.',
    jsonb_build_array(
      pg_temp.template_node('concept', null, 'section', 'Concept', 0),
      pg_temp.template_node('principle', null, 'section', 'Principe', 1),
      pg_temp.template_node('example', null, 'idea', 'Exemple', 2),
      pg_temp.template_node('brief', null, 'fiche', 'En bref', 3, pg_temp.named_fields('Nom', 'Description'))
    ),
    true
  ),
  (
    'document',
    'Documentation générale',
    'Objet, utilisation et limites.',
    jsonb_build_array(
      pg_temp.template_node('subject', null, 'section', 'Objet', 0),
      pg_temp.template_node('usage', null, 'section', 'Utilisation', 1),
      pg_temp.template_node('limits', null, 'section', 'Limites', 2)
    ),
    true
  ),
  (
    'document',
    'Plan de recherche',
    'Une question, des pistes, des sources.',
    jsonb_build_array(
      pg_temp.template_node('question', null, 'section', 'Question', 0),
      pg_temp.template_node('leads', null, 'idea', 'Pistes', 1),
      pg_temp.template_node('sources', null, 'fiche', 'Sources', 2, pg_temp.named_fields('Source', 'Apport')),
      pg_temp.template_node('step', null, 'section', 'Prochaine étape', 3)
    ),
    true
  ),
  (
    'document',
    'Description d''un fonctionnement',
    'Le contexte, le déroulement, le résultat.',
    jsonb_build_array(
      pg_temp.template_node('context', null, 'section', 'Contexte', 0),
      pg_temp.template_node('course', null, 'section', 'Déroulement', 1),
      pg_temp.template_node('result', null, 'fiche', 'Résultat', 2, pg_temp.named_fields('Nom', 'Description'))
    ),
    true
  ),
  (
    'document',
    'Comparaison de plusieurs propositions',
    'Un critère, deux propositions, l''écart.',
    jsonb_build_array(
      pg_temp.template_node('criterion', null, 'section', 'Critère', 0),
      pg_temp.template_node('a', null, 'fiche', 'Proposition A', 1, pg_temp.named_fields('Nom', 'Description')),
      pg_temp.template_node('b', null, 'fiche', 'Proposition B', 2, pg_temp.named_fields('Nom', 'Description')),
      pg_temp.template_node('gap', null, 'idea', 'Écart', 3)
    ),
    true
  ),
  (
    'compartment',
    'Développement d''une idée',
    'L''intuition et ce qu''elle entraîne.',
    jsonb_build_array(
      pg_temp.template_node('dev', null, 'section', 'Développement', 0),
      pg_temp.template_node('spark', 'dev', 'idea', 'Intuition', 0),
      pg_temp.template_node('effect', 'dev', 'section', 'Conséquences', 1)
    ),
    true
  ),
  (
    'compartment',
    'Définition d''un objectif',
    'L''objectif, sa raison, le signe qu''il est atteint.',
    jsonb_build_array(
      pg_temp.template_node('goal', null, 'fiche', 'Objectif', 0, pg_temp.named_fields('Objectif', 'Pourquoi', 'Signe de réussite'))
    ),
    true
  ),
  (
    'compartment',
    'Description d''une fonctionnalité',
    'Nommer la fonctionnalité et son détail.',
    jsonb_build_array(
      pg_temp.template_node('feature', null, 'section', 'Fonctionnalité', 0),
      pg_temp.template_node('detail', 'feature', 'fiche', 'Détail', 0, pg_temp.named_fields('Nom', 'Description'))
    ),
    true
  ),
  (
    'compartment',
    'Présentation d''une contrainte',
    'La contrainte et son effet.',
    jsonb_build_array(
      pg_temp.template_node('limit', null, 'fiche', 'Contrainte', 0, pg_temp.named_fields('Contrainte', 'Effet'))
    ),
    true
  ),
  (
    'compartment',
    'Prise de décision',
    'Une option et le choix retenu.',
    jsonb_build_array(
      pg_temp.template_node('decision', null, 'section', 'Décision', 0),
      pg_temp.template_node('option', 'decision', 'idea', 'Option', 0),
      pg_temp.template_node('choice', 'decision', 'fiche', 'Choix', 1, pg_temp.named_fields('Choix', 'Raison'))
    ),
    true
  ),
  (
    'compartment',
    'Comparaison',
    'Deux propositions côte à côte.',
    jsonb_build_array(
      pg_temp.template_node('compare', null, 'section', 'Comparaison', 0),
      pg_temp.template_node('left', 'compare', 'fiche', 'Proposition A', 0, pg_temp.named_fields('Nom', 'Description')),
      pg_temp.template_node('right', 'compare', 'fiche', 'Proposition B', 1, pg_temp.named_fields('Nom', 'Description'))
    ),
    true
  ),
  (
    'compartment',
    'Définition d''un besoin',
    'Le besoin et la personne concernée.',
    jsonb_build_array(
      pg_temp.template_node('need', null, 'fiche', 'Besoin', 0, pg_temp.named_fields('Besoin', 'Pour qui'))
    ),
    true
  ),
  (
    'compartment',
    'Description d''un processus',
    'Le processus et ses étapes.',
    jsonb_build_array(
      pg_temp.template_node('process', null, 'section', 'Processus', 0),
      pg_temp.template_node('step-a', 'process', 'section', 'Étape', 0),
      pg_temp.template_node('step-b', 'process', 'section', 'Étape', 1)
    ),
    true
  );
