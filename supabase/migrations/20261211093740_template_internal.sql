-- B15.5 (D169): a library template only Lander staff see in the gallery and the wizard (the build
-- pipeline's test template). Customers can still read the row (it isn't secret); the app leaves it
-- out of their lists. Set from template.json's "internal" by seed_library.
alter table templates add column internal boolean not null default false;
